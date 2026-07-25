/**
 * Maiden.js — slow, very tanky enemy with two spinning mace arms.
 *
 * Behavior:
 *   1. CHASE: moves slowly toward the player. Two maces hang rigidly
 *      from her shoulders at a resting angle.
 *   2. SPIN: when within ATTACK_RANGE, both maces spin in a circle
 *      around their shoulder connection points. She KEEPS WALKING
 *      toward the player during the spin. Each mace deals damage on
 *      contact. Spins for SPIN_DURATION (2s).
 *   3. COOLDOWN: maces stop spinning and return to resting position
 *      for COOLDOWN_DURATION (1.5s), then she can spin again.
 *
 * The maces are rigidly attached to the shoulders (no rope/chain).
 * They orbit the shoulder at SPIN_RADIUS during spin, and hang at a
 * fixed resting angle when not spinning. The mace sprite rotates to
 * face outward from the shoulder.
 *
 * Visual: uses the Maiden sprite (27×54 PNG, scaled 2× = 54×108 — 1.5×
 * the size of standard enemies). Two Maiden_Flail sprites (9×19, scaled
 * 2× = 18×38) render at each mace position. Tinted white on hit, blue
 * when slowed.
 */

import Enemy from './Enemy.js';
import { CONFIG, hexToInt } from './config.js';

// AI states
const STATE = {
  CHASE: 'chase',
  SPIN: 'spin',
  COOLDOWN: 'cooldown',
};

/**
 * A single mace arm: rigid mace that orbits the shoulder during spin.
 * No rope/chain — the mace is positioned directly at
 * shoulder + (cos(angle) * radius, sin(angle) * radius).
 */
class MaceArm {
  constructor(scene, shoulderOffsetX, shoulderOffsetY, startPhase) {
    this.scene = scene;
    this.shoulderOffsetX = shoulderOffsetX;  // source-pixel offset from sprite center
    this.shoulderOffsetY = shoulderOffsetY;
    this.phase = startPhase;  // current spin angle (radians)
    this.lastHitAt = 0;       // for per-mace damage cooldown

    // Mace sprite
    this.sprite = scene.add.sprite(0, 0, 'maiden_flail');
    this.sprite.setScale(CONFIG.MAIDEN.FLAIL_SCALE);
    this.sprite.setDepth(4);  // above enemy sprite (3)
  }

  /** Get the world position of the shoulder (attachment point). */
  getShoulderWorld(maiden) {
    const cfg = CONFIG.MAIDEN;
    const scale = cfg.SPRITE_SCALE;
    const flipMul = maiden.sprite.flipX ? -1 : 1;
    return {
      x: maiden.sprite.x + this.shoulderOffsetX * scale * flipMul,
      y: maiden.sprite.y + this.shoulderOffsetY * scale,
    };
  }

  /**
   * Get the world position of the mace HEAD (the end furthest from the
   * shoulder) for collision checks. This is at the orbit position plus
   * the full mace height in the outward direction.
   */
  getMaceWorld() {
    const cfg = CONFIG.MAIDEN;
    const maceHeight = this.sprite.height * cfg.FLAIL_SCALE;
    // The sprite is already positioned so connection dot is at shoulder,
    // and rotated to point outward. The head is at sprite center + halfHeight
    // in the sprite's local "down" direction. Since the sprite's rotation
    // is set to point outward, the head is at sprite.x/y + (dirX, dirY) * halfHeight.
    // But we don't track dirX/dirY here, so approximate using the rotation:
    // rotation = phase + PI/2, so outward direction = (cos(rotation - PI/2), sin(rotation - PI/2))
    const r = this.sprite.rotation - Math.PI / 2;
    return {
      x: this.sprite.x + Math.cos(r) * (maceHeight / 2),
      y: this.sprite.y + Math.sin(r) * (maceHeight / 2),
    };
  }

  /**
   * Update the mace position. The mace's connection dot (top center of the
   * flail sprite) is always positioned AT the shoulder red dot. The mace
   * body extends OUTWARD from there. During spin, the outward direction
   * rotates; when not spinning, it points down.
   *
   * The mace sprite's origin is its center (0.5, 0.5), but the connection
   * dot is at the top center (4, 0 in source pixels). So to place the
   * connection dot at a target position, we offset the sprite by half its
   * rendered height in the outward direction.
   */
  update(maiden, isSpinning, time) {
    const cfg = CONFIG.MAIDEN;
    const shoulder = this.getShoulderWorld(maiden);
    const dt = Math.min(this.scene.game.loop.delta / 1000, 0.05);

    // The mace sprite's rendered half-height (for offsetting from connection dot)
    const maceHalfHeight = (this.sprite.height * cfg.FLAIL_SCALE) / 2;

    if (isSpinning) {
      // Orbit: the connection dot stays at the shoulder, the mace body
      // extends outward at the current phase angle
      this.phase += cfg.SPIN_SPEED * dt;
      const dirX = Math.cos(this.phase);
      const dirY = Math.sin(this.phase);
      // Position the sprite center so the connection dot (top) is at the shoulder
      this.sprite.x = shoulder.x + dirX * maceHalfHeight;
      this.sprite.y = shoulder.y + dirY * maceHalfHeight;
      // Rotate mace so it points outward from shoulder
      this.sprite.setRotation(this.phase + Math.PI / 2);
    } else {
      // Resting position: mace hangs straight down from the shoulder
      const restAngle = Math.PI / 2;  // straight down
      const dirX = Math.cos(restAngle);
      const dirY = Math.sin(restAngle);
      this.sprite.x = shoulder.x + dirX * maceHalfHeight;
      this.sprite.y = shoulder.y + dirY * maceHalfHeight;
      this.sprite.setRotation(restAngle + Math.PI / 2);
    }
  }

  destroy() {
    if (this.sprite && this.sprite.active) this.sprite.destroy();
  }
}

export default class Maiden extends Enemy {
  /** Editor metadata — used by entityRegistry to auto-add to the editor palette. */
  static EDITOR_META = { label: 'Maiden', color: '#831843', enemyType: 'maiden', sprite: 'maiden' };

  constructor(scene, x, y) {
    super(scene, x, y, {
      size: CONFIG.MAIDEN.SIZE,
      color: CONFIG.COLORS.MAIDEN,
      hitColor: CONFIG.COLORS.MAIDEN_HIT,
      maxHp: CONFIG.MAIDEN.MAX_HP,
      contactDamage: CONFIG.MAIDEN.CONTACT_DAMAGE,
      knockbackResist: 0.7,  // heavy — resists knockback
      moveSpeed: CONFIG.MAIDEN.MOVE_SPEED,
    });

    // Replace the default circle with a sprite
    this.sprite.destroy();
    const scale = CONFIG.MAIDEN.SPRITE_SCALE;
    this.sprite = scene.add.sprite(x, y, 'maiden');
    this.sprite.setScale(scale);
    this.sprite.setDepth(3);
    scene.physics.add.existing(this.sprite);
    const hitSize = CONFIG.MAIDEN.SIZE;
    this.sprite.body.setSize(hitSize, hitSize);
    this.sprite.body.setOffset(
      (this.sprite.width - hitSize) / 2,
      (this.sprite.height - hitSize) / 2
    );
    this.sprite.body.setCollideWorldBounds(true);

    // Override shadow: sprite is 27x54 scaled 2 = 54x108, origin (0.5, 0.5),
    // so feet are at y + 54. Shadow center at y + 48.
    this.shadowOffsetY = 48;
    if (this.shadow) { this.shadow.setScale(54 / 64, 20 / 64); }

    // Face left by default
    this._facingDir = -1;

    // --- Two mace arms ---
    // Pass the Phaser scene (not `this`) to MaceArm.
    // Left shoulder at offset (-7.5, -2), right at (5.5, -2).
    // Start phases offset by π so the maces are on opposite sides.
    this._leftMace = new MaceArm(scene, CONFIG.MAIDEN.LEFT_SHOULDER_DX, CONFIG.MAIDEN.LEFT_SHOULDER_DY, 0);
    this._rightMace = new MaceArm(scene, CONFIG.MAIDEN.RIGHT_SHOULDER_DX, CONFIG.MAIDEN.RIGHT_SHOULDER_DY, Math.PI);

    // --- Attack state ---
    this.state = STATE.CHASE;
    this.stateUntil = 0;
    // Initialize to current time so the Maiden doesn't immediately spin on
    // spawn (the cooldown check is `time - lastSpinEndAt >= COOLDOWN_DURATION`).
    this.lastSpinEndAt = scene.time.now;

    this.enemyType = 'maiden';
  }

  /** Flip sprite horizontally based on movement direction. */
  _updateFacing(dx) {
    const newFacing = dx < 0 ? -1 : 1;
    if (newFacing !== this._facingDir) {
      this._facingDir = newFacing;
      this.sprite.setFlipX(newFacing > 0);
    }
  }

  /** Check if a spinning mace hits the player. */
  _checkMaceHit(mace, time) {
    // In the editor test mode, the player is stored on scene.testPlayer,
    // not scene.player. Fall back to testPlayer so mace hits work in both
    // the real game and the editor.
    const player = this.scene.player || this.scene.testPlayer;
    if (!player || player.dead) return;
    if (time < player.invulnUntil) return;
    if (time < mace.lastHitAt + CONFIG.MAIDEN.SPIN_HIT_COOLDOWN) return;

    const macePos = mace.getMaceWorld();
    const dist = Math.hypot(macePos.x - player.sprite.x, macePos.y - player.sprite.y);
    const hitRadius = 16;  // mace visual radius
    if (dist < CONFIG.PLAYER.SIZE / 2 + hitRadius) {
      const kdx = player.sprite.x - macePos.x;
      const kdy = player.sprite.y - macePos.y;
      const len = Math.max(Math.hypot(kdx, kdy), 1);
      player.takeDamage(CONFIG.MAIDEN.SPIN_DAMAGE, { x: kdx / len, y: kdy / len });
      // Only sync persistent HP + emit events if we're in the real game
      // (editor test mode doesn't have these).
      if (this.scene.persistentHp !== undefined) {
        this.scene.persistentHp = player.hp;
      }
      if (this.scene.events) {
        this.scene.events.emit('player-hp-changed', { hp: player.hp, max: player.maxHp });
      }
      if (typeof this.scene.shake === 'function') {
        this.scene.shake(CONFIG.JUICE.SCREEN_SHAKE.PLAYER_HIT.duration, CONFIG.JUICE.SCREEN_SHAKE.PLAYER_HIT.intensity);
      }
      mace.lastHitAt = time;
    }
  }

  /** Move toward the player (used by both CHASE and SPIN states). */
  _moveTowardPlayer(dx, dy, dist) {
    const body = this.sprite.body;
    const beingKnockedBack = Math.hypot(body.velocity.x, body.velocity.y) > 80;
    if (!beingKnockedBack && dist > 1) {
      body.setVelocity((dx / dist) * this.moveSpeed, (dy / dist) * this.moveSpeed);
    }
    this._updateFacing(dx);
  }

  updateAI(player, time) {
    if (!player || !player.sprite) return;

    const cfg = CONFIG.MAIDEN;
    const dx = player.sprite.x - this.sprite.x;
    const dy = player.sprite.y - this.sprite.y;
    const dist = Math.sqrt(dx * dx + dy * dy);

    switch (this.state) {
      case STATE.CHASE:
        // Move toward player
        this._moveTowardPlayer(dx, dy, dist);
        // Start spinning when in range and cooldown is over
        if (dist <= cfg.ATTACK_RANGE && time - this.lastSpinEndAt >= cfg.COOLDOWN_DURATION) {
          this.state = STATE.SPIN;
          this.stateUntil = time + cfg.SPIN_DURATION;
        }
        break;

      case STATE.SPIN:
        // KEEP WALKING toward the player while spinning
        this._moveTowardPlayer(dx, dy, dist);
        // Check mace hits
        this._checkMaceHit(this._leftMace, time);
        this._checkMaceHit(this._rightMace, time);
        if (time >= this.stateUntil) {
          this.state = STATE.COOLDOWN;
          this.stateUntil = time + cfg.COOLDOWN_DURATION;
          this.lastSpinEndAt = time;
        }
        break;

      case STATE.COOLDOWN:
        // Keep walking during cooldown too, then can spin again
        this._moveTowardPlayer(dx, dy, dist);
        if (time >= this.stateUntil) {
          this.state = STATE.CHASE;
        }
        break;
    }
  }

  /** Override _refreshColor to use tint (sprite, not circle). */
  _refreshColor() {
    if (this.isSlowed) {
      this.sprite.setTint(0x60a5fa);
      this._leftMace.sprite.setTint(0x60a5fa);
      this._rightMace.sprite.setTint(0x60a5fa);
    } else {
      this.sprite.clearTint();
      this._leftMace.sprite.clearTint();
      this._rightMace.sprite.clearTint();
    }
  }

  /** Override takeDamage to use tint for hit flash. */
  takeDamage(amount, knockbackDir) {
    if (!this.alive) return false;
    this.hp -= amount;
    this._flashTimer = 90;
    this.sprite.setTint(0xffffff);
    this._leftMace.sprite.setTint(0xffffff);
    this._rightMace.sprite.setTint(0xffffff);
    if (knockbackDir) {
      const k = CONFIG.MAIDEN.KNOCKBACK * this.knockbackResist;
      this.sprite.body.setVelocity(knockbackDir.x * k, knockbackDir.y * k);
    }
    if (this.hp <= 0) {
      this.die();
      return true;
    }
    return false;
  }

  /** Override update to also update the maces each frame. */
  update(player, time) {
    super.update(player, time);
    if (this.alive) {
      const isSpinning = this.state === STATE.SPIN;
      this._leftMace.update(this, isSpinning, time);
      this._rightMace.update(this, isSpinning, time);
    }
  }

  /** Override die to clean up the maces. */
  die() {
    if (!this.alive) return;
    this._leftMace.destroy();
    this._rightMace.destroy();
    super.die();
  }

  /** Override destroy to clean up the maces. */
  destroy() {
    this._leftMace.destroy();
    this._rightMace.destroy();
    super.destroy();
  }
}
