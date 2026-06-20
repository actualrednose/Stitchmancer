import Phaser from './phaserg.js';
import { CONFIG, hexToInt } from './config.js';
export default class Enemy {
  constructor(scene, x, y, opts) {
    this.scene = scene; const { size, color, maxHp, contactDamage, knockbackResist = 1, moveSpeed, hitColor } = opts;
    this.size = size; this.color = color; this.hitColor = hitColor || CONFIG.COLORS.CRAWLER_HIT; this.baseMoveSpeed = moveSpeed;
    this.maxHp = maxHp; this.hp = maxHp; this.contactDamage = contactDamage; this.knockbackResist = knockbackResist; this.alive = true;
    this.sprite = scene.add.circle(x, y, size / 2, hexToInt(color)); this.sprite.setStrokeStyle(2, 0x0a0a0c);
    scene.physics.add.existing(this.sprite); this.sprite.body.setCircle(size / 2, -size / 4, -size / 4); this.sprite.body.setCollideWorldBounds(true);
    this._flashTimer = 0; this._slowUntil = 0; this._slowFactor = 1;
  }
  get x() { return this.sprite.x; } get y() { return this.sprite.y; }
  get moveSpeed() { return this.scene.time.now < this._slowUntil ? this.baseMoveSpeed * this._slowFactor : this.baseMoveSpeed; }
  get isSlowed() { return this.scene.time.now < this._slowUntil; }
  applySlow(factor, durationMs) { const now = this.scene.time.now; if (now < this._slowUntil && factor >= this._slowFactor) return; this._slowFactor = factor; this._slowUntil = Math.max(this._slowUntil, now + durationMs); }
  takeDamage(amount, knockbackDir) { if (!this.alive) return false; this.hp -= amount; this._flashTimer = 90; this.sprite.setFillStyle(0xffffff); if (knockbackDir) { const k = CONFIG.CRAWLER.KNOCKBACK * this.knockbackResist; this.sprite.body.setVelocity(knockbackDir.x * k, knockbackDir.y * k); } if (this.hp <= 0) { this.die(); return true; } return false; }
  die() { if (!this.alive) return; this.alive = false; this.sprite.destroy(); if (this.scene.onEnemyKilled) this.scene.onEnemyKilled(this); }
  destroy() { if (this.sprite && this.sprite.active) this.sprite.destroy(); }
  update(player, time) { if (!this.alive) return; if (this._flashTimer > 0) { this._flashTimer -= this.scene.game.loop.delta; if (this._flashTimer <= 0) { this._flashTimer = 0; this._refreshColor(); } } if (this._flashTimer <= 0) this._refreshColor(); const body = this.sprite.body; if (body) { body.velocity.x *= 0.85; body.velocity.y *= 0.85; } this.updateAI(player, time); }
  _refreshColor() { if (this.isSlowed) this.sprite.setFillStyle(0x60a5fa); else this.sprite.setFillStyle(hexToInt(this.color)); }
  updateAI(player) { if (!player || !player.sprite) return; const dx = player.sprite.x - this.sprite.x, dy = player.sprite.y - this.sprite.y, len = Math.sqrt(dx * dx + dy * dy); if (len < 1) return; const body = this.sprite.body, sp = Math.hypot(body.velocity.x, body.velocity.y); if (sp < 20) { const cs = this.moveSpeed; body.setVelocity((dx / len) * cs, (dy / len) * cs); } }
}
