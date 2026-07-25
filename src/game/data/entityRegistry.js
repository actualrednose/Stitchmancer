/**
 * entityRegistry.js — single source of truth for placeable entities in the
 * room editor.
 *
 * The editor reads MONSTERS, ITEMS, and OBJECTS arrays from this file to
 * build its category panels. Adding a new entity to the game means:
 *
 *   For monsters (Enemy subclasses):
 *     1. Create the class file with `static EDITOR_META = { label, color, enemyType }`
 *     2. Import it here and add it to the _monsterClasses array
 *
 *   For items (pickups like HealthPotion):
 *     1. Create the class file with `static EDITOR_META = { label, color, itemType }`
 *     2. Import it here and add it to the _itemClasses array
 *
 *   For objects (walls, traps, props — no class, just data):
 *     1. Add an entry to the OBJECTS array below
 *
 * The editor never needs to change when adding content — only this file.
 */

import Crawler from '../Crawler.js';
import Shade from '../Shade.js';
import Shambler from '../Shambler.js';
import Gaolman from '../Gaolman.js';
import RotRat from '../RotRat.js';
import Tormentor from '../Tormentor.js';
import Maiden from '../Maiden.js';
import Boss from '../Boss.js';
import HealthPotion from '../HealthPotion.js';

// ============================================================================
// MONSTERS — auto-discovered from class EDITOR_META
// ============================================================================

const _monsterClasses = [Crawler, Shade, Shambler, Gaolman, RotRat, Tormentor, Maiden, Boss];

export const MONSTERS = _monsterClasses
  .filter(C => C.EDITOR_META)
  .map(C => ({
    type: 'spawner',
    enemy: C.EDITOR_META.enemyType,
    label: C.EDITOR_META.label,
    color: C.EDITOR_META.color,
    sprite: C.EDITOR_META.sprite || null,  // sprite texture key, or null for circle-based enemies
    Class: C,
  }));

// ============================================================================
// ITEMS — auto-discovered from class EDITOR_META
// ============================================================================

const _itemClasses = [HealthPotion];

export const ITEMS = _itemClasses
  .filter(C => C.EDITOR_META)
  .map(C => ({
    type: 'item',
    itemType: C.EDITOR_META.itemType,
    label: C.EDITOR_META.label,
    color: C.EDITOR_META.color,
    Class: C,
  }));

// ============================================================================
// OBJECTS — walls, traps, props (data-only, no class)
// Add new object types here. The editor picks them up automatically.
// ============================================================================

export const OBJECTS = [
  { type: 'wall',  label: 'Wall',  color: '#3f3f46', desc: 'Collidable barrier' },
  { type: 'trap',  label: 'Trap',  color: '#fb923c', desc: 'Damage hazard zone' },
  { type: 'prop',  label: 'Prop',  color: '#a8a29e', desc: 'Decorative element' },
];
