/**
 * GraftManager.js — manages the player's equipped body parts (grafts).
 *
 * Slots:
 *   ARM_LEFT  — fired by Q (active ability)
 *   ARM_RIGHT — fired by E (active ability)
 *   LEG_LEFT  — passive stat mod (move speed, HP)
 *   LEG_RIGHT — passive stat mod (move speed, HP)
 *   HEAD      — passive stat mod (attack damage, damage reduction)
 *   TORSO     — reserved for future use
 *
 * Arm slots hold BodyParts with an `ability` object (fire() method + cooldown).
 * Leg/head slots hold BodyParts with a `stats` object (passive modifiers).
 *
 * The manager aggregates all passive stats via getStatMods() so the Player
 * can apply them to derived attributes (maxHp, moveSpeed, etc.).
 */

/** Slot enum — use these constants everywhere to avoid typos. */
export const SLOT = {
  ARM_LEFT:  'ARM_LEFT',
  ARM_RIGHT: 'ARM_RIGHT',
  LEG_LEFT:  'LEG_LEFT',
  LEG_RIGHT: 'LEG_RIGHT',
  HEAD:      'HEAD',
  TORSO:     'TORSO',
};

export class GraftManager {
  constructor() {
    // All slots start empty (null)
    this.parts = {
      ARM_LEFT:  null,
      ARM_RIGHT: null,
      LEG_LEFT:  null,
      LEG_RIGHT: null,
      HEAD:      null,
      TORSO:     null,
    };
  }

  /**
   * Equip a body part into its slot.
   * @param {object} part — BodyPart with a `slot` property
   * @returns {object|null} — the previously equipped part (if any), so it can be dropped
   */
  equip(part) {
    if (!part || !part.slot) return null;
    const prev = this.parts[part.slot];
    this.parts[part.slot] = part;
    return prev;
  }

  /**
   * Remove the part in the given slot.
   * @returns {object|null} — the removed part
   */
  unequip(slot) {
    const prev = this.parts[slot];
    this.parts[slot] = null;
    return prev;
  }

  /** Get the part equipped in a slot (or null if empty). */
  getPart(slot) {
    return this.parts[slot];
  }

  /**
   * Get the active ability for an arm slot.
   * @param {'left'|'right'} which — which arm key
   * @returns {object|null} — the ability object (with .cooldown + .fire()), or null
   *                          if no graft is equipped (player falls back to melee)
   */
  getArmAbility(which) {
    const slot = which === 'left' ? SLOT.ARM_LEFT : SLOT.ARM_RIGHT;
    const part = this.parts[slot];
    return part?.ability || null;
  }

  /**
   * Aggregate all passive stat modifiers from equipped parts.
   *
   * Each part can contribute any combination of:
   *   maxHpBonus          — flat HP bonus (added)
   *   moveSpeedMult       — move speed multiplier (multiplied)
   *   attackDamageMult    — attack damage multiplier (multiplied)
   *   attackCooldownMult  — attack cooldown multiplier (multiplied, lower = faster attacks)
   *   attackRangeMult     — attack range multiplier (multiplied) — melee arc radius + projectile lifetime
   *   damageTakenMult     — incoming damage multiplier (multiplied, lower = less damage)
   *   trapDamageMult      — trap damage multiplier (multiplied, lower = less trap damage)
   *   thornsDamage        — flat damage reflected to enemies on contact (added)
   *
   * @returns {{maxHpBonus, moveSpeedMult, attackDamageMult, attackCooldownMult, attackRangeMult, damageTakenMult, trapDamageMult, thornsDamage}}
   */
  getStatMods() {
    const mods = {
      maxHpBonus: 0,
      moveSpeedMult: 1,
      attackDamageMult: 1,
      attackCooldownMult: 1,
      attackRangeMult: 1,
      damageTakenMult: 1,
      trapDamageMult: 1,
      thornsDamage: 0,
    };

    for (const slot of Object.values(SLOT)) {
      const part = this.parts[slot];
      if (!part || !part.stats) continue;

      if (part.stats.maxHpBonus)            mods.maxHpBonus += part.stats.maxHpBonus;
      if (part.stats.moveSpeedMult)         mods.moveSpeedMult *= part.stats.moveSpeedMult;
      if (part.stats.attackDamageMult)      mods.attackDamageMult *= part.stats.attackDamageMult;
      if (part.stats.attackCooldownMult)    mods.attackCooldownMult *= part.stats.attackCooldownMult;
      if (part.stats.attackRangeMult)       mods.attackRangeMult *= part.stats.attackRangeMult;
      if (part.stats.damageTakenMult)       mods.damageTakenMult *= part.stats.damageTakenMult;
      if (part.stats.trapDamageMult)        mods.trapDamageMult *= part.stats.trapDamageMult;
      if (part.stats.thornsDamage)          mods.thornsDamage += part.stats.thornsDamage;
    }

    return mods;
  }
}
