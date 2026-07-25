import Enemy from './Enemy.js';
import Crawler from './Crawler.js';
import { CONFIG } from './config.js';
import audio from './AudioManager.js';
const STATE = { IDLE: 'idle', TELEGRAPH: 'telegraph', CHARGING: 'charging', ATTACK_RECOVERY: 'recovery' };
export default class Boss extends Enemy {
  /** Editor metadata — used by entityRegistry to auto-add to the editor palette. */
  static EDITOR_META = { label: 'Boss (The Maw)', color: '#dc2626', enemyType: 'boss' };

  constructor(scene, x, y) {
    super(scene, x, y, { size: CONFIG.BOSS.SIZE, color: '#dc2626', hitColor: '#fecaca', maxHp: CONFIG.BOSS.MAX_HP, contactDamage: CONFIG.BOSS.CONTACT_DAMAGE, knockbackResist: CONFIG.BOSS.KNOCKBACK_RESIST, moveSpeed: CONFIG.BOSS.MOVE_SPEED });
    this.isBoss = true; this.state = STATE.IDLE; this.phase = 1; this.lastAttackAt = scene.time.now; this.attackCount = 0; this.stateUntil = 0;
    this.chargeDirX = 0; this.chargeDirY = 0; this.telegraphGfx = scene.add.graphics();
    this.hpBarBg = scene.add.rectangle(x, y - CONFIG.BOSS.SIZE / 2 - 16, CONFIG.BOSS.SIZE + 8, 8, 0x27272a); this.hpBarBg.setStrokeStyle(1, 0x000000, 0.5);
    this.hpBarFg = scene.add.rectangle(x - CONFIG.BOSS.SIZE / 2, y - CONFIG.BOSS.SIZE / 2 - 16, CONFIG.BOSS.SIZE, 6, 0xdc2626); this.hpBarFg.setOrigin(0, 0.5);
    audio.play('bossRoar');
  }
  die() { if (!this.alive) return; this.alive = false; this.telegraphGfx.destroy(); this.hpBarBg.destroy(); this.hpBarFg.destroy(); this.sprite.destroy(); if (this.shadow && this.shadow.active) this.shadow.destroy(); if (this.scene.onBossKilled) this.scene.onBossKilled(this); }
  destroy() { if (this.telegraphGfx) this.telegraphGfx.destroy(); if (this.hpBarBg && this.hpBarBg.active) this.hpBarBg.destroy(); if (this.hpBarFg && this.hpBarFg.active) this.hpBarFg.destroy(); if (this.sprite && this.sprite.active) this.sprite.destroy(); if (this.shadow && this.shadow.active) this.shadow.destroy(); }
  updateAI(player, time) {
    if (!player || !player.sprite) return;
    const hpFrac = this.hp / this.maxHp;
    if (this.phase === 1 && hpFrac < CONFIG.BOSS.PHASE_THRESHOLDS[0]) { this.phase = 2; audio.play('bossRoar'); }
    else if (this.phase === 2 && hpFrac < CONFIG.BOSS.PHASE_THRESHOLDS[1]) { this.phase = 3; audio.play('bossRoar'); }
    switch (this.state) {
      case STATE.IDLE: this._updateIdle(player, time); break;
      case STATE.TELEGRAPH: this._updateTelegraph(player, time); break;
      case STATE.CHARGING: this._updateCharging(player, time); break;
      case STATE.ATTACK_RECOVERY: this._updateRecovery(player, time); break;
    }
    this._updateHpBar();
  }
  _updateIdle(player, time) { const dx = player.sprite.x - this.sprite.x, dy = player.sprite.y - this.sprite.y, dist = Math.sqrt(dx * dx + dy * dy); const body = this.sprite.body; if (dist > 1 && Math.hypot(body.velocity.x, body.velocity.y) < 40) body.setVelocity((dx / dist) * this.moveSpeed, (dy / dist) * this.moveSpeed); if (time - this.lastAttackAt >= this._attackInterval()) this._startNextAttack(player, time); }
  _updateTelegraph(player, time) { this.sprite.body.setVelocity(0, 0); this.telegraphGfx.clear(); const tx = this.chargeTargetX, ty = this.chargeTargetY, sx = this.sprite.x, sy = this.sprite.y; this.telegraphGfx.lineStyle(4, 0xfca5a5, 0.7); this.telegraphGfx.lineBetween(sx, sy, tx, ty); this.telegraphGfx.fillStyle(0xfca5a5, 0.5); this.telegraphGfx.fillCircle(tx, ty, 16); if (time >= this.stateUntil) { this.state = STATE.CHARGING; this.stateUntil = time + CONFIG.BOSS.CHARGE_DURATION; const cdx = tx - sx, cdy = ty - sy, clen = Math.max(Math.sqrt(cdx * cdx + cdy * cdy), 0.001); this.chargeDirX = cdx / clen; this.chargeDirY = cdy / clen; this.sprite.body.setVelocity(this.chargeDirX * CONFIG.BOSS.CHARGE_SPEED, this.chargeDirY * CONFIG.BOSS.CHARGE_SPEED); this.telegraphGfx.clear(); } }
  _updateCharging(player, time) { if (time >= this.stateUntil) { this.sprite.body.setVelocity(0, 0); this.state = STATE.ATTACK_RECOVERY; this.stateUntil = time + 300; } else { this.sprite.body.setVelocity(this.chargeDirX * CONFIG.BOSS.CHARGE_SPEED, this.chargeDirY * CONFIG.BOSS.CHARGE_SPEED); } }
  _updateRecovery(player, time) { this.sprite.body.setVelocity(0, 0); if (time >= this.stateUntil) { this.state = STATE.IDLE; this.lastAttackAt = time; } }
  _startNextAttack(player, time) { this.attackCount++; if (this.attackCount % CONFIG.BOSS.SUMMON_INTERVAL === 0) this._doSummon(player, time); else if (Math.random() < 0.5) this._startCharge(player, time); else this._doSpitVolley(player, time); }
  _startCharge(player, time) { this.chargeTargetX = player.sprite.x; this.chargeTargetY = player.sprite.y; this.state = STATE.TELEGRAPH; this.stateUntil = time + CONFIG.BOSS.TELEGRAPH_DURATION; audio.play('bossCharge'); }
  _doSpitVolley(player, time) { const count = CONFIG.BOSS.SPIT_PROJECTILE_COUNT; for (let i = 0; i < count; i++) { const a = (i / count) * Math.PI * 2; if (this.scene.spawnEnemyProjectile) this.scene.spawnEnemyProjectile('boss_spit', this.sprite.x, this.sprite.y, Math.cos(a), Math.sin(a)); } this.state = STATE.ATTACK_RECOVERY; this.stateUntil = time + 400; }
  _doSummon(player, time) { const count = CONFIG.BOSS.SUMMON_COUNT; for (let i = 0; i < count; i++) { const a = Math.random() * Math.PI * 2, d = 80 + Math.random() * 40; const sx = this.sprite.x + Math.cos(a) * d, sy = this.sprite.y + Math.sin(a) * d; const c = new Crawler(this.scene, sx, sy); this.scene.enemies.push(c); if (this.scene.walls) c.registerCollider(this.scene.physics.add.collider(c.sprite, this.scene.walls)); if (this.scene.player) { const oc = this.scene.physics.add.overlap(this.scene.player.sprite, c.sprite, () => { if (!c.alive || this.scene.player.dead) return; const now = this.scene.time.now; if (now < this.scene.player.invulnUntil) return; const kdx = this.scene.player.sprite.x - c.x, kdy = this.scene.player.sprite.y - c.y, len = Math.max(Math.hypot(kdx, kdy), 1); this.scene.player.takeDamage(c.contactDamage, { x: kdx / len, y: kdy / len }); this.scene.persistentHp = this.scene.player.hp; this.scene.events.emit('player-hp-changed', { hp: this.scene.player.hp, max: this.scene.player.maxHp }); }); if (oc) c.registerCollider(oc); } } this.state = STATE.ATTACK_RECOVERY; this.stateUntil = time + 400; }
  _attackInterval() { if (this.phase >= 3) return CONFIG.BOSS.ATTACK_INTERVAL_PHASE_3; if (this.phase === 2) return CONFIG.BOSS.ATTACK_INTERVAL_PHASE_2; return CONFIG.BOSS.ATTACK_INTERVAL; }
  _updateHpBar() { if (!this.hpBarBg || !this.hpBarFg) return; const x = this.sprite.x, y = this.sprite.y, w = CONFIG.BOSS.SIZE; this.hpBarBg.setPosition(x, y - w / 2 - 16); this.hpBarFg.setPosition(x - w / 2, y - w / 2 - 16); this.hpBarFg.scaleX = Math.max(0, this.hp / this.maxHp); }
}
