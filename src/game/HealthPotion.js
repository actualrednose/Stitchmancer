/**
 * HealthPotion.js — auto-collect pickup that heals the player.
 * Green diamond with "+" label. Auto-collects when player walks within range.
 * Won't collect if player is at full HP (avoids waste).
 */

import { CONFIG, hexToInt } from './config.js';
import audio from './AudioManager.js';
import { spawnBurst } from './ParticleBurst.js';

export default class HealthPotion {
  /** Editor metadata — used by entityRegistry to auto-add to the editor palette. */
  static EDITOR_META = { label: 'Health Potion', color: '#22c55e', itemType: 'potion' };

  constructor(scene, x, y) {
    this.scene = scene;
    this.collected = false;

    const size = CONFIG.POTION.SIZE;
    const color = hexToInt(CONFIG.COLORS.POTION);

    // Diamond shape (rotated square)
    this.sprite = scene.add.rectangle(x, y, size, size, color);
    this.sprite.setRotation(Math.PI / 4);
    this.sprite.setStrokeStyle(2, 0x0a0a0c);
    scene.physics.add.existing(this.sprite);
    this.sprite.body.setCircle(size / 1.4, -size / 2.8, -size / 2.8);

    // "+" label
    this.label = scene.add.text(x, y, '+', {
      fontFamily: 'Courier New, monospace', fontSize: '18px',
      color: '#0a0a0c', fontStyle: 'bold',
    }).setOrigin(0.5);

    // Gentle pulse animation
    scene.tweens.add({
      targets: [this.sprite, this.label],
      scale: { from: 1, to: 1.15 },
      duration: 600, yoyo: true, repeat: -1, ease: 'Sine.inOut',
    });
  }

  get x() { return this.sprite.x; }
  get y() { return this.sprite.y; }

  update(player) {
    if (this.collected || !player || player.dead) return;
    const dist = Math.hypot(this.sprite.x - player.sprite.x, this.sprite.y - player.sprite.y);
    if (dist <= CONFIG.POTION.PICKUP_RADIUS) this._collect(player);
  }

  _collect(player) {
    if (this.collected) return;
    if (player.hp >= player.maxHp) return; // don't waste at full HP

    this.collected = true;
    player.hp = Math.min(player.maxHp, player.hp + CONFIG.POTION.HEAL_AMOUNT);
    if (this.scene.events) {
      this.scene.events.emit('player-hp-changed', { hp: player.hp, max: player.maxHp });
    }

    // Juice: particles + SFX
    spawnBurst(this.scene, this.sprite.x, this.sprite.y, {
      color: CONFIG.COLORS.POTION, ...CONFIG.JUICE.PARTICLES.POTION_PICKUP,
    });
    audio.play('potionPickup');

    // Notify scene to mark treasure room as cleared
    if (this.scene.onPotionCollected) this.scene.onPotionCollected();

    // Remove from scene's live pickups array
    const li = this.scene.pickups.indexOf(this);
    if (li >= 0) this.scene.pickups.splice(li, 1);
    this.destroy();
  }

  destroy() {
    if (this.sprite && this.sprite.active) this.sprite.destroy();
    if (this.label && this.label.active) this.label.destroy();
  }
}
