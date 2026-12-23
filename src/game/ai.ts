import { classMultiplier, type ClassName } from './rules';

export type AiDifficulty = 'easy' | 'normal' | 'hard';
export type AiPersonality = 'balanced' | 'aggressive' | 'defensive';
export type AiCard = {
  cost: number;
  kind: 'troop' | 'servant';
  role: string;
  cls: ClassName;
};
export type AiThreat = {
  hp: number;
  maxHp: number;
  lane: 0 | 1;
  card: { kind: 'troop' | 'servant'; cls: ClassName };
};

export function aiDecisionInterval(difficulty: AiDifficulty): number {
  if (difficulty === 'easy') return 1.5;
  if (difficulty === 'hard') return 0.4;
  return 0.75;
}

export function chooseThreatLane(threats: AiThreat[], personality: AiPersonality = 'balanced'): 0 | 1 {
  const pressure = ([0, 1] as const).map((lane) =>
    threats
      .filter((unit) => unit.lane === lane)
      .reduce(
        (sum, unit) =>
          sum + unit.hp / Math.max(1, unit.maxHp) + (unit.card.kind === 'servant' ? 1.5 : 0),
        0,
      ),
  );
  if (personality === 'aggressive') return pressure[0] <= pressure[1] ? 0 : 1;
  return pressure[0] >= pressure[1] ? 0 : 1;
}

export function scoreAiCard(
  card: AiCard,
  threats: AiThreat[],
  currentMana: number,
  difficulty: AiDifficulty,
  personality: AiPersonality = 'balanced',
): number {
  let score = 100 / Math.max(1, card.cost);
  const counters = threats.filter((threat) => classMultiplier(card.cls, threat.card.cls) > 1).length;

  if (difficulty === 'easy') {
    if (counters > 0) score += 18;
    if (card.kind === 'servant') score -= 8;
    if (personality === 'aggressive' && ['fast pressure', 'fragile burst', 'high-risk bruiser'].includes(card.role)) score += 12;
    if (personality === 'defensive' && ['frontline', 'healer', 'anti-ranged'].includes(card.role)) score += 12;
    return score;
  }

  if (counters > 0) score += (difficulty === 'hard' ? 42 : 55) * counters;
  if (card.kind === 'servant') score += difficulty === 'hard' ? 12 : 8;
  if (card.role === 'ranged' && threats.length > 0) score += difficulty === 'hard' ? 18 : 10;
  if (difficulty === 'hard' && threats.length === 0 && currentMana < card.cost + 2) score -= 35;
  if (difficulty === 'hard' && card.cls === 'Berserker' && threats.length === 0) score -= 10;
  if (personality === 'aggressive') {
    if (['fast pressure', 'fragile burst', 'high-risk bruiser'].includes(card.role)) score += 18;
    if (threats.length === 0) score += 8;
    if (card.cost >= 5 && currentMana < 7) score -= 12;
  } else if (personality === 'defensive') {
    if (['frontline', 'healer', 'anti-ranged'].includes(card.role)) score += 18;
    if (threats.length > 0 && card.kind === 'servant') score += 8;
    if (threats.length === 0 && card.cost >= 5) score -= 10;
  }
  return score;
}

export function shouldUseNoblePhantasm(
  difficulty: AiDifficulty,
  nearbyEnemyCount: number,
  nearbyTowerCount: number,
  npType: string = 'area',
  nearbyAllyCount = 0,
  injuredAllyCount = 0,
): boolean {
  if (npType === 'heal') return difficulty === 'easy' ? injuredAllyCount >= 2 : injuredAllyCount >= 1;
  if (npType === 'shield') return nearbyEnemyCount >= 1 && nearbyAllyCount >= 2;
  if (difficulty === 'easy') return nearbyEnemyCount >= 2;
  return nearbyEnemyCount >= 1 || nearbyTowerCount >= 1;
}
