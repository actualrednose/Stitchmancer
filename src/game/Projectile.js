/**
 * Projectile.js — base class for all projectiles (fireballs, web shots, shadow bolts, boss spit).
 *
 * Each projectile type is configured via PROJECTILE_CONFIG. Player projectiles
 * hit enemies; enemy projectiles hit the player. All projectiles explode on
 * wall impact (if configured) and despawn on lifetime expiry or out-of-bounds.
 */

import { CONFIG, hexToInt } from './config.js';
import audio from './AudioManager.js';
import { spawnBurst } from './ParticleBurst.js';

const PROJECTILE_CONFIG = {
  fireball: {
    owner: 'player', size: CONFIG.FIREBALL.SIZE, speed: CONFIG.FIREBALL.SPEED,
    damage: CONFIG.FIREBALL.DAMAGE, lifetime: CONFIG.FIREBALL.LIFETIME,
    color: CONFIG.COLORS.FIREBALL, edgeColor: 0x7c2d12,
    onHitEnemy: 'damage', onHitPlayer: null, explosion: true,
  },
  web_shot: {
    owner: 'player', size: CONFIG.WEB_SHOT.SIZE, speed: CONFIG.WEB_SHOT.SPEED,
    damage: CONFIG.WEB_SHOT.DAMAGE, lifetime: CONFIG.WEB_SHOT.LIFETIME,
    color: CONFIG.COLORS.WEB_SHOT, edgeColor: 0x475569,
    onHitEnemy: 'damage_and_slow', onHitPlayer: null, explosion: false,
    slowFactor: CONFIG.WEB_SHOT.SLOW_FACTOR, slowDuration: CONFIG.WEB_SHOT.SLOW_DURATION,
  },
  shadow_bolt: {
    owner: 'enemy', size: 16, speed: CONFIG.SHADE.PROJECTILE_SPEED,
    damage: CONFIG.SHADE.PROJECTILE_DAMAGE, lifetime: CONFIG.SHADE.PROJECTILE_LIFETIME,
    color: CONFIG.COLORS.SHADOW_BOLT, edgeColor: 0x3b0764,
    onHitEnemy: null, onHitPlayer: 'damage', explosion: true,
  },
  boss_spit: {
    owner: 'enemy', size: 20, speed: CONFIG.BOSS.SPIT_PROJECTILE_SPEED,
    damage: CONFIG.BOSS.SPIT_PROJECTILE_DAMAGE, lifetime: CONFIG.BOSS.SPIT_PROJECTILE_LIFETIME,
    color: CONFIG.COLORS.SHADOW_BOLT, edgeColor: 0x3b0764,
    onHitEnemy: null, onHitPlayer: 'damage', explosion: true,
  },
  bone: {
    owner: 'enemy',
    size: 18,
    speed: CONFIG.GAOLMAN.PROJECTILE_SPEED,
    damage: CONFIG.GAOLMAN.PROJECTILE_DAMAGE,
    lifetime: CONFIG.GAOLMAN.PROJECTILE_LIFETIME,
    color: CONFIG.COLORS.BONE, edgeColor: 0x52525b,
    onHitEnemy: null, onHitPlayer: 'damage', explosion: false,
    sprite: 'gaolman_bone',           // use a sprite instead of a circle
    rotationSpeed: CONFIG.GAOLMAN.PROJECTILE_ROTATION_SPEED,  // deg/sec
  },
  player_bone: {
    owner: 'player',
    size: CONFIG.BONE_THROW.SIZE,
    speed: CONFIG.BONE_THROW.SPEED,
    damage: CONFIG.BONE_THROW.DAMAGE,
    lifetime: CONFIG.BONE_THROW.LIFETIME,
    color: CONFIG.COLORS.BONE, edgeColor: 0x52525b,
    onHitEnemy: 'damage', onHitPlayer: null, explosion: false,
    sprite: 'gaolman_bone',
    rotationSpeed: CONFIG.BONE_THROW.ROTATION_SPEED,
  },
};

export default class Projectile {
  constructor(scene, type, x, y, dirX, dirY) {
    this.scene = scene;
    this.type = type;
    const cfg = PROJECTILE_CONFIG[type];
    if (!cfg) throw new Error(`Unknown projectile type: ${type}`);
    this.cfg = cfg;
    this.damage = cfg.damage;
    this.owner = cfg.owner;
    this.alive = true;

    // Create visual + physics body
    if (cfg.sprite && scene.textures.exists(cfg.sprite)) {
      // Sprite-based projectile (e.g. bone). Depth 4 so it renders above enemies.
      this.sprite = scene.add.image(x, y, cfg.sprite);
      this.sprite.setScale(cfg.size / Math.max(this.sprite.width, this.sprite.height));
      this.sprite.setDepth(4);
      scene.physics.add.existing(this.sprite);
      this.sprite.body.setCircle(cfg.size / 2, (this.sprite.width - cfg.size) / 2, (this.sprite.height - cfg.size) / 2);
    } else {
      // Default circle projectile
      this.sprite = scene.add.circle(x, y, cfg.size / 2, hexToInt(cfg.color));
      this.sprite.setStrokeStyle(2, cfg.edgeColor);
      scene.physics.add.existing(this.sprite);
      this.sprite.body.setCircle(cfg.size / 2, -cfg.size / 4, -cfg.size / 4);
    }

    // Set velocity in the given direction
    const len = Math.max(Math.hypot(dirX, dirY), 0.001);
    this.dirX = dirX / len;
    this.dirY = dirY / len;
    this.sprite.body.setVelocity(this.dirX * cfg.speed, this.dirY * cfg.speed);

    // Lifetime tracking
    this.spawnedAt = scene.time.now;
    this.lifetime = cfg.lifetime;
    this.size = cfg.size;
  }

  update() {
    if (!this.alive) return;
    // Spin sprite-based projectiles (e.g. bone) as they fly
    if (this.cfg.rotationSpeed && this.sprite && this.sprite.active) {
      const deltaSec = this.scene.game.loop.delta / 1000;
      this.sprite.rotation += this.cfg.rotationSpeed * Math.PI / 180 * deltaSec;
    }
    // Despawn on lifetime expiry
    if (this.scene.time.now - this.spawnedAt >= this.lifetime) {
      this.destroy();
      return;
    }
    // Despawn if out of world bounds
    const { WIDTH: RW, HEIGHT: RH } = CONFIG.ROOM;
    if (this.sprite.x < -50 || this.sprite.x > RW + 50 || this.sprite.y < -50 || this.sprite.y > RH + 50) {
      this.destroy();
    }
  }

  /** Called when a player-owned projectile hits an enemy. */
  onHitEnemy(enemy) {
    if (!this.alive || !enemy.alive) return;
    const cfg = this.cfg;

    if (cfg.onHitEnemy === 'damage') {
      enemy.takeDamage(this.damage, { x: this.dirX, y: this.dirY });
    } else if (cfg.onHitEnemy === 'damage_and_slow') {
      enemy.takeDamage(this.damage, { x: this.dirX, y: this.dirY });
      enemy.applySlow(cfg.slowFactor, cfg.slowDuration);
    }

    // Juice: impact particles + SFX
    spawnBurst(this.scene, this.sprite.x, this.sprite.y, {
      color: cfg.color, ...CONFIG.JUICE.PARTICLES.PROJECTILE_HIT,
    });
    audio.play('hit');

    if (cfg.explosion) this._explode();
    this.destroy();
  }

  /** Called when an enemy-owned projectile hits the player. */
  onHitPlayer(player) {
    if (!this.alive || !player || player.dead) return;
    const cfg = this.cfg;

    if (cfg.onHitPlayer === 'damage') {
      player.takeDamage(this.damage, { x: this.dirX, y: this.dirY });
      if (this.scene.events) {
        this.scene.events.emit('player-hp-changed', { hp: player.hp, max: player.maxHp });
      }
    }

    spawnBurst(this.scene, this.sprite.x, this.sprite.y, {
      color: cfg.color, ...CONFIG.JUICE.PARTICLES.PROJECTILE_HIT,
    });
    audio.play('playerHurt');

    if (cfg.explosion) this._explode();
    this.destroy();
  }

  /** Called when the projectile hits a wall. */
  onHitWall() {
    if (!this.alive) return;
    spawnBurst(this.scene, this.sprite.x, this.sprite.y, {
      color: this.cfg.color, ...CONFIG.JUICE.PARTICLES.PROJECTILE_HIT,
    });
    if (this.cfg.explosion) this._explode();
    this.destroy();
  }

  /** Brief expanding circle visual on impact. */
  _explode() {
    if (!this.alive || !this.sprite || !this.sprite.active) return;
    const cx = this.sprite.x, cy = this.sprite.y;
    const startRadius = this.size / 2;
    const endRadius = this.size + 6;
    const flash = this.scene.add.circle(cx, cy, startRadius, hexToInt(this.cfg.color), 0.7);
    this.scene.tweens.add({
      targets: flash, scale: endRadius / startRadius, alpha: 0,
      duration: 120, ease: 'Quad.out', onComplete: () => flash.destroy(),
    });
  }

  destroy() {
    if (!this.alive) return;
    this.alive = false;
    if (this.sprite && this.sprite.active) this.sprite.destroy();
    if (this.scene.onProjectileDestroyed) this.scene.onProjectileDestroyed(this);
  }
}
