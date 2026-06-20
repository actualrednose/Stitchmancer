import Phaser from '../phaserg.js';
import { CONFIG, hexToInt } from '../config.js';
const GRID = 32, ROOM_W = 1280, ROOM_H = 720;
const PALETTE = [
  { key: 'wall', label: '1: Wall', color: '#3f3f46', desc: 'Collidable barrier' },
  { key: 'spawner', label: '2: Spawner', color: '#f87171', desc: 'Enemy spawn point' },
  { key: 'item', label: '3: Item', color: '#22c55e', desc: 'Health potion' },
  { key: 'boss', label: '4: Boss', color: '#dc2626', desc: 'Boss spawn point' },
  { key: 'prop', label: '5: Prop', color: '#a8a29e', desc: 'Decorative element' },
  { key: 'trap', label: '6: Trap', color: '#fb923c', desc: 'Damage hazard zone' },
];
const ROOM_TYPES = ['ENEMY', 'EMPTY', 'TREASURE', 'BOSS'];
export default class EditorScene extends Phaser.Scene {
  constructor() { super('EditorScene'); }
  create() {
    this.cameras.main.setBackgroundColor('#0a0a0c'); this.objects = []; this.selectedType = 'wall'; this.roomTypeIndex = 0; this.spawnerEnemy = 'crawler'; this.spawnerCount = 2;
    this._drawGrid(); this._drawPalette(); this._drawInfoBar(); this._setupInput();
  }
  _drawGrid() { const g = this.add.graphics(); g.lineStyle(1, 0x1a1a20, 1); for (let x = 0; x <= ROOM_W; x += GRID) g.lineBetween(x, 0, x, ROOM_H); for (let y = 0; y <= ROOM_H; y += GRID) g.lineBetween(0, y, ROOM_W, y); g.lineStyle(3, 0x3f3f46, 1); g.strokeRect(0, 0, ROOM_W, ROOM_H); this.gridGfx = g; }
  _drawPalette() { const barY = ROOM_H - 50; const bg = this.add.rectangle(ROOM_W / 2, barY + 25, ROOM_W, 50, 0x000000, 0.7); bg.setDepth(100); let x = 20; const elems = []; for (const item of PALETTE) { const isSel = item.key === this.selectedType; const c = hexToInt(item.color); const sw = this.add.rectangle(x + 12, barY + 25, 20, 20, c); sw.setStrokeStyle(2, isSel ? 0xffffff : 0x0a0a0c); sw.setDepth(101); elems.push(sw); const t = this.add.text(x + 30, barY + 18, item.label, { fontFamily: 'Courier New, monospace', fontSize: '14px', color: isSel ? '#ffffff' : '#71717a', fontStyle: isSel ? 'bold' : 'normal' }).setDepth(101); elems.push(t); x += 130; } this.paletteElements = elems; }
  _redrawPalette() { if (this.paletteElements) this.paletteElements.forEach(e => e.destroy()); this._drawPalette(); }
  _drawInfoBar() { const bg = this.add.rectangle(ROOM_W / 2, 20, ROOM_W, 40, 0x000000, 0.7); bg.setDepth(100); this._updateInfoBar(); }
  _updateInfoBar() { if (this.infoTexts) this.infoTexts.forEach(t => t.destroy()); this.infoTexts = []; const rt = ROOM_TYPES[this.roomTypeIndex]; const lines = [`Room Type: ${rt}  [T to cycle]`]; if (this.selectedType === 'spawner') lines.push(`Spawner: ${this.spawnerEnemy} x${this.spawnerCount}  [Q/E cycle enemy, [/] count]`); else { const item = PALETTE.find(p => p.key === this.selectedType); lines.push(`Selected: ${item?.label || '?'} - ${item?.desc || ''}`); } lines.push('Left-click: place  |  Right-click: delete  |  C: clear  |  X: export  |  ESC: menu'); this.infoTexts = lines.map((line, i) => this.add.text(20, 8 + i * 14, line, { fontFamily: 'Courier New, monospace', fontSize: '12px', color: '#a1a1aa' }).setDepth(101)); }
  _setupInput() {
    this.input.on('pointerdown', (pointer) => { if (pointer.rightButtonDown()) this._deleteAt(pointer.worldX, pointer.worldY); else this._placeAt(pointer.worldX, pointer.worldY); });
    this.input.mouse.disableContextMenu();
    this.input.keyboard.on('keydown', (event) => { const num = parseInt(event.key, 10); if (num >= 1 && num <= PALETTE.length) { this.selectedType = PALETTE[num - 1].key; this._redrawPalette(); this._updateInfoBar(); } });
    this.input.keyboard.on('keydown-T', () => { this.roomTypeIndex = (this.roomTypeIndex + 1) % ROOM_TYPES.length; this._updateInfoBar(); });
    this.input.keyboard.on('keydown-Q', () => { if (this.selectedType === 'spawner') { this.spawnerEnemy = this.spawnerEnemy === 'crawler' ? 'shade' : 'crawler'; this._updateInfoBar(); } });
    this.input.keyboard.on('keydown-E', () => { if (this.selectedType === 'spawner') { this.spawnerEnemy = this.spawnerEnemy === 'crawler' ? 'shade' : 'crawler'; this._updateInfoBar(); } });
    this.input.keyboard.on('keydown-OPEN_BRACKET', () => { if (this.selectedType === 'spawner') { this.spawnerCount = Math.max(1, this.spawnerCount - 1); this._updateInfoBar(); } });
    this.input.keyboard.on('keydown-CLOSED_BRACKET', () => { if (this.selectedType === 'spawner') { this.spawnerCount = Math.min(10, this.spawnerCount + 1); this._updateInfoBar(); } });
    this.input.keyboard.on('keydown-C', () => this._clearAll());
    this.input.keyboard.on('keydown-X', () => this._export());
    this.input.keyboard.on('keydown-ESC', () => this.scene.start('MenuScene'));
  }
  _snap(v) { return Math.round(v / GRID) * GRID; }
  _placeAt(x, y) { if (y > ROOM_H - 60 || y < 45) return; const sx = this._snap(x), sy = this._snap(y); if (sx < 0 || sx > ROOM_W || sy < 0 || sy > ROOM_H) return; if (this.selectedType === 'boss') { this.objects = this.objects.filter(o => o.type !== 'boss'); this._redrawObjects(); } const obj = { type: this.selectedType, x: sx, y: sy }; if (this.selectedType === 'spawner') { obj.enemy = this.spawnerEnemy; obj.count = this.spawnerCount; } if (['wall', 'trap', 'prop'].includes(this.selectedType)) { obj.w = GRID; obj.h = GRID; } this.objects.push(obj); this._redrawObjects(); }
  _deleteAt(x, y) { const sx = this._snap(x), sy = this._snap(y); const idx = this.objects.findIndex(o => { if (o.type === 'wall' || o.type === 'trap' || o.type === 'prop') return sx >= o.x && sx < o.x + o.w && sy >= o.y && sy < o.y + o.h; return o.x === sx && o.y === sy; }); if (idx >= 0) { this.objects.splice(idx, 1); this._redrawObjects(); } }
  _clearAll() { this.objects = []; this._redrawObjects(); }
  _redrawObjects() { if (this.objectGfx) this.objectGfx.destroy(); const g = this.add.graphics(); g.setDepth(50); for (const obj of this.objects) { const item = PALETTE.find(p => p.key === obj.type); const color = hexToInt(item?.color || '#ffffff'); if (obj.type === 'wall' || obj.type === 'trap' || obj.type === 'prop') { g.fillStyle(color, obj.type === 'prop' ? 0.5 : 0.8); g.fillRect(obj.x, obj.y, obj.w, obj.h); g.lineStyle(2, 0x0a0a0c, 1); g.strokeRect(obj.x, obj.y, obj.w, obj.h); } else { g.fillStyle(color, 0.9); g.beginPath(); g.moveTo(obj.x, obj.y - 12); g.lineTo(obj.x + 12, obj.y); g.lineTo(obj.x, obj.y + 12); g.lineTo(obj.x - 12, obj.y); g.closePath(); g.fillPath(); g.lineStyle(2, 0x0a0a0c, 1); g.strokePath(); } if (obj.type === 'spawner') for (let i = 0; i < obj.count; i++) { g.fillStyle(0xffffff, 0.8); g.fillCircle(obj.x - 8 + i * 8, obj.y + 18, 2); } } this.objectGfx = g; }
  _export() { const rt = ROOM_TYPES[this.roomTypeIndex]; const template = { id: `${rt.toLowerCase()}_${Date.now()}`, type: rt, size: { w: ROOM_W, h: ROOM_H }, objects: this.objects.map(o => ({ ...o })) }; const json = JSON.stringify(template, null, 2); const blob = new Blob([json], { type: 'application/json' }); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = `${template.id}.json`; a.click(); URL.revokeObjectURL(url); const msg = this.add.text(ROOM_W / 2, ROOM_H / 2, 'EXPORTED!', { fontFamily: 'Courier New, monospace', fontSize: '48px', color: '#22c55e', fontStyle: 'bold', stroke: '#000', strokeThickness: 4 }).setOrigin(0.5).setDepth(200); this.tweens.add({ targets: msg, alpha: 0, duration: 1500, ease: 'Quad.out', onComplete: () => msg.destroy() }); }
}
