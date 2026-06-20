export const SLOT = { ARM_LEFT: 'ARM_LEFT', ARM_RIGHT: 'ARM_RIGHT', LEG_LEFT: 'LEG_LEFT', LEG_RIGHT: 'LEG_RIGHT', HEAD: 'HEAD', TORSO: 'TORSO' };
export class GraftManager {
  constructor() { this.parts = { ARM_LEFT: null, ARM_RIGHT: null, LEG_LEFT: null, LEG_RIGHT: null, HEAD: null, TORSO: null }; }
  equip(part) { if (!part || !part.slot) return null; const prev = this.parts[part.slot]; this.parts[part.slot] = part; return prev; }
  unequip(slot) { const prev = this.parts[slot]; this.parts[slot] = null; return prev; }
  getPart(slot) { return this.parts[slot]; }
  getArmAbility(which) { const slot = which === 'left' ? SLOT.ARM_LEFT : SLOT.ARM_RIGHT; const part = this.parts[slot]; return part?.ability || null; }
  getStatMods() {
    const mods = { maxHpBonus: 0, moveSpeedMult: 1, attackDamageMult: 1, damageTakenMult: 1 };
    for (const slot of Object.values(SLOT)) {
      const part = this.parts[slot]; if (!part || !part.stats) continue;
      if (part.stats.maxHpBonus) mods.maxHpBonus += part.stats.maxHpBonus;
      if (part.stats.moveSpeedMult) mods.moveSpeedMult *= part.stats.moveSpeedMult;
      if (part.stats.attackDamageMult) mods.attackDamageMult *= part.stats.attackDamageMult;
      if (part.stats.damageTakenMult) mods.damageTakenMult *= part.stats.damageTakenMult;
    }
    return mods;
  }
}
