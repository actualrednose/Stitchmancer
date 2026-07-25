/**
 * bodyParts.js — catalog of all craftable / droppable body parts.
 *
 * BodyPart shape:
 *   {
 *     id, name, slot, color, description,
 *     ability:  { cooldown, fire(player, scene, facing) }  — for arm grafts
 *     stats:    { moveSpeedMult, maxHpBonus, etc. }        — for leg/head grafts
 *     sprite:   string — texture key for the body part sprite
 *   }
 */

import { SLOT } from '../systems/GraftManager.js';
import { CONFIG } from '../config.js';

// ============================================================================
// ARM GRAFTS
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

/** Shambler Arm — melee swipe that heals 5 HP on enemy hit. 1400ms cooldown. */
export function createShamblerArm() {
  return {
    id: 'shambler_arm', name: 'Shambler Arm', slot: SLOT.ARM_LEFT,
    color: '#aab799', description: 'Melee swipe, heals 5 HP on hit. 1400ms cooldown.',
    sprite: 'shambler_arm',
    ability: {
      cooldown: 1400,
      fire(player, scene, facing) {
        // Trigger a melee swing — the heal-on-hit is handled in Player._updateAttack
        // via the _healOnHit flag.
        player._healOnHit = true;
        player._healOnHitAmount = 5;
      },
    },
  };
}

// ============================================================================
// LEG GRAFTS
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

/** Shambler Leg — -10% move speed, but allows leaping (Shift for left, Ctrl for right). 500ms cooldown per leg. */
export function createShamblerLeg() {
  return {
    id: 'shambler_leg', name: 'Shambler Leg', slot: SLOT.LEG_LEFT,
    color: '#aab799', description: '-10% move speed, leap with Shift/Ctrl. 500ms cooldown.',
    sprite: 'shambler_leg',
    stats: { moveSpeedMult: 0.9 },
    leap: { speed: 520, duration: 400, cooldown: 500 },
  };
}

// ============================================================================
// HEAD GRAFTS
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

/** Shambler Head — consume dropped grafts to recover 10 HP (press H). */
export function createShamblerHead() {
  return {
    id: 'shambler_head', name: 'Shambler Head', slot: SLOT.HEAD,
    color: '#aab799', description: 'Consume grafts for 10 HP (press H).',
    sprite: 'shambler_head',
    consume: { healAmount: 10, key: 'H' },
  };
}

// ============================================================================
// GAOLMAN GRAFTS
// ============================================================================

/** Skeletal Face (Gaolman Head) — +15% attack range for melee and ranged. */
export function createSkeletalFace() {
  return {
    id: 'skeletal_face', name: 'Skeletal Face', slot: SLOT.HEAD,
    color: CONFIG.COLORS.GAOLMAN_GRAFT, description: '+15% attack range (melee and ranged).',
    stats: { attackRangeMult: 1.15 },
  };
}

/** Bone Arm (Gaolman Arm) — throws a spinning bone projectile. 900ms cooldown. */
export function createBoneArm() {
  return {
    id: 'bone_arm', name: 'Bone Arm', slot: SLOT.ARM_LEFT,
    color: CONFIG.COLORS.GAOLMAN_GRAFT, description: 'Throws a spinning bone. 18 damage, 900ms cooldown.',
    ability: {
      cooldown: CONFIG.BONE_THROW.COOLDOWN,
      fire(player, scene, facing) {
        if (scene.spawnProjectile) {
          const dmg = Math.round(CONFIG.BONE_THROW.DAMAGE * player.attackDamageMult);
          scene.spawnProjectile('player_bone', player.sprite.x, player.sprite.y, facing.x, facing.y, dmg);
        }
      },
    },
  };
}

/** Skeletal Leg (Gaolman Leg) — halves trap damage. Two legs negate traps entirely. */
export function createSkeletalLeg() {
  return {
    id: 'skeletal_leg', name: 'Skeletal Leg', slot: SLOT.LEG_LEFT,
    color: CONFIG.COLORS.GAOLMAN_GRAFT, description: '-50% trap damage. Two legs negate traps entirely.',
    stats: { trapDamageMult: 0.5 },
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
export function createBoneArmFor(slot) { return createForSlot(createBoneArm, slot); }
export function createSkeletalLegFor(slot) { return createForSlot(createSkeletalLeg, slot); }

// ============================================================================
// ENEMY DROP TABLES — each enemy drops its own limbs
// ============================================================================

export const ENEMY_DROP_TABLES = {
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
  shade: [
    { weight: 2, factory: () => createForSlot(createSpiderArm, SLOT.ARM_LEFT) },
    { weight: 2, factory: () => createForSlot(createSpiderArm, SLOT.ARM_RIGHT) },
    { weight: 1, factory: () => createForSlot(createSwiftLegs, SLOT.LEG_LEFT) },
    { weight: 1, factory: () => createForSlot(createSwiftLegs, SLOT.LEG_RIGHT) },
    { weight: 1, factory: () => createDemonEyes() },
  ],
  shambler: [
    { weight: 2, factory: () => createForSlot(createShamblerArm, SLOT.ARM_LEFT) },
    { weight: 2, factory: () => createForSlot(createShamblerArm, SLOT.ARM_RIGHT) },
    { weight: 2, factory: () => createForSlot(createShamblerLeg, SLOT.LEG_LEFT) },
    { weight: 2, factory: () => createForSlot(createShamblerLeg, SLOT.LEG_RIGHT) },
    { weight: 2, factory: () => createShamblerHead() },
  ],
  gaolman: [
    { weight: 2, factory: () => createForSlot(createBoneArm, SLOT.ARM_LEFT) },
    { weight: 2, factory: () => createForSlot(createBoneArm, SLOT.ARM_RIGHT) },
    { weight: 2, factory: () => createForSlot(createSkeletalLeg, SLOT.LEG_LEFT) },
    { weight: 2, factory: () => createForSlot(createSkeletalLeg, SLOT.LEG_RIGHT) },
    { weight: 2, factory: () => createSkeletalFace() },
  ],
  // RotRat: falls back to the generic drop table for now (Demon Arms, Swift
  // Legs, Iron Legs, Demon Eyes, Stone Face). Replace with RotRat-specific
  // grafts once designed.
  rotrat: [
    { weight: 1, factory: () => createForSlot(createDemonArm, SLOT.ARM_LEFT) },
    { weight: 1, factory: () => createForSlot(createDemonArm, SLOT.ARM_RIGHT) },
    { weight: 1, factory: () => createForSlot(createSwiftLegs, SLOT.LEG_LEFT) },
    { weight: 1, factory: () => createForSlot(createSwiftLegs, SLOT.LEG_RIGHT) },
    { weight: 1, factory: () => createForSlot(createIronLegs, SLOT.LEG_LEFT) },
    { weight: 1, factory: () => createForSlot(createIronLegs, SLOT.LEG_RIGHT) },
    { weight: 1, factory: () => createDemonEyes() },
    { weight: 1, factory: () => createStoneFace() },
  ],
  // Tormentor: falls back to the generic drop table for now. Replace with
  // Tormentor-specific grafts (whip-related?) once designed.
  tormentor: [
    { weight: 1, factory: () => createForSlot(createDemonArm, SLOT.ARM_LEFT) },
    { weight: 1, factory: () => createForSlot(createDemonArm, SLOT.ARM_RIGHT) },
    { weight: 1, factory: () => createForSlot(createSwiftLegs, SLOT.LEG_LEFT) },
    { weight: 1, factory: () => createForSlot(createSwiftLegs, SLOT.LEG_RIGHT) },
    { weight: 1, factory: () => createForSlot(createIronLegs, SLOT.LEG_LEFT) },
    { weight: 1, factory: () => createForSlot(createIronLegs, SLOT.LEG_RIGHT) },
    { weight: 1, factory: () => createDemonEyes() },
    { weight: 1, factory: () => createStoneFace() },
  ],
  // Maiden: falls back to the generic drop table for now. Replace with
  // Maiden-specific grafts (mace-related?) once designed.
  maiden: [
    { weight: 1, factory: () => createForSlot(createDemonArm, SLOT.ARM_LEFT) },
    { weight: 1, factory: () => createForSlot(createDemonArm, SLOT.ARM_RIGHT) },
    { weight: 1, factory: () => createForSlot(createSwiftLegs, SLOT.LEG_LEFT) },
    { weight: 1, factory: () => createForSlot(createSwiftLegs, SLOT.LEG_RIGHT) },
    { weight: 1, factory: () => createForSlot(createIronLegs, SLOT.LEG_LEFT) },
    { weight: 1, factory: () => createForSlot(createIronLegs, SLOT.LEG_RIGHT) },
    { weight: 1, factory: () => createDemonEyes() },
    { weight: 1, factory: () => createStoneFace() },
  ],
};

export function rollEnemyDrop(enemyType) {
  const table = ENEMY_DROP_TABLES[enemyType];
  if (!table) return rollBodyPart();
  const totalWeight = table.reduce((sum, e) => sum + e.weight, 0);
  let r = Math.random() * totalWeight;
  for (const entry of table) {
    r -= entry.weight;
    if (r <= 0) return entry.factory();
  }
  return table[0].factory();
}

// ============================================================================
// LEGACY GLOBAL DROP TABLE (boss + fallback)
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
