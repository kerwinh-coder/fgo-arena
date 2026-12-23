import { describe, expect, it } from 'vitest';
import { byId } from '../src/game/cards';
import { NoblePhantasmGaugeTracker } from '../src/game/np-gauge';
import type { Unit } from '../src/game/state';

function makeUnit(cardId: string, owner: 0 | 1, overrides: Partial<Unit> = {}): Unit {
  const card = byId(cardId);
  return {
    id: owner + 1, owner, card, lane: 0, x: 260, y: owner === 0 ? 500 : 200,
    hp: card.hp, maxHp: card.hp, shield: 0, shieldTime: 0,
    attackCd: 0, skillCd: 10, np: 0, damageBonus: 0, targetId: null,
    ...overrides,
  };
}

describe('Servant Noble Phantasm gauge rewards', () => {
  it('grants 2 gauge per 10% HP lost to a living Servant', () => {
    const tracker = new NoblePhantasmGaugeTracker();
    const servant = makeUnit('vanguard', 0, { hp: 1_980 });
    expect(tracker.recordDamageTaken(servant, 220, 0)).toBeCloseTo(2);
    expect(servant.np).toBeCloseTo(2);
  });

  it('caps damage-derived gauge at 6 inside a rolling one-second window', () => {
    const tracker = new NoblePhantasmGaugeTracker();
    const servant = makeUnit('vanguard', 0, { hp: 1_000 });
    expect(tracker.recordDamageTaken(servant, 1_000, 0)).toBeCloseTo(6);
    expect(tracker.recordDamageTaken(servant, 500, 0.5)).toBe(0);
    expect(tracker.recordDamageTaken(servant, 500, 1.001)).toBeCloseTo(20 * 500 / 2_200);
  });

  it('does not charge a dead Servant or damage absorbed by shields', () => {
    const tracker = new NoblePhantasmGaugeTracker();
    const shielded = makeUnit('vanguard', 0, { shield: 500 });
    const dead = makeUnit('vanguard', 0, { hp: 0 });
    expect(tracker.recordDamageTaken(shielded, 0, 0)).toBe(0);
    expect(tracker.recordDamageTaken(dead, 220, 0)).toBe(0);
    expect(shielded.np).toBe(0);
    expect(dead.np).toBe(0);
  });

  it('awards 5 for a basic-unit kill and 12 for a Servant kill', () => {
    const tracker = new NoblePhantasmGaugeTracker();
    const attacker = makeUnit('vanguard', 0, { np: 70 });
    const troop = makeUnit('saber', 1);
    const servant = makeUnit('marksman', 1, { id: 3 });
    expect(tracker.awardServantKill(attacker, troop)).toBe(5);
    expect(tracker.awardServantKill(attacker, servant)).toBe(12);
    expect(attacker.np).toBe(87);
  });

  it('does not award kill gauge to troops or friendly-fire targets', () => {
    const tracker = new NoblePhantasmGaugeTracker();
    const troop = makeUnit('saber', 0);
    const servant = makeUnit('vanguard', 0);
    const friendly = makeUnit('saber', 0, { id: 9 });
    expect(tracker.awardServantKill(troop, friendly)).toBe(0);
    expect(tracker.awardServantKill(servant, friendly)).toBe(0);
    expect(troop.np).toBe(0);
    expect(servant.np).toBe(0);
  });
});
