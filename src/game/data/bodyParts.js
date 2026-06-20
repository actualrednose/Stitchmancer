/**
 * bodyParts.js — catalog of all craftable / droppable body parts.
 *
 * BodyPart shape:
 *   {
 *     id:          string — unique identifier
 *     name:        string — display name
 *     slot:        string — SLOT constant
 *     color:       string — hex color for tinting
 *     description: string — short description
 *     ability:     object — { cooldown, fire(player, scene, facing) } for arm grafts
 *     stats:       object — { moveSpeedMult, maxHpBonus, etc. } for leg/head grafts
 *     sprite:      string — texture key for the body part sprite (when grafted onto player)
 *   }
 *
 * Grafts are organized by source enemy. When an enemy dies, it drops limbs
 * from its own drop table (not the global pool).
 */

import { SLOT } from '../systems/GraftManager.js';
import { CONFIG } from '../config.js';

// ============================================================================
// DEMON ARM GRAFTS (from Crawler/Shade enemies)
// ============================================================================

export function createDemonArm() {
  return {
    id: 'demon_arm', name: 'Demon Arm', slot: SLOT.ARM_LEFT,
    color: CONFIG.COLORS.FIREBALL, description: 'Hurls a fireball dealing 32 damage.',
    ability: {
      cooldown: CONFIG.FIREBALL.COOLDOWN,
      fire(player, scene, facing) {
        if (scene.spawnProjectile) {
          const dmg = Math.round(CONFIG.FIREBALL.DAMAGE * player.attackDamageMult);
          scene.spawnProjectile('fireball', player.sprite.x, player.sprite.y, facing.x, facing.y, dmg);
        }
      },
    },
  };
}

export function createSpiderArm() {
  return {
    id: 'spider_arm', name: 'Spider Arm', slot: SLOT.ARM_LEFT,
    color: CONFIG.COLORS.WEB_SHOT, description: 'Fires a web shot dealing 14 damage + slow.',
    ability: {
      cooldown: CONFIG.WEB_SHOT.COOLDOWN,
      fire(player, scene, facing) {
        if (scene.spawnProjectile) {
          const dmg = Math.round(CONFIG.WEB_SHOT.DAMAGE * player.attackDamageMult);
          scene.spawnProjectile('web_shot', player.sprite.x, player.sprite.y, facing.x, facing.y, dmg);
        }
      },
    },
  };
}

// ============================================================================
// SHAMBLER GRAFTS (from Shambler enemy)
// ============================================================================

/** Shambler Arm — heavy melee swipe with increased knockback. */
export function createShamblerArm() {
  return {
    id: 'shambler_arm', name: 'Shambler Arm', slot: SLOT.ARM_LEFT,
    color: '#aab799', description: 'Heavy melee swipe with bonus knockback.',
    sprite: 'shambler_arm',
    ability: {
      cooldown: 900,  // slower than base melee (760ms) but hits harder
      fire(player, scene, facing) {
        // The Shambler Arm uses the melee swing system — we just trigger it.
        // The damage bonus is applied via the player's attackDamageMult stat.
        // This ability does nothing by itself; it's a melee-enhancing graft.
        // For now, it just plays a sound as feedback.
        if (scene.player) {
          // Trigger a melee swing on this arm (same as base melee)
          player.arms[player.grafts.getPart(SLOT.ARM_LEFT) === player.grafts.getPart('ARM_LEFT') ? 'left' : 'left'].attackActiveUntil = scene.time.now + CONFIG.PLAYER.ATTACK_DURATION;
          player.arms.left.attackHitSet.clear();
        }
      },
    },
    stats: { attackDamageMult: 1.5 },  // +50% melee damage
  };
}

/** Shambler Legs — sturdy legs that increase HP but slow movement slightly. */
export function createShamblerLeg() {
  return {
    id: 'shambler_leg', name: 'Shambler Leg', slot: SLOT.LEG_LEFT,
    color: '#aab799', description: '+15 max HP, -10% move speed.',
    sprite: 'shambler_leg',
    stats: { maxHpBonus: 15, moveSpeedMult: 0.9 },
  };
}

/** Shambler Head — hardened head that reduces damage taken. */
export function createShamblerHead() {
  return {
    id: 'shambler_head', name: 'Shambler Head', slot: SLOT.HEAD,
    color: '#aab799', description: '-15% damage taken.',
    sprite: 'shambler_head',
    stats: { damageTakenMult: 0.85 },
  };
}

// ============================================================================
// LEG GRAFTS (generic, from Crawler/Shade)
// ============================================================================

export function createSwiftLegs() {
  return {
    id: 'swift_legs', name: 'Swift Legs', slot: SLOT.LEG_LEFT,
    color: '#38bdf8', description: '+40% move speed.',
    stats: { moveSpeedMult: 1.4 },
  };
}

export function createIronLegs() {
  return {
    id: 'iron_legs', name: 'Iron Legs', slot: SLOT.LEG_LEFT,
    color: '#94a3b8', description: '+25 max HP.',
    stats: { maxHpBonus: 25 },
  };
}

// ============================================================================
// HEAD GRAFTS (generic, from Crawler/Shade)
// ============================================================================

export function createDemonEyes() {
  return {
    id: 'demon_eyes', name: 'Demon Eyes', slot: SLOT.HEAD,
    color: '#f472b6', description: '+30% attack damage.',
    stats: { attackDamageMult: 1.3 },
  };
}

export function createStoneFace() {
  return {
    id: 'stone_face', name: 'Stone Face', slot: SLOT.HEAD,
    color: '#a8a29e', description: '-25% damage taken.',
    stats: { damageTakenMult: 0.75 },
  };
}

// ============================================================================
// HELPERS
// ============================================================================

export function createForSlot(factory, slot) {
  const part = factory();
  part.slot = slot;
  return part;
}

export function createDemonArmFor(slot) { return createForSlot(createDemonArm, slot); }
export function createSpiderArmFor(slot) { return createForSlot(createSpiderArm, slot); }

// ============================================================================
// ENEMY DROP TABLES — each enemy drops its own limbs
// ============================================================================

/**
 * Drop tables per enemy type. When an enemy dies, rollEnemyDrop() picks
 * a random part from that enemy's table. Each entry specifies the factory
 * + which slot the part should be dropped for (so the player can choose
 * left/right via G/F when picking it up).
 */
export const ENEMY_DROP_TABLES = {
  // Crawler: drops Demon Arm, Swift Legs, Iron Legs, Demon Eyes, Stone Face
  crawler: [
    { weight: 2, factory: () => createForSlot(createDemonArm, SLOT.ARM_LEFT) },
    { weight: 2, factory: () => createForSlot(createDemonArm, SLOT.ARM_RIGHT) },
    { weight: 1, factory: () => createForSlot(createSwiftLegs, SLOT.LEG_LEFT) },
    { weight: 1, factory: () => createForSlot(createSwiftLegs, SLOT.LEG_RIGHT) },
    { weight: 1, factory: () => createForSlot(createIronLegs, SLOT.LEG_LEFT) },
    { weight: 1, factory: () => createForSlot(createIronLegs, SLOT.LEG_RIGHT) },
    { weight: 1, factory: () => createDemonEyes() },
    { weight: 1, factory: () => createStoneFace() },
  ],

  // Shade: drops Spider Arm + same pool as Crawler (it's a higher-tier enemy)
  shade: [
    { weight: 2, factory: () => createForSlot(createSpiderArm, SLOT.ARM_LEFT) },
    { weight: 2, factory: () => createForSlot(createSpiderArm, SLOT.ARM_RIGHT) },
    { weight: 1, factory: () => createForSlot(createSwiftLegs, SLOT.LEG_LEFT) },
    { weight: 1, factory: () => createForSlot(createSwiftLegs, SLOT.LEG_RIGHT) },
    { weight: 1, factory: () => createDemonEyes() },
  ],

  // Shambler: drops its own limbs (arm, leg, head)
  shambler: [
    { weight: 2, factory: () => createForSlot(createShamblerArm, SLOT.ARM_LEFT) },
    { weight: 2, factory: () => createForSlot(createShamblerArm, SLOT.ARM_RIGHT) },
    { weight: 2, factory: () => createForSlot(createShamblerLeg, SLOT.LEG_LEFT) },
    { weight: 2, factory: () => createForSlot(createShamblerLeg, SLOT.LEG_RIGHT) },
    { weight: 1, factory: () => createShamblerHead() },
  ],
};

/**
 * Roll a body part drop for a specific enemy type.
 * @param {string} enemyType — 'crawler', 'shade', 'shambler', etc.
 * @returns {object|null} — a fresh BodyPart object, or null if no table exists
 */
export function rollEnemyDrop(enemyType) {
  const table = ENEMY_DROP_TABLES[enemyType];
  if (!table) return rollBodyPart(); // fallback to global pool

  const totalWeight = table.reduce((sum, e) => sum + e.weight, 0);
  let r = Math.random() * totalWeight;
  for (const entry of table) {
    r -= entry.weight;
    if (r <= 0) return entry.factory();
  }
  return table[0].factory();
}

// ============================================================================
// LEGACY GLOBAL DROP TABLE (used by boss + fallback)
// ============================================================================

export const DROP_TABLE = [
  { weight: 1, factory: () => createDemonArmFor(SLOT.ARM_LEFT) },
  { weight: 1, factory: () => createDemonArmFor(SLOT.ARM_RIGHT) },
  { weight: 1, factory: () => createSpiderArmFor(SLOT.ARM_LEFT) },
  { weight: 1, factory: () => createSpiderArmFor(SLOT.ARM_RIGHT) },
  { weight: 1, factory: () => createForSlot(createSwiftLegs, SLOT.LEG_LEFT) },
  { weight: 1, factory: () => createForSlot(createSwiftLegs, SLOT.LEG_RIGHT) },
  { weight: 1, factory: () => createForSlot(createIronLegs, SLOT.LEG_LEFT) },
  { weight: 1, factory: () => createForSlot(createIronLegs, SLOT.LEG_RIGHT) },
  { weight: 1, factory: () => createDemonEyes() },
  { weight: 1, factory: () => createStoneFace() },
];

export function rollBodyPart() {
  const totalWeight = DROP_TABLE.reduce((sum, e) => sum + e.weight, 0);
  let r = Math.random() * totalWeight;
  for (const entry of DROP_TABLE) {
    r -= entry.weight;
    if (r <= 0) return entry.factory();
  }
  return DROP_TABLE[0].factory();
}
