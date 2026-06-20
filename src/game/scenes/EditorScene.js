/**
 * EditorScene — visual room layout editor with tileset support.
 *
 * Features:
 *   - Grid-based placement (32px grid, 16px tiles scaled 2x)
 *   - Object types: wall, spawner, item, boss, prop, trap
 *   - Tile painting: select a tile from the tileset palette and paint it
 *   - Floor theme selection (Gaol, etc.)
 *   - Room type selection (STARTER, ENEMY, EMPTY, TREASURE, BOSS)
 *   - Left-click drag to place, right-click drag to delete
 *   - Test play mode (V)
 *   - JSON export (X) with tiles + objects + floorTheme
 *   - Confirmation prompts for clear (C) and menu (ESC)
 *
 * Controls:
 *   1-6   : select object type
 *   7     : toggle tile paint mode
 *   Q/E   : cycle spawner enemy / cycle selected tile
 *   [ ]   : spawner count / (in tile mode) prev/next tile
 *   T     : cycle room type
 *   F     : cycle floor theme
 *   C     : clear all (confirm)
 *   X     : export JSON
 *   V     : test play
 *   ESC   : menu (confirm) / exit test / cancel confirm
 */

import Phaser from '../phaserg.js';
import { CONFIG, hexToInt } from '../config.js';
import Crawler from '../Crawler.js';
import Shade from '../Shade.js';
import Shambler from '../Shambler.js';
import Boss from '../Boss.js';
import HealthPotion from '../HealthPotion.js';
import Player from '../Player.js';

const GRID = 32, ROOM_W = 1280, ROOM_H = 720;
const TILE_SIZE = 18;       // source tile size in tileset PNG
const TILE_SCALE = 32 / 18; // 18 * (32/18) = 32 = GRID
const TILESET_COLS = 8;     // tiles per row in the tileset
const TILESET_ROWS = 8;     // tiles per col
const MAX_TILE_ID = TILESET_COLS * TILESET_ROWS - 1; // 63
const MAX_TILESETS_PER_FLOOR = 5; // try loading tileset_{theme}_1 through _5
const DEFAULT_FLOOR_TILE = 16;    // tile 17 (0-indexed) — auto-placed on all non-edge cells

const PALETTE = [
  { key: 'wall',    label: '1: Wall',    color: '#3f3f46', desc: 'Collidable barrier' },
  { key: 'spawner', label: '2: Spawner', color: '#f87171', desc: 'Enemy spawn point' },
  { key: 'item',    label: '3: Item',    color: '#22c55e', desc: 'Health potion' },
  { key: 'boss',    label: '4: Boss',    color: '#dc2626', desc: 'Boss spawn point' },
  { key: 'prop',    label: '5: Prop',    color: '#a8a29e', desc: 'Decorative element' },
  { key: 'trap',    label: '6: Trap',    color: '#fb923c', desc: 'Damage hazard zone' },
];

const ROOM_TYPES = ['STARTER', 'ENEMY', 'EMPTY', 'TREASURE', 'BOSS'];
const FLOOR_THEMES = CONFIG.FLOOR_THEMES;

export default class EditorScene extends Phaser.Scene {
  constructor() { super('EditorScene'); }

  preload() {
    const bp = (typeof window !== 'undefined' && window.location.origin) ? window.location.origin : '';
    // Load player sprites for test mode
    this.load.image('player-torso', `${bp}/sprites/player/default-torso.png`);
    this.load.image('player-head', `${bp}/sprites/player/default-head.png`);
    this.load.image('player-arm', `${bp}/sprites/player/default-arm.png`);
    this.load.image('player-leg', `${bp}/sprites/player/default-leg.png`);
    this.load.image('shambler', `${bp}/sprites/enemies/shambler.png`);
    // Load tilesets for ALL floor themes so switching themes is instant.
    // Naming convention: tileset_{theme}_{n}.png where theme is lowercase.
    for (const theme of FLOOR_THEMES) {
      const t = theme.toLowerCase();
      for (let n = 1; n <= MAX_TILESETS_PER_FLOOR; n++) {
        const key = `tileset_${t}_${n}`;
        this.load.image(key, `${bp}/tilesets/${key}.png`);
      }
    }
  }

  create() {
    this.cameras.main.setBackgroundColor('#0a0a0c');
    this.objects = [];
    this.tiles = {};
    this.selectedType = 'wall';
    this.tileMode = false;
    this.selectedTile = 0;
    this.tileLayer_mode = 'floor'; // 'floor' or 'overlay'
    this.tilePaletteVisible = true; // can be hidden with key 0
    this.roomTypeIndex = 1;
    this.floorThemeIndex = 0;
    this.spawnerEnemy = 'crawler';
    this.spawnerCount = 2;
    this.confirmAction = null;
    this.testing = false;
    this._isDragging = false;
    this._isRightDrag = false;
    this._lastDragCell = null;

    // Build list of available tileset texture keys for the current floor theme.
    // Phaser textures that failed to load won't exist in the texture cache.
    this._availableTilesets = [];
    this._tilesetIndex = 0;
    this._refreshTilesets();

    this._drawGrid();
    this._drawPalette();
    this._drawInfoBar();
    this._drawTilePalette();
    this._setupInput();
  }

  /** Rebuild the list of tileset textures that actually loaded for the current floor theme. */
  _refreshTilesets() {
    const theme = FLOOR_THEMES[this.floorThemeIndex].toLowerCase();
    this._availableTilesets = [];
    for (let n = 1; n <= MAX_TILESETS_PER_FLOOR; n++) {
      const key = `tileset_${theme}_${n}`;
      if (this.textures.exists(key)) {
        this._availableTilesets.push(key);
      }
    }
    // Clamp tileset index
    if (this._tilesetIndex >= this._availableTilesets.length) {
      this._tilesetIndex = 0;
    }
  }

  /** Get the currently selected tileset texture key (or null if none loaded). */
  get currentTileset() {
    return this._availableTilesets[this._tilesetIndex] || null;
  }

  // --- Grid ---

  _drawGrid() {
    const g = this.add.graphics();
    g.lineStyle(1, 0x1a1a20, 1);
    for (let x = 0; x <= ROOM_W; x += GRID) g.lineBetween(x, 0, x, ROOM_H);
    for (let y = 0; y <= ROOM_H; y += GRID) g.lineBetween(0, y, ROOM_W, y);
    g.fillStyle(0x2a1111, 0.3);
    g.fillRect(0, 0, ROOM_W, GRID);
    g.fillRect(0, ROOM_H - GRID, ROOM_W, GRID);
    g.fillRect(0, 0, GRID, ROOM_H);
    g.fillRect(ROOM_W - GRID, 0, GRID, ROOM_H);
    g.lineStyle(3, 0x3f3f46, 1);
    g.strokeRect(0, 0, ROOM_W, ROOM_H);
    this.gridGfx = g;

    // Paint default wall tiles along the edges using the current tileset.
    // Tile IDs are 0-indexed (tile 1 = index 0, tile 2 = index 1, etc.)
    //   corners: TL=0, TR=1, BL=8, BR=9
    //   left=2, top=3, bottom=10, right=11
    this._drawEdgeTiles();
  }

  _drawEdgeTiles() {
    const ts = this.currentTileset;
    if (!ts) return;
    if (this.edgeTileLayer) this.edgeTileLayer.destroy(true);
    this.edgeTileLayer = this.add.container(0, 0);
    this.edgeTileLayer.setDepth(0.5);

    const cols = Math.floor(ROOM_W / GRID); // 40
    const rows = Math.floor(ROOM_H / GRID); // 22

    // Helper to draw a tile from the tileset at a grid position
    const drawTile = (gx, gy, tileId) => {
      const x = gx * GRID, y = gy * GRID;
      const srcCol = tileId % TILESET_COLS;
      const srcRow = Math.floor(tileId / TILESET_COLS);
      const sprite = this.add.image(x + GRID / 2, y + GRID / 2, ts);
      sprite.setCrop(srcCol * TILE_SIZE, srcRow * TILE_SIZE, TILE_SIZE, TILE_SIZE);
      sprite.setOrigin(0, 0);
      sprite.x = x - srcCol * TILE_SIZE * TILE_SCALE;
      sprite.y = y - srcRow * TILE_SIZE * TILE_SCALE;
      sprite.setScale(TILE_SCALE);
      this.edgeTileLayer.add(sprite);
    };

    // Corners
    drawTile(0, 0, 0);           // top-left (tile 1)
    drawTile(cols - 1, 0, 1);    // top-right (tile 2)
    drawTile(0, rows - 1, 8);    // bottom-left (tile 9)
    drawTile(cols - 1, rows - 1, 9); // bottom-right (tile 10)

    // Top + bottom edges (skip corners)
    for (let c = 1; c < cols - 1; c++) {
      drawTile(c, 0, 3);         // top wall (tile 4)
      drawTile(c, rows - 1, 10); // bottom wall (tile 11)
    }

    // Left + right edges (skip corners)
    for (let r = 1; r < rows - 1; r++) {
      drawTile(0, r, 2);         // left wall (tile 3)
      drawTile(cols - 1, r, 11); // right wall (tile 12)
    }
  }

  // --- Object palette (bottom bar) ---

  _drawPalette() {
    const barY = ROOM_H - 50;
    const bg = this.add.rectangle(ROOM_W / 2, barY + 25, ROOM_W, 50, 0x000000, 0.7);
    bg.setDepth(100);
    let x = 20;
    const elems = [];
    for (const item of PALETTE) {
      const isSel = !this.tileMode && item.key === this.selectedType;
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
    // Tile mode button
    const tileSel = this.tileMode;
    const tileSw = this.add.rectangle(x + 12, barY + 25, 20, 20, 0x6366f1);
    tileSw.setStrokeStyle(2, tileSel ? 0xffffff : 0x0a0a0c);
    tileSw.setDepth(101); elems.push(tileSw);
    const tileT = this.add.text(x + 30, barY + 18, '7: Tiles', {
      fontFamily: 'Courier New, monospace', fontSize: '14px',
      color: tileSel ? '#ffffff' : '#71717a', fontStyle: tileSel ? 'bold' : 'normal',
    }).setDepth(101); elems.push(tileT);
    this.paletteElements = elems;
  }

  _redrawPalette() {
    if (this.paletteElements) this.paletteElements.forEach(e => e.destroy());
    this._drawPalette();
  }

  // --- Tile palette (right side panel) ---

  _drawTilePalette() {
    // Destroy old elements
    if (this.tilePaletteElements) {
      this.tilePaletteElements.forEach(e => e.destroy());
    }
    this.tilePaletteElements = [];

    if (!this.tileMode || !this.tilePaletteVisible) return;

    // Panel background on the right side
    const panelW = 160;
    const panelX = ROOM_W - panelW;
    const bg = this.add.rectangle(panelX + panelW / 2, ROOM_H / 2, panelW, ROOM_H, 0x000000, 0.85);
    bg.setDepth(90);
    this.tilePaletteElements.push(bg);

    // Title
    const title = this.add.text(panelX + 10, 60, 'TILESET', {
      fontFamily: 'Courier New, monospace', fontSize: '12px', color: '#a78bfa', fontStyle: 'bold',
    }).setDepth(91);
    this.tilePaletteElements.push(title);

    // Draw all 64 tiles in an 4-column grid
    const tilesPerRow = 4;
    const tileDisplaySize = 28;
    const tileGap = 4;
    const startX = panelX + 15;
    const startY = 85;

    for (let i = 0; i <= MAX_TILE_ID; i++) {
      const col = i % tilesPerRow;
      const row = Math.floor(i / tilesPerRow);
      const tx = startX + col * (tileDisplaySize + tileGap);
      const ty = startY + row * (tileDisplaySize + tileGap);

      // Extract tile from tileset texture
      const srcCol = i % TILESET_COLS;
      const srcRow = Math.floor(i / TILESET_COLS);
      const sprite = this.add.image(tx + tileDisplaySize / 2, ty + tileDisplaySize / 2, this.currentTileset);
      sprite.setOrigin(0, 0);
      sprite.setCrop(srcCol * TILE_SIZE, srcRow * TILE_SIZE, TILE_SIZE, TILE_SIZE);
      // Position the crop correctly: move sprite so the cropped tile is centered
      sprite.x = tx - srcCol * TILE_SIZE * (tileDisplaySize / TILE_SIZE);
      sprite.y = ty - srcRow * TILE_SIZE * (tileDisplaySize / TILE_SIZE);
      sprite.setScale(tileDisplaySize / TILE_SIZE);
      sprite.setDepth(91);

      // Highlight selected tile
      if (i === this.selectedTile) {
        const hl = this.add.rectangle(tx + tileDisplaySize / 2, ty + tileDisplaySize / 2, tileDisplaySize + 4, tileDisplaySize + 4, 0xffffff, 0);
        hl.setStrokeStyle(2, 0xfacc15, 1);
        hl.setDepth(92);
        this.tilePaletteElements.push(hl);
      }

      // Make clickable
      const hit = this.add.zone(tx + tileDisplaySize / 2, ty + tileDisplaySize / 2, tileDisplaySize, tileDisplaySize);
      hit.setInteractive({ useHandCursor: true });
      hit.setDepth(93);
      hit.on('pointerdown', () => {
        this.selectedTile = i;
        this._drawTilePalette();
        this._updateInfoBar();
      });
      this.tilePaletteElements.push(sprite);
      this.tilePaletteElements.push(hit);
    }

    // Tile ID label
    const idLabel = this.add.text(panelX + 10, ROOM_H - 120, `Tile: ${this.selectedTile}`, {
      fontFamily: 'Courier New, monospace', fontSize: '12px', color: '#a1a1aa',
    }).setDepth(91);
    this.tilePaletteElements.push(idLabel);

    // Nav hint
    const navHint = this.add.text(panelX + 10, ROOM_H - 100, '[Q/E] cycle tile', {
      fontFamily: 'Courier New, monospace', fontSize: '10px', color: '#52525b',
    }).setDepth(91);
    this.tilePaletteElements.push(navHint);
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
        ? 'Clear ALL objects + tiles?  [Y] yes  [N] no'
        : 'Return to menu? Unsaved changes will be lost.  [Y] yes  [N] no';
      this.infoTexts = [this.add.text(20, 12, msg, {
        fontFamily: 'Courier New, monospace', fontSize: '14px', color: '#facc15', fontStyle: 'bold',
      }).setDepth(101)];
      return;
    }

    const rt = ROOM_TYPES[this.roomTypeIndex];
    const ft = FLOOR_THEMES[this.floorThemeIndex];
    const lines = [`Floor: ${ft} [F]  |  Room Type: ${rt} [T]`];

    if (this.tileMode) {
      const ts = this.currentTileset || 'none';
      const tsNum = this._tilesetIndex + 1;
      const tsTotal = this._availableTilesets.length;
      const paletteHint = this.tilePaletteVisible ? '[0 hide palette]' : '[0 show palette]';
      lines.push(`Tile: #${this.selectedTile}  |  Layer: ${this.tileLayer_mode}  |  Tileset: ${tsNum}/${tsTotal}  [7 exit, 9 layer, Q/E tile, 8 tileset, ${paletteHint}]`);
    } else if (this.selectedType === 'spawner') {
      lines.push(`Spawner: ${this.spawnerEnemy} x${this.spawnerCount}  [Q/E cycle enemy, [/] count]`);
    } else {
      const item = PALETTE.find(p => p.key === this.selectedType);
      lines.push(`Selected: ${item?.label || '?'} - ${item?.desc || ''}`);
    }
    lines.push('L-click: place  R-click: delete  C: clear  X: export  I: import  V: test  7: tiles  ESC: menu');
    this.infoTexts = lines.map((line, i) =>
      this.add.text(20, 8 + i * 14, line, {
        fontFamily: 'Courier New, monospace', fontSize: '12px', color: '#a1a1aa',
      }).setDepth(101)
    );
  }

  // --- Input ---

  _setupInput() {
    this.input.on('pointerdown', (pointer) => {
      if (this.confirmAction || this.testing) return;
      // Ignore clicks on the tile palette area (right side when in tile mode + visible)
      if (this.tileMode && this.tilePaletteVisible && pointer.worldX > ROOM_W - 170) return;
      if (pointer.rightButtonDown()) {
        this._deleteAt(pointer.worldX, pointer.worldY);
        this._isDragging = true;
        this._isRightDrag = true;
      } else {
        this._placeAt(pointer.worldX, pointer.worldY);
        this._isDragging = true;
        this._isRightDrag = false;
      }
      this._lastDragCell = `${this._snap(pointer.worldX)},${this._snap(pointer.worldY)}`;
    });

    this.input.on('pointermove', (pointer) => {
      if (!this._isDragging || this.confirmAction || this.testing) return;
      if (!pointer.isDown) { this._isDragging = false; return; }
      if (this.tileMode && this.tilePaletteVisible && pointer.worldX > ROOM_W - 170) return;
      const cellKey = `${this._snap(pointer.worldX)},${this._snap(pointer.worldY)}`;
      if (cellKey !== this._lastDragCell) {
        if (this._isRightDrag) this._deleteAt(pointer.worldX, pointer.worldY);
        else this._placeAt(pointer.worldX, pointer.worldY);
        this._lastDragCell = cellKey;
      }
    });

    this.input.on('pointerup', () => {
      this._isDragging = false; this._isRightDrag = false; this._lastDragCell = null;
    });

    this.input.mouse.disableContextMenu();

    // Keyboard
    this.input.keyboard.on('keydown', (event) => {
      if (this.confirmAction) {
        if (event.key === 'y' || event.key === 'Y') {
          if (this.confirmAction === 'clear') this._doClear();
          else if (this.confirmAction === 'menu') this.scene.start('MenuScene');
          this.confirmAction = null; this._updateInfoBar();
        } else if (event.key === 'n' || event.key === 'N') {
          this.confirmAction = null; this._updateInfoBar();
        }
        return;
      }
      const num = parseInt(event.key, 10);
      if (num >= 1 && num <= PALETTE.length) {
        this.tileMode = false;
        this.selectedType = PALETTE[num - 1].key;
        this._redrawPalette(); this._drawTilePalette(); this._updateInfoBar();
      } else if (num === 7) {
        this.tileMode = !this.tileMode;
        this._redrawPalette(); this._drawTilePalette(); this._updateInfoBar();
      } else if (num === 9 && this.tileMode) {
        this.tileLayer_mode = this.tileLayer_mode === 'floor' ? 'overlay' : 'floor';
        this._updateInfoBar();
      } else if (num === 0 && this.tileMode) {
        // Toggle tile palette visibility
        this.tilePaletteVisible = !this.tilePaletteVisible;
        this._drawTilePalette();
        this._updateInfoBar();
      }
    });

    this.input.keyboard.on('keydown-T', () => {
      if (this.confirmAction || this.testing) return;
      this.roomTypeIndex = (this.roomTypeIndex + 1) % ROOM_TYPES.length;
      this._updateInfoBar();
    });
    this.input.keyboard.on('keydown-F', () => {
      if (this.confirmAction || this.testing) return;
      this.floorThemeIndex = (this.floorThemeIndex + 1) % FLOOR_THEMES.length;
      this._tilesetIndex = 0;
      this._refreshTilesets();
      this._drawEdgeTiles();
      this._redrawTiles();
      this._drawTilePalette();
      this._updateInfoBar();
    });
    this.input.keyboard.on('keydown-8', () => {
      if (this.confirmAction || this.testing) return;
      if (this._availableTilesets.length > 1) {
        this._tilesetIndex = (this._tilesetIndex + 1) % this._availableTilesets.length;
        this._drawEdgeTiles();
        this._redrawTiles();
        this._drawTilePalette();
        this._updateInfoBar();
      }
    });
    this.input.keyboard.on('keydown-Q', () => {
      if (this.confirmAction || this.testing) return;
      if (this.tileMode) {
        this.selectedTile = (this.selectedTile - 1 + MAX_TILE_ID + 1) % (MAX_TILE_ID + 1);
        this._drawTilePalette(); this._updateInfoBar();
      } else if (this.selectedType === 'spawner') {
        this.spawnerEnemy = this.spawnerEnemy === 'crawler' ? 'shade' : this.spawnerEnemy === 'shade' ? 'shambler' : 'crawler';
        this._updateInfoBar();
      }
    });
    this.input.keyboard.on('keydown-E', () => {
      if (this.confirmAction || this.testing) return;
      if (this.tileMode) {
        this.selectedTile = (this.selectedTile + 1) % (MAX_TILE_ID + 1);
        this._drawTilePalette(); this._updateInfoBar();
      } else if (this.selectedType === 'spawner') {
        this.spawnerEnemy = this.spawnerEnemy === 'crawler' ? 'shade' : this.spawnerEnemy === 'shade' ? 'shambler' : 'crawler';
        this._updateInfoBar();
      }
    });
    this.input.keyboard.on('keydown-OPEN_BRACKET', () => {
      if (this.confirmAction || this.testing) return;
      if (this.tileMode) { this.selectedTile = Math.max(0, this.selectedTile - 1); this._drawTilePalette(); this._updateInfoBar(); }
      else if (this.selectedType === 'spawner') { this.spawnerCount = Math.max(1, this.spawnerCount - 1); this._updateInfoBar(); }
    });
    this.input.keyboard.on('keydown-CLOSED_BRACKET', () => {
      if (this.confirmAction || this.testing) return;
      if (this.tileMode) { this.selectedTile = Math.min(MAX_TILE_ID, this.selectedTile + 1); this._drawTilePalette(); this._updateInfoBar(); }
      else if (this.selectedType === 'spawner') { this.spawnerCount = Math.min(10, this.spawnerCount + 1); this._updateInfoBar(); }
    });
    this.input.keyboard.on('keydown-C', () => {
      if (this.confirmAction || this.testing) return;
      if (this.objects.length === 0 && Object.keys(this.tiles).length === 0) return;
      this.confirmAction = 'clear'; this._updateInfoBar();
    });
    this.input.keyboard.on('keydown-X', () => { if (!this.confirmAction && !this.testing) this._export(); });
    this.input.keyboard.on('keydown-I', () => { if (!this.confirmAction && !this.testing) this._import(); });
    this.input.keyboard.on('keydown-V', () => { if (!this.confirmAction && !this.testing) this._startTest(); });
    this.input.keyboard.on('keydown-ESC', () => {
      if (this.confirmAction) { this.confirmAction = null; this._updateInfoBar(); return; }
      if (this.testing) { this._stopTest(); return; }
      this.confirmAction = 'menu'; this._updateInfoBar();
    });
  }

  // --- Placement ---

  _snap(v) { return Math.floor(v / GRID) * GRID; }
  _isEdgeCell(sx, sy) { return sx < GRID || sx >= ROOM_W - GRID || sy < GRID || sy >= ROOM_H - GRID; }

  _placeAt(x, y) {
    if (y > ROOM_H - 60 || y < 45) return;
    const sx = this._snap(x), sy = this._snap(y);
    if (sx < 0 || sx >= ROOM_W || sy < 0 || sy >= ROOM_H) return;
    if (this._isEdgeCell(sx, sy)) return;

    if (this.tileMode) {
      // Paint tile — tiles stack (array per cell)
      const cellKey = `${sx},${sy}`;
      if (!this.tiles[cellKey]) this.tiles[cellKey] = [];
      this.tiles[cellKey].push({ t: this.selectedTile, layer: this.tileLayer_mode });
      this._redrawTiles();
      this._redrawObjects(); // walls may need hiding
      return;
    }

    // Object placement — no duplicates
    const existing = this.objects.findIndex(o => o.x === sx && o.y === sy);
    if (existing >= 0) return;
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
    const cellKey = `${sx},${sy}`;

    // Delete top tile if present (pop the last tile in the stack)
    if (this.tiles[cellKey] && this.tiles[cellKey].length > 0) {
      this.tiles[cellKey].pop();
      // If only the default floor tile remains, remove the cell entirely
      if (this.tiles[cellKey].length === 0) {
        delete this.tiles[cellKey];
      }
      this._redrawTiles();
      this._redrawObjects(); // walls may need unhiding
    }

    // Delete object if present
    const idx = this.objects.findIndex(o => {
      if (o.type === 'wall' || o.type === 'trap' || o.type === 'prop')
        return sx >= o.x && sx < o.x + o.w && sy >= o.y && sy < o.y + o.h;
      return o.x === sx && o.y === sy;
    });
    if (idx >= 0) { this.objects.splice(idx, 1); this._redrawObjects(); }
  }

  _doClear() { this.objects = []; this.tiles = {}; this._redrawObjects(); this._redrawTiles(); }

  // --- Rendering ---

  _redrawTiles() {
    if (this.tileLayer) this.tileLayer.destroy(true);
    if (this.overlayTileSprites) this.overlayTileSprites.forEach(s => { if (s && s.active) s.destroy(); });
    this.overlayTileSprites = [];

    this.tileLayer = this.add.container(0, 0);
    this.tileLayer.setDepth(1);

    // Helper to create a tile sprite
    const makeTileSprite = (x, y, tileId) => {
      const srcCol = tileId % TILESET_COLS;
      const srcRow = Math.floor(tileId / TILESET_COLS);
      const sprite = this.add.image(x + GRID / 2, y + GRID / 2, this.currentTileset);
      sprite.setCrop(srcCol * TILE_SIZE, srcRow * TILE_SIZE, TILE_SIZE, TILE_SIZE);
      sprite.setOrigin(0, 0);
      sprite.x = x - srcCol * TILE_SIZE * TILE_SCALE;
      sprite.y = y - srcRow * TILE_SIZE * TILE_SCALE;
      sprite.setScale(TILE_SCALE);
      return sprite;
    };

    // Iterate all non-edge grid cells
    const cols = Math.floor(ROOM_W / GRID);
    const rows = Math.floor(ROOM_H / GRID);
    for (let gy = 1; gy < rows - 1; gy++) {
      for (let gx = 1; gx < cols - 1; gx++) {
        const x = gx * GRID, y = gy * GRID;
        const cellKey = `${x},${y}`;
        const stack = this.tiles[cellKey];

        // Always render the default floor tile first (lowest layer)
        const floorSprite = makeTileSprite(x, y, DEFAULT_FLOOR_TILE);
        this.tileLayer.add(floorSprite);

        // Then render any user-placed tiles on top (bottom to top)
        if (stack && stack.length > 0) {
          for (const tileData of stack) {
            const sprite = makeTileSprite(x, y, tileData.t);
            if (tileData.layer === 'overlay') {
              sprite.setDepth(5);
              sprite._gridY = y;
              this.overlayTileSprites.push(sprite);
            } else {
              this.tileLayer.add(sprite);
            }
          }
        }
      }
    }
  }

  _redrawObjects() {
    if (this.objectGfx) this.objectGfx.destroy();
    const g = this.add.graphics();
    g.setDepth(50);
    for (const obj of this.objects) {
      const item = PALETTE.find(p => p.key === obj.type);
      const color = hexToInt(item?.color || '#ffffff');
      if (obj.type === 'wall') {
        // Hide wall visual if any tile covers this cell
        const stack = this.tiles[`${obj.x},${obj.y}`];
        if (stack && stack.length > 0) continue;
        g.fillStyle(color, 0.8);
        g.fillRect(obj.x, obj.y, obj.w, obj.h);
        g.lineStyle(2, 0x0a0a0c, 1);
        g.strokeRect(obj.x, obj.y, obj.w, obj.h);
      } else if (obj.type === 'trap' || obj.type === 'prop') {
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
    const ft = FLOOR_THEMES[this.floorThemeIndex];
    // Convert tiles map to array (flattened, preserving stack order)
    const tileArray = [];
    for (const [key, stack] of Object.entries(this.tiles)) {
      const [x, y] = key.split(',').map(Number);
      for (const tileData of stack) {
        tileArray.push({ x, y, t: tileData.t, layer: tileData.layer || 'floor' });
      }
    }
    const template = {
      id: `${ft.toLowerCase()}_${rt.toLowerCase()}_${Date.now()}`,
      floorTheme: ft,
      type: rt,
      size: { w: ROOM_W, h: ROOM_H },
      tileset: this.currentTileset,  // e.g. "tileset_gaol_1"
      tiles: tileArray,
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

  // --- Import ---

  _import() {
    // Create a hidden file input, let the user select a JSON file, then load it.
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.style.display = 'none';
    document.body.appendChild(input);

    input.onchange = (e) => {
      const file = e.target.files[0];
      if (!file) { document.body.removeChild(input); return; }

      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          const data = JSON.parse(ev.target.result);

          // Load room type
          if (data.type) {
            const idx = ROOM_TYPES.indexOf(data.type);
            if (idx >= 0) this.roomTypeIndex = idx;
          }

          // Load floor theme
          if (data.floorTheme) {
            const fi = FLOOR_THEMES.indexOf(data.floorTheme);
            if (fi >= 0) {
              this.floorThemeIndex = fi;
              this._tilesetIndex = 0;
              this._refreshTilesets();
              this._drawEdgeTiles();
            }
          }

          // Load objects
          this.objects = (data.objects || []).map(o => ({ ...o }));

          // Load tiles (convert flat array back to stacked cell map)
          this.tiles = {};
          if (data.tiles) {
            for (const t of data.tiles) {
              const cellKey = `${t.x},${t.y}`;
              if (!this.tiles[cellKey]) this.tiles[cellKey] = [];
              this.tiles[cellKey].push({ t: t.t, layer: t.layer || 'floor' });
            }
          }

          // Redraw everything
          this._redrawTiles();
          this._redrawObjects();
          this._redrawPalette();
          this._drawTilePalette();
          this._updateInfoBar();

          // Show success message
          const msg = this.add.text(ROOM_W / 2, ROOM_H / 2, 'IMPORTED!', {
            fontFamily: 'Courier New, monospace', fontSize: '48px', color: '#22c55e',
            fontStyle: 'bold', stroke: '#000', strokeThickness: 4,
          }).setOrigin(0.5).setDepth(200);
          this.tweens.add({ targets: msg, alpha: 0, duration: 1500, ease: 'Quad.out', onComplete: () => msg.destroy() });

        } catch (err) {
          console.error('[Editor] Import failed:', err);
          const msg = this.add.text(ROOM_W / 2, ROOM_H / 2, 'IMPORT FAILED!', {
            fontFamily: 'Courier New, monospace', fontSize: '36px', color: '#ef4444',
            fontStyle: 'bold', stroke: '#000', strokeThickness: 4,
          }).setOrigin(0.5).setDepth(200);
          this.tweens.add({ targets: msg, alpha: 0, duration: 2000, ease: 'Quad.out', onComplete: () => msg.destroy() });
        }
        document.body.removeChild(input);
      };
      reader.readAsText(file);
    };

    input.click();
  }

  // --- Test play ---

  _startTest() {
    this.testing = true;
    this.gridGfx.setVisible(false);
    // Keep edge tiles + painted tiles visible during test mode
    if (this.objectGfx) this.objectGfx.setVisible(false);
    if (this.paletteElements) this.paletteElements.forEach(e => e.setVisible(false));
    if (this.infoTexts) this.infoTexts.forEach(t => t.setVisible(false));
    if (this.tilePaletteElements) this.tilePaletteElements.forEach(e => e.setVisible(false));

    // No testFloor needed — the tile layer already provides the floor visual.
    this.physics.world.setBounds(0, 0, ROOM_W, ROOM_H);

    this.testWalls = this.physics.add.staticGroup();
    const wt = CONFIG.ROOM.WALL_THICKNESS;
    const wallColor = hexToInt(CONFIG.COLORS.WALL);
    const makeWall = (x, y, w, h) => { const r = this.add.rectangle(x, y, w, h, wallColor, 0); this.physics.add.existing(r, true); this.testWalls.add(r); };
    makeWall(ROOM_W / 2, wt / 2, ROOM_W, wt);
    makeWall(ROOM_W / 2, ROOM_H - wt / 2, ROOM_W, wt);
    makeWall(wt / 2, ROOM_H / 2, wt, ROOM_H);
    makeWall(ROOM_W - wt / 2, ROOM_H / 2, wt, ROOM_H);

    for (const obj of this.objects) {
      if (obj.type === 'wall') {
        const r = this.add.rectangle(obj.x + obj.w / 2, obj.y + obj.h / 2, obj.w, obj.h, wallColor, 0);
        this.physics.add.existing(r, true); this.testWalls.add(r);
      }
    }

    this.testPlayer = new Player(this, ROOM_W / 2, ROOM_H / 2);
    this.physics.add.collider(this.testPlayer.sprite, this.testWalls);

    this.testEnemies = [];
    this.testBoss = null;
    this.testPickups = [];
    for (const obj of this.objects) {
      if (obj.type === 'spawner') {
        for (let i = 0; i < obj.count; i++) {
          let enemy;
          if (obj.enemy === 'shade') enemy = new Shade(this, obj.x + (i * 20), obj.y);
          else if (obj.enemy === 'shambler') enemy = new Shambler(this, obj.x + (i * 20), obj.y);
          else enemy = new Crawler(this, obj.x + (i * 20), obj.y);
          enemy.sprite.setDepth(3);
          this.testEnemies.push(enemy);
          this.physics.add.collider(enemy.sprite, this.testWalls);
        }
      } else if (obj.type === 'boss') {
        this.testBoss = new Boss(this, obj.x, obj.y);
        this.testBoss.sprite.setDepth(3);
        this.testEnemies.push(this.testBoss);
        this.physics.add.collider(this.testBoss.sprite, this.testWalls);
      } else if (obj.type === 'item') {
        const potion = new HealthPotion(this, obj.x, obj.y);
        potion.sprite.setDepth(3);
        potion.label.setDepth(4);
        this.testPickups.push(potion);
      }
    }

    this.testText = this.add.text(ROOM_W / 2, 30, 'TEST MODE — [ESC] to exit', {
      fontFamily: 'Courier New, monospace', fontSize: '16px', color: '#facc15', fontStyle: 'bold',
    }).setOrigin(0.5).setDepth(100);
  }

  _stopTest() {
    this.testing = false;
    if (this.testPlayer) { this.testPlayer.destroy(); this.testPlayer = null; }
    for (const e of this.testEnemies || []) e.destroy();
    this.testEnemies = [];
    this.testBoss = null;
    for (const p of this.testPickups || []) p.destroy();
    this.testPickups = [];
    if (this.testWalls) { this.testWalls.clear(true, true); this.testWalls = null; }
    if (this.testText) { this.testText.destroy(); this.testText = null; }

    this.gridGfx.setVisible(true);
    if (this.objectGfx) this.objectGfx.setVisible(true);
    if (this.paletteElements) this.paletteElements.forEach(e => e.setVisible(true));
    if (this.infoTexts) this.infoTexts.forEach(t => t.setVisible(true));
    if (this.tilePaletteElements) this.tilePaletteElements.forEach(e => e.setVisible(true));
    this._updateInfoBar();
  }

  update() {
    if (this.testing && this.testPlayer) {
      this.testPlayer.update();
      const time = this.time.now;
      for (const enemy of this.testEnemies) enemy.update(this.testPlayer, time);
      // Update pickups (auto-collect potions)
      for (const pickup of [...(this.testPickups || [])]) {
        pickup.update(this.testPlayer);
      }
      // Depth-sort overlay tiles
      if (this.overlayTileSprites) {
        const playerFeetY = this.testPlayer.sprite.y + 20;
        for (const sprite of this.overlayTileSprites) {
          if (!sprite || !sprite.active) continue;
          if (sprite._gridY >= playerFeetY) {
            sprite.setDepth(7);
          } else {
            sprite.setDepth(2);
          }
        }
      }
    }
  }
}
