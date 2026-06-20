import { SLOT } from '../systems/GraftManager.js';
import { CONFIG } from '../config.js';
export function createDemonArm() { return { id: 'demon_arm', name: 'Demon Arm', slot: SLOT.ARM_LEFT, color: CONFIG.COLORS.FIREBALL, description: 'Hurls a fireball dealing 32 damage.', ability: { cooldown: CONFIG.FIREBALL.COOLDOWN, fire(p, s, f) { if (s.spawnProjectile) { const dmg = Math.round(CONFIG.FIREBALL.DAMAGE * p.attackDamageMult); s.spawnProjectile('fireball', p.sprite.x, p.sprite.y, f.x, f.y, dmg); } } } }; }
export function createSpiderArm() { return { id: 'spider_arm', name: 'Spider Arm', slot: SLOT.ARM_LEFT, color: CONFIG.COLORS.WEB_SHOT, description: 'Fires a web shot dealing 14 damage + slow.', ability: { cooldown: CONFIG.WEB_SHOT.COOLDOWN, fire(p, s, f) { if (s.spawnProjectile) { const dmg = Math.round(CONFIG.WEB_SHOT.DAMAGE * p.attackDamageMult); s.spawnProjectile('web_shot', p.sprite.x, p.sprite.y, f.x, f.y, dmg); } } } }; }
export function createSwiftLegs() { return { id: 'swift_legs', name: 'Swift Legs', slot: SLOT.LEG_LEFT, color: '#38bdf8', description: '+40% move speed.', stats: { moveSpeedMult: 1.4 } }; }
export function createIronLegs() { return { id: 'iron_legs', name: 'Iron Legs', slot: SLOT.LEG_LEFT, color: '#94a3b8', description: '+25 max HP.', stats: { maxHpBonus: 25 } }; }
export function createDemonEyes() { return { id: 'demon_eyes', name: 'Demon Eyes', slot: SLOT.HEAD, color: '#f472b6', description: '+30% attack damage.', stats: { attackDamageMult: 1.3 } }; }
export function createStoneFace() { return { id: 'stone_face', name: 'Stone Face', slot: SLOT.HEAD, color: '#a8a29e', description: '-25% damage taken.', stats: { damageTakenMult: 0.75 } }; }
export function createForSlot(factory, slot) { const part = factory(); part.slot = slot; return part; }
export function createDemonArmFor(slot) { return createForSlot(createDemonArm, slot); }
export function createSpiderArmFor(slot) { return createForSlot(createSpiderArm, slot); }
export const DROP_TABLE = [
  { weight: 1, factory: () => createDemonArmFor(SLOT.ARM_LEFT) }, { weight: 1, factory: () => createDemonArmFor(SLOT.ARM_RIGHT) },
  { weight: 1, factory: () => createSpiderArmFor(SLOT.ARM_LEFT) }, { weight: 1, factory: () => createSpiderArmFor(SLOT.ARM_RIGHT) },
  { weight: 1, factory: () => createForSlot(createSwiftLegs, SLOT.LEG_LEFT) }, { weight: 1, factory: () => createForSlot(createSwiftLegs, SLOT.LEG_RIGHT) },
  { weight: 1, factory: () => createForSlot(createIronLegs, SLOT.LEG_LEFT) }, { weight: 1, factory: () => createForSlot(createIronLegs, SLOT.LEG_RIGHT) },
  { weight: 1, factory: () => createDemonEyes() }, { weight: 1, factory: () => createStoneFace() },
];
export function rollBodyPart() { const tw = DROP_TABLE.reduce((s, e) => s + e.weight, 0); let r = Math.random() * tw; for (const e of DROP_TABLE) { r -= e.weight; if (r <= 0) return e.factory(); } return DROP_TABLE[0].factory(); }
