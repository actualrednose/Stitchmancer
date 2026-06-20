import Phaser from './phaserg.js';
import { CONFIG, hexToInt } from './config.js';
import audio from './AudioManager.js';
import { spawnBurst } from './ParticleBurst.js';
export default class HealthPotion {
  constructor(scene, x, y) {
    this.scene = scene; this.collected = false; const size = CONFIG.POTION.SIZE, color = hexToInt(CONFIG.COLORS.POTION);
    this.sprite = scene.add.rectangle(x, y, size, size, color); this.sprite.setRotation(Math.PI / 4); this.sprite.setStrokeStyle(2, 0x0a0a0c);
    scene.physics.add.existing(this.sprite); this.sprite.body.setCircle(size / 1.4, -size / 2.8, -size / 2.8);
    this.label = scene.add.text(x, y, '+', { fontFamily: 'Courier New, monospace', fontSize: '18px', color: '#0a0a0c', fontStyle: 'bold' }).setOrigin(0.5);
    scene.tweens.add({ targets: [this.sprite, this.label], scale: { from: 1, to: 1.15 }, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
  }
  get x() { return this.sprite.x; } get y() { return this.sprite.y; }
  update(player) { if (this.collected || !player || player.dead) return; const dist = Math.hypot(this.sprite.x - player.sprite.x, this.sprite.y - player.sprite.y); if (dist <= CONFIG.POTION.PICKUP_RADIUS) this._collect(player); }
  _collect(player) {
    if (this.collected) return; if (player.hp >= player.maxHp) return;
    this.collected = true; player.hp = Math.min(player.maxHp, player.hp + CONFIG.POTION.HEAL_AMOUNT);
    if (this.scene.events) this.scene.events.emit('player-hp-changed', { hp: player.hp, max: player.maxHp });
    spawnBurst(this.scene, this.sprite.x, this.sprite.y, { color: CONFIG.COLORS.POTION, ...CONFIG.JUICE.PARTICLES.POTION_PICKUP }); audio.play('potionPickup');
    if (this.scene.onPotionCollected) this.scene.onPotionCollected();
    const li = this.scene.pickups.indexOf(this); if (li >= 0) this.scene.pickups.splice(li, 1); this.destroy();
  }
  destroy() { if (this.sprite && this.sprite.active) this.sprite.destroy(); if (this.label && this.label.active) this.label.destroy(); }
}
