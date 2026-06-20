import Phaser from './phaserg.js';
import { CONFIG, hexToInt } from './config.js';
const PROJECTILE_CONFIG = {
  fireball: { owner: 'player', size: CONFIG.FIREBALL.SIZE, speed: CONFIG.FIREBALL.SPEED, damage: CONFIG.FIREBALL.DAMAGE, lifetime: CONFIG.FIREBALL.LIFETIME, color: CONFIG.COLORS.FIREBALL, edgeColor: 0x7c2d12, onHitEnemy: 'damage', onHitPlayer: null, explosion: true },
  web_shot: { owner: 'player', size: CONFIG.WEB_SHOT.SIZE, speed: CONFIG.WEB_SHOT.SPEED, damage: CONFIG.WEB_SHOT.DAMAGE, lifetime: CONFIG.WEB_SHOT.LIFETIME, color: CONFIG.COLORS.WEB_SHOT, edgeColor: 0x475569, onHitEnemy: 'damage_and_slow', onHitPlayer: null, explosion: false, slowFactor: CONFIG.WEB_SHOT.SLOW_FACTOR, slowDuration: CONFIG.WEB_SHOT.SLOW_DURATION },
  shadow_bolt: { owner: 'enemy', size: 16, speed: CONFIG.SHADE.PROJECTILE_SPEED, damage: CONFIG.SHADE.PROJECTILE_DAMAGE, lifetime: CONFIG.SHADE.PROJECTILE_LIFETIME, color: CONFIG.COLORS.SHADOW_BOLT, edgeColor: 0x3b0764, onHitEnemy: null, onHitPlayer: 'damage', explosion: true },
  boss_spit: { owner: 'enemy', size: 20, speed: CONFIG.BOSS.SPIT_PROJECTILE_SPEED, damage: CONFIG.BOSS.SPIT_PROJECTILE_DAMAGE, lifetime: CONFIG.BOSS.SPIT_PROJECTILE_LIFETIME, color: CONFIG.COLORS.SHADOW_BOLT, edgeColor: 0x3b0764, onHitEnemy: null, onHitPlayer: 'damage', explosion: true },
};
export default class Projectile {
  constructor(scene, type, x, y, dirX, dirY) {
    this.scene = scene; this.type = type; const cfg = PROJECTILE_CONFIG[type]; if (!cfg) throw new Error(`Unknown projectile type: ${type}`); this.cfg = cfg;
    this.damage = cfg.damage; this.owner = cfg.owner; this.alive = true; this.hitSet = new Set();
    this.sprite = scene.add.circle(x, y, cfg.size / 2, hexToInt(cfg.color)); this.sprite.setStrokeStyle(2, cfg.edgeColor);
    scene.physics.add.existing(this.sprite); const body = this.sprite.body; body.setCircle(cfg.size / 2, -cfg.size / 4, -cfg.size / 4);
    const len = Math.max(Math.hypot(dirX, dirY), 0.001); this.dirX = dirX / len; this.dirY = dirY / len;
    body.setVelocity(this.dirX * cfg.speed, this.dirY * cfg.speed); this.spawnedAt = scene.time.now; this.lifetime = cfg.lifetime; this.size = cfg.size;
  }
  update() { if (!this.alive) return; if (this.scene.time.now - this.spawnedAt >= this.lifetime) { this.destroy(); return; } const { WIDTH: RW, HEIGHT: RH } = CONFIG.ROOM; if (this.sprite.x < -50 || this.sprite.x > RW + 50 || this.sprite.y < -50 || this.sprite.y > RH + 50) this.destroy(); }
  onHitEnemy(enemy) { if (!this.alive || !enemy.alive) return; const cfg = this.cfg; if (cfg.onHitEnemy === 'damage') enemy.takeDamage(this.damage, { x: this.dirX, y: this.dirY }); else if (cfg.onHitEnemy === 'damage_and_slow') { enemy.takeDamage(this.damage, { x: this.dirX, y: this.dirY }); enemy.applySlow(cfg.slowFactor, cfg.slowDuration); } import('./AudioManager.js').then(a => a.default.play('hit')); import('./ParticleBurst.js').then(p => p.spawnBurst(this.scene, this.sprite.x, this.sprite.y, { color: cfg.color, ...CONFIG.JUICE.PARTICLES.PROJECTILE_HIT })); if (cfg.explosion) this._explode(); this.destroy(); }
  onHitPlayer(player) { if (!this.alive || !player || player.dead) return; const cfg = this.cfg; if (cfg.onHitPlayer === 'damage') { player.takeDamage(this.damage, { x: this.dirX, y: this.dirY }); if (this.scene.events) this.scene.events.emit('player-hp-changed', { hp: player.hp, max: player.maxHp }); } import('./AudioManager.js').then(a => a.default.play('playerHurt')); import('./ParticleBurst.js').then(p => p.spawnBurst(this.scene, this.sprite.x, this.sprite.y, { color: cfg.color, ...CONFIG.JUICE.PARTICLES.PROJECTILE_HIT })); if (cfg.explosion) this._explode(); this.destroy(); }
  onHitWall() { if (!this.alive) return; import('./ParticleBurst.js').then(p => p.spawnBurst(this.scene, this.sprite.x, this.sprite.y, { color: this.cfg.color, ...CONFIG.JUICE.PARTICLES.PROJECTILE_HIT })); if (this.cfg.explosion) this._explode(); this.destroy(); }
  _explode() { if (!this.alive || !this.sprite || !this.sprite.active) return; const cx = this.sprite.x, cy = this.sprite.y; const sr = this.size / 2, er = this.size + 6; const flash = this.scene.add.circle(cx, cy, sr, hexToInt(this.cfg.color), 0.7); this.scene.tweens.add({ targets: flash, scale: er / sr, alpha: 0, duration: 120, ease: 'Quad.out', onComplete: () => flash.destroy() }); }
  destroy() { if (!this.alive) return; this.alive = false; if (this.sprite && this.sprite.active) this.sprite.destroy(); if (this.scene.onProjectileDestroyed) this.scene.onProjectileDestroyed(this); }
}
