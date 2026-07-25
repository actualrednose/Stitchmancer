import Phaser from 'phaser';
import { CONFIG, hexToInt } from '../config.js';
export default class UIScene extends Phaser.Scene {
  constructor() { super({ key: 'UIScene', active: false }); }
  create() {
    this.add.text(16, 12, 'STITCHMANCER', { fontFamily: 'Courier New, monospace', fontSize: '16px', color: CONFIG.COLORS.ACCENT, fontStyle: 'bold' });
    this.add.text(16, 36, 'Defeat The Maw', { fontFamily: 'Courier New, monospace', fontSize: '13px', color: '#71717a' });
    this.minimapGfx = this.add.graphics(); this.hpGfx = this.add.graphics();
    this.cooldownGfx = this.add.graphics();  // per-frame redraw of cooldown bars
    this.floor = null; this.currentRoom = null; this.playerHp = 0; this.playerMaxHp = 1;
    this.leftGraft = null; this.rightGraft = null; this.headGraft = null; this.leftLegGraft = null; this.rightLegGraft = null;

    // Create the HP text once (reused on every HP change instead of
    // destroying + re-adding, which was causing per-frame allocations).
    this._hpText = this.add.text(CONFIG.GAME_WIDTH / 2, 16 + 18 / 2, '0 / 0', {
      fontFamily: 'Courier New, monospace', fontSize: '13px', color: '#e4e4e7', fontStyle: 'bold',
    }).setOrigin(0.5).setDepth(10);

    const gs = this.scene.get('GameScene');

    // Store handler refs so we can detach them on shutdown. Without this,
    // quit→replay cycles accumulate stale listener sets on GameScene's
    // emitter that reference destroyed UIScene state.
    this._gsHandlers = {
      'room-entered': (p) => { this.floor = p.floor; this.currentRoom = p.room; this._drawMinimap(); },
      'player-hp-changed': (p) => { this.playerHp = p.hp; this.playerMaxHp = p.max; this._drawHpBar(); },
      'grafts-changed': (p) => { this.leftGraft = p.left; this.rightGraft = p.right; this.headGraft = p.head; this.leftLegGraft = p.leftLeg; this.rightLegGraft = p.rightLeg; this._drawGraftsPanel(); this._drawMinimap(); },
    };
    for (const [evt, fn] of Object.entries(this._gsHandlers)) {
      gs.events.on(evt, fn);
    }

    // Detach all GameScene listeners when this UIScene shuts down
    // (scene.stop('UIScene') on quit-to-menu, or scene restart).
    this.events.once('shutdown', () => {
      if (this._gsHandlers) {
        for (const [evt, fn] of Object.entries(this._gsHandlers)) {
          gs.events.off(evt, fn);
        }
        this._gsHandlers = null;
      }
    });
    // Also clean up if the UIScene is destroyed entirely
    this.events.once('destroy', () => {
      if (this._gsHandlers) {
        for (const [evt, fn] of Object.entries(this._gsHandlers)) {
          gs.events.off(evt, fn);
        }
        this._gsHandlers = null;
      }
    });

    if (gs.floor && gs.currentRoom && !this.floor) { this.floor = gs.floor; this.currentRoom = gs.currentRoom; this._drawMinimap(); }
    if (gs.player && !this.playerMaxHp) { this.playerHp = gs.player.hp; this.playerMaxHp = gs.player.maxHp; this._drawHpBar(); }
    if (gs.player?.grafts && !this.leftGraft) { this.leftGraft = gs.player.grafts.getPart('ARM_LEFT'); this.rightGraft = gs.player.grafts.getPart('ARM_RIGHT'); this.headGraft = gs.player.grafts.getPart('HEAD'); this.leftLegGraft = gs.player.grafts.getPart('LEG_LEFT'); this.rightLegGraft = gs.player.grafts.getPart('LEG_RIGHT'); this._drawGraftsPanel(); }
  }

  /** Per-frame: redraw cooldown bars next to each graft entry. */
  update() {
    const gs = this.scene.get('GameScene');
    const player = gs.player;
    if (!player || player.dead) {
      this.cooldownGfx.clear();
      return;
    }
    let cd;
    try { cd = player.getCooldownState(); } catch (e) { this.cooldownGfx.clear(); return; }
    if (!cd) { this.cooldownGfx.clear(); return; }

    const g = this.cooldownGfx;
    g.clear();

    // Layout: graft panel entries are right-aligned at px = GAME_WIDTH - 16,
    // starting at py = 16, line height 18px. The bar sits just to the LEFT
    // of each text entry. Bar dimensions: 60w × 6h, vertically centered on
    // the text line.
    const px = CONFIG.GAME_WIDTH - 16;
    const py = 16;
    const lh = 18;
    const barW = 60, barH = 6;
    // Bar position: leave ~140px on the right for the text entry, plus
    // a 6px gap. So bar's right edge is at px - 140 - 6 = px - 146.
    const barRight = px - 146;
    const barLeft = barRight - barW;

    // Entries must match the order in _drawGraftsPanel()
    const entries = [
      { key: 'head',     label: 'Head'    },
      { key: 'armLeft',  label: 'Q L arm' },
      { key: 'armRight', label: 'E R arm' },
      { key: 'legLeft',  label: 'L L leg' },
      { key: 'legRight', label: 'R R leg' },
    ];

    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      const state = cd[e.key];
      if (!state) continue;  // null = no ability on this slot, skip bar

      const lineY = py + i * lh;
      const barY = lineY + (lh - barH) / 2;

      // Background (slot outline)
      g.fillStyle(0x27272a, 1);
      g.fillRect(barLeft, barY, barW, barH);
      g.lineStyle(1, 0x3f3f46, 1);
      g.strokeRect(barLeft, barY, barW, barH);

      // Fill — represents cooldown progress. Full bar = on cooldown (just
      // used). Empty bar = ready. So fill width = (remaining / total) * barW.
      const ratio = state.total > 0 ? Math.max(0, Math.min(1, state.remaining / state.total)) : 0;
      if (ratio > 0) {
        // Color: brighter when close to ready
        let fc;
        if (ratio > 0.66) fc = 0xef4444;       // red — just used
        else if (ratio > 0.33) fc = 0xeab308;  // yellow — halfway
        else fc = 0x22c55e;                    // green — almost ready
        g.fillStyle(fc, 1);
        g.fillRect(barLeft + 1, barY + 1, Math.max(0, (barW - 2) * ratio), barH - 2);
      } else {
        // Ready — subtle green tint to indicate "good to go"
        g.fillStyle(0x22c55e, 0.25);
        g.fillRect(barLeft + 1, barY + 1, barW - 2, barH - 2);
      }
    }
  }

  _drawHpBar() {
    const g = this.hpGfx;
    g.clear();
    if (this.playerMaxHp <= 0) return;
    const bw = 320, bh = 18, x = (CONFIG.GAME_WIDTH - bw) / 2, y = 16;
    g.fillStyle(0x27272a, 1);
    g.fillRect(x, y, bw, bh);
    g.lineStyle(2, 0x3f3f46, 1);
    g.strokeRect(x, y, bw, bh);
    const r = Math.max(0, this.playerHp / this.playerMaxHp);
    if (r > 0) {
      const fw = Math.floor((bw - 4) * r);
      let fc;
      if (r > 0.5) fc = 0x22c55e;
      else if (r > 0.25) fc = 0xeab308;
      else fc = 0xef4444;
      g.fillStyle(fc, 1);
      g.fillRect(x + 2, y + 2, fw, bh - 4);
    }
    // Reuse the existing text object instead of destroying + re-adding.
    // This was a per-frame allocation on every HP change (hits, traps, heals).
    if (this._hpText) {
      this._hpText.setText(`${this.playerHp} / ${this.playerMaxHp}`);
    }
  }

  _drawGraftsPanel() { if (this._graftTexts) this._graftTexts.forEach(t => t.destroy()); this._graftTexts = []; const px = CONFIG.GAME_WIDTH - 16, py = 16, lh = 18; const entries = [{ label: 'Head', graft: this.headGraft }, { label: 'Q L arm', graft: this.leftGraft }, { label: 'E R arm', graft: this.rightGraft }, { label: 'L L leg', graft: this.leftLegGraft }, { label: 'R R leg', graft: this.rightLegGraft }]; entries.forEach((e, i) => { const y = py + i * lh; const lc = e.graft ? e.graft.color : '#52525b'; const an = e.graft ? e.graft.name : '-'; const t = this.add.text(px, y, `${e.label}:  ${an}`, { fontFamily: 'Courier New, monospace', fontSize: '12px', color: lc, fontStyle: 'bold' }).setOrigin(1, 0).setDepth(10); this._graftTexts.push(t); }); }
  _drawMinimap() {
    if (!this.floor || !this.currentRoom) return; const g = this.minimapGfx; g.clear();
    const { X, Y, CELL, GAP } = CONFIG.MINIMAP;
    // Check if the player has Rat Eyes (reveals treasure rooms)
    const gs = this.scene.get('GameScene');
    const player = gs.player;
    const revealTreasure = player?.grafts && Array.from(Object.values({ HEAD: 'HEAD' })).some(() => {
      const head = player.grafts.getPart('HEAD');
      return head && head.revealTreasure;
    });
    const visibleRooms = new Set(); for (const room of this.floor.rooms.values()) { if (room.visited) { visibleRooms.add(room); for (const n of Object.values(room.neighbors)) if (n) visibleRooms.add(n); } }
    // If the player has Rat Eyes, also reveal all treasure rooms (even unvisited)
    if (revealTreasure) {
      for (const room of this.floor.rooms.values()) {
        if (room.type === 'TREASURE') visibleRooms.add(room);
      }
    }
    let minGx = Infinity, maxGx = -Infinity, minGy = Infinity, maxGy = -Infinity;
    for (const room of visibleRooms) { minGx = Math.min(minGx, room.gx); maxGx = Math.max(maxGx, room.gx); minGy = Math.min(minGy, room.gy); maxGy = Math.max(maxGy, room.gy); }
    if (minGx === Infinity) return; const cols = (maxGx - minGx + 1), rows = (maxGy - minGy + 1), mapW = cols * CELL + (cols - 1) * GAP;
    const ox = X + (180 - mapW) / 2, oy = Y;
    const vc = hexToInt(CONFIG.MINIMAP.COLOR_VISITED), cc = hexToInt(CONFIG.MINIMAP.COLOR_CURRENT), bc = hexToInt(CONFIG.MINIMAP.COLOR_BOSS), hc = hexToInt(CONFIG.MINIMAP.COLOR_HIDDEN);
    const tc = hexToInt('#22c55e');  // treasure room color (green)
    const lc = hexToInt('#3f3f46'); g.lineStyle(2, lc, 1); const drawn = new Set();
    for (const room of visibleRooms) { const rx1 = ox + (room.gx - minGx) * (CELL + GAP) + CELL / 2, ry1 = oy + (room.gy - minGy) * (CELL + GAP) + CELL / 2; for (const n of Object.values(room.neighbors)) { if (!n || !visibleRooms.has(n)) continue; const pk = room.id < n.id ? `${room.id}-${n.id}` : `${n.id}-${room.id}`; if (drawn.has(pk)) continue; drawn.add(pk); const rx2 = ox + (n.gx - minGx) * (CELL + GAP) + CELL / 2, ry2 = oy + (n.gy - minGy) * (CELL + GAP) + CELL / 2; g.lineBetween(rx1, ry1, rx2, ry2); } }
    for (const room of visibleRooms) { const rx = ox + (room.gx - minGx) * (CELL + GAP), ry = oy + (room.gy - minGy) * (CELL + GAP); if (!room.visited) { // Unvisited — show as hidden unless it's a treasure room revealed by Rat Eyes
      if (revealTreasure && room.type === 'TREASURE') { g.fillStyle(tc, 0.7); g.fillRect(rx, ry, CELL, CELL); g.lineStyle(1, 0x000000, 0.4); g.strokeRect(rx, ry, CELL, CELL); } else { g.fillStyle(hc, 1); g.fillRect(rx, ry, CELL, CELL); g.lineStyle(1, 0x000000, 0.4); g.strokeRect(rx, ry, CELL, CELL); } continue; } let color = vc; if (room === this.currentRoom) color = cc; else if (room.isBoss) color = bc; else if (room.type === 'TREASURE') color = tc; g.fillStyle(color, 1); g.fillRect(rx, ry, CELL, CELL); g.lineStyle(1, 0x000000, 0.4); g.strokeRect(rx, ry, CELL, CELL); }
  }
}
