/**
 * bodyParts.js — catalog of all craftable / droppable body parts.
 *
 * Each factory function returns a fresh BodyPart object (so we never share
 * mutable state between two equipped instances).
 *
 * BodyPart shape:
 *   {
 *     id:          string — unique identifier
 *     name:        string — display name (shown on pickup + HUD)
 *     slot:        string — SLOT constant (ARM_LEFT, LEG_LEFT, HEAD, etc.)
 *     color:       string — hex color for tinting the player's body part sprite
 *     description: string — short description of what it does
 *     ability:     object — { cooldown, fire(player, scene, facing) } — for arm grafts
 *     stats:       object — { moveSpeedMult, maxHpBonus, etc. } — for leg/head grafts
 *   }
 *
 * Currently available grafts:
 *   Arms (active abilities):
 *     - Demon Arm:  fireball (32 dmg, 620ms cooldown)
 *     - Spider Arm: web shot (14 dmg + slow, 480ms cooldown)
 *
 *   Legs (passive):
 *     - Swift Legs: +40% move speed
 *     - Iron Legs:  +25 max HP
 *
 *   Head (passive):
 *     - Demon Eyes: +30% attack damage
 *     - Stone Face: -25% damage taken
 */

import { SLOT } from '../systems/GraftManager.js';
import { CONFIG } from '../config.js';

// ============================================================================
// ARM GRAFTS (active abilities — replace melee swing when equipped)
// ============================================================================

/** Demon Arm — hurls a fireball that explodes on impact, dealing 32 damage. */
export function createDemonArm() {
  return {
    id: 'demon_arm',
    name: 'Demon Arm',
    slot: SLOT.ARM_LEFT,
    color: CONFIG.COLORS.FIREBALL,
    description: 'Hurls a fireball dealing 32 damage.',
    ability: {
      cooldown: CONFIG.FIREBALL.COOLDOWN,
      fire(player, scene, facing) {
        if (scene.spawnProjectile) {
          // Apply attack damage multiplier from head grafts (e.g., Demon Eyes)
          const dmg = Math.round(CONFIG.FIREBALL.DAMAGE * player.attackDamageMult);
          scene.spawnProjectile('fireball', player.sprite.x, player.sprite.y, facing.x, facing.y, dmg);
        }
      },
    },
  };
}

/** Spider Arm — fires a web shot that deals 14 damage + slows the enemy. */
export function createSpiderArm() {
  return {
    id: 'spider_arm',
    name: 'Spider Arm',
    slot: SLOT.ARM_LEFT,
    color: CONFIG.COLORS.WEB_SHOT,
    description: 'Fires a web shot dealing 14 damage + slow.',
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
// LEG GRAFTS (passive stat mods)
// ============================================================================

/** Swift Legs — +40% move speed. */
export function createSwiftLegs() {
  return {
    id: 'swift_legs',
    name: 'Swift Legs',
    slot: SLOT.LEG_LEFT,
    color: '#38bdf8',           // sky blue
    description: '+40% move speed.',
    stats: { moveSpeedMult: 1.4 },
  };
}

/** Iron Legs — +25 max HP. */
export function createIronLegs() {
  return {
    id: 'iron_legs',
    name: 'Iron Legs',
    slot: SLOT.LEG_LEFT,
    color: '#94a3b8',           // slate gray
    description: '+25 max HP.',
    stats: { maxHpBonus: 25 },
  };
}

// ============================================================================
// HEAD GRAFTS (passive stat mods)
// ============================================================================

/** Demon Eyes — +30% attack damage (affects melee + projectiles). */
export function createDemonEyes() {
  return {
    id: 'demon_eyes',
    name: 'Demon Eyes',
    slot: SLOT.HEAD,
    color: '#f472b6',           // pink
    description: '+30% attack damage.',
    stats: { attackDamageMult: 1.3 },
  };
}

/** Stone Face — -25% damage taken. */
export function createStoneFace() {
  return {
    id: 'stone_face',
    name: 'Stone Face',
    slot: SLOT.HEAD,
    color: '#a8a29e',           // stone gray
    description: '-25% damage taken.',
    stats: { damageTakenMult: 0.75 },
  };
}

// ============================================================================
// HELPERS
// ============================================================================

/** Create a body part and override its slot (used for drop table variants). */
export function createForSlot(factory, slot) {
  const part = factory();
  part.slot = slot;
  return part;
}

/** Convenience: Demon Arm for a specific arm slot. */
export function createDemonArmFor(slot) { return createForSlot(createDemonArm, slot); }

/** Convenience: Spider Arm for a specific arm slot. */
export function createSpiderArmFor(slot) { return createForSlot(createSpiderArm, slot); }

// ============================================================================
// DROP TABLE
// ============================================================================

/**
 * All droppable body parts, weighted by rarity.
 * Arm parts drop for both left/right slots; leg parts for both left/right;
 * head parts have one slot. All currently have equal weight (1).
 *
 * When an enemy dies, rollBodyPart() picks one at random from this table.
 */
export const DROP_TABLE = [
  // Arms (4 entries — 2 types × 2 slots)
  { weight: 1, factory: () => createDemonArmFor(SLOT.ARM_LEFT) },
  { weight: 1, factory: () => createDemonArmFor(SLOT.ARM_RIGHT) },
  { weight: 1, factory: () => createSpiderArmFor(SLOT.ARM_LEFT) },
  { weight: 1, factory: () => createSpiderArmFor(SLOT.ARM_RIGHT) },
  // Legs (4 entries — 2 types × 2 slots)
  { weight: 1, factory: () => createForSlot(createSwiftLegs, SLOT.LEG_LEFT) },
  { weight: 1, factory: () => createForSlot(createSwiftLegs, SLOT.LEG_RIGHT) },
  { weight: 1, factory: () => createForSlot(createIronLegs, SLOT.LEG_LEFT) },
  { weight: 1, factory: () => createForSlot(createIronLegs, SLOT.LEG_RIGHT) },
  // Heads (2 entries — 2 types × 1 slot)
  { weight: 1, factory: () => createDemonEyes() },
  { weight: 1, factory: () => createStoneFace() },
];

/**
 * Pick a random body part from the drop table.
 * Uses weighted random selection.
 * @returns {object} — a fresh BodyPart object
 */
export function rollBodyPart() {
  const totalWeight = DROP_TABLE.reduce((sum, e) => sum + e.weight, 0);
  let r = Math.random() * totalWeight;
  for (const entry of DROP_TABLE) {
    r -= entry.weight;
    if (r <= 0) return entry.factory();
  }
  return DROP_TABLE[0].factory(); // fallback (should never reach here)
}
