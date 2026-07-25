/**
 * Tormentor.js — slow, tanky enemy with a dynamic whip.
 *
 * Behavior:
 *   1. CHASE: moves slowly toward the player. The whip drags behind
 *      naturally via verlet integration — no animation, pure physics.
 *   2. TELEGRAPH: when within ATTACK_RANGE, stops and draws the whip
 *      back (away from the player) for TELEGRAPH_DURATION ms.
 *   3. STRIKE: the whip tip extends rapidly toward the player. If the
 *      tip (or any segment) overlaps the player, deals STRIKE_DAMAGE.
 *   4. RECOVERY: brief pause, then resumes chasing.
 *
 * The whip is a chain of N segments connected by distance constraints.
 * Each segment has a position and an old position (verlet integration).
 * The first segment is anchored at the red dot on the Tormentor sprite.
 * Segments naturally lag behind due to velocity retention, producing a
 * fluid "dragging" motion. Rendered as a tapered line (thick at the
 * handle, thin at the tip).
 *
 * Visual: uses the Tormentor sprite (18×36 PNG, scaled 2× = 36×72).
 * Tinted white on hit, blue when slowed.
 */

import Enemy from './Enemy.js';
import { CONFIG, hexToInt } from './config.js';

// AI states
const STATE = {
  CHASE: 'chase',
  TELEGRAPH: 'telegraph',
  STRIKE: 'strike',
  RECOVERY: 'recovery',
};

export default class Tormentor extends Enemy {
  /** Editor metadata — used by entityRegistry to auto-add to the editor palette. */
  static EDITOR_META = { label: 'Tormentor', color: '#7c2d12', enemyType: 'tormentor', sprite: 'tormentor' };

  constructor(scene, x, y) {
    super(scene, x, y, {
      size: CONFIG.TORMENTOR.SIZE,
      color: CONFIG.COLORS.TORMENTOR,
      hitColor: CONFIG.COLORS.TORMENTOR_HIT,
      maxHp: CONFIG.TORMENTOR.MAX_HP,
      contactDamage: CONFIG.TORMENTOR.CONTACT_DAMAGE,
      knockbackResist: 0.8,  // heavy — resists knockback
      moveSpeed: CONFIG.TORMENTOR.MOVE_SPEED,
    });

    // Replace the default circle with a sprite
    this.sprite.destroy();
    const scale = CONFIG.TORMENTOR.SPRITE_SCALE;
    this.sprite = scene.add.sprite(x, y, 'tormentor');
    this.sprite.setScale(scale);
    this.sprite.setDepth(3);
    scene.physics.add.existing(this.sprite);
    const hitSize = CONFIG.TORMENTOR.SIZE;
    this.sprite.body.setSize(hitSize, hitSize);
    this.sprite.body.setOffset(
      (this.sprite.width - hitSize) / 2,
      (this.sprite.height - hitSize) / 2
    );
    this.sprite.body.setCollideWorldBounds(true);

    // Override shadow: sprite is 18x36 scaled 2 = 36x72, origin (0.5, 0.5),
    // so feet are at y + 36. Shadow center at y + 32.
    this.shadowOffsetY = 32;
    if (this.shadow) { this.shadow.setScale(40 / 64, 14 / 64); }

    // Face left by default
    this._facingDir = -1;

    // --- Whip state ---
    // Verlet chain: each point has {x, y, ox, oy} (current + old position).
    // Point 0 is the anchor (red dot on sprite). Points 1..N trail behind.
    const cfg = CONFIG.TORMENTOR;
    this._whipSegs = [];
    for (let i = 0; i < cfg.WHIP_SEGMENTS; i++) {
      this._whipSegs.push({ x, y, ox: x, oy: y });
    }
    this._whipGfx = scene.add.graphics();
    this._whipGfx.setDepth(4);  // above enemy sprite (3)

    // --- Attack state ---
    this.state = STATE.CHASE;
    this.stateUntil = 0;
    this.lastAttackAt = 0;
    // Strike target (snapshot at telegraph start so the strike is dodgeable)
    this._strikeTargetX = 0;
    this._strikeTargetY = 0;
    // Strike start position (whip tip at the moment of striking)
    this._strikeStartX = 0;
    this._strikeStartY = 0;
    // Whether the strike has dealt damage (avoid multi-hit)
    this._strikeHit = false;

    this.enemyType = 'tormentor';
  }

  /** Get the world position of the whip anchor (red dot on the sprite). */
  _whipAnchor() {
    const cfg = CONFIG.TORMENTOR;
    const scale = cfg.SPRITE_SCALE;
    // The sprite is flipped when facing right, so the anchor x flips too
    const flipMul = this.sprite.flipX ? -1 : 1;
    return {
      x: this.sprite.x + cfg.WHIP_ANCHOR_DX * scale * flipMul,
      y: this.sprite.y + cfg.WHIP_ANCHOR_DY * scale,
    };
  }

  /**
   * Update the verlet whip chain. The anchor (segment 0) is pinned to the
   * red dot. Other segments follow via distance constraints, producing a
   * natural trailing motion. During STRIKE, the tip is overridden to lerp
   * toward the strike target.
   */
  _updateWhip() {
    const cfg = CONFIG.TORMENTOR;
    const segs = this._whipSegs;
    const anchor = this._whipAnchor();
    const now = this.scene.time.now;
    const dt = Math.min(this.scene.game.loop.delta / 1000, 0.05);  // clamp dt for stability

    // --- Verlet integration for segments 1..N ---
    // Segment 0 is pinned to the anchor (set directly, no integration).
    for (let i = 1; i < segs.length; i++) {
      const s = segs[i];
      const vx = (s.x - s.ox) * cfg.WHIP_DRAG;
      const vy = (s.y - s.oy) * cfg.WHIP_DRAG;
      s.ox = s.x;
      s.oy = s.y;
      s.x += vx;
      s.y += vy;
    }

    // --- Pin segment 0 to anchor ---
    segs[0].x = anchor.x;
    segs[0].y = anchor.y;
    segs[0].ox = anchor.x;
    segs[0].oy = anchor.y;

    // --- Distance constraints (multiple iterations for stiffness) ---
    for (let iter = 0; iter < 3; iter++) {
      for (let i = 1; i < segs.length; i++) {
        const a = segs[i - 1];
        const b = segs[i];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.max(Math.hypot(dx, dy), 0.001);
        const diff = (dist - cfg.WHIP_SEGMENT_LENGTH) / dist;
        // Don't move the anchor (segment 0); only move b for i==1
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

    // --- State-specific whip behavior ---
    if (this.state === STATE.TELEGRAPH) {
      // Draw the whip back: push segments away from the player
      const player = this.scene.player;
      if (player) {
        const awayX = this.sprite.x - player.sprite.x;
        const awayY = this.sprite.y - player.sprite.y;
        const len = Math.max(Math.hypot(awayX, awayY), 0.001);
        const nx = awayX / len, ny = awayY / len;
        // Push the tip backward, the chain follows via constraints
        const tip = segs[segs.length - 1];
        tip.x += nx * 3;
        tip.y += ny * 3;
      }
    } else if (this.state === STATE.STRIKE) {
      // Lerp the tip from strike-start toward the strike target
      const elapsed = now - (this.stateUntil - cfg.STRIKE_DURATION);
      const t = Math.min(1, elapsed / cfg.STRIKE_DURATION);
      // Ease out — fast at first, decelerating
      const eased = 1 - Math.pow(1 - t, 3);
      const tip = segs[segs.length - 1];
      tip.x = this._strikeStartX + (this._strikeTargetX - this._strikeStartX) * eased;
      tip.y = this._strikeStartY + (this._strikeTargetY - this._strikeStartY) * eased;
      // Pin the tip's old position so it doesn't snap back via verlet
      tip.ox = tip.x;
      tip.oy = tip.y;
    }
  }

  /** Render the whip as a tapered line from anchor to tip. */
  _drawWhip() {
    const cfg = CONFIG.TORMENTOR;
    const g = this._whipGfx;
    g.clear();
    const segs = this._whipSegs;
    if (segs.length < 2) return;

    // Draw segments as connected lines, tapering from thick to thin
    for (let i = 0; i < segs.length - 1; i++) {
      const a = segs[i];
      const b = segs[i + 1];
      const widthRatio = 1 - (i / (segs.length - 1));  // 1 at handle, 0 at tip
      const w = Math.max(1, cfg.WHIP_WIDTH * widthRatio);
      const color = i < segs.length - 2 ? cfg.WHIP_COLOR : cfg.WHIP_TIP_COLOR;
      g.lineStyle(w, color, 1);
      g.lineBetween(a.x, a.y, b.x, b.y);
    }

    // Draw a small circle at the tip for visibility during strikes
    const tip = segs[segs.length - 1];
    g.fillStyle(cfg.WHIP_TIP_COLOR, 1);
    g.fillCircle(tip.x, tip.y, 3);
  }

  /** Check if the whip tip overlaps the player during a strike. */
  _checkStrikeHit() {
    if (this._strikeHit) return;
    const player = this.scene.player;
    if (!player || player.dead) return;
    if (this.scene.time.now < player.invulnUntil) return;

    const tip = this._whipSegs[this._whipSegs.length - 1];
    const dist = Math.hypot(tip.x - player.sprite.x, tip.y - player.sprite.y);
    if (dist < CONFIG.PLAYER.SIZE / 2 + 8) {
      // Hit!
      const kdx = player.sprite.x - tip.x;
      const kdy = player.sprite.y - tip.y;
      const len = Math.max(Math.hypot(kdx, kdy), 1);
      player.takeDamage(CONFIG.TORMENTOR.STRIKE_DAMAGE, { x: kdx / len, y: kdy / len });
      this.scene.persistentHp = player.hp;
      this.scene.events.emit('player-hp-changed', { hp: player.hp, max: player.maxHp });
      this.scene.shake(CONFIG.JUICE.SCREEN_SHAKE.PLAYER_HIT.duration, CONFIG.JUICE.SCREEN_SHAKE.PLAYER_HIT.intensity + 4);
      this.scene.hitStop(80);
      this._strikeHit = true;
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

  updateAI(player, time) {
    if (!player || !player.sprite) return;

    const cfg = CONFIG.TORMENTOR;
    const body = this.sprite.body;
    const dx = player.sprite.x - this.sprite.x;
    const dy = player.sprite.y - this.sprite.y;
    const dist = Math.sqrt(dx * dx + dy * dy);

    // Don't override velocity if being knocked back
    const beingKnockedBack = Math.hypot(body.velocity.x, body.velocity.y) > 80;

    switch (this.state) {
      case STATE.CHASE:
        if (!beingKnockedBack) {
          // Move toward player
          if (dist > 1) {
            body.setVelocity((dx / dist) * this.moveSpeed, (dy / dist) * this.moveSpeed);
          }
          this._updateFacing(dx);
        }
        // Check if in attack range
        if (dist <= cfg.ATTACK_RANGE && time - this.lastAttackAt >= cfg.RECOVERY_DURATION) {
          this._startTelegraph(player, time);
        }
        break;

      case STATE.TELEGRAPH:
        // Stand still while drawing back the whip
        if (!beingKnockedBack) body.setVelocity(0, 0);
        if (time >= this.stateUntil) {
          this._startStrike(player, time);
        }
        break;

      case STATE.STRIKE:
        // Stand still while striking
        if (!beingKnockedBack) body.setVelocity(0, 0);
        this._checkStrikeHit();
        if (time >= this.stateUntil) {
          this._startRecovery(time);
        }
        break;

      case STATE.RECOVERY:
        // Stand still during recovery
        if (!beingKnockedBack) body.setVelocity(0, 0);
        if (time >= this.stateUntil) {
          this.state = STATE.CHASE;
        }
        break;
    }
  }

  /** Begin the telegraph: stop, snapshot the strike target, draw back whip. */
  _startTelegraph(player, time) {
    this.state = STATE.TELEGRAPH;
    this.stateUntil = time + CONFIG.TORMENTOR.TELEGRAPH_DURATION;
    // Snapshot the player's current position as the strike target — the
    // player can dodge by moving during the 500ms telegraph.
    this._strikeTargetX = player.sprite.x;
    this._strikeTargetY = player.sprite.y;
  }

  /** Begin the strike: record the whip tip's start position, set strike timer. */
  _startStrike(player, time) {
    this.state = STATE.STRIKE;
    this.stateUntil = time + CONFIG.TORMENTOR.STRIKE_DURATION;
    // The strike extends from the current tip position toward the target.
    // If the player moved during telegraph, the strike will miss.
    const tip = this._whipSegs[this._whipSegs.length - 1];
    this._strikeStartX = tip.x;
    this._strikeStartY = tip.y;
    this._strikeHit = false;

    // Extend the strike target to full STRIKE_REACH past the start, so the
    // whip travels the full distance even if the player moved away
    const dx = this._strikeTargetX - this._strikeStartX;
    const dy = this._strikeTargetY - this._strikeStartY;
    const len = Math.max(Math.hypot(dx, dy), 0.001);
    this._strikeTargetX = this._strikeStartX + (dx / len) * CONFIG.TORMENTOR.STRIKE_REACH;
    this._strikeTargetY = this._strikeStartY + (dy / len) * CONFIG.TORMENTOR.STRIKE_REACH;
  }

  /** Begin recovery: brief pause before resuming chase. */
  _startRecovery(time) {
    this.state = STATE.RECOVERY;
    this.stateUntil = time + CONFIG.TORMENTOR.RECOVERY_DURATION;
    this.lastAttackAt = time;
  }

  /** Override _refreshColor to use tint (sprite, not circle). */
  _refreshColor() {
    if (this.isFeared) {
      this.sprite.setTint(CONFIG.FEAR.TINT);
    } else if (this.isSlowed) {
      this.sprite.setTint(0x60a5fa);
    } else {
      this.sprite.clearTint();
    }
  }

  /** Override takeDamage to use tint for hit flash. */
  takeDamage(amount, knockbackDir) {
    if (!this.alive) return false;
    this.hp -= amount;
    this._flashTimer = 90;
    this.sprite.setTint(0xffffff);
    if (knockbackDir) {
      const k = CONFIG.TORMENTOR.KNOCKBACK * this.knockbackResist;
      this.sprite.body.setVelocity(knockbackDir.x * k, knockbackDir.y * k);
    }
    if (this.hp <= 0) {
      this.die();
      return true;
    }
    return false;
  }

  /** Override update to also update + draw the whip each frame. */
  update(player, time) {
    super.update(player, time);
    if (this.alive) {
      this._updateWhip();
      this._drawWhip();
    }
  }

  /** Override die to clean up the whip graphics. */
  die() {
    if (!this.alive) return;
    if (this._whipGfx) { this._whipGfx.destroy(); this._whipGfx = null; }
    super.die();
  }

  /** Override destroy to clean up the whip graphics. */
  destroy() {
    if (this._whipGfx) { this._whipGfx.destroy(); this._whipGfx = null; }
    super.destroy();
  }
}
