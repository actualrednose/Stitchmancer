import Phaser from './phaserg.js';
import { CONFIG, hexToInt } from './config.js';
import { SLOT } from './systems/GraftManager.js';
import audio from './AudioManager.js';
import { spawnBurst } from './ParticleBurst.js';
export default class BodyPartPickup {
  constructor(scene, x, y, part) {
    this.scene = scene; this.part = part; this.collected = false;
    const size = CONFIG.GRAFT.PICKUP_SIZE, color = hexToInt(part.color || CONFIG.COLORS.PICKUP);
    this.sprite = scene.add.rectangle(x, y, size, size, color); this.sprite.setRotation(Math.PI / 4); this.sprite.setStrokeStyle(2, 0x0a0a0c);
    scene.physics.add.existing(this.sprite); this.sprite.body.setCircle(size / 1.4, -size / 2.8, -size / 2.8);
    this.label = scene.add.text(x, y - size - 8, part.name, { fontFamily: 'Courier New, monospace', fontSize: '11px', color: CONFIG.COLORS.TEXT, fontStyle: 'bold' }).setOrigin(0.5);
    scene.tweens.add({ targets: this.sprite, scale: { from: 1, to: 1.15 }, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    this.prompt = scene.add.text(x, y + size, '', { fontFamily: 'Courier New, monospace', fontSize: '12px', color: CONFIG.COLORS.ACCENT, fontStyle: 'bold' }).setOrigin(0.5); this.prompt.setVisible(false);
    this._gHandler = () => this._collect('left'); this._fHandler = () => this._collect('right');
    scene.input.keyboard.on('keydown-G', this._gHandler); scene.input.keyboard.on('keydown-F', this._fHandler);
  }
  get x() { return this.sprite.x; } get y() { return this.sprite.y; }
  update(player) { if (this.collected || !player) return; const dist = Math.hypot(this.sprite.x - player.sprite.x, this.sprite.y - player.sprite.y); const inRange = dist <= CONFIG.GRAFT.PICKUP_RADIUS; this.prompt.setVisible(inRange); if (inRange) { const slot = this.part.slot; if (slot === SLOT.ARM_LEFT || slot === SLOT.ARM_RIGHT) this.prompt.setText('[G] left arm   [F] right arm'); else if (slot === SLOT.LEG_LEFT || slot === SLOT.LEG_RIGHT) this.prompt.setText('[G] left leg   [F] right leg'); else this.prompt.setText('[G] equip'); } }
  _collect(which) {
    if (this.collected) return; const player = this.scene.player; if (!player) return; const dist = Math.hypot(this.sprite.x - player.sprite.x, this.sprite.y - player.sprite.y); if (dist > CONFIG.GRAFT.PICKUP_RADIUS) return;
    const room = this.scene.currentRoom; const partSlot = this.part.slot; let targetSlot;
    if (partSlot === SLOT.ARM_LEFT || partSlot === SLOT.ARM_RIGHT) targetSlot = which === 'left' ? SLOT.ARM_LEFT : SLOT.ARM_RIGHT;
    else if (partSlot === SLOT.LEG_LEFT || partSlot === SLOT.LEG_RIGHT) targetSlot = which === 'left' ? SLOT.LEG_LEFT : SLOT.LEG_RIGHT;
    else targetSlot = partSlot;
    const partForSlot = { ...this.part, slot: targetSlot }; const prev = player.equipGraft(partForSlot);
    this.collected = true; if (this.scene.stats) this.scene.stats.graftsCollected++;
    spawnBurst(this.scene, this.sprite.x, this.sprite.y, { color: this.part.color || CONFIG.COLORS.PICKUP, ...CONFIG.JUICE.PARTICLES.GRAFT_PICKUP }); audio.play('graftPickup');
    if (prev) { const dp = new BodyPartPickup(this.scene, player.sprite.x, player.sprite.y, prev); this.scene.pickups.push(dp); if (room && room.droppedPickups) room.droppedPickups.push({ kind: 'part', x: player.sprite.x, y: player.sprite.y, part: prev }); }
    if (room && room.droppedPickups) { const idx = room.droppedPickups.findIndex(s => s.x === this.sprite.x && s.y === this.sprite.y); if (idx >= 0) room.droppedPickups.splice(idx, 1); }
    const li = this.scene.pickups.indexOf(this); if (li >= 0) this.scene.pickups.splice(li, 1); this.destroy();
  }
  destroy() { this.scene.input.keyboard.off('keydown-G', this._gHandler); this.scene.input.keyboard.off('keydown-F', this._fHandler); if (this.sprite && this.sprite.active) this.sprite.destroy(); if (this.label && this.label.active) this.label.destroy(); if (this.prompt && this.prompt.active) this.prompt.destroy(); }
}
