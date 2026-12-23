import { describe, expect, it } from 'vitest';
import { aiDecisionInterval, chooseThreatLane, scoreAiCard, shouldUseNoblePhantasm } from '../src/game/ai';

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
