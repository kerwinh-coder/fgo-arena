export type ClassName = 'Saber' | 'Archer' | 'Lancer' | 'Rider' | 'Caster' | 'Assassin' | 'Berserker';

const strongAgainst: Partial<Record<ClassName, ClassName>> = {
  Saber: 'Lancer',
  Lancer: 'Archer',
  Archer: 'Saber',
  Rider: 'Caster',
  Caster: 'Assassin',
  Assassin: 'Rider',
};

/** Resolve one final damage multiplier for an attacker/defender class pair. */
export function classMultiplier(attacker: ClassName, defender: ClassName): number {
  if (attacker === 'Berserker' && defender !== 'Berserker') return 1.2;
  if (defender === 'Berserker' && attacker !== 'Berserker') return 1.2;
  if (strongAgainst[attacker] === defender) return 1.25;
  if (strongAgainst[defender] === attacker) return 0.8;
  return 1;
}
