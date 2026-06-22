/**
 * Enemy.js — base class for all enemies.
 *
 * Provides HP, contact damage, knockback, hit flash, slow effect, and a
 * default chase-AI. Subclasses (Crawler, Shade, Boss) extend this with
 * specific behavior.
 */

import { CONFIG, hexToInt } from './config.js';

export default class Enemy {
  constructor(scene, x, y, opts) {
    this.scene = scene;
    const { size, color, maxHp, contactDamage, knockbackResist = 1, moveSpeed, hitColor } = opts;

    this.size = size;
    this.color = color;
    this.hitColor = hitColor || CONFIG.COLORS.CRAWLER_HIT;
    this.baseMoveSpeed = moveSpeed;
    this.maxHp = maxHp;
    this.hp = maxHp;
    this.contactDamage = contactDamage;
    this.knockbackResist = knockbackResist;
    this.alive = true;

    // Drop shadow: soft radial-gradient ellipse beneath the enemy. Uses the
    // 'soft-shadow' texture (64x64 canvas with radial gradient) created by
    // GameScene. Depth 1.5 — above the floor (depth 1) but below the enemy
    // sprite (depth 3). Subclasses that swap in a sprite (Shambler, Gaolman)
    // keep this shadow object and can override shadowOffsetY + scale after
    // the sprite swap to place the shadow at the sprite's feet.
    this.shadowOffsetY = size * 0.45;  // default: bottom of a circle of this size
    this.shadow = scene.add.image(x, y + this.shadowOffsetY, 'soft-shadow');
    this.shadow.setScale((size * 1.1) / 64, (size * 0.35) / 64);
    this.shadow.setAlpha(0.45);
    this.shadow.setDepth(1.5);

    // Visual + physics body (colored circle)
    this.sprite = scene.add.circle(x, y, size / 2, hexToInt(color));
    this.sprite.setStrokeStyle(2, 0x0a0a0c);
    this.sprite.setDepth(3);
    scene.physics.add.existing(this.sprite);
    this.sprite.body.setCircle(size / 2, -size / 4, -size / 4);
    this.sprite.body.setCollideWorldBounds(true);

    // Hit flash timer (ms remaining)
    this._flashTimer = 0;
    // Slow effect state
    this._slowUntil = 0;
    this._slowFactor = 1;
  }

  get x() { return this.sprite.x; }
  get y() { return this.sprite.y; }

  /** Current move speed (factoring in slow effect). */
  get moveSpeed() {
    return this.scene.time.now < this._slowUntil
      ? this.baseMoveSpeed * this._slowFactor
      : this.baseMoveSpeed;
  }

  get isSlowed() { return this.scene.time.now < this._slowUntil; }

  /** Apply a slow effect. Stronger slow wins; duration is extended. */
  applySlow(factor, durationMs) {
    const now = this.scene.time.now;
    if (now < this._slowUntil && factor >= this._slowFactor) return;
    this._slowFactor = factor;
    this._slowUntil = Math.max(this._slowUntil, now + durationMs);
  }

  /** Apply damage + knockback. Returns true if the enemy died. */
  takeDamage(amount, knockbackDir) {
    if (!this.alive) return false;
    this.hp -= amount;

    // Hit flash (white)
    this._flashTimer = 90;
    this.sprite.setFillStyle(0xffffff);

    // Knockback impulse
    if (knockbackDir) {
      const k = CONFIG.CRAWLER.KNOCKBACK * this.knockbackResist;
      this.sprite.body.setVelocity(knockbackDir.x * k, knockbackDir.y * k);
    }

    if (this.hp <= 0) {
      this.die();
      return true;
    }
    return false;
  }

  die() {
    if (!this.alive) return;
    this.alive = false;
    this.sprite.destroy();
    if (this.shadow && this.shadow.active) this.shadow.destroy();
    if (this.scene.onEnemyKilled) this.scene.onEnemyKilled(this);
  }

  destroy() {
    if (this.sprite && this.sprite.active) this.sprite.destroy();
    if (this.shadow && this.shadow.active) this.shadow.destroy();
  }

  /** Per-frame update: flash decay, knockback friction, then subclass AI. */
  update(player, time) {
    if (!this.alive) return;

    // Decay hit flash
    if (this._flashTimer > 0) {
      this._flashTimer -= this.scene.game.loop.delta;
      if (this._flashTimer <= 0) {
        this._flashTimer = 0;
        this._refreshColor();
      }
    }
    if (this._flashTimer <= 0) this._refreshColor();

    // Knockback friction
    const body = this.sprite.body;
    if (body) {
      body.velocity.x *= 0.85;
      body.velocity.y *= 0.85;
    }

    // Update shadow position to follow the sprite
    if (this.shadow && this.shadow.active) {
      this.shadow.x = this.sprite.x;
      this.shadow.y = this.sprite.y + this.shadowOffsetY;
    }

    // Subclass AI
    this.updateAI(player, time);
  }

  /** Restore color based on state (slowed = blue tint, normal = original). */
  _refreshColor() {
    if (this.isSlowed) this.sprite.setFillStyle(0x60a5fa);
    else this.sprite.setFillStyle(hexToInt(this.color));
  }

  /** Default AI: chase the player. Subclasses override for custom behavior. */
  updateAI(player) {
    if (!player || !player.sprite) return;
    const dx = player.sprite.x - this.sprite.x;
    const dy = player.sprite.y - this.sprite.y;
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len < 1) return;

    // Only override velocity if not being knocked back
    const body = this.sprite.body;
    const currentSpeed = Math.hypot(body.velocity.x, body.velocity.y);
    if (currentSpeed < 20) {
      const chaseSpeed = this.moveSpeed;
      body.setVelocity((dx / len) * chaseSpeed, (dy / len) * chaseSpeed);
    }
  }
}
