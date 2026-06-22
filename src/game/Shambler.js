/**
 * Shambler.js — common Gaol enemy.
 *
 * Behavior:
 *   1. ZIGZAG: approaches the player in a zig-zag pattern. Every ZIGZAG_INTERVAL
 *      ms, the sideways direction flips. The enemy moves forward toward the player
 *      plus a perpendicular strafe component.
 *   2. LEAP: when within LEAP_RANGE of the player, the shambler leaps — a fast
 *      dash directly at the player's current position. After the leap, it enters
 *      a brief recovery (LEAP_COOLDOWN) before resuming the zig-zag.
 *
 * Visual: uses the Convict_Shambler sprite (18×36 PNG, scaled up).
 * The sprite is taller than wide, giving a hunched humanoid silhouette.
 */

import Enemy from './Enemy.js';
import { CONFIG } from './config.js';

// AI states
const STATE = {
  ZIGZAG: 'zigzag',     // approaching in a zig-zag pattern
  LEAPING: 'leaping',   // dashing toward the player
  RECOVERY: 'recovery', // recovering after a leap
};

export default class Shambler extends Enemy {
  constructor(scene, x, y) {
    super(scene, x, y, {
      size: CONFIG.SHAMBLER.SIZE,
      color: CONFIG.COLORS.SHAMBLER,
      hitColor: CONFIG.COLORS.SHAMBLER_HIT,
      maxHp: CONFIG.SHAMBLER.MAX_HP,
      contactDamage: CONFIG.SHAMBLER.CONTACT_DAMAGE,
      knockbackResist: 1,
      moveSpeed: CONFIG.SHAMBLER.MOVE_SPEED,
    });

    this.state = STATE.ZIGZAG;
    this.stateUntil = 0;           // timestamp when current state ends
    this.zigzagDir = Math.random() < 0.5 ? -1 : 1;  // initial strafe direction
    this.zigzagChangeAt = 0;       // when to next flip strafe direction
    this.leapDirX = 0;             // leap direction (snapshot at leap start)
    this.leapDirY = 0;

    // Replace the default circle with a sprite
    this.sprite.destroy();
    const scale = CONFIG.SHAMBLER.SPRITE_SCALE;
    this.sprite = scene.add.sprite(x, y, 'shambler');
    this.sprite.setScale(scale);
    this.sprite.setDepth(3);
    scene.physics.add.existing(this.sprite);
    // Use a square hitbox roughly matching the sprite's body
    const hitSize = CONFIG.SHAMBLER.SIZE;
    this.sprite.body.setSize(hitSize, hitSize);
    this.sprite.body.setOffset(
      (this.sprite.width * scale - hitSize) / 2 / scale,
      (this.sprite.height * scale - hitSize) / 2 / scale + 4 // slightly lower for body
    );
    this.sprite.body.setCollideWorldBounds(true);

    // Override shadow Y offset: sprite is 18x36 scaled 1.8 = 32.4 x 64.8,
    // origin (0.5, 0.5), so feet are at y + 32.4. Shadow center at y + 28
    // places the top of the ellipse just above the feet. Also rescale the
    // shadow to match the sprite width (40x13, source texture is 64x64).
    this.shadowOffsetY = 28;
    if (this.shadow) { this.shadow.setScale(40 / 64, 13 / 64); }

    // Face left by default (sprite art faces left)
    this._facingDir = -1;

    this.enemyType = 'shambler';
  }

  updateAI(player, time) {
    if (!player || !player.sprite) return;

    const body = this.sprite.body;
    // Don't override velocity if being knocked back
    if (Math.hypot(body.velocity.x, body.velocity.y) > 80) return;

    switch (this.state) {
      case STATE.ZIGZAG:
        this._updateZigzag(player, time);
        break;
      case STATE.LEAPING:
        this._updateLeaping(player, time);
        break;
      case STATE.RECOVERY:
        this._updateRecovery(player, time);
        break;
    }
  }

  /**
   * ZIGZAG state: move toward the player in a zig-zag pattern.
   * The forward component points at the player; the strafe component is
   * perpendicular and flips every ZIGZAG_INTERVAL ms.
   * If within LEAP_RANGE, transition to LEAPING.
   */
  _updateZigzag(player, time) {
    const dx = player.sprite.x - this.sprite.x;
    const dy = player.sprite.y - this.sprite.y;
    const dist = Math.sqrt(dx * dx + dy * dy);

    // Check if close enough to leap
    if (dist <= CONFIG.SHAMBLER.LEAP_RANGE) {
      this._startLeap(player, time);
      return;
    }

    // Flip zig-zag direction periodically
    if (time > this.zigzagChangeAt) {
      if (Math.random() < 0.6) this.zigzagDir *= -1;
      this.zigzagChangeAt = time + CONFIG.SHAMBLER.ZIGZAG_INTERVAL;
    }

    // Calculate movement: forward (toward player) + perpendicular strafe
    const nx = dx / dist;
    const ny = dy / dist;
    // Perpendicular vector (rotated 90°)
    const px = -ny * this.zigzagDir;
    const py = nx * this.zigzagDir;

    // Combine: mostly forward, with strafe amplitude
    const amp = CONFIG.SHAMBLER.ZIGZAG_AMPLITUDE;
    let mvx = nx + px * amp;
    let mvy = ny + py * amp;
    const ml = Math.sqrt(mvx * mvx + mvy * mvy);
    if (ml > 0.001) { mvx /= ml; mvy /= ml; }

    const speed = this.moveSpeed;
    this.sprite.body.setVelocity(mvx * speed, mvy * speed);

    // Update facing
    this._updateFacing(dx);
  }

  /** Transition to LEAPING: snapshot direction toward player, dash at high speed. */
  _startLeap(player, time) {
    this.state = STATE.LEAPING;
    this.stateUntil = time + CONFIG.SHAMBLER.LEAP_DURATION;

    const dx = player.sprite.x - this.sprite.x;
    const dy = player.sprite.y - this.sprite.y;
    const len = Math.max(Math.sqrt(dx * dx + dy * dy), 0.001);
    this.leapDirX = dx / len;
    this.leapDirY = dy / len;

    this.sprite.body.setVelocity(
      this.leapDirX * CONFIG.SHAMBLER.LEAP_SPEED,
      this.leapDirY * CONFIG.SHAMBLER.LEAP_SPEED
    );

    this._updateFacing(dx);
  }

  /** LEAPING state: maintain leap velocity until duration expires. */
  _updateLeaping(player, time) {
    if (time >= this.stateUntil) {
      // Leap ends — enter recovery
      this.sprite.body.setVelocity(0, 0);
      this.state = STATE.RECOVERY;
      this.stateUntil = time + CONFIG.SHAMBLER.LEAP_COOLDOWN;
    } else {
      // Maintain leap velocity
      this.sprite.body.setVelocity(
        this.leapDirX * CONFIG.SHAMBLER.LEAP_SPEED,
        this.leapDirY * CONFIG.SHAMBLER.LEAP_SPEED
      );
    }
  }

  /** RECOVERY state: stand still briefly, then resume zig-zag. */
  _updateRecovery(player, time) {
    this.sprite.body.setVelocity(0, 0);
    if (time >= this.stateUntil) {
      this.state = STATE.ZIGZAG;
      this.zigzagChangeAt = 0; // force immediate zig-zag direction pick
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
    if (this.isSlowed) {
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
      const k = CONFIG.SHAMBLER.KNOCKBACK * this.knockbackResist;
      this.sprite.body.setVelocity(knockbackDir.x * k, knockbackDir.y * k);
    }

    if (this.hp <= 0) {
      this.die();
      return true;
    }
    return false;
  }
}
