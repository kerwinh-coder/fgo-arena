import { describe, expect, it } from 'vitest';
import { allCards, byId, servants, troopCards } from '../src/game/cards';

describe('card catalogue', () => {
  it('contains seven basic troops and seven generic Servant templates', () => {
    expect(troopCards).toHaveLength(7);
    expect(servants).toHaveLength(7);
    expect(allCards).toHaveLength(14);
  });

  it('provides one generic Servant template for every class', () => {
    expect(new Set(servants.map((card) => card.cls)).size).toBe(7);
  });

  it('uses unique identifiers across the full catalogue', () => {
    expect(new Set(allCards.map((card) => card.id)).size).toBe(allCards.length);
  });

  it('keeps every card within valid positive combat parameters', () => {
    for (const card of allCards) {
      expect(card.cost).toBeGreaterThan(0);
      expect(card.hp).toBeGreaterThan(0);
      expect(card.damage).toBeGreaterThan(0);
      expect(card.interval).toBeGreaterThan(0);
      expect(card.range).toBeGreaterThan(0);
      expect(card.speed).toBeGreaterThan(0);
    }
  });

  it('resolves known ids and rejects unknown ids explicitly', () => {
    expect(byId('shade').cls).toBe('Assassin');
    expect(() => byId('not-a-card')).toThrow('Unknown card id');
  });
});
