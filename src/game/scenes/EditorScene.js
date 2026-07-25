/**
 * EditorScene — visual room layout editor with mouse-driven dropdown UI.
 *
 * Design (Mario Maker-inspired):
 *   - Top bar with category buttons (Monsters, Items, Objects, Tiles, Settings)
 *     plus action buttons (Test, Export, Import, Clear, Menu).
 *   - Clicking a category opens a dropdown panel with selectable icons.
 *   - Click outside a panel to close it.
 *   - Left-click on canvas to place, right-click to delete, drag to paint.
 *   - Settings category has its own dropdown that closes on select (unlike
 *     other dropdowns which stay open until you click outside).
 *
 * Content (monsters, items, objects) is auto-discovered from
 * src/game/data/entityRegistry.js. Adding a new entity to the game
 * automatically makes it available in the editor — no editor changes
 * required.
 *
 * Keyboard shortcuts (minimal):
 *   1-5 : quick-select category
 *   V   : test play
 *   ESC : menu / exit test / close panel
 */

import Phaser from 'phaser';
import { CONFIG, hexToInt } from '../config.js';
import Crawler from '../Crawler.js';
import Shade from '../Shade.js';
import Shambler from '../Shambler.js';
import Boss from '../Boss.js';
import HealthPotion from '../HealthPotion.js';
import Player from '../Player.js';
import { MONSTERS, ITEMS, OBJECTS } from '../data/entityRegistry.js';

const GRID = 32, ROOM_W = 1280, ROOM_H = 720;
const TILE_SIZE = 18;
const TILE_SCALE = 32 / 18;
const TILESET_COLS = 8;
const MAX_TILE_ID = TILESET_COLS * TILESET_COLS - 1; // 63
const MAX_TILESETS_PER_FLOOR = 5;
const DEFAULT_FLOOR_TILE = 16;

const ROOM_TYPES = ['STARTER', 'ENEMY', 'EMPTY', 'TREASURE', 'BOSS'];
const FLOOR_THEMES = CONFIG.FLOOR_THEMES;

// UI layout constants
const TOP_BAR_H = 50;
const BOTTOM_BAR_H = 28;
const CATEGORY_BUTTON_W = 110;
const ACTION_BUTTON_W = 80;
const PANEL_PADDING = 12;
const ICON_SIZE = 56;
const ICON_GAP = 8;

const CATEGORIES = [
  { id: 'monsters', label: 'Monsters' },
  { id: 'items',    label: 'Items' },
  { id: 'objects',  label: 'Objects' },
  { id: 'tiles',    label: 'Tiles' },
  { id: 'settings', label: 'Settings' },
];

export default class EditorScene extends Phaser.Scene {
  constructor() { super('EditorScene'); }

  preload() {
    const bp = (typeof window !== 'undefined' && window.location.origin) ? window.location.origin : '';
    this.load.image('player-torso', `${bp}/sprites/player/default-torso.png`);
    this.load.image('player-head', `${bp}/sprites/player/default-head.png`);
    this.load.image('player-arm', `${bp}/sprites/player/default-arm.png`);
    this.load.image('player-leg', `${bp}/sprites/player/default-leg.png`);
    this.load.image('shambler', `${bp}/sprites/enemies/shambler.png`);
    this.load.image('gaolman', `${bp}/Enemy%20Sprites/Gaolman.png`);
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

    // --- Editor state ---
    this.objects = [];
    this.tiles = {};
    this.selectedType = null;     // 'spawner' | 'item' | 'wall' | 'trap' | 'prop' | 'boss' | 'tile'
    this.selectedEnemy = null;    // for spawners: 'crawler' | 'shade' | etc.
    this.selectedTile = 0;
    this.tileLayer_mode = 'floor';
    this.roomTypeIndex = 1;       // default ENEMY
    this.floorThemeIndex = 0;     // default Gaol
    this.spawnerCount = 2;
    this.openCategory = null;     // which dropdown panel is open
    this.openBottomDropdown = null; // 'floor' | 'room' | null — which bottom bar dropdown is open
    this.confirmAction = null;
    this.testing = false;
    this._isDragging = false;
    this._isRightDrag = false;
    this._lastDragCell = null;

    // Tileset state
    this._availableTilesets = [];
    this._tilesetIndex = 0;
    this._refreshTilesets();

    // --- Build the UI ---
    this._drawGrid();
    this._drawEdgeTiles();
    this._redrawTiles();  // render default floor tiles immediately
    this._drawTopBar();
    this._drawBottomBar();
    this._setupInput();
  }

  /** Rebuild the list of tileset textures that actually loaded for the current floor theme. */
  _refreshTilesets() {
    const theme = FLOOR_THEMES[this.floorThemeIndex].toLowerCase();
    this._availableTilesets = [];
    for (let n = 1; n <= MAX_TILESETS_PER_FLOOR; n++) {
      const key = `tileset_${theme}_${n}`;
      if (this.textures.exists(key)) this._availableTilesets.push(key);
    }
    if (this._tilesetIndex >= this._availableTilesets.length) this._tilesetIndex = 0;
  }

  get currentTileset() {
    return this._availableTilesets[this._tilesetIndex] || null;
  }

  // ===========================================================================
  // GRID + EDGE TILES (unchanged from original)
  // ===========================================================================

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
    this._drawEdgeTiles();
  }

  _drawEdgeTiles() {
    const ts = this.currentTileset;
    if (!ts) return;
    if (this.edgeTileLayer) this.edgeTileLayer.destroy(true);
    this.edgeTileLayer = this.add.container(0, 0);
    this.edgeTileLayer.setDepth(0.5);

    const cols = Math.floor(ROOM_W / GRID);
    const rows = Math.floor(ROOM_H / GRID);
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
    drawTile(0, 0, 0);
    drawTile(cols - 1, 0, 1);
    drawTile(0, rows - 1, 8);
    drawTile(cols - 1, rows - 1, 9);
    for (let c = 1; c < cols - 1; c++) {
      drawTile(c, 0, 3);
      drawTile(c, rows - 1, 10);
    }
    for (let r = 1; r < rows - 1; r++) {
      drawTile(0, r, 2);
      drawTile(cols - 1, r, 11);
    }
  }

  // ===========================================================================
  // TOP BAR — category buttons + action buttons
  // ===========================================================================

  _drawTopBar() {
    if (this.topBarElements) this.topBarElements.forEach(e => e.destroy());
    this.topBarElements = [];

    // Background
    const bg = this.add.rectangle(ROOM_W / 2, TOP_BAR_H / 2, ROOM_W, TOP_BAR_H, 0x000000, 0.85);
    bg.setDepth(100);
    this.topBarElements.push(bg);

    // Category buttons (left side)
    let x = 10;
    this._categoryHitAreas = [];
    for (const cat of CATEGORIES) {
      const isActive = this.openCategory === cat.id;
      const bx = x + CATEGORY_BUTTON_W / 2;
      const by = TOP_BAR_H / 2;
      const rect = this.add.rectangle(bx, by, CATEGORY_BUTTON_W - 4, TOP_BAR_H - 10,
        isActive ? 0xa78bfa : 0x27272a, isActive ? 0.9 : 0.6);
      rect.setStrokeStyle(1, isActive ? 0xa78bfa : 0x52525b);
      rect.setDepth(101);
      this.topBarElements.push(rect);

      const text = this.add.text(bx, by, cat.label, {
        fontFamily: 'Courier New, monospace', fontSize: '13px',
        color: isActive ? '#ffffff' : '#a1a1aa', fontStyle: 'bold',
      }).setOrigin(0.5).setDepth(102);
      this.topBarElements.push(text);

      // Hit area (invisible interactive zone)
      const hit = this.add.zone(bx, by, CATEGORY_BUTTON_W, TOP_BAR_H).setInteractive({ useHandCursor: true });
      hit.setDepth(103);
      hit.on('pointerdown', () => this._toggleCategory(cat.id));
      this.topBarElements.push(hit);
      this._categoryHitAreas.push({ x: bx, y: by, w: CATEGORY_BUTTON_W, h: TOP_BAR_H, cat: cat.id });

      x += CATEGORY_BUTTON_W;
    }

    // Action buttons (right side)
    const actions = [
      { label: 'Test',   fn: () => this._startTest() },
      { label: 'Export', fn: () => this._export() },
      { label: 'Import', fn: () => this._import() },
      { label: 'Clear',  fn: () => this._confirmClear() },
      { label: 'Menu',   fn: () => this._confirmMenu() },
    ];
    x = ROOM_W - actions.length * (ACTION_BUTTON_W + 4) - 10;
    for (const act of actions) {
      const bx = x + ACTION_BUTTON_W / 2;
      const by = TOP_BAR_H / 2;
      const rect = this.add.rectangle(bx, by, ACTION_BUTTON_W, TOP_BAR_H - 10, 0x27272a, 0.7);
      rect.setStrokeStyle(1, 0x52525b);
      rect.setDepth(101);
      this.topBarElements.push(rect);

      const text = this.add.text(bx, by, act.label, {
        fontFamily: 'Courier New, monospace', fontSize: '12px',
        color: '#e4e4e7', fontStyle: 'bold',
      }).setOrigin(0.5).setDepth(102);
      this.topBarElements.push(text);

      const hit = this.add.zone(bx, by, ACTION_BUTTON_W, TOP_BAR_H).setInteractive({ useHandCursor: true });
      hit.setDepth(103);
      hit.on('pointerdown', () => act.fn());
      hit.on('pointerover', () => { rect.setFillStyle(0x3f3f46, 0.9); });
      hit.on('pointerout',  () => { rect.setFillStyle(0x27272a, 0.7); });
      this.topBarElements.push(hit);
      x += ACTION_BUTTON_W + 4;
    }
  }

  _toggleCategory(catId) {
    if (this.confirmAction || this.testing) return;
    this.openCategory = this.openCategory === catId ? null : catId;
    this._drawTopBar();
    this._drawPanel();
  }

  _closeCategory() {
    if (this.openCategory === null) return;
    this.openCategory = null;
    this._drawTopBar();
    this._drawPanel();
  }

  // ===========================================================================
  // DROPDOWN PANELS — one for each category
  // ===========================================================================

  _drawPanel() {
    if (this.panelElements) this.panelElements.forEach(e => e.destroy());
    this.panelElements = [];
    this._panelHitAreas = [];
    if (this.openCategory === null) return;

    switch (this.openCategory) {
      case 'monsters': this._drawMonstersPanel(); break;
      case 'items':    this._drawItemsPanel();    break;
      case 'objects':  this._drawObjectsPanel();  break;
      case 'tiles':    this._drawTilesPanel();    break;
      case 'settings': this._drawSettingsPanel(); break;
    }
  }

  /** Common panel background. Returns {bg, contentX, contentY}. */
  _panelBackground(width, height) {
    const x = 10;
    const y = TOP_BAR_H + 6;
    const bg = this.add.rectangle(x + width / 2, y + height / 2, width, height, 0x000000, 0.92);
    bg.setStrokeStyle(2, 0x52525b);
    bg.setDepth(150);
    this.panelElements.push(bg);
    return { bg, contentX: x + PANEL_PADDING, contentY: y + PANEL_PADDING };
  }

  /** Draw a selectable icon. Returns the hit area for click-outside detection. */
  _drawIcon(x, y, label, color, isSelected, onClick, opts = {}) {
    const w = opts.w || ICON_SIZE;
    const h = opts.h || ICON_SIZE;
    const isSquare = opts.shape === 'square';
    const spriteKey = opts.sprite || null;

    // Icon background
    const rect = this.add.rectangle(x + w / 2, y + h / 2, w, h,
      isSelected ? 0x3f3f46 : 0x27272a, 0.9);
    rect.setStrokeStyle(isSelected ? 2 : 1, isSelected ? 0xfacc15 : 0x52525b);
    rect.setDepth(151);
    this.panelElements.push(rect);

    // Preview: sprite, square, diamond, or circle
    const shapeColor = hexToInt(color);
    const previewY = y + h / 2 - 8;
    if (spriteKey && this.textures.exists(spriteKey)) {
      // Show actual enemy sprite, scaled to fit ~32px
      const sprite = this.add.image(x + w / 2, previewY, spriteKey);
      const scale = Math.min(32 / sprite.width, 36 / sprite.height);
      sprite.setScale(scale);
      sprite.setDepth(152);
      this.panelElements.push(sprite);
    } else if (isSquare) {
      const sq = this.add.rectangle(x + w / 2, previewY, 24, 24, shapeColor, 0.9);
      sq.setStrokeStyle(2, 0x0a0a0c);
      sq.setDepth(152);
      this.panelElements.push(sq);
    } else {
      // Circle for circle-based enemies (Crawler, Shade, Boss)
      const circ = this.add.circle(x + w / 2, previewY, 13, shapeColor, 0.9);
      circ.setStrokeStyle(2, 0x0a0a0c);
      circ.setDepth(152);
      this.panelElements.push(circ);
    }

    // Label
    const text = this.add.text(x + w / 2, y + h - 8, label, {
      fontFamily: 'Courier New, monospace', fontSize: '10px',
      color: '#e4e4e7', fontStyle: 'bold',
    }).setOrigin(0.5, 1).setDepth(152);
    this.panelElements.push(text);

    // Hit area
    const hit = this.add.zone(x + w / 2, y + h / 2, w, h).setInteractive({ useHandCursor: true });
    hit.setDepth(153);
    hit.on('pointerdown', (pointer) => { onClick(); pointer.event.stopPropagation(); });
    hit.on('pointerover', () => { rect.setFillStyle(0x3f3f46, 1); });
    hit.on('pointerout',  () => { rect.setFillStyle(isSelected ? 0x3f3f46 : 0x27272a, 0.9); });
    this.panelElements.push(hit);
    this._panelHitAreas.push({ x, y, w, h });
    return { x, y, w, h };
  }

  _drawMonstersPanel() {
    // Include Gaolman in the editor spawner options
    const allMonsters = [...MONSTERS];
    const cols = 3;
    const panelW = cols * (ICON_SIZE + ICON_GAP) + PANEL_PADDING * 2;
    const rows = Math.ceil(allMonsters.length / cols);
    const panelH = rows * (ICON_SIZE + ICON_GAP) + PANEL_PADDING * 2 + 30;
    const { contentX, contentY } = this._panelBackground(panelW, panelH);

    // Spawner count stepper at top
    const stepperY = contentY;
    this._drawStepper(contentX, stepperY, 'Count', this.spawnerCount, (delta) => {
      this.spawnerCount = Math.max(1, Math.min(10, this.spawnerCount + delta));
      this._drawPanel();
      this._drawBottomBar();
    });

    // Monster icons
    const iconsY = stepperY + 30;
    for (let i = 0; i < allMonsters.length; i++) {
      const m = allMonsters[i];
      const col = i % cols;
      const row = Math.floor(i / cols);
      const ix = contentX + col * (ICON_SIZE + ICON_GAP);
      const iy = iconsY + row * (ICON_SIZE + ICON_GAP);
      const isSelected = this.selectedType === 'spawner' && this.selectedEnemy === m.enemy;
      this._drawIcon(ix, iy, m.label, m.color, isSelected, () => {
        this.selectedType = 'spawner';
        this.selectedEnemy = m.enemy;
        this._drawPanel();
        this._drawBottomBar();
      }, { sprite: m.sprite });
    }
  }

  _drawItemsPanel() {
    const cols = 3;
    const panelW = cols * (ICON_SIZE + ICON_GAP) + PANEL_PADDING * 2;
    const rows = Math.ceil(ITEMS.length / cols);
    const panelH = rows * (ICON_SIZE + ICON_GAP) + PANEL_PADDING * 2;
    const { contentX, contentY } = this._panelBackground(panelW, panelH);

    for (let i = 0; i < ITEMS.length; i++) {
      const it = ITEMS[i];
      const col = i % cols;
      const row = Math.floor(i / cols);
      const ix = contentX + col * (ICON_SIZE + ICON_GAP);
      const iy = contentY + row * (ICON_SIZE + ICON_GAP);
      const isSelected = this.selectedType === 'item';
      this._drawIcon(ix, iy, it.label, it.color, isSelected, () => {
        this.selectedType = 'item';
        this._drawPanel();
        this._drawBottomBar();
      });
    }
  }

  _drawObjectsPanel() {
    const cols = 3;
    const panelW = cols * (ICON_SIZE + ICON_GAP) + PANEL_PADDING * 2;
    const rows = Math.ceil(OBJECTS.length / cols);
    const panelH = rows * (ICON_SIZE + ICON_GAP) + PANEL_PADDING * 2;
    const { contentX, contentY } = this._panelBackground(panelW, panelH);

    for (let i = 0; i < OBJECTS.length; i++) {
      const obj = OBJECTS[i];
      const col = i % cols;
      const row = Math.floor(i / cols);
      const ix = contentX + col * (ICON_SIZE + ICON_GAP);
      const iy = contentY + row * (ICON_SIZE + ICON_GAP);
      const isSelected = this.selectedType === obj.type;
      this._drawIcon(ix, iy, obj.label, obj.color, isSelected, () => {
        this.selectedType = obj.type;
        this._drawPanel();
        this._drawBottomBar();
      }, { shape: 'square' });
    }
  }

  _drawTilesPanel() {
    const panelW = 320;
    const panelH = 480;
    const { contentX, contentY } = this._panelBackground(panelW, panelH);

    // Layer toggle (Floor / Overlay)
    this._drawToggleButton(contentX, contentY, 'Floor',
      this.tileLayer_mode === 'floor', () => {
        this.tileLayer_mode = 'floor';
        this._drawPanel();
        this._drawBottomBar();
      });
    this._drawToggleButton(contentX + 90, contentY, 'Overlay',
      this.tileLayer_mode === 'overlay', () => {
        this.tileLayer_mode = 'overlay';
        this._drawPanel();
        this._drawBottomBar();
      });

    // Tileset stepper
    this._drawStepper(contentX + 180, contentY, 'Set', this._tilesetIndex + 1, (delta) => {
      if (this._availableTilesets.length === 0) return;
      this._tilesetIndex = (this._tilesetIndex + delta + this._availableTilesets.length) % this._availableTilesets.length;
      this._drawEdgeTiles();
      this._redrawTiles();
      this._drawPanel();
      this._drawBottomBar();
    }, this._availableTilesets.length);

    // 8×8 tile grid
    const gridY = contentY + 36;
    const tileSize = 28;
    const tileGap = 4;
    const ts = this.currentTileset;
    for (let i = 0; i <= MAX_TILE_ID; i++) {
      const col = i % TILESET_COLS;
      const row = Math.floor(i / TILESET_COLS);
      const tx = contentX + col * (tileSize + tileGap);
      const ty = gridY + row * (tileSize + tileGap);
      if (!ts) continue;

      const srcCol = i % TILESET_COLS;
      const srcRow = Math.floor(i / TILESET_COLS);
      const sprite = this.add.image(tx + tileSize / 2, ty + tileSize / 2, ts);
      sprite.setOrigin(0, 0);
      sprite.setCrop(srcCol * TILE_SIZE, srcRow * TILE_SIZE, TILE_SIZE, TILE_SIZE);
      sprite.x = tx - srcCol * TILE_SIZE * (tileSize / TILE_SIZE);
      sprite.y = ty - srcRow * TILE_SIZE * (tileSize / TILE_SIZE);
      sprite.setScale(tileSize / TILE_SIZE);
      sprite.setDepth(152);

      // Selection highlight
      if (i === this.selectedTile) {
        const hl = this.add.rectangle(tx + tileSize / 2, ty + tileSize / 2, tileSize + 4, tileSize + 4, 0x000000, 0);
        hl.setStrokeStyle(2, 0xfacc15, 1);
        hl.setDepth(153);
        this.panelElements.push(hl);
      }

      const hit = this.add.zone(tx + tileSize / 2, ty + tileSize / 2, tileSize, tileSize).setInteractive({ useHandCursor: true });
      hit.setDepth(154);
      hit.on('pointerdown', (pointer) => {
        this.selectedTile = i;
        this.selectedType = 'tile';
        this._drawPanel();
        this._drawBottomBar();
        pointer.event.stopPropagation();
      });
      this.panelElements.push(sprite);
      this.panelElements.push(hit);
      this._panelHitAreas.push({ x: tx, y: ty, w: tileSize, h: tileSize });
    }
  }

  _drawSettingsPanel() {
    const panelW = 280;
    const panelH = 90;
    const { contentX, contentY } = this._panelBackground(panelW, panelH);

    // Tileset selector (only if multiple available)
    if (this._availableTilesets.length > 1) {
      const tilesetOptions = this._availableTilesets.map((k, i) => `Tileset ${i + 1}`);
      this._drawDropdown(contentX, contentY, 'Tileset', tilesetOptions[this._tilesetIndex],
        tilesetOptions, (idx) => {
          this._tilesetIndex = idx;
          this._drawEdgeTiles();
          this._redrawTiles();
          this._closeCategory();  // settings closes on select
          this._drawBottomBar();
        });
    } else {
      // Only one tileset — show a label
      const text = this.add.text(contentX, contentY, `Tileset: ${this._availableTilesets[0] || 'none'} (1/1)`, {
        fontFamily: 'Courier New, monospace', fontSize: '11px', color: '#a1a1aa',
      }).setDepth(151);
      this.panelElements.push(text);
    }
  }

  // ===========================================================================
  // UI HELPERS — steppers, toggles, dropdowns
  // ===========================================================================

  _drawStepper(x, y, label, value, onChange, max) {
    const labelText = this.add.text(x, y, `${label}:`, {
      fontFamily: 'Courier New, monospace', fontSize: '11px', color: '#a1a1aa',
    }).setDepth(151);
    this.panelElements.push(labelText);

    const valueText = max
      ? `${value}/${max}`
      : `${value}`;
    const vx = x + 50;
    const vt = this.add.text(vx, y, valueText, {
      fontFamily: 'Courier New, monospace', fontSize: '12px', color: '#facc15', fontStyle: 'bold',
    }).setDepth(151);
    this.panelElements.push(vt);

    // Minus button
    const minusHit = this.add.zone(x + 90, y + 6, 18, 18).setInteractive({ useHandCursor: true });
    minusHit.setDepth(152);
    const minusBg = this.add.rectangle(x + 90, y + 6, 18, 18, 0x27272a, 0.9);
    minusBg.setStrokeStyle(1, 0x52525b);
    minusBg.setDepth(151);
    const minusText = this.add.text(x + 90, y + 6, '−', {
      fontFamily: 'Courier New, monospace', fontSize: '14px', color: '#e4e4e7',
    }).setOrigin(0.5).setDepth(152);
    minusHit.on('pointerdown', (p) => { onChange(-1); p.event.stopPropagation(); });
    this.panelElements.push(minusBg, minusText, minusHit);
    this._panelHitAreas.push({ x: x + 81, y: y - 3, w: 18, h: 18 });

    // Plus button
    const plusHit = this.add.zone(x + 112, y + 6, 18, 18).setInteractive({ useHandCursor: true });
    plusHit.setDepth(152);
    const plusBg = this.add.rectangle(x + 112, y + 6, 18, 18, 0x27272a, 0.9);
    plusBg.setStrokeStyle(1, 0x52525b);
    plusBg.setDepth(151);
    const plusText = this.add.text(x + 112, y + 6, '+', {
      fontFamily: 'Courier New, monospace', fontSize: '14px', color: '#e4e4e7',
    }).setOrigin(0.5).setDepth(152);
    plusHit.on('pointerdown', (p) => { onChange(1); p.event.stopPropagation(); });
    this.panelElements.push(plusBg, plusText, plusHit);
    this._panelHitAreas.push({ x: x + 103, y: y - 3, w: 18, h: 18 });
  }

  _drawToggleButton(x, y, label, isActive, onClick) {
    const w = 80, h = 22;
    const rect = this.add.rectangle(x + w / 2, y + h / 2, w, h,
      isActive ? 0xa78bfa : 0x27272a, 0.9);
    rect.setStrokeStyle(1, isActive ? 0xa78bfa : 0x52525b);
    rect.setDepth(151);
    const text = this.add.text(x + w / 2, y + h / 2, label, {
      fontFamily: 'Courier New, monospace', fontSize: '11px',
      color: isActive ? '#ffffff' : '#a1a1aa', fontStyle: 'bold',
    }).setOrigin(0.5).setDepth(152);
    const hit = this.add.zone(x + w / 2, y + h / 2, w, h).setInteractive({ useHandCursor: true });
    hit.setDepth(153);
    hit.on('pointerdown', (p) => { onClick(); p.event.stopPropagation(); });
    this.panelElements.push(rect, text, hit);
    this._panelHitAreas.push({ x, y, w, h });
  }

  /**
   * Dropdown that closes the settings panel on select (per decision 5).
   * Renders as a label + current value button. Clicking opens a list of
   * options vertically below.
   */
  _drawDropdown(x, y, label, currentValue, options, onSelect) {
    const w = 180, h = 22;

    // Label
    const labelText = this.add.text(x, y, label, {
      fontFamily: 'Courier New, monospace', fontSize: '11px', color: '#a1a1aa',
    }).setDepth(151);
    this.panelElements.push(labelText);

    // Current value button
    const vx = x, vy = y + 16;
    const rect = this.add.rectangle(vx + w / 2, vy + h / 2, w, h, 0x27272a, 0.9);
    rect.setStrokeStyle(1, 0x52525b);
    rect.setDepth(151);
    const valueText = this.add.text(vx + 8, vy + h / 2, currentValue, {
      fontFamily: 'Courier New, monospace', fontSize: '11px', color: '#e4e4e7',
    }).setOrigin(0, 0.5).setDepth(152);
    const arrowText = this.add.text(vx + w - 8, vy + h / 2, '▼', {
      fontFamily: 'Courier New, monospace', fontSize: '10px', color: '#a1a1aa',
    }).setOrigin(1, 0.5).setDepth(152);

    // Dropdown options (rendered invisible initially, shown on click)
    const optionHits = [];
    const optionBgs = [];
    for (let i = 0; i < options.length; i++) {
      const oy = vy + h + 4 + i * (h + 2);
      const obg = this.add.rectangle(vx + w / 2, oy + h / 2, w, h, 0x1a1a20, 0.97);
      obg.setStrokeStyle(1, 0x3f3f46);
      obg.setDepth(154);
      obg.setVisible(false);
      const otext = this.add.text(vx + 8, oy + h / 2, options[i], {
        fontFamily: 'Courier New, monospace', fontSize: '11px', color: '#e4e4e7',
      }).setOrigin(0, 0.5).setDepth(155);
      otext.setVisible(false);
      const ohit = this.add.zone(vx + w / 2, oy + h / 2, w, h).setInteractive({ useHandCursor: true });
      ohit.setDepth(156);
      ohit.setVisible(false);
      ohit.on('pointerdown', (p) => {
        onSelect(i);
        p.event.stopPropagation();
      });
      ohit.on('pointerover', () => { obg.setFillStyle(0x3f3f46, 0.97); });
      ohit.on('pointerout',  () => { obg.setFillStyle(0x1a1a20, 0.97); });
      optionBgs.push(obg, otext);
      optionHits.push(ohit);
      this._panelHitAreas.push({ x: vx, y: oy, w, h });
    }

    let isOpen = false;
    const toggle = (p) => {
      isOpen = !isOpen;
      for (let i = 0; i < optionBgs.length; i++) optionBgs[i].setVisible(isOpen);
      for (const oh of optionHits) oh.setVisible(isOpen);
      // Expand hit areas when open so click-outside detection works
      if (isOpen) {
        // already added to _panelHitAreas above
      }
      if (p) p.event.stopPropagation();
    };

    const mainHit = this.add.zone(vx + w / 2, vy + h / 2, w, h).setInteractive({ useHandCursor: true });
    mainHit.setDepth(153);
    mainHit.on('pointerdown', toggle);
    this.panelElements.push(rect, valueText, arrowText, mainHit, ...optionBgs, ...optionHits);
    this._panelHitAreas.push({ x: vx, y: vy, w, h });
  }

  // ===========================================================================
  // BOTTOM BAR — current selection info
  // ===========================================================================

  _drawBottomBar() {
    if (this.bottomBarElements) this.bottomBarElements.forEach(e => e.destroy());
    this.bottomBarElements = [];
    this._bottomBarHitAreas = [];

    const y = ROOM_H - BOTTOM_BAR_H / 2;
    const bg = this.add.rectangle(ROOM_W / 2, y, ROOM_W, BOTTOM_BAR_H, 0x000000, 0.85);
    bg.setDepth(100);
    this.bottomBarElements.push(bg);

    // --- Left corner: floor theme dropdown ---
    this._drawBottomDropdown(10, y, 'Floor', FLOOR_THEMES[this.floorThemeIndex],
      FLOOR_THEMES, (idx) => {
        this.floorThemeIndex = idx;
        this._tilesetIndex = 0;
        this._refreshTilesets();
        this._drawEdgeTiles();
        this._redrawTiles();
        this.openBottomDropdown = null;
        this._drawBottomBar();
      }, 'floor');

    // --- Right corner: room type dropdown ---
    this._drawBottomDropdown(ROOM_W - 190, y, 'Room', ROOM_TYPES[this.roomTypeIndex],
      ROOM_TYPES, (idx) => {
        this.roomTypeIndex = idx;
        this.openBottomDropdown = null;
        this._drawBottomBar();
      }, 'room');

    // --- Center: current selection info ---
    let info = 'Nothing selected';
    if (this.selectedType === 'spawner' && this.selectedEnemy) {
      const m = MONSTERS.find(x => x.enemy === this.selectedEnemy);
      info = `${m?.label || this.selectedEnemy} × ${this.spawnerCount}`;
    } else if (this.selectedType === 'item') {
      info = `${ITEMS[0]?.label || 'Health Potion'}`;
    } else if (this.selectedType === 'tile') {
      info = `Tile #${this.selectedTile} (${this.tileLayer_mode})`;
    } else if (this.selectedType) {
      const obj = OBJECTS.find(o => o.type === this.selectedType);
      info = obj?.label || this.selectedType;
    }

    const text = this.add.text(ROOM_W / 2, y, info, {
      fontFamily: 'Courier New, monospace', fontSize: '11px', color: '#a1a1aa',
    }).setOrigin(0.5).setDepth(101);
    this.bottomBarElements.push(text);
  }

  /**
   * Draw a dropdown in the bottom bar. Clicking opens a list of options
   * that appears above the bar (since the bar is at the bottom of screen).
   * Only one bottom dropdown can be open at a time.
   */
  _drawBottomDropdown(x, y, label, currentValue, options, onSelect, dropdownId) {
    const w = 180, h = 22;
    const isOpen = this.openBottomDropdown === dropdownId;

    // Label
    const labelText = this.add.text(x, y - 6, label, {
      fontFamily: 'Courier New, monospace', fontSize: '9px', color: '#71717a',
    }).setOrigin(0, 0.5).setDepth(101);
    this.bottomBarElements.push(labelText);

    // Value button
    const bx = x, by = y + 6;
    const rect = this.add.rectangle(bx + w / 2, by, w, h - 4,
      isOpen ? 0x3f3f46 : 0x27272a, 0.9);
    rect.setStrokeStyle(1, isOpen ? 0xa78bfa : 0x52525b);
    rect.setDepth(101);
    this.bottomBarElements.push(rect);

    const valueText = this.add.text(bx + 8, by, currentValue, {
      fontFamily: 'Courier New, monospace', fontSize: '11px', color: '#e4e4e7',
    }).setOrigin(0, 0.5).setDepth(102);
    this.bottomBarElements.push(valueText);

    const arrowText = this.add.text(bx + w - 8, by, isOpen ? '▲' : '▼', {
      fontFamily: 'Courier New, monospace', fontSize: '10px', color: '#a1a1aa',
    }).setOrigin(1, 0.5).setDepth(102);
    this.bottomBarElements.push(arrowText);

    // Main hit area
    const mainHit = this.add.zone(bx + w / 2, by, w, h).setInteractive({ useHandCursor: true });
    mainHit.setDepth(103);
    mainHit.on('pointerdown', (p) => {
      this.openBottomDropdown = isOpen ? null : dropdownId;
      this._drawBottomBar();
      p.event.stopPropagation();
    });
    this.bottomBarElements.push(mainHit);
    this._bottomBarHitAreas.push({ x: bx, y: by - h / 2, w, h });

    // Options (rendered above the bar, since the bar is at the bottom)
    if (isOpen) {
      for (let i = 0; i < options.length; i++) {
        const oy = by - h - 4 - (options.length - i) * (h + 2);
        const obg = this.add.rectangle(bx + w / 2, oy, w, h - 4, 0x1a1a20, 0.97);
        obg.setStrokeStyle(1, 0x3f3f46);
        obg.setDepth(104);
        this.bottomBarElements.push(obg);

        const otext = this.add.text(bx + 8, oy, options[i], {
          fontFamily: 'Courier New, monospace', fontSize: '11px',
          color: options[i] === currentValue ? '#facc15' : '#e4e4e7',
        }).setOrigin(0, 0.5).setDepth(105);
        this.bottomBarElements.push(otext);

        const ohit = this.add.zone(bx + w / 2, oy, w, h).setInteractive({ useHandCursor: true });
        ohit.setDepth(106);
        ohit.on('pointerdown', (p) => {
          onSelect(i);
          p.event.stopPropagation();
        });
        ohit.on('pointerover', () => { obg.setFillStyle(0x3f3f46, 0.97); });
        ohit.on('pointerout',  () => { obg.setFillStyle(0x1a1a20, 0.97); });
        this.bottomBarElements.push(ohit);
        this._bottomBarHitAreas.push({ x: bx, y: oy - h / 2, w, h });
      }
    }
  }

  // ===========================================================================
  // INPUT
  // ===========================================================================

  _setupInput() {
    this.input.mouse.disableContextMenu();

    // Pointer down — place, delete, or interact with UI
    this.input.on('pointerdown', (pointer) => {
      if (this.confirmAction || this.testing) return;

      // Check if click is inside any panel hit area (panel stays open)
      if (this._isInPanelHitArea(pointer.x, pointer.y)) return;

      // Check if click is inside any bottom bar hit area (dropdown stays open)
      if (this._isInBottomBarHitArea(pointer.x, pointer.y)) return;

      // If a bottom dropdown is open and click is outside it, close the dropdown
      if (this.openBottomDropdown !== null) {
        this.openBottomDropdown = null;
        this._drawBottomBar();
        return;
      }

      // If a category panel is open and click is outside it, close the panel
      if (this.openCategory !== null) {
        this._closeCategory();
        return;
      }

      // Ignore clicks on top bar or bottom bar
      if (pointer.y < TOP_BAR_H || pointer.y > ROOM_H - BOTTOM_BAR_H) return;

      if (pointer.rightButtonDown()) {
        this._deleteAt(pointer.worldX, pointer.worldY);
        this._isDragging = true;
        this._isRightDrag = true;
      } else {
        if (this.selectedType) {
          this._placeAt(pointer.worldX, pointer.worldY);
          this._isDragging = true;
          this._isRightDrag = false;
        }
      }
      this._lastDragCell = `${this._snap(pointer.worldX)},${this._snap(pointer.worldY)}`;
    });

    this.input.on('pointermove', (pointer) => {
      if (!this._isDragging || this.confirmAction || this.testing) return;
      if (!pointer.isDown) { this._isDragging = false; return; }
      if (this.openCategory !== null) return;
      const cellKey = `${this._snap(pointer.worldX)},${this._snap(pointer.worldY)}`;
      if (cellKey !== this._lastDragCell) {
        if (this._isRightDrag) this._deleteAt(pointer.worldX, pointer.worldY);
        else if (this.selectedType) this._placeAt(pointer.worldX, pointer.worldY);
        this._lastDragCell = cellKey;
      }
    });

    this.input.on('pointerup', () => {
      this._isDragging = false;
      this._isRightDrag = false;
      this._lastDragCell = null;
    });

    // Scroll wheel — adjust spawner count when a spawner is selected
    this.input.on('wheel', (pointer, over, deltaX, deltaY) => {
      if (this.confirmAction || this.testing) return;
      if (this.openCategory !== null) return;
      if (this.selectedType !== 'spawner') return;
      const delta = deltaY > 0 ? -1 : 1;
      this.spawnerCount = Math.max(1, Math.min(10, this.spawnerCount + delta));
      this._drawBottomBar();
    });

    // Keyboard
    this.input.keyboard.on('keydown', (event) => {
      if (this.confirmAction) {
        if (event.key === 'y' || event.key === 'Y') {
          if (this.confirmAction === 'clear') this._doClear();
          else if (this.confirmAction === 'menu') this.scene.start('MenuScene');
          this.confirmAction = null;
          this._drawConfirmOverlay();
        } else if (event.key === 'n' || event.key === 'N') {
          this.confirmAction = null;
          this._drawConfirmOverlay();
        }
        return;
      }
      // 1-5: quick category select
      const num = parseInt(event.key, 10);
      if (num >= 1 && num <= 5) {
        const cat = CATEGORIES[num - 1];
        this._toggleCategory(cat.id);
        return;
      }
    });

    this.input.keyboard.on('keydown-V', () => {
      if (this.confirmAction || this.testing) return;
      this._startTest();
    });
    this.input.keyboard.on('keydown-ESC', () => {
      if (this.confirmAction) { this.confirmAction = null; this._drawConfirmOverlay(); return; }
      if (this.testing) { this._stopTest(); return; }
      if (this.openBottomDropdown !== null) { this.openBottomDropdown = null; this._drawBottomBar(); return; }
      if (this.openCategory !== null) { this._closeCategory(); return; }
      this._confirmMenu();
    });
  }

  _isInPanelHitArea(x, y) {
    if (!this._panelHitAreas) return false;
    for (const a of this._panelHitAreas) {
      if (x >= a.x && x <= a.x + a.w && y >= a.y && y <= a.y + a.h) return true;
    }
    return false;
  }

  _isInBottomBarHitArea(x, y) {
    if (!this._bottomBarHitAreas) return false;
    for (const a of this._bottomBarHitAreas) {
      if (x >= a.x && x <= a.x + a.w && y >= a.y && y <= a.y + a.h) return true;
    }
    return false;
  }

  // ===========================================================================
  // CONFIRMATION OVERLAYS
  // ===========================================================================

  _confirmClear() {
    if (this.objects.length === 0 && Object.keys(this.tiles).length === 0) return;
    this.confirmAction = 'clear';
    this._drawConfirmOverlay();
  }

  _confirmMenu() {
    this.confirmAction = 'menu';
    this._drawConfirmOverlay();
  }

  _drawConfirmOverlay() {
    if (this.confirmElements) this.confirmElements.forEach(e => e.destroy());
    this.confirmElements = [];
    if (!this.confirmAction) return;

    const overlay = this.add.rectangle(ROOM_W / 2, ROOM_H / 2, ROOM_W, ROOM_H, 0x000000, 0.7);
    overlay.setDepth(200);
    const msg = this.confirmAction === 'clear'
      ? 'Clear ALL objects + tiles?'
      : 'Return to menu? Unsaved changes will be lost.';
    const text = this.add.text(ROOM_W / 2, ROOM_H / 2 - 20, msg, {
      fontFamily: 'Courier New, monospace', fontSize: '20px', color: '#facc15', fontStyle: 'bold',
      stroke: '#000', strokeThickness: 4,
    }).setOrigin(0.5).setDepth(201);
    const hint = this.add.text(ROOM_W / 2, ROOM_H / 2 + 20, '[Y] yes   [N] no', {
      fontFamily: 'Courier New, monospace', fontSize: '16px', color: '#e4e4e7',
    }).setOrigin(0.5).setDepth(201);
    this.confirmElements.push(overlay, text, hint);
  }

  // ===========================================================================
  // PLACEMENT (unchanged logic)
  // ===========================================================================

  _snap(v) { return Math.floor(v / GRID) * GRID; }
  _isEdgeCell(sx, sy) { return sx < GRID || sx >= ROOM_W - GRID || sy < GRID || sy >= ROOM_H - GRID; }

  _placeAt(x, y) {
    if (y > ROOM_H - BOTTOM_BAR_H - 10 || y < TOP_BAR_H + 10) return;
    const sx = this._snap(x), sy = this._snap(y);
    if (sx < 0 || sx >= ROOM_W || sy < 0 || sy >= ROOM_H) return;
    if (this._isEdgeCell(sx, sy)) return;

    if (this.selectedType === 'tile') {
      const cellKey = `${sx},${sy}`;
      if (!this.tiles[cellKey]) this.tiles[cellKey] = [];
      this.tiles[cellKey].push({ t: this.selectedTile, layer: this.tileLayer_mode });
      this._redrawTiles();
      this._redrawObjects();
      return;
    }

    const existing = this.objects.findIndex(o => o.x === sx && o.y === sy);
    if (existing >= 0) return;
    if (this.selectedType === 'boss') {
      this.objects = this.objects.filter(o => o.type !== 'boss');
      this._redrawObjects();
    }
    const obj = { type: this.selectedType, x: sx, y: sy };
    if (this.selectedType === 'spawner') { obj.enemy = this.selectedEnemy; obj.count = this.spawnerCount; }
    if (['wall', 'trap', 'prop'].includes(this.selectedType)) { obj.w = GRID; obj.h = GRID; }
    this.objects.push(obj);
    this._redrawObjects();
  }

  _deleteAt(x, y) {
    const sx = this._snap(x), sy = this._snap(y);
    const cellKey = `${sx},${sy}`;
    if (this.tiles[cellKey] && this.tiles[cellKey].length > 0) {
      this.tiles[cellKey].pop();
      if (this.tiles[cellKey].length === 0) delete this.tiles[cellKey];
      this._redrawTiles();
      this._redrawObjects();
    }
    const idx = this.objects.findIndex(o => {
      if (o.type === 'wall' || o.type === 'trap' || o.type === 'prop')
        return sx >= o.x && sx < o.x + o.w && sy >= o.y && sy < o.y + o.h;
      return o.x === sx && o.y === sy;
    });
    if (idx >= 0) { this.objects.splice(idx, 1); this._redrawObjects(); }
  }

  _doClear() { this.objects = []; this.tiles = {}; this._redrawObjects(); this._redrawTiles(); }

  // ===========================================================================
  // RENDERING (unchanged)
  // ===========================================================================

  _redrawTiles() {
    if (this.tileLayer) this.tileLayer.destroy(true);
    if (this.overlayTileSprites) this.overlayTileSprites.forEach(s => { if (s && s.active) s.destroy(); });
    this.overlayTileSprites = [];
    this.tileLayer = this.add.container(0, 0);
    this.tileLayer.setDepth(1);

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

    const cols = Math.floor(ROOM_W / GRID);
    const rows = Math.floor(ROOM_H / GRID);
    for (let gy = 1; gy < rows - 1; gy++) {
      for (let gx = 1; gx < cols - 1; gx++) {
        const x = gx * GRID, y = gy * GRID;
        const cellKey = `${x},${y}`;
        const stack = this.tiles[cellKey];
        const floorSprite = makeTileSprite(x, y, DEFAULT_FLOOR_TILE);
        this.tileLayer.add(floorSprite);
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
      const color = hexToInt(this._getObjectColor(obj.type));
      if (obj.type === 'wall') {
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
      } else if (obj.type === 'spawner') {
        const m = MONSTERS.find(x => x.enemy === obj.enemy);
        const c = hexToInt(m?.color || '#f87171');
        g.fillStyle(c, 0.9);
        g.beginPath();
        g.moveTo(obj.x, obj.y - 12); g.lineTo(obj.x + 12, obj.y);
        g.lineTo(obj.x, obj.y + 12); g.lineTo(obj.x - 12, obj.y);
        g.closePath(); g.fillPath();
        g.lineStyle(2, 0x0a0a0c, 1); g.strokePath();
        for (let i = 0; i < obj.count; i++) {
          g.fillStyle(0xffffff, 0.8);
          g.fillCircle(obj.x - 8 + i * 8, obj.y + 18, 2);
        }
      } else {
        const c = hexToInt(this._getObjectColor(obj.type));
        g.fillStyle(c, 0.9);
        g.beginPath();
        g.moveTo(obj.x, obj.y - 12); g.lineTo(obj.x + 12, obj.y);
        g.lineTo(obj.x, obj.y + 12); g.lineTo(obj.x - 12, obj.y);
        g.closePath(); g.fillPath();
        g.lineStyle(2, 0x0a0a0c, 1); g.strokePath();
      }
    }
    this.objectGfx = g;
  }

  _getObjectColor(type) {
    if (type === 'spawner') return '#f87171';
    if (type === 'item') return '#22c55e';
    if (type === 'boss') return '#dc2626';
    const obj = OBJECTS.find(o => o.type === type);
    return obj?.color || '#ffffff';
  }

  // ===========================================================================
  // EXPORT / IMPORT (unchanged)
  // ===========================================================================

  _export() {
    const rt = ROOM_TYPES[this.roomTypeIndex];
    const ft = FLOOR_THEMES[this.floorThemeIndex];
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
      tileset: this.currentTileset,
      tiles: tileArray,
      objects: this.objects.map(o => ({ ...o })),
    };
    const json = JSON.stringify(template, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `${template.id}.json`; a.click();
    URL.revokeObjectURL(url);
    this._showToast('EXPORTED!', '#22c55e');
  }

  _import() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.style.display = 'none';
    document.body.appendChild(input);

    // Clean up the <input> from the DOM. Called on success, error, AND cancel.
    // Without this, cancelling the file picker leaks a DOM node (onchange
    // never fires on cancel in most browsers).
    let cleanedUp = false;
    const cleanup = () => {
      if (cleanedUp) return;
      cleanedUp = true;
      window.removeEventListener('focus', onFocus);
      if (input.parentNode) input.parentNode.removeChild(input);
    };
    // oncancel fires in modern browsers when the user dismisses the picker
    input.oncancel = cleanup;
    // window.focus fires when the picker dialog closes without selection
    // (fallback for browsers that don't fire oncancel)
    const onFocus = () => setTimeout(() => {
      // Give onchange a chance to fire first; if it didn't, clean up
      if (!cleanedUp && !input.value) cleanup();
    }, 200);
    window.addEventListener('focus', onFocus);

    input.onchange = (e) => {
      const file = e.target.files[0];
      if (!file) { cleanup(); return; }
      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          const data = JSON.parse(ev.target.result);
          if (data.type) {
            const idx = ROOM_TYPES.indexOf(data.type);
            if (idx >= 0) this.roomTypeIndex = idx;
          }
          if (data.floorTheme) {
            const fi = FLOOR_THEMES.indexOf(data.floorTheme);
            if (fi >= 0) {
              this.floorThemeIndex = fi;
              this._tilesetIndex = 0;
              this._refreshTilesets();
              this._drawEdgeTiles();
            }
          }
          this.objects = (data.objects || []).map(o => ({ ...o }));
          this.tiles = {};
          if (data.tiles) {
            for (const t of data.tiles) {
              const cellKey = `${t.x},${t.y}`;
              if (!this.tiles[cellKey]) this.tiles[cellKey] = [];
              this.tiles[cellKey].push({ t: t.t, layer: t.layer || 'floor' });
            }
          }
          this._redrawTiles();
          this._redrawObjects();
          this._drawBottomBar();
          this._showToast('IMPORTED!', '#22c55e');
        } catch (err) {
          console.error('[Editor] Import failed:', err);
          this._showToast('IMPORT FAILED!', '#ef4444');
        }
        cleanup();
      };
      reader.readAsText(file);
    };
    input.click();
  }

  _showToast(text, color) {
    const msg = this.add.text(ROOM_W / 2, ROOM_H / 2, text, {
      fontFamily: 'Courier New, monospace', fontSize: '48px', color,
      fontStyle: 'bold', stroke: '#000', strokeThickness: 4,
    }).setOrigin(0.5).setDepth(300);
    this.tweens.add({ targets: msg, alpha: 0, duration: 1500, ease: 'Quad.out', onComplete: () => msg.destroy() });
  }

  // ===========================================================================
  // TEST MODE (unchanged logic, adapted to new UI)
  // ===========================================================================

  _startTest() {
    this.testing = true;
    this._closeCategory();
    this.openBottomDropdown = null;
    this.gridGfx.setVisible(false);
    if (this.objectGfx) this.objectGfx.setVisible(false);
    if (this.topBarElements) this.topBarElements.forEach(e => e.setVisible(false));
    if (this.bottomBarElements) this.bottomBarElements.forEach(e => e.setVisible(false));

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
    this.testPickups = [];
    for (const obj of this.objects) {
      if (obj.type === 'spawner') {
        // Use the registry to find the right enemy class
        const m = MONSTERS.find(x => x.enemy === obj.enemy);
        const EnemyClass = m?.Class || Crawler;
        for (let i = 0; i < obj.count; i++) {
          const enemy = new EnemyClass(this, obj.x + (i * 20), obj.y);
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
    this._drawTopBar();
    this._drawBottomBar();
  }

  update() {
    if (this.testing && this.testPlayer) {
      this.testPlayer.update();
      const time = this.time.now;
      for (const enemy of this.testEnemies) enemy.update(this.testPlayer, time);
      for (const pickup of [...(this.testPickups || [])]) pickup.update(this.testPlayer);
      if (this.overlayTileSprites) {
        const playerFeetY = this.testPlayer.sprite.y + 20;
        for (const sprite of this.overlayTileSprites) {
          if (!sprite || !sprite.active) continue;
          if (sprite._gridY >= playerFeetY) sprite.setDepth(7);
          else sprite.setDepth(2);
        }
      }
    }
  }
}
