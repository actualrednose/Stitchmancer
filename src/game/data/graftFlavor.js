/**
 * graftFlavor.js — flavor text for graft pickup notifications.
 *
 * When the player picks up a graft, a notification flashes:
 *
 *     [title]
 *     [description]
 *
 * This is the single config file for editing graft flavor text. Each entry
 * is keyed by the graft's `id` field (from bodyParts.js). The `title` is
 * typically in the format "[graft type] of the [monster]", e.g.
 * "Arm of the Shambler".
 *
 * To add flavor text for a new graft:
 *   1. Find the graft's `id` in src/game/data/bodyParts.js
 *   2. Add an entry here: `'graft_id': { title: '...', description: '...' }`
 *
 * If a graft has no entry here, the notification falls back to showing
 * the graft's `name` and `description` from bodyParts.js.
 */

export const GRAFT_FLAVOR = {
  // =========================================================================
  // GENERIC GRAFTS (dropped by Crawler, Shade, Boss)
  // =========================================================================
  demon_arm: {
    title: 'Arm of the Demon',
    description: 'Hurls a fireball dealing 32 damage.',
  },
  spider_arm: {
    title: 'Arm of the Spider',
    description: 'Fires a web shot dealing 14 damage + slow.',
  },
  swift_legs: {
    title: 'Legs of the Swift',
    description: '+40% move speed.',
  },
  iron_legs: {
    title: 'Legs of Iron',
    description: '+25 max HP.',
  },
  demon_eyes: {
    title: 'Eyes of the Demon',
    description: '+30% attack damage.',
  },
  stone_face: {
    title: 'Face of Stone',
    description: '-25% damage taken.',
  },

  // =========================================================================
  // SHAMBLER GRAFTS
  // =========================================================================
  shambler_arm: {
    title: 'Arm of the Shambler',
    description: 'Melee swipe, heals 5 HP on hit.',
  },
  shambler_leg: {
    title: 'Leg of the Shambler',
    description: '-10% move speed, leap with Shift/Ctrl.',
  },
  shambler_head: {
    title: 'Head of the Shambler',
    description: 'Consume dropped grafts for 10 HP (press H).',
  },

  // =========================================================================
  // GAOLMAN GRAFTS
  // =========================================================================
  skeletal_face: {
    title: 'Face of the Gaolman',
    description: '+15% attack range (melee and ranged).',
  },
  bone_arm: {
    title: 'Arm of the Gaolman',
    description: 'Throws a spinning bone. 18 damage.',
  },
  skeletal_leg: {
    title: 'Leg of the Gaolman',
    description: '-50% trap damage. Two legs negate traps.',
  },

  // =========================================================================
  // ROTRAT GRAFTS
  // =========================================================================
  rat_claw: {
    title: 'Claw of the RotRat',
    description: 'Fast weak melee. Half damage, third cooldown.',
  },
  rat_eyes: {
    title: 'Eyes of the RotRat',
    description: 'Reveals item rooms on the minimap.',
  },
  rat_legs: {
    title: 'Legs of the RotRat',
    description: '+25% move speed, -30 max HP.',
  },

  // =========================================================================
  // MAIDEN GRAFTS
  // =========================================================================
  maiden_head: {
    title: 'Head of the Maiden',
    description: 'Melee hits: 20% chance to fear enemies for 2s.',
  },
  maiden_arm: {
    title: 'Arm of the Maiden',
    description: 'Spinning mace. 20 damage, 2.4s cooldown.',
  },
  maiden_leg: {
    title: 'Leg of the Maiden',
    description: 'Enemies take 9 damage on contact.',
  },

  // =========================================================================
  // TORMENTOR GRAFTS
  // =========================================================================
  tormentor_head: {
    title: 'Head of the Tormentor',
    description: '+25% damage for 3s when hit. Flashes red.',
  },
  tormentor_arm: {
    title: 'Arm of the Tormentor',
    description: 'Whip attack. 28 damage, 1.1s cooldown.',
  },
  tormentor_leg: {
    title: 'Leg of the Tormentor',
    description: '+50% speed for 5s after a kill.',
  },
};

/**
 * Get the flavor text for a graft. Falls back to the graft's name and
 * description if no entry exists in GRAFT_FLAVOR. Appends '!' to the title.
 * @param {object} part — the graft object (has id, name, description)
 * @returns {{title: string, description: string}}
 */
export function getGraftFlavor(part) {
  const flavor = GRAFT_FLAVOR[part.id];
  if (flavor) {
    return { title: flavor.title + '!', description: flavor.description };
  }
  // Fallback: use the graft's own name and description
  return {
    title: (part.name || part.id) + '!',
    description: part.description || '',
  };
}
