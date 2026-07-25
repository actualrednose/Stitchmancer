/**
 * Gaolman.js — common Gaol enemy.
 *
 * A skeleton guard that tries to keep a solid distance from the player and
 * throws bones at them. Behavior:
 *   1. KITING: maintains PREFERRED_DISTANCE from the player. If too close,
 *      backs away; if too far, approaches. Always adds a perpendicular
 *      strafe component to dodge incoming attacks.
 *   2. THROWING: on THROW_COOLDOWN ms, snaps a bone toward the player's
 *      current position. The bone sprite rotates as it flies (handled by
 *      Projectile via the `bone` projectile config's rotationSpeed).
 *
 * Visual: uses the Gaolman sprite (sprite-based, like Shambler — not a
 * circle). Tinted white on hit, blue when slowed.
 */

import Enemy from './Enemy.js';
import { CONFIG } from './config.js';

export default class Gaolman extends Enemy {
  /** Editor metadata — used by entityRegistry to auto-add to the editor palette. */
  static EDITOR_META = { label: 'Gaolman', color: '#d4d4d8', enemyType: 'gaolman', sprite: 'gaolman' };

  constructor(scene, x, y) {
    super(scene, x, y, {
      size: CONFIG.GAOLMAN.SIZE,
      color: CONFIG.COLORS.GAOLMAN,
      hitColor: CONFIG.COLORS.GAOLMAN_HIT,
      maxHp: CONFIG.GAOLMAN.MAX_HP,
      contactDamage: CONFIG.GAOLMAN.CONTACT_DAMAGE,
      knockbackResist: 0.9,
      moveSpeed: CONFIG.GAOLMAN.MOVE_SPEED,
    });

    this.lastThrowAt = 0;
    this.strafeDir = Math.random() < 0.5 ? -1 : 1;
    this.strafeChangeAt = 0;

    // Replace the default circle with a sprite
    this.sprite.destroy();
    const scale = CONFIG.GAOLMAN.SPRITE_SCALE;
    this.sprite = scene.add.sprite(x, y, 'gaolman');
    this.sprite.setScale(scale);
    this.sprite.setDepth(3);
    scene.physics.add.existing(this.sprite);
    // Square hitbox roughly matching the sprite's body
    const hitSize = CONFIG.GAOLMAN.SIZE;
    this.sprite.body.setSize(hitSize, hitSize);
    this.sprite.body.setOffset(
      (this.sprite.width - hitSize) / 2,
      (this.sprite.height - hitSize) / 2
    );
    this.sprite.body.setCollideWorldBounds(true);

    // Override shadow Y offset: sprite is 18x36 scaled 2 = 36 x 72,
    // origin (0.5, 0.5), so feet are at y + 36. Shadow center at y + 32
    // places the top of the ellipse just above the feet. Rescale shadow
    // to match sprite width (40x14, source texture is 64x64).
    this.shadowOffsetY = 32;
    if (this.shadow) { this.shadow.setScale(40 / 64, 14 / 64); }

    // Face left by default (matches sprite art)
    this._facingDir = -1;

    this.enemyType = 'gaolman';
  }

  updateAI(player, time) {
    if (!player || !player.sprite) return;

    const body = this.sprite.body;
    // Don't override velocity if being knocked back
    if (Math.hypot(body.velocity.x, body.velocity.y) > 60) return;

    const dx = player.sprite.x - this.sprite.x;
    const dy = player.sprite.y - this.sprite.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < 1) return;

    // --- Kiting: maintain PREFERRED_DISTANCE ---
    const nx = dx / dist;  // unit vector toward player
    const ny = dy / dist;
    let radial = 0;
    const pref = CONFIG.GAOLMAN.PREFERRED_DISTANCE;
    const tol = 50;
    if (dist > pref + tol) radial = 1;        // too far, approach
    else if (dist < pref - tol) radial = -1;  // too close, retreat

    // --- Strafe: perpendicular evasion, flip periodically ---
    if (time > this.strafeChangeAt) {
      if (Math.random() < 0.4) this.strafeDir *= -1;
      this.strafeChangeAt = time + CONFIG.GAOLMAN.STRAFE_CHANGE_INTERVAL;
    }
    const ss = CONFIG.GAOLMAN.STRAFE_JITTER;
    const sx = -ny * this.strafeDir;  // perpendicular to radial
    const sy = nx * this.strafeDir;

    // Combine radial + strafe, normalize, apply speed
    let mvx = nx * radial + sx * ss;
    let mvy = ny * radial + sy * ss;
    const ml = Math.sqrt(mvx * mvx + mvy * mvy);
    if (ml > 0.001) { mvx /= ml; mvy /= ml; }
    const sp = this.moveSpeed;
    body.setVelocity(mvx * sp, mvy * sp);

    // Update facing based on player direction
    this._updateFacing(dx);

    // --- Throwing: snap a bone at the player on cooldown ---
    if (time - this.lastThrowAt >= CONFIG.GAOLMAN.THROW_COOLDOWN) {
      // Only throw if roughly facing the player and within a sane range
      if (dist > 60 && dist < 700) {
        this.lastThrowAt = time;
        const adx = player.sprite.x - this.sprite.x;
        const ady = player.sprite.y - this.sprite.y;
        const al = Math.sqrt(adx * adx + ady * ady);
        if (al > 1 && this.scene.spawnEnemyProjectile) {
          // Spawn from roughly the Gaolman's chest height
          this.scene.spawnEnemyProjectile(
            'bone',
            this.sprite.x,
            this.sprite.y,
            adx / al,
            ady / al
          );
        }
      }
    }
  }

  /** Flip sprite horizontally based on movement direction. */
  _updateFacing(dx) {
    const newFacing = dx < 0 ? -1 : 1;
    if (newFacing !== this._facingDir) {
      this._facingDir = newFacing;
      this.sprite.setFlipX(newFacing > 0);
    }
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
      const k = CONFIG.GAOLMAN.KNOCKBACK * this.knockbackResist;
      this.sprite.body.setVelocity(knockbackDir.x * k, knockbackDir.y * k);
    }

    if (this.hp <= 0) {
      this.die();
      return true;
    }
    return false;
  }
}
