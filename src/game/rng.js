/**
 * rng.js — seeded pseudo-random number generator (mulberry32).
 *
 * Provides a drop-in replacement for Math.random() that's reproducible
 * from a seed. This enables:
 *   - Reproducible dungeon layouts (save/share/debug seeds)
 *   - Deterministic tests for the dungeon generator and drop tables
 *
 * Usage:
 *   import { rng, reseed, setSeed } from './rng.js';
 *   reseed();              // new random seed, returns it
 *   setSeed(12345);        // set a specific seed
 *   rng();                 // → number in [0, 1), like Math.random()
 *   rng.nextInt(0, 10);    // → integer in [0, 10]
 *   rng.pick([1,2,3]);     // → random element
 */

/** Mulberry32 PRNG — returns a function that produces uint32 values. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let _seed = (Date.now() ^ (Math.random() * 0xFFFFFFFF)) >>> 0;
let _next = mulberry32(_seed);

/** Get the current seed (so it can be saved/shared). */
export function getSeed() { return _seed; }

/** Set a specific seed. Useful for reproducing a layout or for tests. */
export function setSeed(seed) {
  _seed = seed >>> 0;
  _next = mulberry32(_seed);
  return _seed;
}

/** Generate a new random seed and return it. */
export function reseed() {
  return setSeed((Date.now() ^ (Math.random() * 0xFFFFFFFF)) >>> 0);
}

/**
 * The RNG object. Call rng() for a float in [0, 1), or use the helper
 * methods for common patterns.
 */
export const rng = Object.assign(function () { return _next(); }, {
  /** Current seed value. */
  get seed() { return _seed; },

  /** Random float in [min, max). */
  range(min, max) { return min + _next() * (max - min); },

  /** Random integer in [min, max] inclusive. */
  int(min, max) { return Math.floor(min + _next() * (max - min + 1)); },

  /** Random element from an array. */
  pick(arr) { return arr[Math.floor(_next() * arr.length)]; },

  /** True with the given probability (0..1). */
  chance(p) { return _next() < p; },
});
