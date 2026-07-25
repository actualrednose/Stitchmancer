import Phaser from 'phaser';
import { CONFIG, hexToInt } from './config.js';
import { GraftManager, SLOT } from './systems/GraftManager.js';
import audio from './AudioManager.js';

const BODY_LAYOUT = {
  torso:    { texture: 'player-torso', w: 38, h: 38, dx: 0,   dy: 2,   scale: 2.1 },
  head:     { texture: 'player-head',  w: 24, h: 24, dx: 0,   dy: -24, scale: 1.3 },
  // dx/dy account for transparent padding in the 18×18 sprites so visible edges touch.
  // Arm content: x=4-10 in 18px sprite (7px wide), center at x=7, sprite center at x=9
  ﻿// Torso content: x=2-16 (15px), right edge at x=16
  armLeft:  { texture: 'player-arm',   w: 14, h: 28, dx: -22, dy: -10,  scale: 1.6 },
  armRight: { texture: 'player-arm',   w: 14, h: 28, dx: 22,  dy: -10,  scale: 1.6 },
  // Leg content starts at y=0 in sprite, torso content ends at y=15 (center y=9)
  legLeft:  { texture: 'player-leg',   w: 16, h: 22, dx: -10, dy: 15,  scale: 1.7 },
  legRight: { texture: 'player-leg',   w: 16, h: 22, dx: 10,  dy: 15,  scale: 1.7 },
};
const DEFAULT_TINT = { torso: 0xffffff, head: 0xffffff, armLeft: 0xffffff, armRight: 0xffffff, legLeft: 0xffffff, legRight: 0xffffff };
const SLOT_TO_PART = { HEAD: 'head', ARM_LEFT: 'armLeft', ARM_RIGHT: 'armRight', LEG_LEFT: 'legLeft', LEG_RIGHT: 'legRight' };

export default class Player {
  constructor(scene, x, y) {
    this.scene = scene;
    const torsoLayout = BODY_LAYOUT.torso;
    this.sprite = scene.add.rectangle(x, y, torsoLayout.w, torsoLayout.h, 0xffffff, 0);
    scene.physics.add.existing(this.sprite);
    this.sprite.body.setSize(torsoLayout.w, torsoLayout.h);

    // Drop shadow: soft radial-gradient ellipse beneath the player's feet.
    // Uses the 'soft-shadow' texture (64x64 canvas with radial gradient
    // from solid black center to transparent edge) created by GameScene.
    // Scaled to 44x14 to match the player's footprint. Depth 1.5 — above
    // the floor (depth 1) but below the torso (depth 3) and limbs (depth 4).
    // Y offset = +46: legs extend from y+15 to y+52 (dy=15, h=22*scale 1.7
    // = 37.4), so feet are at y+52. Shadow center at y+46 places the top of
    // the ellipse just above the feet.
    this.shadow = scene.add.image(x, y + 46, 'soft-shadow');
    this.shadow.setScale(44 / 64, 14 / 64);  // 64 = source texture size
    this.shadow.setAlpha(0.5);
    this.shadow.setDepth(1.5);

    this.bodyParts = {};
    for (const [key, layout] of Object.entries(BODY_LAYOUT)) {
      const sprite = scene.add.sprite(x, y, layout.texture);
      sprite.setScale(layout.scale);
      sprite.setTint(DEFAULT_TINT[key] || 0xffffff);
      sprite.setDepth(key === 'torso' ? 3 : 4);
      this.bodyParts[key] = { sprite, layout, defaultTint: DEFAULT_TINT[key] || 0xffffff };
    }
    this.label = scene.add.text(x, y, 'STITCHER', { fontFamily: 'Courier New, monospace', fontSize: '10px', color: '#52525b' }).setOrigin(0.5).setDepth(6);
    this.aimLine = scene.add.graphics(); this.aimLine.setDepth(5);
    this.attackGfx = scene.add.graphics(); this.attackGfx.setDepth(5);
    this.cursors = scene.input.keyboard.createCursorKeys();
    this.keys = scene.input.keyboard.addKeys('W,A,S,D,Q,E');
    this.facing = { x: 1, y: 0, angle: 0 };
    this.grafts = new GraftManager();
    this.baseMaxHp = CONFIG.PLAYER.MAX_HP; this.maxHp = this.baseMaxHp; this.hp = this.maxHp;
    this.invulnUntil = 0; this.dead = false;
    this.arms = { left: { lastAttackAt: 0, attackActiveUntil: 0, attackHitSet: new Set(), side: -1 }, right: { lastAttackAt: 0, attackActiveUntil: 0, attackHitSet: new Set(), side: 1 } };
    this._walkPhase = 0; this._armSwing = { left: 0, right: 0 };
    this._healOnHit = false; this._healOnHitAmount = 0;  // Shambler Arm
    this._swingDamageMult = 1;  // Per-swing damage multiplier (Rat Claw = 0.5)
    this._leapState = { left: { until: 0, lastAt: 0, dx: 0, dy: 0 }, right: { until: 0, lastAt: 0, dx: 0, dy: 0 } };  // Shambler Leg
    // Maiden Arm: spinning mace state
    this._maceSpinUntil = 0;      // timestamp when the current spin ends
    this._macePhase = 0;          // current spin angle (radians)
    this._maceSprite = null;      // mace sprite (created on first spin)
    this._maceHitTracker = {};    // enemy.id → lastHitAt timestamp (per-enemy cooldown)
    this.godMode = false;  // Debug god mode
    // Restore god mode from previous room if it was active
    if (scene.persistentGodMode) this.godMode = scene.persistentGodMode;
    this._keyQHandler = () => this.tryAttack('left'); this._keyEHandler = () => this.tryAttack('right');
    scene.input.keyboard.on('keydown-Q', this._keyQHandler); scene.input.keyboard.on('keydown-E', this._keyEHandler);

    // Shambler Leg leap: Shift = left leg, Ctrl = right leg
    this._keyShiftHandler = () => this._tryLeap('left');
    this._keyCtrlHandler = () => this._tryLeap('right');
    scene.input.keyboard.on('keydown-SHIFT', this._keyShiftHandler);
    scene.input.keyboard.on('keydown-CTRL', this._keyCtrlHandler);

    // Shambler Head consume: H
    this._keyHHandler = () => this._tryConsume();
    scene.input.keyboard.on('keydown-H', this._keyHHandler);

    // Debug god mode toggle: P (persists across rooms via persistentGodMode)
    scene.input.keyboard.on('keydown-P', () => {
      this.godMode = !this.godMode;
      if (this.scene) this.scene.persistentGodMode = this.godMode;
      console.log('[Stitchmancer] God mode:', this.godMode);
    });

    this._emitGraftsChanged();
  }
  get x() { return this.sprite.x; } get y() { return this.sprite.y; }
  isAttacking(which) { const now = this.scene.time.now; if (which) return now < this.arms[which].attackActiveUntil; return now < this.arms.left.attackActiveUntil || now < this.arms.right.attackActiveUntil; }
  tryAttack(which) {
    if (this.dead || this._destroyed) return;
    if (this.scene.paused) return;
    const arm = this.arms[which]; if (!arm) return; const now = this.scene.time.now;
    // Clear per-swing state so it only applies during the swing that set it.
    // Shambler Arm sets _healOnHit; Rat Claw sets _swingDamageMult. Without
    // clearing, these leak into subsequent swings from other arm grafts.
    this._healOnHit = false; this._healOnHitAmount = 0;
    this._swingDamageMult = 1;
    const ability = this.grafts.getArmAbility(which);
    if (ability) {
      if (now - arm.lastAttackAt < ability.cooldown) return;
      arm.lastAttackAt = now; arm.attackActiveUntil = now + CONFIG.PLAYER.ATTACK_DURATION;
      arm.attackHitSet.clear();  // clear so each swing can hit enemies fresh
      ability.fire(this, this.scene, this.facing); audio.play('shoot'); return;
    }
    if (now - arm.lastAttackAt < CONFIG.PLAYER.ATTACK_COOLDOWN) return;
    arm.lastAttackAt = now; arm.attackActiveUntil = now + CONFIG.PLAYER.ATTACK_DURATION; arm.attackHitSet.clear(); audio.play('hit');
  }

  /** Shambler Leg leap — dash in facing direction. */
  _tryLeap(which) {
    if (this.dead || this._destroyed) return;
    if (this.scene.paused) return;
    const slot = which === 'left' ? SLOT.LEG_LEFT : SLOT.LEG_RIGHT;
    const leg = this.grafts.getPart(slot);
    if (!leg || !leg.leap) return;
    const now = this.scene.time.now;
    const ls = this._leapState[which];
    if (now < ls.lastAt + leg.leap.cooldown) return;
    ls.lastAt = now;
    ls.until = now + leg.leap.duration;
    ls.dx = this.facing.x; ls.dy = this.facing.y;
    this.sprite.body.setVelocity(ls.dx * leg.leap.speed, ls.dy * leg.leap.speed);
  }

  /** Shambler Head consume — eat a nearby dropped graft for HP. */
  _tryConsume() {
    if (this.dead || this._destroyed) return;
    if (this.scene.paused) return;
    const head = this.grafts.getPart(SLOT.HEAD);
    if (!head || !head.consume) return;
    if (this.hp >= this.maxHp) return;
    // Find nearest pickup within range
    const pickups = this.scene.pickups;
    if (!pickups) return;
    let nearest = null, nearestDist = 80;
    for (const p of pickups) {
      if (p.collected) continue;
      const d = Math.hypot(p.x - this.sprite.x, p.y - this.sprite.y);
      if (d < nearestDist) { nearest = p; nearestDist = d; }
    }
    if (!nearest) return;
    // Consume it: destroy the pickup, heal the player
    nearest.collected = true;
    if (nearest.destroy) nearest.destroy();
    const idx = pickups.indexOf(nearest);
    if (idx >= 0) pickups.splice(idx, 1);
    // Also remove from room persistent list
    const room = this.scene.currentRoom;
    if (room && room.droppedPickups) {
      const i = room.droppedPickups.findIndex(s => s.x === nearest.x && s.y === nearest.y);
      if (i >= 0) room.droppedPickups.splice(i, 1);
    }
    this.hp = Math.min(this.maxHp, this.hp + head.consume.healAmount);
    if (this.scene?.events) this.scene.events.emit('player-hp-changed', { hp: this.hp, max: this.maxHp });
    audio.play('graftPickup');
  }
  equipGraft(part) { const prev = this.grafts.equip(part); this._applyStatMods(); this._refreshGraftIndicators(); this._emitGraftsChanged(); return prev; }
  _applyStatMods() { const mods = this.grafts.getStatMods(); const oldMaxHp = this.maxHp; this.maxHp = this.baseMaxHp + mods.maxHpBonus; if (this.maxHp > oldMaxHp) this.hp += (this.maxHp - oldMaxHp); this.hp = Math.min(this.hp, this.maxHp); if (this.scene?.events) this.scene.events.emit('player-hp-changed', { hp: this.hp, max: this.maxHp }); }
  get moveSpeed() { return CONFIG.PLAYER.MOVE_SPEED * this.grafts.getStatMods().moveSpeedMult; }
  get attackDamageMult() { return this.grafts.getStatMods().attackDamageMult; }
  get attackCooldownMult() { return this.grafts.getStatMods().attackCooldownMult; }
  get attackRangeMult() { return this.grafts.getStatMods().attackRangeMult; }
  get damageTakenMult() { return this.grafts.getStatMods().damageTakenMult; }
  get trapDamageMult() { return this.grafts.getStatMods().trapDamageMult; }
  get thornsDamage() { return this.grafts.getStatMods().thornsDamage; }
  _refreshGraftIndicators() {
    for (const [slot, partKey] of Object.entries(SLOT_TO_PART)) {
      const bp = this.bodyParts[partKey];
      if (!bp) continue;
      const g = this.grafts.getPart(slot);
      if (g) {
        // Swap sprite texture if the graft has a custom sprite
        if (g.sprite && this.scene.textures.exists(g.sprite)) {
          bp.sprite.setTexture(g.sprite);
          // Custom sprites have their own colors — don't tint them.
          // Clear any previous tint so the sprite renders with its native colors.
          bp.sprite.clearTint();
        } else {
          // No custom sprite — tint the default body part with the graft's color
          bp.sprite.setTexture(bp.layout.texture);
          bp.sprite.setTint(hexToInt(g.color));
        }
      } else {
        // Revert to default texture and tint
        bp.sprite.setTexture(bp.layout.texture);
        bp.sprite.setTint(bp.defaultTint);
      }
    }
  }
  _emitGraftsChanged() { if (this.scene?.events) this.scene.events.emit('grafts-changed', { left: this.grafts.getPart(SLOT.ARM_LEFT), right: this.grafts.getPart(SLOT.ARM_RIGHT), head: this.grafts.getPart(SLOT.HEAD), leftLeg: this.grafts.getPart(SLOT.LEG_LEFT), rightLeg: this.grafts.getPart(SLOT.LEG_RIGHT) }); }

  /**
   * Return cooldown state for each graft slot, for the UI to render as bars.
   * Each entry has:
   *   - ready:     boolean — true if the ability is ready to use right now
   *   - remaining: ms remaining until ready (0 if ready)
   *   - total:     ms total cooldown duration (for bar fill ratio)
   * Returns null for slots with no graft, or grafts without an ability
   * (e.g. stat-only heads like Demon Eyes / Stone Face).
   */
  getCooldownState() {
    const now = this.scene.time.now;
    const out = {};

    // Arms — Q (left) and E (right)
    for (const which of ['left', 'right']) {
      const arm = this.arms[which];
      const ability = this.grafts.getArmAbility(which);
      if (!ability) {
        // Default melee attack — every player has this even with no arm graft
        const total = CONFIG.PLAYER.ATTACK_COOLDOWN;
        const elapsed = now - arm.lastAttackAt;
        const remaining = Math.max(0, total - elapsed);
        out[which === 'left' ? 'armLeft' : 'armRight'] = {
          ready: remaining <= 0,
          remaining,
          total,
        };
      } else {
        const total = ability.cooldown;
        const elapsed = now - arm.lastAttackAt;
        const remaining = Math.max(0, total - elapsed);
        out[which === 'left' ? 'armLeft' : 'armRight'] = {
          ready: remaining <= 0,
          remaining,
          total,
        };
      }
    }

    // Legs — Shift (left) and Ctrl (right). Only Shambler Leg has leap.
    for (const which of ['left', 'right']) {
      const slot = which === 'left' ? SLOT.LEG_LEFT : SLOT.LEG_RIGHT;
      const leg = this.grafts.getPart(slot);
      if (!leg || !leg.leap) {
        out[which === 'left' ? 'legLeft' : 'legRight'] = null;
        continue;
      }
      const ls = this._leapState[which];
      const total = leg.leap.cooldown;
      const elapsed = now - ls.lastAt;
      const remaining = Math.max(0, total - elapsed);
      out[which === 'left' ? 'legLeft' : 'legRight'] = {
        ready: remaining <= 0,
        remaining,
        total,
      };
    }

    // Head — Shambler Head's consume has no cooldown (it's instant), but
    // if a future head ability has one, wire it up here. For now, return
    // null so the UI doesn't draw a bar for heads.
    out.head = null;

    return out;
  }

  takeDamage(amount, knockbackDir) {
    if (this.dead) return false;
    if (this.godMode) return false;  // god mode = invincible
    const now = this.scene.time.now; if (now < this.invulnUntil) return false;
    const actualDamage = Math.round(amount * this.damageTakenMult); this.hp = Math.max(0, this.hp - actualDamage); this.invulnUntil = now + CONFIG.PLAYER.INVULN_AFTER_HIT;
    const flashTint = hexToInt(CONFIG.COLORS.PLAYER_HIT); for (const bp of Object.values(this.bodyParts)) bp.sprite.setTint(flashTint); this._flashTimer = 120;
    if (knockbackDir) { const k = CONFIG.PLAYER.KNOCKBACK; this.sprite.body.setVelocity(knockbackDir.x * k, knockbackDir.y * k); }
    if (this.hp <= 0) this.die(); return true;
  }
  die() { if (this.dead) return; this.dead = true; this.sprite.body.setVelocity(0, 0); for (const bp of Object.values(this.bodyParts)) bp.sprite.setTint(0x52525b); if (this.scene.onPlayerDeath) this.scene.onPlayerDeath(); }
  update() {
    if (this.dead) { const px = this.sprite.x, py = this.sprite.y, fd = this.facing.x < 0 ? 1 : -1; this.label.x = px; this.label.y = py + 48; if (this.shadow && this.shadow.active) { this.shadow.x = px; this.shadow.y = py + 46; } for (const bp of Object.values(this.bodyParts)) { bp.sprite.x = px + bp.layout.dx; bp.sprite.y = py + bp.layout.dy; bp.sprite.setOrigin(0.5, 0.5); bp.sprite.setRotation(0); bp.sprite.setScale(bp.layout.scale * fd, bp.layout.scale); } this.aimLine.clear(); this.attackGfx.clear(); return; }
    const pointer = this.scene.input.activePointer, px = this.sprite.x, py = this.sprite.y;
    // Update shadow position to follow the player
    if (this.shadow && this.shadow.active) { this.shadow.x = px; this.shadow.y = py + 46; }
    let dx = 0, dy = 0;
    if (this.keys.A.isDown || this.cursors.left.isDown) dx -= 1; if (this.keys.D.isDown || this.cursors.right.isDown) dx += 1;
    if (this.keys.W.isDown || this.cursors.up.isDown) dy -= 1; if (this.keys.S.isDown || this.cursors.down.isDown) dy += 1;
    if (dx !== 0 || dy !== 0) { const len = Math.sqrt(dx * dx + dy * dy); dx /= len; dy /= len; }
    const body = this.sprite.body, cs = Math.hypot(body.velocity.x, body.velocity.y);
    const ms = this.godMode ? this.moveSpeed * 3 : this.moveSpeed;
    const isMoving = (dx !== 0 || dy !== 0);
    // Check if currently leaping (Shambler Leg)
    const now = this.scene.time.now;
    let isLeaping = false;
    for (const which of ['left', 'right']) {
      const ls = this._leapState[which];
      if (now < ls.until) {
        isLeaping = true;
        // Maintain leap velocity
        const leg = this.grafts.getPart(which === 'left' ? SLOT.LEG_LEFT : SLOT.LEG_RIGHT);
        if (leg && leg.leap) {
          body.setVelocity(ls.dx * leg.leap.speed, ls.dy * leg.leap.speed);
        }
      }
    }
    if (!isLeaping) {
      if (cs < ms * 0.5) body.setVelocity(dx * ms, dy * ms); else { body.velocity.x *= 0.88; body.velocity.y *= 0.88; }
    }
    if (isMoving) this._walkPhase += this.scene.game.loop.delta / 1000 * 8; else this._walkPhase *= 0.85;
    const walkSwing = Math.sin(this._walkPhase) * 0.5;
    for (const which of ['left', 'right']) { const arm = this.arms[which]; if (now < arm.attackActiveUntil) { const td = CONFIG.PLAYER.ATTACK_DURATION, el = td - (arm.attackActiveUntil - now), pr = Math.min(1, el / (td * 0.5)); if (pr < 0.5) this._armSwing[which] = pr * 2; else this._armSwing[which] = (1 - (pr - 0.5) * 2); } else this._armSwing[which] *= 0.8; }
    const facingDir = this.facing.x < 0 ? 1 : -1;
    this.label.x = px; this.label.y = py + 48;
    for (const [key, bp] of Object.entries(this.bodyParts)) {
      const { layout, sprite } = bp; sprite.x = px + layout.dx; sprite.y = py + layout.dy;
      if (key === 'legLeft' || key === 'legRight') { sprite.setOrigin(0.5, 0); const sign = key === 'legLeft' ? 1 : -1; sprite.setRotation(sign * walkSwing); sprite.setScale(layout.scale * facingDir, layout.scale); }
      else if (key === 'armLeft' || key === 'armRight') { sprite.setOrigin(0.5, 0); const swing = this._armSwing[key === 'armLeft' ? 'left' : 'right']; const ta = this.facing.angle - Math.PI / 2; sprite.setRotation(ta * swing); sprite.setScale(layout.scale * facingDir, layout.scale); }
      else { sprite.setOrigin(0.5, 0.5); sprite.setRotation(0); sprite.setScale(layout.scale * facingDir, layout.scale); }
    }
    const aimDx = pointer.worldX - px, aimDy = pointer.worldY - py, aimLen = Math.sqrt(aimDx * aimDx + aimDy * aimDy);
    if (aimLen > 0.1) { const nx = aimDx / aimLen, ny = aimDy / aimLen; this.facing = { x: nx, y: ny, angle: Math.atan2(ny, nx) }; this.aimLine.clear(); const yellow = hexToInt(CONFIG.COLORS.PLAYER_AIM); this.aimLine.lineStyle(3, yellow, 1); this.aimLine.lineBetween(px, py, px + nx * CONFIG.PLAYER.AIM_LINE_LENGTH, py + ny * CONFIG.PLAYER.AIM_LINE_LENGTH); this.aimLine.fillStyle(yellow, 1); this.aimLine.fillCircle(px + nx * CONFIG.PLAYER.AIM_LINE_LENGTH, py + ny * CONFIG.PLAYER.AIM_LINE_LENGTH, 5); }
    if (this._flashTimer && this._flashTimer > 0) { this._flashTimer -= this.scene.game.loop.delta; if (this._flashTimer <= 0) { this._flashTimer = 0; this._refreshGraftIndicators(); } }
    this._updateAttack();
    this._updateMaceSpin();
  }
  _updateAttack() {
    this.attackGfx.clear();
    for (const which of ['left', 'right']) {
      const arm = this.arms[which]; if (this.scene.time.now >= arm.attackActiveUntil) continue;
      const tilt = (which === 'left' ? -1 : 1) * (CONFIG.PLAYER.ATTACK_ARC * 0.25);
      const centerAngle = this.facing.angle + tilt, halfArc = CONFIG.PLAYER.ATTACK_ARC / 2;
      const startAngle = centerAngle - halfArc, endAngle = centerAngle + halfArc;
      const arcColor = hexToInt(CONFIG.COLORS.ATTACK), range = CONFIG.PLAYER.ATTACK_RANGE * this.attackRangeMult;
      this.attackGfx.fillStyle(arcColor, 0.4); this.attackGfx.beginPath(); this.attackGfx.moveTo(this.sprite.x, this.sprite.y);
      this.attackGfx.arc(this.sprite.x, this.sprite.y, range, startAngle, endAngle, false); this.attackGfx.closePath(); this.attackGfx.fillPath();
      const enemies = this.scene.enemies; if (!enemies) continue;
      for (const enemy of enemies) {
        if (!enemy.alive || arm.attackHitSet.has(enemy)) continue;
        const edx = enemy.x - this.sprite.x, edy = enemy.y - this.sprite.y, dist = Math.sqrt(edx * edx + edy * edy);
        if (dist > range + enemy.size / 2) continue;
        if (dist >= 1) { const ate = Math.atan2(edy, edx); let diff = ate - centerAngle; while (diff > Math.PI) diff -= Math.PI * 2; while (diff < -Math.PI) diff += Math.PI * 2; if (Math.abs(diff) > halfArc) continue; }
        const kbx = edx / Math.max(dist, 1), kby = edy / Math.max(dist, 1);
        // God mode = instakill; otherwise normal damage.
        // _swingDamageMult is set by abilities like Rat Claw (0.5 = half damage).
        const baseDmg = this.godMode ? 99999 : CONFIG.PLAYER.ATTACK_DAMAGE * this.attackDamageMult;
        const dmg = this.godMode ? 99999 : Math.round(baseDmg * (this._swingDamageMult || 1));
        enemy.takeDamage(dmg, { x: kbx, y: kby });
        arm.attackHitSet.add(enemy);
        // Shambler Arm: heal on hit
        if (this._healOnHit && this._healOnHitAmount > 0) {
          this.hp = Math.min(this.maxHp, this.hp + this._healOnHitAmount);
          if (this.scene?.events) this.scene.events.emit('player-hp-changed', { hp: this.hp, max: this.maxHp });
        }
        // Maiden Head: 20% chance to fear the enemy on melee hit
        const head = this.grafts.getPart(SLOT.HEAD);
        if (head && head.fearOnHit && enemy.alive) {
          if (Math.random() < head.fearOnHit.chance) {
            enemy.applyFear(head.fearOnHit.duration);
          }
        }
      }
    }
  }
  /**
   * Start the spinning mace (Maiden Arm ability). Creates a mace sprite that
   * orbits the player for SPIN_DURATION, dealing damage to enemies on contact.
   * The flail sprite on the equipped arm is hidden during the spin (the mace
   * is "in use" orbiting the player) and restored when the spin ends.
   */
  _startMaceSpin() {
    const cfg = CONFIG.PLAYER_MACE;
    this._maceSpinUntil = this.scene.time.now + cfg.SPIN_DURATION;
    this._maceHitTracker = {};  // reset per-enemy hit cooldowns

    // Find which arm slot has the Maiden Arm graft and hide that body part
    // (the mace is now orbiting the player, not attached to the arm)
    this._hiddenArmPart = null;
    for (const which of ['left', 'right']) {
      const slot = which === 'left' ? SLOT.ARM_LEFT : SLOT.ARM_RIGHT;
      const part = this.grafts.getPart(slot);
      if (part && part.id === 'maiden_arm') {
        const partKey = which === 'left' ? 'armLeft' : 'armRight';
        this._hiddenArmPart = this.bodyParts[partKey];
        if (this._hiddenArmPart && this._hiddenArmPart.sprite) {
          this._hiddenArmPart.sprite.setVisible(false);
        }
        break;
      }
    }

    // Create the mace sprite if it doesn't exist yet
    if (!this._maceSprite || !this._maceSprite.active) {
      this._maceSprite = this.scene.add.sprite(this.sprite.x, this.sprite.y, 'maiden_flail');
      this._maceSprite.setScale(cfg.SCALE);
      this._maceSprite.setDepth(5);  // above player limbs
    }
    this._maceSprite.setVisible(true);
  }

  /** Update the spinning mace position + check enemy hits. Called from update(). */
  _updateMaceSpin() {
    if (this.scene.time.now >= this._maceSpinUntil) {
      // Spin ended — hide the orbiting mace
      if (this._maceSprite && this._maceSprite.active) {
        this._maceSprite.setVisible(false);
      }
      // Restore the arm body part that was hidden during the spin
      if (this._hiddenArmPart && this._hiddenArmPart.sprite) {
        this._hiddenArmPart.sprite.setVisible(true);
        this._hiddenArmPart = null;
      }
      return;
    }

    const cfg = CONFIG.PLAYER_MACE;
    const dt = this.scene.game.loop.delta / 1000;
    this._macePhase += cfg.SPIN_SPEED * dt;

    // Position the mace orbiting the player
    const mx = this.sprite.x + Math.cos(this._macePhase) * cfg.SPIN_RADIUS;
    const my = this.sprite.y + Math.sin(this._macePhase) * cfg.SPIN_RADIUS;
    if (this._maceSprite && this._maceSprite.active) {
      this._maceSprite.x = mx;
      this._maceSprite.y = my;
      // Rotate mace to point outward from player
      this._maceSprite.setRotation(this._macePhase - Math.PI / 2);
    }

    // Check enemy hits
    const enemies = this.scene.enemies;
    if (!enemies) return;
    const now = this.scene.time.now;
    for (const enemy of enemies) {
      if (!enemy.alive) continue;
      const dist = Math.hypot(enemy.x - mx, enemy.y - my);
      if (dist > (enemy.size || 36) / 2 + 14) continue;  // 14 = mace visual radius

      // Per-enemy cooldown check
      const lastHit = this._maceHitTracker[enemy.id] || 0;
      if (now < lastHit + cfg.HIT_COOLDOWN) continue;
      this._maceHitTracker[enemy.id] = now;

      // Deal damage
      const dmg = this.godMode ? 99999 : Math.round(cfg.DAMAGE * this.attackDamageMult);
      const kdx = enemy.x - mx, kdy = enemy.y - my;
      const len = Math.max(Math.hypot(kdx, kdy), 1);
      enemy.takeDamage(dmg, { x: kdx / len, y: kdy / len });
    }
  }

  destroy() {
    this._destroyed = true;
    if (this._keyQHandler) this.scene.input.keyboard.off('keydown-Q', this._keyQHandler);
    if (this._keyEHandler) this.scene.input.keyboard.off('keydown-E', this._keyEHandler);
    if (this._keyShiftHandler) this.scene.input.keyboard.off('keydown-SHIFT', this._keyShiftHandler);
    if (this._keyCtrlHandler) this.scene.input.keyboard.off('keydown-CTRL', this._keyCtrlHandler);
    if (this._keyHHandler) this.scene.input.keyboard.off('keydown-H', this._keyHHandler);
    this.aimLine.destroy(); this.attackGfx.destroy(); this.label.destroy(); this.sprite.destroy();
    if (this._maceSprite && this._maceSprite.active) this._maceSprite.destroy();
    if (this.shadow && this.shadow.active) this.shadow.destroy();
    for (const bp of Object.values(this.bodyParts || {})) { if (bp.sprite && bp.sprite.active) bp.sprite.destroy(); }
  }
}
