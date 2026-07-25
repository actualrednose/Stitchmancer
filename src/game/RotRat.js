/**
 * RotRat.js — fast, weak chaser enemy.
 *
 * Behavior: moves directly toward the player at 1.5× Shambler speed.
 * Uses the default Enemy chase AI (no custom movement pattern).
 * Low HP (50% of Shambler) and low contact damage (50% of Shambler),
 * but fast enough to close distance quickly and pressure the player.
 *
 * Visual: uses the RotRat sprite (36×18 PNG, scaled 1.5× = 54×27 rendered).
 * The sprite is wider than tall, giving a low-to-the-ground rodent silhouette.
 * Tinted white on hit, blue when slowed.
 */

import Enemy from './Enemy.js';
import { CONFIG } from './config.js';

export default class RotRat extends Enemy {
  /** Editor metadata — used by entityRegistry to auto-add to the editor palette. */
  static EDITOR_META = { label: 'RotRat', color: '#a16207', enemyType: 'rotrat', sprite: 'rotrat' };

  constructor(scene, x, y) {
    super(scene, x, y, {
      size: CONFIG.ROTRAT.SIZE,
      color: CONFIG.COLORS.ROTRAT,
      hitColor: CONFIG.COLORS.ROTRAT_HIT,
      maxHp: CONFIG.ROTRAT.MAX_HP,
      contactDamage: CONFIG.ROTRAT.CONTACT_DAMAGE,
      knockbackResist: 1,
      moveSpeed: CONFIG.ROTRAT.MOVE_SPEED,
    });

    // Replace the default circle with a sprite
    this.sprite.destroy();
    const scale = CONFIG.ROTRAT.SPRITE_SCALE;
    this.sprite = scene.add.sprite(x, y, 'rotrat');
    this.sprite.setScale(scale);
    this.sprite.setDepth(3);
    scene.physics.add.existing(this.sprite);
    // Wide hitbox matching the rat's body (wider than tall)
    const hitW = CONFIG.ROTRAT.SIZE;
    const hitH = CONFIG.ROTRAT.SIZE * 0.7;
    this.sprite.body.setSize(hitW, hitH);
    this.sprite.body.setOffset(
      (this.sprite.width - hitW) / 2,
      (this.sprite.height - hitH) / 2
    );
    this.sprite.body.setCollideWorldBounds(true);

    // Override shadow Y offset: sprite is 36x18 scaled 1.5 = 54x27,
    // origin (0.5, 0.5), so feet are at y + 13.5. Shadow center at y + 11
    // places the top of the ellipse just above the feet. Rescale shadow
    // to match the rat's width (36x10, source texture is 64x64).
    this.shadowOffsetY = 11;
    if (this.shadow) { this.shadow.setScale(36 / 64, 10 / 64); }

    // Face left by default (sprite art faces left)
    this._facingDir = -1;

    this.enemyType = 'rotrat';
  }

  /** Flip sprite horizontally based on movement direction. */
  _updateFacing(dx) {
    const newFacing = dx < 0 ? -1 : 1;
    if (newFacing !== this._facingDir) {
      this._facingDir = newFacing;
      this.sprite.setFlipX(newFacing > 0);
    }
  }

  /**
   * Override updateAI to update facing based on movement direction, then
   * call the parent chase AI. The base Enemy.updateAI moves directly toward
   * the player, which is the desired RotRat behavior.
   */
  updateAI(player, time) {
    if (!player || !player.sprite) return;
    const dx = player.sprite.x - this.sprite.x;
    this._updateFacing(dx);
    // Call parent chase AI (moves directly toward player)
    super.updateAI(player, time);
  }

  /** Override _refreshColor to use tint instead of fillStyle (sprite, not circle). */
  _refreshColor() {
    if (this.isFeared) {
      this.sprite.setTint(CONFIG.FEAR.TINT);
    } else if (this.isSlowed) {
      this.sprite.setTint(0x60a5fa);
    } else {
      this.sprite.clearTint();
    }
  }

  /** Override takeDamage to use tint for hit flash instead of fillStyle. */
  takeDamage(amount, knockbackDir) {
    if (!this.alive) return false;
    this.hp -= amount;

    // Hit flash (white tint)
    this._flashTimer = 90;
    this.sprite.setTint(0xffffff);

    // Knockback
    if (knockbackDir) {
      const k = CONFIG.ROTRAT.KNOCKBACK * this.knockbackResist;
      this.sprite.body.setVelocity(knockbackDir.x * k, knockbackDir.y * k);
    }

    if (this.hp <= 0) {
      this.die();
      return true;
    }
    return false;
  }
}
