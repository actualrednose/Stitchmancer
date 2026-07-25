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
    sprite: 'gaolman_head',
    stats: { attackRangeMult: 1.15 },
  };
}

/** Bone Arm (Gaolman Arm) — throws a spinning bone projectile. 900ms cooldown. */
export function createBoneArm() {
  return {
    id: 'bone_arm', name: 'Bone Arm', slot: SLOT.ARM_LEFT,
    color: CONFIG.COLORS.GAOLMAN_GRAFT, description: 'Throws a spinning bone. 18 damage, 900ms cooldown.',
    sprite: 'gaolman_arm',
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
    sprite: 'gaolman_leg',
    stats: { trapDamageMult: 0.5 },
  };
}

// ============================================================================
// ROTRAT GRAFTS
// ============================================================================

/** Rat Claw (RotRat Arm) — half damage, 1/3 cooldown. Fast weak melee. */
export function createRatClaw() {
  return {
    id: 'rat_claw', name: 'Rat Claw', slot: SLOT.ARM_LEFT,
    color: CONFIG.COLORS.ROTRAT_GRAFT, description: 'Fast weak melee. ½ damage, 1/3 cooldown.',
    sprite: 'rotrat_arm',
    ability: {
      // 1/3 of the default melee cooldown
      cooldown: Math.round(CONFIG.PLAYER.ATTACK_COOLDOWN / 3),
      fire(player, scene, facing) {
        // The Rat Claw is a melee attack — flag it so _updateAttack runs
        // the melee arc. The damage is halved via attackDamageMult on the
        // part itself (see below), but since the melee arc uses
        // CONFIG.PLAYER.ATTACK_DAMAGE directly, we apply the halving here
        // by setting a temporary damage multiplier on the player.
        // Actually, the cleaner approach: Rat Claw uses the default melee
        // arc (no projectile), so we just let tryAttack fall through to
        // the melee path. But since this is an ability, we need to trigger
        // the melee ourselves. We do this by NOT having a fire() that
        // spawns a projectile — instead, the melee arc runs because
        // attackActiveUntil is set by tryAttack. The damage is handled by
        // _updateAttack which uses CONFIG.PLAYER.ATTACK_DAMAGE.
        //
        // To halve the damage, we use a per-swing damage multiplier that
        // _updateAttack checks. This is set on the player before the swing.
        player._swingDamageMult = 0.5;
      },
    },
    // Also halve the damage stat so the tooltip is accurate and projectile
    //grafts (if any) are affected. But since Rat Claw is melee-only, the
    // per-swing _swingDamageMult above handles it.
  };
}

/** Rat Eyes (RotRat Head) — reveals item (treasure) rooms on the minimap. */
export function createRatEyes() {
  return {
    id: 'rat_eyes', name: 'Rat Eyes', slot: SLOT.HEAD,
    color: CONFIG.COLORS.ROTRAT_GRAFT, description: 'Reveals item rooms on the minimap.',
    sprite: 'rotrat_head',
    stats: {},
    // Special flag — UIScene checks for this to draw treasure rooms
    revealTreasure: true,
  };
}

/** Rat Legs (RotRat Leg) — +25% move speed, -30 max HP. */
export function createRatLegs() {
  return {
    id: 'rat_legs', name: 'Rat Legs', slot: SLOT.LEG_LEFT,
    color: CONFIG.COLORS.ROTRAT_GRAFT, description: '+25% move speed, -30 max HP.',
    sprite: 'rotrat_leg',
    stats: { moveSpeedMult: 1.25, maxHpBonus: -30 },
  };
}

// ============================================================================
// MAIDEN GRAFTS
// ============================================================================

/** Maiden Head — melee attacks have a 20% chance to cause fear for 2s. */
export function createMaidenHead() {
  return {
    id: 'maiden_head', name: 'Maiden Head', slot: SLOT.HEAD,
    color: CONFIG.COLORS.MAIDEN_GRAFT, description: 'Melee hits: 20% chance to fear enemies for 2s.',
    sprite: 'maiden_head',
    stats: {},
    fearOnHit: { chance: CONFIG.FEAR.CHANCE, duration: CONFIG.FEAR.DURATION },
  };
}

/** Maiden Arm — spinning mace attack (identical to Maiden enemy's mace). */
export function createMaidenArm() {
  return {
    id: 'maiden_arm', name: 'Maiden Arm', slot: SLOT.ARM_LEFT,
    color: CONFIG.COLORS.MAIDEN_GRAFT, description: 'Spinning mace. 20 damage, 2.4s cooldown.',
    // Use the mace sprite as the arm's appearance (untinted, since it's custom)
    sprite: 'maiden_flail',
    ability: {
      cooldown: CONFIG.PLAYER_MACE.COOLDOWN,
      fire(player, scene, facing) {
        player._startMaceSpin();
      },
    },
  };
}

/** Maiden Leg — thorns: enemies take 9 damage when they hit the player. */
export function createMaidenLeg() {
  return {
    id: 'maiden_leg', name: 'Maiden Leg', slot: SLOT.LEG_LEFT,
    color: CONFIG.COLORS.MAIDEN_GRAFT, description: 'Enemies take 9 damage on contact.',
    sprite: 'maiden_leg',
    stats: { thornsDamage: CONFIG.THORNS.DAMAGE },
  };
}

// ============================================================================
// TORMENTOR GRAFTS
// ============================================================================

/** Tormentor Head — getting hit increases damage by 25% for 3s (player flashes red). */
export function createTormentorHead() {
  return {
    id: 'tormentor_head', name: 'Tormentor Head', slot: SLOT.HEAD,
    color: CONFIG.COLORS.TORMENTOR_GRAFT, description: '+25% damage for 3s when hit. Flashes red.',
    sprite: 'tormentor_head',
    stats: {},
    enrageOnHit: true,
  };
}

/** Tormentor Arm — whip attack (verlet chain, like the Tormentor enemy). */
export function createTormentorArm() {
  return {
    id: 'tormentor_arm', name: 'Tormentor Arm', slot: SLOT.ARM_LEFT,
    color: CONFIG.COLORS.TORMENTOR_GRAFT, description: 'Whip attack. 28 damage, 1.1s cooldown.',
    sprite: 'tormentor_arm',
    ability: {
      cooldown: CONFIG.PLAYER_WHIP.COOLDOWN,
      fire(player, scene, facing, which) {
        player._startWhip(which);
      },
    },
  };
}

/** Tormentor Leg — +50% speed for 5s after killing a monster. */
export function createTormentorLeg() {
  return {
    id: 'tormentor_leg', name: 'Tormentor Leg', slot: SLOT.LEG_LEFT,
    color: CONFIG.COLORS.TORMENTOR_GRAFT, description: '+50% speed for 5s after a kill.',
    sprite: 'tormentor_leg',
    stats: {},
    bloodlustOnKill: true,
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
export function createRatClawFor(slot) { return createForSlot(createRatClaw, slot); }
export function createRatLegsFor(slot) { return createForSlot(createRatLegs, slot); }
export function createMaidenArmFor(slot) { return createForSlot(createMaidenArm, slot); }
export function createMaidenLegFor(slot) { return createForSlot(createMaidenLeg, slot); }
export function createTormentorArmFor(slot) { return createForSlot(createTormentorArm, slot); }
export function createTormentorLegFor(slot) { return createForSlot(createTormentorLeg, slot); }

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
  rotrat: [
    { weight: 2, factory: () => createForSlot(createRatClaw, SLOT.ARM_LEFT) },
    { weight: 2, factory: () => createForSlot(createRatClaw, SLOT.ARM_RIGHT) },
    { weight: 2, factory: () => createForSlot(createRatLegs, SLOT.LEG_LEFT) },
    { weight: 2, factory: () => createForSlot(createRatLegs, SLOT.LEG_RIGHT) },
    { weight: 2, factory: () => createRatEyes() },
  ],
  tormentor: [
    { weight: 2, factory: () => createForSlot(createTormentorArm, SLOT.ARM_LEFT) },
    { weight: 2, factory: () => createForSlot(createTormentorArm, SLOT.ARM_RIGHT) },
    { weight: 2, factory: () => createForSlot(createTormentorLeg, SLOT.LEG_LEFT) },
    { weight: 2, factory: () => createForSlot(createTormentorLeg, SLOT.LEG_RIGHT) },
    { weight: 2, factory: () => createTormentorHead() },
  ],
  maiden: [
    { weight: 2, factory: () => createForSlot(createMaidenArm, SLOT.ARM_LEFT) },
    { weight: 2, factory: () => createForSlot(createMaidenArm, SLOT.ARM_RIGHT) },
    { weight: 2, factory: () => createForSlot(createMaidenLeg, SLOT.LEG_LEFT) },
    { weight: 2, factory: () => createForSlot(createMaidenLeg, SLOT.LEG_RIGHT) },
    { weight: 2, factory: () => createMaidenHead() },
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
