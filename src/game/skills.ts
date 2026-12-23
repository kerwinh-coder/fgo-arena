import type { Match, Unit } from './state';

/** Resolve a Servant's automatic prototype skill. Returns a battle-log message when activated. */
export function activateServantSkill(match: Match, unit: Unit): string | null {
  if (unit.card.kind !== 'servant' || unit.skillCd > 0 || !unit.card.skill) return null;

  if (unit.card.skill === 'shield') {
    unit.shield = 500;
    unit.shieldTime = 4;
    unit.skillCd = 18;
    return `${unit.card.name} used Aegis.`;
  }

  if (unit.card.skill === 'heal') {
    const ally = match.units
      .filter((candidate) => candidate.owner === unit.owner && candidate.hp < candidate.maxHp)
      .sort((a, b) => b.maxHp - b.hp - (a.maxHp - a.hp))[0];
    if (!ally) return null;
    ally.hp = Math.min(ally.maxHp, ally.hp + 350);
    unit.skillCd = 18;
    return `${unit.card.name} healed an ally.`;
  }

  if (unit.card.skill === 'burst') {
    unit.damageBonus = 35;
    unit.skillCd = 18;
    return `${unit.card.name} used Focus.`;
  }

  return null;
}
