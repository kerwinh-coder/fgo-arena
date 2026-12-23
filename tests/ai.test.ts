import { describe, expect, it } from 'vitest';
import { aiDecisionInterval, chooseThreatLane, countNoblePhantasmOpportunities, scoreAiCard, shouldUseNoblePhantasm, shouldUseServantSkill, type AiNpUnit, type AiNpTower } from '../src/game/ai';

const lancer = { cost: 3, kind: 'troop' as const, role: 'anti-ranged', cls: 'Lancer' as const };
const saber = { cost: 3, kind: 'troop' as const, role: 'balanced melee', cls: 'Saber' as const };
const servant = { cost: 5, kind: 'servant' as const, role: 'frontline', cls: 'Saber' as const };
const rider = { cost: 4, kind: 'troop' as const, role: 'fast pressure', cls: 'Rider' as const };
const archerThreat = { hp: 500, maxHp: 550, lane: 1 as const, card: { kind: 'troop' as const, cls: 'Archer' as const } };

describe('AI difficulty', () => {
  it('changes decision cadence without changing combat stats', () => {
    expect(aiDecisionInterval('easy')).toBe(1.5);
    expect(aiDecisionInterval('normal')).toBe(0.75);
    expect(aiDecisionInterval('hard')).toBe(0.4);
  });

  it('prefers a class counter when responding to a threat', () => {
    expect(scoreAiCard(lancer, [archerThreat], 5, 'normal')).toBeGreaterThan(
      scoreAiCard(saber, [archerThreat], 5, 'normal'),
    );
  });

  it('keeps Easy less tactical and discourages early Servant spending', () => {
    expect(scoreAiCard(lancer, [archerThreat], 5, 'easy')).toBeGreaterThan(
      scoreAiCard(servant, [archerThreat], 5, 'easy'),
    );
  });

  it('preserves Mana on Hard when no threat requires an expensive response', () => {
    expect(scoreAiCard(servant, [], 5, 'hard')).toBeLessThan(
      scoreAiCard(servant, [], 10, 'hard'),
    );
  });

  it('chooses the lane with the greater weighted threat pressure', () => {
    const threats = [
      { ...archerThreat, lane: 0 as const, hp: 300 },
      { ...archerThreat, lane: 1 as const, hp: 550, card: { kind: 'servant' as const, cls: 'Caster' as const } },
    ];
    expect(chooseThreatLane(threats)).toBe(1);
  });

  it('aggressive personality pressures the lane with less enemy presence', () => {
    const threats = [
      { ...archerThreat, lane: 0 as const, hp: 500 },
      { ...archerThreat, lane: 1 as const, hp: 100 },
    ];
    expect(chooseThreatLane(threats, 'aggressive')).toBe(1);
  });

  it('aggressive personality values fast pressure cards', () => {
    expect(scoreAiCard(rider, [], 8, 'normal', 'aggressive')).toBeGreaterThan(
      scoreAiCard(saber, [], 8, 'normal', 'balanced'),
    );
  });

  it('defensive personality values frontline Servants when threats are present', () => {
    expect(scoreAiCard(servant, [archerThreat], 8, 'normal', 'defensive')).toBeGreaterThan(
      scoreAiCard(saber, [archerThreat], 8, 'normal', 'balanced'),
    );
  });

  it('breaks equal lane pressure deterministically toward the left lane', () => {
    expect(chooseThreatLane([])).toBe(0);
  });
});

describe('AI Noble Phantasm opportunity geometry', () => {
  const makeUnit = (owner: 0 | 1, lane: 0 | 1, x: number, y: number, overrides: Partial<AiNpUnit> = {}): AiNpUnit => ({
    owner, lane, x, y, hp: 900, maxHp: 900, shield: 0, shieldTime: 0, ...overrides,
  });

  it('requires a same-lane forward corridor for a line NP', () => {
    const servant = { owner: 1 as const, lane: 0 as const, x: 260, y: 200, npType: 'line' as const };
    const units = [
      makeUnit(0, 0, 310, 300),
      makeUnit(0, 0, 330, 250),
      makeUnit(0, 1, 260, 250),
      makeUnit(0, 0, 260, 180),
    ];
    const result = countNoblePhantasmOpportunities(servant, units, []);
    expect(result.nearbyEnemyCount).toBe(1);
    expect(shouldUseNoblePhantasm('normal', result.nearbyEnemyCount, result.nearbyTowerCount, 'line')).toBe(true);
  });

  it('does not count nearby units outside a line or charge corridor', () => {
    const line = { owner: 1 as const, lane: 0 as const, x: 260, y: 200, npType: 'line' as const };
    const charge = { ...line, npType: 'charge' as const };
    const offAxis = makeUnit(0, 0, 345, 250);
    expect(countNoblePhantasmOpportunities(line, [offAxis], []).nearbyEnemyCount).toBe(0);
    expect(countNoblePhantasmOpportunities(charge, [offAxis], []).nearbyEnemyCount).toBe(0);
  });

  it('excludes a protected Core until a Lane Tower has fallen', () => {
    const servant = { owner: 1 as const, lane: 0 as const, x: 260, y: 200, npType: 'area' as const };
    const towers: AiNpTower[] = [
      { owner: 0, lane: 'core', x: 260, y: 250, hp: 4500 },
      { owner: 0, lane: 0, x: 260, y: 570, hp: 3000 },
      { owner: 0, lane: 1, x: 540, y: 570, hp: 3000 },
    ];
    expect(countNoblePhantasmOpportunities(servant, [], towers).nearbyTowerCount).toBe(0);
    towers[2].hp = 0;
    expect(countNoblePhantasmOpportunities(servant, [], towers).nearbyTowerCount).toBe(1);
  });

  it('counts only allies that can benefit from a shield refresh', () => {
    const servant = { owner: 1 as const, lane: 0 as const, x: 260, y: 200, npType: 'shield' as const };
    const units = [
      makeUnit(1, 0, 260, 200),
      makeUnit(1, 0, 260, 210, { shield: 650, shieldTime: 5 }),
      makeUnit(0, 0, 260, 250),
    ];
    const first = countNoblePhantasmOpportunities(servant, units, []);
    expect(first.nearbyAllyCount).toBe(1);
    expect(shouldUseNoblePhantasm('normal', first.nearbyEnemyCount, 0, 'shield', first.nearbyAllyCount)).toBe(false);
    units[1].shieldTime = 2;
    const refreshed = countNoblePhantasmOpportunities(servant, units, []);
    expect(refreshed.nearbyAllyCount).toBe(2);
    expect(shouldUseNoblePhantasm('normal', refreshed.nearbyEnemyCount, 0, 'shield', refreshed.nearbyAllyCount)).toBe(true);
  });
});

describe('AI Noble Phantasm policy', () => {
  it('requires a multi-target opportunity on Easy', () => {
    expect(shouldUseNoblePhantasm('easy', 1, 0)).toBe(false);
    expect(shouldUseNoblePhantasm('easy', 2, 0)).toBe(true);
    expect(shouldUseNoblePhantasm('easy', 0, 1)).toBe(false);
  });

  it('uses NP against one enemy or a valid tower on Normal and Hard', () => {
    expect(shouldUseNoblePhantasm('normal', 1, 0)).toBe(true);
    expect(shouldUseNoblePhantasm('normal', 0, 1)).toBe(true);
    expect(shouldUseNoblePhantasm('hard', 1, 0)).toBe(true);
    expect(shouldUseNoblePhantasm('hard', 0, 1)).toBe(true);
  });

  it('allows a single-target NP on Easy when one valid target is available', () => {
    expect(shouldUseNoblePhantasm('easy', 1, 0, 'single')).toBe(true);
    expect(shouldUseNoblePhantasm('easy', 0, 1, 'execute')).toBe(true);
  });

  it('waits for injured allies before using a healing NP', () => {
    expect(shouldUseNoblePhantasm('normal', 0, 0, 'heal', 2, 0)).toBe(false);
    expect(shouldUseNoblePhantasm('normal', 0, 0, 'heal', 2, 1)).toBe(true);
    expect(shouldUseNoblePhantasm('easy', 0, 0, 'heal', 2, 1)).toBe(false);
    expect(shouldUseNoblePhantasm('easy', 0, 0, 'heal', 3, 2)).toBe(true);
  });

  it('waits for nearby pressure before using a shield NP', () => {
    expect(shouldUseNoblePhantasm('normal', 0, 0, 'shield', 3, 0)).toBe(false);
    expect(shouldUseNoblePhantasm('normal', 1, 0, 'shield', 1, 0)).toBe(false);
    expect(shouldUseNoblePhantasm('normal', 1, 0, 'shield', 2, 0)).toBe(true);
  });

  it('holds NP when there is no nearby value', () => {
    expect(shouldUseNoblePhantasm('normal', 0, 0)).toBe(false);
    expect(shouldUseNoblePhantasm('hard', 0, 0)).toBe(false);
  });
});


describe('AI Servant skill timing', () => {
  const safeContext = {
    hpRatio: 1, shield: 0, shieldTime: 0, nearbyEnemyCount: 0,
    mostInjuredAllyMissingHp: 0, inAttackRange: false,
    attackCooldown: 2, damageBonus: 0,
  };

  it('holds shield until there is pressure and a real defensive need', () => {
    expect(shouldUseServantSkill('shield', safeContext)).toBe(false);
    expect(shouldUseServantSkill('shield', {
      ...safeContext, nearbyEnemyCount: 1, hpRatio: 0.85,
    })).toBe(true);
    expect(shouldUseServantSkill('shield', {
      ...safeContext, nearbyEnemyCount: 2,
    })).toBe(true);
    expect(shouldUseServantSkill('shield', {
      ...safeContext, nearbyEnemyCount: 2, shield: 500, shieldTime: 3.5,
    })).toBe(false);
  });

  it('heals only when a living ally is missing at least 250 HP', () => {
    expect(shouldUseServantSkill('heal', {
      ...safeContext, mostInjuredAllyMissingHp: 249,
    })).toBe(false);
    expect(shouldUseServantSkill('heal', {
      ...safeContext, mostInjuredAllyMissingHp: 250,
    })).toBe(true);
  });

  it('prepares Focus only for an imminent attack without a pending bonus', () => {
    expect(shouldUseServantSkill('burst', {
      ...safeContext, inAttackRange: true, attackCooldown: 0.6,
    })).toBe(true);
    expect(shouldUseServantSkill('burst', {
      ...safeContext, inAttackRange: true, attackCooldown: 0.61,
    })).toBe(false);
    expect(shouldUseServantSkill('burst', {
      ...safeContext, inAttackRange: false, attackCooldown: 0,
    })).toBe(false);
    expect(shouldUseServantSkill('burst', {
      ...safeContext, inAttackRange: true, attackCooldown: 0, damageBonus: 35,
    })).toBe(false);
  });
});
