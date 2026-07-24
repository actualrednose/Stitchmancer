/**
 * Crawler.js — slow chaser enemy.
 * Red circle, low HP, slow speed, contact damage.
 * Uses the default Enemy chase AI.
 */

import Enemy from './Enemy.js';
import { CONFIG } from './config.js';

export default class Crawler extends Enemy {
  /** Editor metadata — used by entityRegistry to auto-add to the editor palette. */
  static EDITOR_META = { label: 'Crawler', color: '#f87171', enemyType: 'crawler' };

  constructor(scene, x, y) {
    super(scene, x, y, {
      size: CONFIG.CRAWLER.SIZE,
      color: CONFIG.COLORS.CRAWLER,
      hitColor: CONFIG.COLORS.CRAWLER_HIT,
      maxHp: CONFIG.CRAWLER.MAX_HP,
      contactDamage: CONFIG.CRAWLER.CONTACT_DAMAGE,
      knockbackResist: 1,
      moveSpeed: CONFIG.CRAWLER.MOVE_SPEED,
    });
    this.enemyType = 'crawler';
  }
}
