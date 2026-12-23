export type ShieldedHealth = {
  hp: number;
  shield: number;
};

/** Shields absorb damage before HP; negative HP is retained for death resolution. */
export function applyShieldDamage(
  target: ShieldedHealth,
  incomingDamage: number,
): ShieldedHealth {
  const damage = Math.max(0, incomingDamage);
  const absorbed = Math.min(Math.max(0, target.shield), damage);
  return {
    hp: target.hp - (damage - absorbed),
    shield: Math.max(0, target.shield) - absorbed,
  };
}

/** The Core becomes vulnerable after either Lane Tower has fallen. */
export function isCoreUnlocked(laneTowerHp: number[]): boolean {
  return laneTowerHp.some((hp) => hp <= 0);
}

/** Resolve base attack damage, a temporary flat bonus, and one matchup multiplier. */
export function calculateDamage(baseDamage: number, multiplier = 1, flatBonus = 0): number {
  return Math.max(0, Math.round((baseDamage + flatBonus) * multiplier));
}
