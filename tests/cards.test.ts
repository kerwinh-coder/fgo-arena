import { describe, expect, it } from 'vitest';
import { allCards, byId, isKnownServantCardId, registerCardDefinitions, registerExternalServants, servants, troopCards } from '../src/game/cards';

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

it('registers Atlas Servants using class-matched prototype combat values', () => {
  registerExternalServants([
    { id: 777, name: 'Atlas Lancer Example', className: 'Lancer', rarity: 5 },
  ], 'JP');
  const card = byId('atlas-JP-777');
  const template = byId('dragoon');
  expect(card.name).toBe('Atlas Lancer Example');
  expect(card.cls).toBe('Lancer');
  expect(card.hp).toBe(template.hp);
  expect(card.damage).toBe(template.damage);
  expect(card.sourceId).toBe(777);
  expect(card.sourceRegion).toBe('JP');
  expect(card.rarity).toBe(5);
  expect(isKnownServantCardId('atlas-JP-777')).toBe(true);
});

it('preserves canonical Atlas NP display metadata on balanced local card templates', () => {
  registerExternalServants([{
    id: 9051,
    name: 'Atlas Example',
    className: 'Saber',
    rarity: 5,
    npName: 'Excalibur',
    npDescription: 'A canonical display description.',
  }], 'NA');
  const card = byId('atlas-NA-9051');
  expect(card.npName).toBe('Excalibur');
  expect(card.npDescription).toBe('A canonical display description.');
  expect(card.cost).toBe(byId('vanguard').cost);
  expect(card.hp).toBe(byId('vanguard').hp);
});

it('rebuilds peer-supplied Atlas definitions from local balance templates', () => {
  const template = byId('vanguard');
  registerCardDefinitions([{
    ...template,
    id: 'atlas-NA-9050',
    name: 'Spoofed Servant',
    sourceId: 9050,
    sourceRegion: 'NA',
    rarity: 5,
    cost: 0,
    hp: 999999,
    damage: 999999,
  }]);
  const card = byId('atlas-NA-9050');
  expect(card.name).toBe('Spoofed Servant');
  expect(card.cost).toBe(template.cost);
  expect(card.hp).toBe(template.hp);
  expect(card.damage).toBe(template.damage);
});
