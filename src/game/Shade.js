/**
 * Shade.js — fast, erratic, ranged enemy.
 * Purple circle. Maintains distance, strafes sideways, fires shadow bolts.
 */

import Enemy from './Enemy.js';
import { CONFIG } from './config.js';

export default class Shade extends Enemy {
  /** Editor metadata — used by entityRegistry to auto-add to the editor palette. */
  static EDITOR_META = { label: 'Shade', color: '#a78bfa', enemyType: 'shade' };

  constructor(scene, x, y) {
    super(scene, x, y, {
      size: CONFIG.SHADE.SIZE,
      color: CONFIG.COLORS.SHADE,
      hitColor: CONFIG.COLORS.SHADE_HIT,
      maxHp: CONFIG.SHADE.MAX_HP,
      contactDamage: CONFIG.SHADE.CONTACT_DAMAGE,
      knockbackResist: 0.7,
      moveSpeed: CONFIG.SHADE.MOVE_SPEED,
    });
    this.lastShotAt = 0;
    this.strafeDir = Math.random() < 0.5 ? -1 : 1;
    this.strafeChangeAt = 0;
    this.enemyType = 'shade';
  }

  updateAI(player, time) {
    if (!player || !player.sprite) return;
    const dx = player.sprite.x - this.sprite.x;
    const dy = player.sprite.y - this.sprite.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < 1) return;

    // Don't override velocity if being knocked back
    const body = this.sprite.body;
    if (Math.hypot(body.velocity.x, body.velocity.y) > 40) return;

    // Movement: maintain preferred distance + strafe
    const nx = dx / dist, ny = dy / dist;
    let radial = 0;
    const pref = CONFIG.SHADE.PREFERRED_DISTANCE, tol = 40;
    if (dist > pref + tol) radial = 1;       // too far, approach
    else if (dist < pref - tol) radial = -1; // too close, retreat

    // Strafe: perpendicular to radial, flip randomly
    if (time > this.strafeChangeAt) {
      if (Math.random() < 0.3) this.strafeDir *= -1;
      this.strafeChangeAt = time + 400 + Math.random() * 600;
    }
    const ss = CONFIG.SHADE.STRAFE_JITTER;
    const sx = -ny * this.strafeDir, sy = nx * this.strafeDir;

    // Combine radial + strafe, normalize, apply speed
    let mvx = nx * radial + sx * ss;
    let mvy = ny * radial + sy * ss;
    const ml = Math.sqrt(mvx * mvx + mvy * mvy);
    if (ml > 0.001) { mvx /= ml; mvy /= ml; }
    const sp = this.moveSpeed;
    body.setVelocity(mvx * sp, mvy * sp);

    // Shooting: fire shadow bolt at player on cooldown
    if (time - this.lastShotAt >= CONFIG.SHADE.SHOOT_COOLDOWN) {
      this.lastShotAt = time;
      const adx = player.sprite.x - this.sprite.x;
      const ady = player.sprite.y - this.sprite.y;
      const al = Math.sqrt(adx * adx + ady * ady);
      if (al > 1 && this.scene.spawnEnemyProjectile) {
        this.scene.spawnEnemyProjectile('shadow_bolt', this.sprite.x, this.sprite.y, adx / al, ady / al);
      }
    }
  }
}
