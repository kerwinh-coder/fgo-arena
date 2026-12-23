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

export type AiNoblePhantasmType = 'single' | 'line' | 'heal' | 'shield' | 'area' | 'charge' | 'execute';
export type AiNpSource = { owner: 0 | 1; lane: 0 | 1; x: number; y: number; npType?: AiNoblePhantasmType };
export type AiNpUnit = { owner: 0 | 1; lane: 0 | 1; x: number; y: number; hp: number; maxHp: number; shield: number; shieldTime: number };
export type AiNpTower = { owner: 0 | 1; lane: 0 | 1 | 'core'; x: number; y: number; hp: number };
export type AiNoblePhantasmOpportunities = {
  nearbyEnemyCount: number; nearbyTowerCount: number; nearbyAllyCount: number; injuredAllyCount: number;
};

/** Count only targets the shared NP resolver can actually affect. */
export function countNoblePhantasmOpportunities(
  servant: AiNpSource, units: AiNpUnit[], towers: AiNpTower[],
): AiNoblePhantasmOpportunities {
  const npType = servant.npType ?? 'area';
  const enemyOwner = (1 - servant.owner) as 0 | 1;
  const enemies = units.filter((unit) => unit.owner === enemyOwner && unit.hp > 0);
  const allies = units.filter((unit) => unit.owner === servant.owner && unit.hp > 0 &&
    Math.hypot(unit.x - servant.x, unit.y - servant.y) <= 145);
  const injuredAllyCount = allies.filter((unit) => unit.hp < unit.maxHp).length;
  const shieldableAllyCount = allies.filter((unit) => unit.shield < 650 || unit.shieldTime < 5).length;
  const nearbyEnemyPressure = enemies.filter(
    (unit) => Math.hypot(unit.x - servant.x, unit.y - servant.y) <= 165,
  ).length;
  const coreUnlocked = towers.some(
    (tower) => tower.owner === enemyOwner && tower.lane !== 'core' && tower.hp <= 0,
  );
  const validTowers = towers.filter((tower) => tower.owner === enemyOwner && tower.hp > 0 &&
    (tower.lane !== 'core' || coreUnlocked));
  const distance = (target: { x: number; y: number }) => Math.hypot(target.x - servant.x, target.y - servant.y);
  const forward = (target: { y: number }) => (target.y - servant.y) * (servant.owner === 0 ? -1 : 1);
  const empty = (values: Partial<AiNoblePhantasmOpportunities> = {}) => ({
    nearbyEnemyCount: 0, nearbyTowerCount: 0, nearbyAllyCount: 0, injuredAllyCount: 0, ...values,
  });

  if (npType === 'heal') return empty({ injuredAllyCount });
  if (npType === 'shield') return empty({ nearbyEnemyCount: nearbyEnemyPressure, nearbyAllyCount: shieldableAllyCount });
  if (npType === 'single' || npType === 'execute') {
    const targets = enemies.filter((unit) => distance(unit) <= 165);
    if (targets.length) return empty({ nearbyEnemyCount: targets.length });
    return empty({ nearbyTowerCount: validTowers.filter((tower) => distance(tower) <= 165).length });
  }
  if (npType === 'line' || npType === 'charge') {
    const isCharge = npType === 'charge';
    const maxForward = isCharge ? 260 : 220;
    const maxTowerForward = isCharge ? 280 : 240;
    const halfWidth = isCharge ? 82 : 58;
    const inCorridor = (target: { lane: 0 | 1; x: number; y: number }, limit: number) => {
      const distanceForward = forward(target);
      return target.lane === servant.lane && distanceForward >= -12 &&
        distanceForward <= limit && Math.abs(target.x - servant.x) <= halfWidth;
    };
    const targets = enemies.filter((unit) => inCorridor(unit, maxForward));
    const towerTargets = validTowers.filter((tower) => {
      const distanceForward = forward(tower);
      return tower.lane === servant.lane && distanceForward >= -12 && distanceForward <= maxTowerForward;
    });
    return empty({ nearbyEnemyCount: targets.length, nearbyTowerCount: towerTargets.length });
  }
  const targets = enemies.filter((unit) => distance(unit) <= 115);
  const towerTargets = validTowers.filter((tower) => distance(tower) <= 115);
  return empty({ nearbyEnemyCount: targets.length, nearbyTowerCount: towerTargets.length });
}

export function shouldUseNoblePhantasm(
  difficulty: AiDifficulty,
  nearbyEnemyCount: number,
  nearbyTowerCount: number,
  npType: AiNoblePhantasmType = 'area',
  nearbyAllyCount = 0,
  injuredAllyCount = 0,
): boolean {
  if (npType === 'heal') return difficulty === 'easy' ? injuredAllyCount >= 2 : injuredAllyCount >= 1;
  if (npType === 'shield') return nearbyEnemyCount >= 1 && nearbyAllyCount >= 2;
  if (difficulty === 'easy') {
    if (npType === 'single' || npType === 'execute') return nearbyEnemyCount >= 1 || nearbyTowerCount >= 1;
    return nearbyEnemyCount >= 2;
  }
  return nearbyEnemyCount >= 1 || nearbyTowerCount >= 1;
}
