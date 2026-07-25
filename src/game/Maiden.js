/**
 * Maiden.js — slow, very tanky enemy with two spinning mace arms.
 *
 * Behavior:
 *   1. CHASE: moves slowly toward the player. Two flails hang from her
 *      shoulders via verlet chains, swinging naturally as she moves.
 *   2. SPIN: when within ATTACK_RANGE, both flails spin in a circle
 *      around their shoulder connection points. Each mace deals damage
 *      on contact with the player. Spins for SPIN_DURATION (2s).
 *   3. COOLDOWN: flails stop spinning and hang limp for COOLDOWN_DURATION
 *      (1.5s), then she resumes chasing and can spin again.
 *
 * Each flail is a verlet chain (like the Tormentor's whip) with a mace
 * sprite at the tip. The chain connects the shoulder (red dot on the
 * Maiden sprite) to the flail's connection point (dark dot at the top
 * of the flail sprite). During SPIN, the chain's tip is overridden to
 * orbit the shoulder at SPIN_RADIUS.
 *
 * Visual: uses the Maiden sprite (27×54 PNG, scaled 1.5× = 40.5×81).
 * Two Maiden_Flail sprites (9×19, scaled 1.5× = 13.5×28.5) render at
 * the tip of each chain. Tinted white on hit, blue when slowed.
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
 * A single flail arm: verlet chain from shoulder to mace tip, with a
 * sprite at the tip. During SPIN, the tip orbits the shoulder.
 */
class FlailArm {
  constructor(scene, shoulderOffsetX, shoulderOffsetY, startPhase) {
    this.scene = scene;
    this.shoulderOffsetX = shoulderOffsetX;  // source-pixel offset from sprite center
    this.shoulderOffsetY = shoulderOffsetY;
    this.phase = startPhase;  // initial spin angle (radians)
    this.lastHitAt = 0;       // for per-mace damage cooldown

    // Verlet chain: point 0 = shoulder (pinned), points 1..N = chain, tip = mace
    this.segs = [];
    for (let i = 0; i < CONFIG.MAIDEN.FLAIL_CHAIN_SEGMENTS; i++) {
      this.segs.push({ x: 0, y: 0, ox: 0, oy: 0 });
    }

    // Mace sprite at the tip
    this.sprite = scene.add.sprite(0, 0, 'maiden_flail');
    this.sprite.setScale(CONFIG.MAIDEN.FLAIL_SCALE);
    this.sprite.setDepth(4);  // above enemy sprite (3)

    // Chain graphics
    this.chainGfx = scene.add.graphics();
    this.chainGfx.setDepth(3.5);
  }

  /** Get the world position of the shoulder (pinned point). */
  getShoulderWorld(maiden) {
    const cfg = CONFIG.MAIDEN;
    const scale = cfg.SPRITE_SCALE;
    const flipMul = maiden.sprite.flipX ? -1 : 1;
    return {
      x: maiden.sprite.x + this.shoulderOffsetX * scale * flipMul,
      y: maiden.sprite.y + this.shoulderOffsetY * scale,
    };
  }

  /** Get the world position of the mace tip (for collision checks). */
  getTipWorld() {
    const tip = this.segs[this.segs.length - 1];
    return { x: tip.x, y: tip.y };
  }

  /**
   * Update the verlet chain. The shoulder (segment 0) is pinned to the
   * shoulder world position. Other segments follow via distance constraints.
   * During SPIN, the tip is overridden to orbit the shoulder.
   */
  update(maiden, isSpinning, time) {
    const cfg = CONFIG.MAIDEN;
    const segs = this.segs;
    const shoulder = this.getShoulderWorld(maiden);
    const dt = Math.min(this.scene.game.loop.delta / 1000, 0.05);

    // --- Verlet integration for segments 1..N ---
    for (let i = 1; i < segs.length; i++) {
      const s = segs[i];
      const vx = (s.x - s.ox) * cfg.FLAIL_CHAIN_DRAG;
      const vy = (s.y - s.oy) * cfg.FLAIL_CHAIN_DRAG;
      s.ox = s.x;
      s.oy = s.y;
      s.x += vx;
      s.y += vy;
      // Gravity — maces sag when not spinning
      if (!isSpinning) s.y += 60 * dt;
    }

    // --- Pin segment 0 to shoulder ---
    segs[0].x = shoulder.x;
    segs[0].y = shoulder.y;
    segs[0].ox = shoulder.x;
    segs[0].oy = shoulder.y;

    // --- Distance constraints ---
    const segLen = cfg.FLAIL_CHAIN_LENGTH / (segs.length - 1);
    for (let iter = 0; iter < 3; iter++) {
      for (let i = 1; i < segs.length; i++) {
        const a = segs[i - 1];
        const b = segs[i];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.max(Math.hypot(dx, dy), 0.001);
        const diff = (dist - segLen) / dist;
        if (i === 1) {
          b.x -= dx * diff;
          b.y -= dy * diff;
        } else {
          a.x += dx * diff * 0.5;
          a.y += dy * diff * 0.5;
          b.x -= dx * diff * 0.5;
          b.y -= dy * diff * 0.5;
        }
      }
    }

    // --- Spin: override the tip to orbit the shoulder ---
    if (isSpinning) {
      this.phase += cfg.SPIN_SPEED * dt;
      const tip = segs[segs.length - 1];
      tip.x = shoulder.x + Math.cos(this.phase) * cfg.SPIN_RADIUS;
      tip.y = shoulder.y + Math.sin(this.phase) * cfg.SPIN_RADIUS;
      tip.ox = tip.x;
      tip.oy = tip.y;
    }
  }

  /** Position the mace sprite at the chain tip and render the chain. */
  draw() {
    const cfg = CONFIG.MAIDEN;
    const tip = this.segs[this.segs.length - 1];

    // Position mace sprite at the tip. The flail's connection dot is at its
    // top center, so offset the sprite so the connection dot aligns with the
    // chain tip.
    const connectOffsetY = -cfg.FLAIL_CONNECT_DY * cfg.FLAIL_SCALE;
    this.sprite.x = tip.x;
    this.sprite.y = tip.y + (this.sprite.height * cfg.FLAIL_SCALE) / 2;

    // Rotate the mace to align with the chain direction (so it points outward)
    const prev = this.segs[this.segs.length - 2];
    const dx = tip.x - prev.x;
    const dy = tip.y - prev.y;
    this.sprite.setRotation(Math.atan2(dy, dx) + Math.PI / 2);

    // Draw chain as connected line segments
    const g = this.chainGfx;
    g.clear();
    g.lineStyle(cfg.FLAIL_CHAIN_WIDTH, cfg.FLAIL_CHAIN_COLOR, 1);
    g.beginPath();
    g.moveTo(this.segs[0].x, this.segs[0].y);
    for (let i = 1; i < this.segs.length; i++) {
      g.lineTo(this.segs[i].x, this.segs[i].y);
    }
    g.strokePath();
  }

  destroy() {
    if (this.sprite && this.sprite.active) this.sprite.destroy();
    if (this.chainGfx) this.chainGfx.destroy();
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

    // Override shadow: sprite is 27x54 scaled 1.5 = 40.5x81, origin (0.5, 0.5),
    // so feet are at y + 40.5. Shadow center at y + 36.
    this.shadowOffsetY = 36;
    if (this.shadow) { this.shadow.setScale(44 / 64, 16 / 64); }

    // Face left by default
    this._facingDir = -1;

    // --- Two flail arms ---
    // Pass the Phaser scene (not `this`) to FlailArm so it can access
    // scene.game.loop.delta for verlet integration timing.
    // Left shoulder at offset (-7.5, -2), right at (5.5, -2).
    // Start phases offset by π so the maces are on opposite sides.
    this._leftFlail = new FlailArm(scene, CONFIG.MAIDEN.LEFT_SHOULDER_DX, CONFIG.MAIDEN.LEFT_SHOULDER_DY, 0);
    this._rightFlail = new FlailArm(scene, CONFIG.MAIDEN.RIGHT_SHOULDER_DX, CONFIG.MAIDEN.RIGHT_SHOULDER_DY, Math.PI);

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
  _checkMaceHit(flail, time) {
    // In the editor test mode, the player is stored on scene.testPlayer,
    // not scene.player. Fall back to testPlayer so mace hits work in both
    // the real game and the editor.
    const player = this.scene.player || this.scene.testPlayer;
    if (!player || player.dead) return;
    if (time < player.invulnUntil) return;
    if (time < flail.lastHitAt + CONFIG.MAIDEN.SPIN_HIT_COOLDOWN) return;

    const tip = flail.getTipWorld();
    const dist = Math.hypot(tip.x - player.sprite.x, tip.y - player.sprite.y);
    const hitRadius = 14;  // mace visual radius
    if (dist < CONFIG.PLAYER.SIZE / 2 + hitRadius) {
      const kdx = player.sprite.x - tip.x;
      const kdy = player.sprite.y - tip.y;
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
      flail.lastHitAt = time;
    }
  }

  updateAI(player, time) {
    if (!player || !player.sprite) return;

    const cfg = CONFIG.MAIDEN;
    const body = this.sprite.body;
    const dx = player.sprite.x - this.sprite.x;
    const dy = player.sprite.y - this.sprite.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const beingKnockedBack = Math.hypot(body.velocity.x, body.velocity.y) > 80;

    switch (this.state) {
      case STATE.CHASE:
        if (!beingKnockedBack) {
          if (dist > 1) {
            body.setVelocity((dx / dist) * this.moveSpeed, (dy / dist) * this.moveSpeed);
          }
          this._updateFacing(dx);
        }
        // Start spinning when in range and cooldown is over
        if (dist <= cfg.ATTACK_RANGE && time - this.lastSpinEndAt >= cfg.COOLDOWN_DURATION) {
          this.state = STATE.SPIN;
          this.stateUntil = time + cfg.SPIN_DURATION;
        }
        break;

      case STATE.SPIN:
        // Stop moving while spinning
        if (!beingKnockedBack) body.setVelocity(0, 0);
        // Check mace hits
        this._checkMaceHit(this._leftFlail, time);
        this._checkMaceHit(this._rightFlail, time);
        if (time >= this.stateUntil) {
          this.state = STATE.COOLDOWN;
          this.stateUntil = time + cfg.COOLDOWN_DURATION;
          this.lastSpinEndAt = time;
        }
        break;

      case STATE.COOLDOWN:
        // Stand still during cooldown, then resume chasing
        if (!beingKnockedBack) body.setVelocity(0, 0);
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
      this._leftFlail.sprite.setTint(0x60a5fa);
      this._rightFlail.sprite.setTint(0x60a5fa);
    } else {
      this.sprite.clearTint();
      this._leftFlail.sprite.clearTint();
      this._rightFlail.sprite.clearTint();
    }
  }

  /** Override takeDamage to use tint for hit flash. */
  takeDamage(amount, knockbackDir) {
    if (!this.alive) return false;
    this.hp -= amount;
    this._flashTimer = 90;
    this.sprite.setTint(0xffffff);
    this._leftFlail.sprite.setTint(0xffffff);
    this._rightFlail.sprite.setTint(0xffffff);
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

  /** Override update to also update + draw the flails each frame. */
  update(player, time) {
    super.update(player, time);
    if (this.alive) {
      const isSpinning = this.state === STATE.SPIN;
      this._leftFlail.update(this, isSpinning, time);
      this._rightFlail.update(this, isSpinning, time);
      this._leftFlail.draw();
      this._rightFlail.draw();
    }
  }

  /** Override die to clean up the flails. */
  die() {
    if (!this.alive) return;
    this._leftFlail.destroy();
    this._rightFlail.destroy();
    super.die();
  }

  /** Override destroy to clean up the flails. */
  destroy() {
    this._leftFlail.destroy();
    this._rightFlail.destroy();
    super.destroy();
  }
}
