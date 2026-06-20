/**
 * EditorScene — visual room layout editor.
 *
 * Grid-based editor (32px grid). Objects snap to grid cells.
 * Left-click places; right-click deletes. No duplicate placement.
 *
 * Object types: wall, spawner, item, boss, prop, trap
 * Room types: STARTER, ENEMY, EMPTY, TREASURE, BOSS
 *
 * Controls:
 *   Left-click   : place selected object
 *   Right-click  : delete object under cursor
 *   1-6          : select object type
 *   Q/E          : cycle spawner enemy type
 *   [ ]          : decrease/increase spawner count
 *   T            : cycle room type
 *   C            : clear all (with confirmation)
 *   X            : export (download JSON)
 *   V            : test play the room
 *   ESC          : back to menu (with confirmation)
 *
 * Edge cells are reserved for walls/doors — no placement allowed there.
 */

import Phaser from '../phaserg.js';
import { CONFIG, hexToInt } from '../config.js';
import audio from '../AudioManager.js';
import Player from '../Player.js';
import Crawler from '../Crawler.js';
import Shade from '../Shade.js';

const GRID = 32, ROOM_W = 1280, ROOM_H = 720;
const COLS = ROOM_W / GRID; // 40
const ROWS = ROOM_H / GRID; // 22.5 → use 22

const PALETTE = [
  { key: 'wall',    label: '1: Wall',    color: '#3f3f46', desc: 'Collidable barrier' },
  { key: 'spawner', label: '2: Spawner', color: '#f87171', desc: 'Enemy spawn point' },
  { key: 'item',    label: '3: Item',    color: '#22c55e', desc: 'Health potion' },
  { key: 'boss',    label: '4: Boss',    color: '#dc2626', desc: 'Boss spawn point' },
  { key: 'prop',    label: '5: Prop',    color: '#a8a29e', desc: 'Decorative element' },
  { key: 'trap',    label: '6: Trap',    color: '#fb923c', desc: 'Damage hazard zone' },
];

const ROOM_TYPES = ['STARTER', 'ENEMY', 'EMPTY', 'TREASURE', 'BOSS'];

export default class EditorScene extends Phaser.Scene {
  constructor() { super('EditorScene'); }

  create() {
    this.cameras.main.setBackgroundColor('#0a0a0c');
    this.objects = [];
    this.selectedType = 'wall';
    this.roomTypeIndex = 1; // ENEMY
    this.spawnerEnemy = 'crawler';
    this.spawnerCount = 2;
    this.confirmAction = null; // null | 'clear' | 'menu'
    this.testing = false;

    this._drawGrid();
    this._drawPalette();
    this._drawInfoBar();
    this._setupInput();
  }

  // --- Grid ---

  _drawGrid() {
    const g = this.add.graphics();
    g.lineStyle(1, 0x1a1a20, 1);
    for (let x = 0; x <= ROOM_W; x += GRID) g.lineBetween(x, 0, x, ROOM_H);
    for (let y = 0; y <= ROOM_H; y += GRID) g.lineBetween(0, y, ROOM_W, y);
    // Highlight edge cells (no-placement zones) in dark red
    g.fillStyle(0x2a1111, 0.3);
    // Top + bottom rows
    g.fillRect(0, 0, ROOM_W, GRID);
    g.fillRect(0, ROOM_H - GRID, ROOM_W, GRID);
    // Left + right columns
    g.fillRect(0, 0, GRID, ROOM_H);
    g.fillRect(ROOM_W - GRID, 0, GRID, ROOM_H);
    // Border
    g.lineStyle(3, 0x3f3f46, 1);
    g.strokeRect(0, 0, ROOM_W, ROOM_H);
    this.gridGfx = g;
  }

  // --- Palette ---

  _drawPalette() {
    const barY = ROOM_H - 50;
    const bg = this.add.rectangle(ROOM_W / 2, barY + 25, ROOM_W, 50, 0x000000, 0.7);
    bg.setDepth(100);
    let x = 20;
    const elems = [];
    for (const item of PALETTE) {
      const isSel = item.key === this.selectedType;
      const c = hexToInt(item.color);
      const sw = this.add.rectangle(x + 12, barY + 25, 20, 20, c);
      sw.setStrokeStyle(2, isSel ? 0xffffff : 0x0a0a0c);
      sw.setDepth(101); elems.push(sw);
      const t = this.add.text(x + 30, barY + 18, item.label, {
        fontFamily: 'Courier New, monospace', fontSize: '14px',
        color: isSel ? '#ffffff' : '#71717a', fontStyle: isSel ? 'bold' : 'normal',
      }).setDepth(101); elems.push(t);
      x += 130;
    }
    this.paletteElements = elems;
  }

  _redrawPalette() {
    if (this.paletteElements) this.paletteElements.forEach(e => e.destroy());
    this._drawPalette();
  }

  // --- Info bar ---

  _drawInfoBar() {
    const bg = this.add.rectangle(ROOM_W / 2, 20, ROOM_W, 40, 0x000000, 0.7);
    bg.setDepth(100);
    this._updateInfoBar();
  }

  _updateInfoBar() {
    if (this.infoTexts) this.infoTexts.forEach(t => t.destroy());
    this.infoTexts = [];

    if (this.confirmAction) {
      const msg = this.confirmAction === 'clear'
        ? 'Clear ALL objects?  [Y] yes  [N] no'
        : 'Return to menu? Unsaved changes will be lost.  [Y] yes  [N] no';
      this.infoTexts = [this.add.text(20, 12, msg, {
        fontFamily: 'Courier New, monospace', fontSize: '14px', color: '#facc15', fontStyle: 'bold',
      }).setDepth(101)];
      return;
    }

    const rt = ROOM_TYPES[this.roomTypeIndex];
    const lines = [`Room Type: ${rt}  [T to cycle]`];
    if (this.selectedType === 'spawner') {
      lines.push(`Spawner: ${this.spawnerEnemy} x${this.spawnerCount}  [Q/E cycle enemy, [/] count]`);
    } else {
      const item = PALETTE.find(p => p.key === this.selectedType);
      lines.push(`Selected: ${item?.label || '?'} - ${item?.desc || ''}`);
    }
    lines.push('L-click: place  R-click: delete  C: clear  X: export  V: test  ESC: menu');
    this.infoTexts = lines.map((line, i) =>
      this.add.text(20, 8 + i * 14, line, {
        fontFamily: 'Courier New, monospace', fontSize: '12px', color: '#a1a1aa',
      }).setDepth(101)
    );
  }

  // --- Input ---

  _setupInput() {
    this._isDragging = false;
    this._lastDragCell = null;

    this.input.on('pointerdown', (pointer) => {
      if (this.confirmAction || this.testing) return;
      if (pointer.rightButtonDown()) {
        this._deleteAt(pointer.worldX, pointer.worldY);
        this._isDragging = true;
        this._isRightDrag = true;
        this._lastDragCell = `${this._snap(pointer.worldX)},${this._snap(pointer.worldY)}`;
      } else {
        this._placeAt(pointer.worldX, pointer.worldY);
        this._isDragging = true;
        this._isRightDrag = false;
        this._lastDragCell = `${this._snap(pointer.worldX)},${this._snap(pointer.worldY)}`;
      }
    });
    this.input.on('pointermove', (pointer) => {
      if (!this._isDragging || this.confirmAction || this.testing) return;
      if (!pointer.isDown) { this._isDragging = false; return; }
      const cellKey = `${this._snap(pointer.worldX)},${this._snap(pointer.worldY)}`;
      if (cellKey !== this._lastDragCell) {
        if (this._isRightDrag) this._deleteAt(pointer.worldX, pointer.worldY);
        else this._placeAt(pointer.worldX, pointer.worldY);
        this._lastDragCell = cellKey;
      }
    });
    this.input.on('pointerup', () => { this._isDragging = false; this._isRightDrag = false; this._lastDragCell = null; });
    this.input.mouse.disableContextMenu();

    // Number keys 1-6: select object type. Also handle Y/N for confirmations.
    this.input.keyboard.on('keydown', (event) => {
      if (this.confirmAction) {
        if (event.key === 'y' || event.key === 'Y') {
          if (this.confirmAction === 'clear') this._doClear();
          else if (this.confirmAction === 'menu') this.scene.start('MenuScene');
          this.confirmAction = null;
          this._updateInfoBar();
        } else if (event.key === 'n' || event.key === 'N') {
          this.confirmAction = null;
          this._updateInfoBar();
        }
        return;
      }
      const num = parseInt(event.key, 10);
      if (num >= 1 && num <= PALETTE.length) {
        this.selectedType = PALETTE[num - 1].key;
        this._redrawPalette();
        this._updateInfoBar();
      }
    });

    this.input.keyboard.on('keydown-T', () => {
      if (this.confirmAction) return;
      this.roomTypeIndex = (this.roomTypeIndex + 1) % ROOM_TYPES.length;
      this._updateInfoBar();
    });
    this.input.keyboard.on('keydown-Q', () => {
      if (this.confirmAction) return;
      if (this.selectedType === 'spawner') { this.spawnerEnemy = this.spawnerEnemy === 'crawler' ? 'shade' : 'crawler'; this._updateInfoBar(); }
    });
    this.input.keyboard.on('keydown-E', () => {
      if (this.confirmAction) return;
      if (this.selectedType === 'spawner') { this.spawnerEnemy = this.spawnerEnemy === 'crawler' ? 'shade' : 'crawler'; this._updateInfoBar(); }
    });
    this.input.keyboard.on('keydown-OPEN_BRACKET', () => {
      if (this.confirmAction) return;
      if (this.selectedType === 'spawner') { this.spawnerCount = Math.max(1, this.spawnerCount - 1); this._updateInfoBar(); }
    });
    this.input.keyboard.on('keydown-CLOSED_BRACKET', () => {
      if (this.confirmAction) return;
      if (this.selectedType === 'spawner') { this.spawnerCount = Math.min(10, this.spawnerCount + 1); this._updateInfoBar(); }
    });
    this.input.keyboard.on('keydown-C', () => {
      if (this.confirmAction || this.testing) return;
      if (this.objects.length === 0) return;
      this.confirmAction = 'clear';
      this._updateInfoBar();
    });
    this.input.keyboard.on('keydown-X', () => {
      if (this.confirmAction || this.testing) return;
      this._export();
    });
    this.input.keyboard.on('keydown-V', () => {
      if (this.confirmAction || this.testing) return;
      this._startTest();
    });
    this.input.keyboard.on('keydown-ESC', () => {
      if (this.confirmAction) {
        this.confirmAction = null;
        this._updateInfoBar();
        return;
      }
      if (this.testing) {
        this._stopTest();
        return;
      }
      this.confirmAction = 'menu';
      this._updateInfoBar();
    });
  }

  // --- Placement ---

  /**
   * Snap to grid using floor (not round) so clicking anywhere in a cell
   * always snaps to that cell's top-left corner — not the adjacent one.
   */
  _snap(v) {
    return Math.floor(v / GRID) * GRID;
  }

  /** Check if a grid cell is on the room edge (reserved for walls/doors). */
  _isEdgeCell(sx, sy) {
    return sx < GRID || sx >= ROOM_W - GRID || sy < GRID || sy >= ROOM_H - GRID;
  }

  _placeAt(x, y) {
    if (y > ROOM_H - 60 || y < 45) return;
    const sx = this._snap(x), sy = this._snap(y);
    if (sx < 0 || sx >= ROOM_W || sy < 0 || sy >= ROOM_H) return;

    // Don't allow placement on edge cells (reserved for walls/doors)
    if (this._isEdgeCell(sx, sy)) return;

    // Check for duplicate — don't place if something is already at this position
    const existing = this.objects.findIndex(o => o.x === sx && o.y === sy);
    if (existing >= 0) return;

    // Boss: only one per room
    if (this.selectedType === 'boss') {
      this.objects = this.objects.filter(o => o.type !== 'boss');
      this._redrawObjects();
    }

    const obj = { type: this.selectedType, x: sx, y: sy };
    if (this.selectedType === 'spawner') { obj.enemy = this.spawnerEnemy; obj.count = this.spawnerCount; }
    if (['wall', 'trap', 'prop'].includes(this.selectedType)) { obj.w = GRID; obj.h = GRID; }
    this.objects.push(obj);
    this._redrawObjects();
  }

  _deleteAt(x, y) {
    const sx = this._snap(x), sy = this._snap(y);
    const idx = this.objects.findIndex(o => {
      if (o.type === 'wall' || o.type === 'trap' || o.type === 'prop')
        return sx >= o.x && sx < o.x + o.w && sy >= o.y && sy < o.y + o.h;
      return o.x === sx && o.y === sy;
    });
    if (idx >= 0) {
      this.objects.splice(idx, 1);
      this._redrawObjects();
    }
  }

  _doClear() {
    this.objects = [];
    this._redrawObjects();
  }

  // --- Rendering ---

  _redrawObjects() {
    if (this.objectGfx) this.objectGfx.destroy();
    const g = this.add.graphics();
    g.setDepth(50);
    for (const obj of this.objects) {
      const item = PALETTE.find(p => p.key === obj.type);
      const color = hexToInt(item?.color || '#ffffff');
      if (obj.type === 'wall' || obj.type === 'trap' || obj.type === 'prop') {
        g.fillStyle(color, obj.type === 'prop' ? 0.5 : 0.8);
        g.fillRect(obj.x, obj.y, obj.w, obj.h);
        g.lineStyle(2, 0x0a0a0c, 1);
        g.strokeRect(obj.x, obj.y, obj.w, obj.h);
      } else {
        g.fillStyle(color, 0.9);
        g.beginPath();
        g.moveTo(obj.x, obj.y - 12); g.lineTo(obj.x + 12, obj.y);
        g.lineTo(obj.x, obj.y + 12); g.lineTo(obj.x - 12, obj.y);
        g.closePath(); g.fillPath();
        g.lineStyle(2, 0x0a0a0c, 1); g.strokePath();
      }
      if (obj.type === 'spawner')
        for (let i = 0; i < obj.count; i++) {
          g.fillStyle(0xffffff, 0.8);
          g.fillCircle(obj.x - 8 + i * 8, obj.y + 18, 2);
        }
    }
    this.objectGfx = g;
  }

  // --- Export ---

  _export() {
    const rt = ROOM_TYPES[this.roomTypeIndex];
    const template = {
      id: `${rt.toLowerCase()}_${Date.now()}`,
      type: rt,
      size: { w: ROOM_W, h: ROOM_H },
      objects: this.objects.map(o => ({ ...o })),
    };
    const json = JSON.stringify(template, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `${template.id}.json`; a.click();
    URL.revokeObjectURL(url);
    const msg = this.add.text(ROOM_W / 2, ROOM_H / 2, 'EXPORTED!', {
      fontFamily: 'Courier New, monospace', fontSize: '48px', color: '#22c55e',
      fontStyle: 'bold', stroke: '#000', strokeThickness: 4,
    }).setOrigin(0.5).setDepth(200);
    this.tweens.add({ targets: msg, alpha: 0, duration: 1500, ease: 'Quad.out', onComplete: () => msg.destroy() });
  }

  // --- Test play ---

  _startTest() {
    this.testing = true;
    // Hide editor UI
    this.gridGfx.setVisible(false);
    if (this.objectGfx) this.objectGfx.setVisible(false);
    if (this.paletteElements) this.paletteElements.forEach(e => e.setVisible(false));
    if (this.infoTexts) this.infoTexts.forEach(t => t.setVisible(false));

    // Draw floor
    this.testFloor = this.add.rectangle(ROOM_W / 2, ROOM_H / 2, ROOM_W, ROOM_H, hexToInt(CONFIG.COLORS.FLOOR));
    this.testFloor.setDepth(0);

    // Set up physics world
    this.physics.world.setBounds(0, 0, ROOM_W, ROOM_H);

    // Build border walls
    this.testWalls = this.physics.add.staticGroup();
    const wt = CONFIG.ROOM.WALL_THICKNESS;
    const wallColor = hexToInt(CONFIG.COLORS.WALL);
    const makeWall = (x, y, w, h) => {
      const r = this.add.rectangle(x, y, w, h, wallColor);
      this.physics.add.existing(r, true);
      this.testWalls.add(r);
    };
    makeWall(ROOM_W / 2, wt / 2, ROOM_W, wt);
    makeWall(ROOM_W / 2, ROOM_H - wt / 2, ROOM_W, wt);
    makeWall(wt / 2, ROOM_H / 2, wt, ROOM_H);
    makeWall(ROOM_W - wt / 2, ROOM_H / 2, wt, ROOM_H);

    // Place custom walls from the template
    this.testCustomWalls = [];
    for (const obj of this.objects) {
      if (obj.type === 'wall') {
        const r = this.add.rectangle(obj.x + obj.w / 2, obj.y + obj.h / 2, obj.w, obj.h, wallColor);
        this.physics.add.existing(r, true);
        this.testWalls.add(r);
        this.testCustomWalls.push(r);
      }
    }

    // Spawn player at center
    this.testPlayer = new Player(this, ROOM_W / 2, ROOM_H / 2);
    this.physics.add.collider(this.testPlayer.sprite, this.testWalls);

    // Spawn enemies from spawners
    this.testEnemies = [];
    for (const obj of this.objects) {
      if (obj.type === 'spawner') {
        for (let i = 0; i < obj.count; i++) {
          let enemy;
          if (obj.enemy === 'shade') enemy = new Shade(this, obj.x + (i * 20), obj.y);
          else enemy = new Crawler(this, obj.x + (i * 20), obj.y);
          this.testEnemies.push(enemy);
          this.physics.add.collider(enemy.sprite, this.testWalls);
        }
      }
    }

    // Test mode text
    this.testText = this.add.text(ROOM_W / 2, 30, 'TEST MODE — [ESC] to exit', {
      fontFamily: 'Courier New, monospace', fontSize: '16px', color: '#facc15', fontStyle: 'bold',
    }).setOrigin(0.5).setDepth(100);
  }

  _stopTest() {
    this.testing = false;
    // Destroy test objects
    if (this.testPlayer) { this.testPlayer.destroy(); this.testPlayer = null; }
    for (const e of this.testEnemies || []) e.destroy();
    this.testEnemies = [];
    if (this.testWalls) { this.testWalls.clear(true, true); this.testWalls = null; }
    if (this.testFloor) { this.testFloor.destroy(); this.testFloor = null; }
    if (this.testText) { this.testText.destroy(); this.testText = null; }
    this.testCustomWalls = [];

    // Restore editor UI
    this.gridGfx.setVisible(true);
    if (this.objectGfx) this.objectGfx.setVisible(true);
    if (this.paletteElements) this.paletteElements.forEach(e => e.setVisible(true));
    if (this.infoTexts) this.infoTexts.forEach(t => t.setVisible(true));
    this._updateInfoBar();
  }

  update() {
    if (this.testing && this.testPlayer) {
      this.testPlayer.update();
      const time = this.time.now;
      for (const enemy of this.testEnemies) {
        enemy.update(this.testPlayer, time);
      }
    }
  }
}
