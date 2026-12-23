import { describe, expect, it } from 'vitest';
import { registerExternalServants } from '../src/game/cards';
import {
  createAiDeck,
  createDrawQueue,
  createRandomDeck,
  DEFAULT_DECK,
  SERVANT_CARD_IDS,
  TROOP_CARD_IDS,
  validateDeck,
  cycleTroopCard,
  drawCards,
  returnServantCard,
  type DeckConfig,
} from '../src/game/deck';

describe('deck validation', () => {
  it('accepts the default five-troop, three-Servant deck', () => {
    expect(validateDeck(DEFAULT_DECK)).toEqual({ valid: true, errors: [] });
    expect(createDrawQueue(DEFAULT_DECK)).toHaveLength(8);
  });

  it('allows any five of the seven basic classes', () => {
    const deck: DeckConfig = {
      troops: ['rider', 'archer', 'lancer', 'assassin', 'berserker'],
      servants: [...DEFAULT_DECK.servants],
    };
    expect(validateDeck(deck).valid).toBe(true);
    expect(TROOP_CARD_IDS).toHaveLength(7);
  });

  it('requires exactly five unique troop cards and three unique Servants', () => {
    expect(validateDeck({
      troops: ['saber', 'archer', 'lancer', 'rider'],
      servants: [...DEFAULT_DECK.servants],
    }).valid).toBe(false);
    expect(validateDeck({
      troops: [...DEFAULT_DECK.troops],
      servants: ['vanguard', 'vanguard', 'support'],
    }).valid).toBe(false);
  });

  it('rejects unknown card identifiers and refuses to create an invalid queue', () => {
    const invalid = {
      troops: ['saber', 'archer', 'lancer', 'rider', 'unknown'],
      servants: [...DEFAULT_DECK.servants],
    } as unknown as DeckConfig;
    expect(validateDeck(invalid).valid).toBe(false);
    expect(() => createDrawQueue(invalid)).toThrow();
    expect(SERVANT_CARD_IDS).toHaveLength(7);
  });

  it('returns all selected cards in a stable, reproducible order', () => {
    const first = createDrawQueue(DEFAULT_DECK);
    const second = createDrawQueue(DEFAULT_DECK);
    expect(first).toEqual(second);
    expect(first.slice(0, 5)).toEqual(DEFAULT_DECK.troops);
    expect(first.slice(5)).toEqual(DEFAULT_DECK.servants);
  });
});

describe('hand and draw queue cycle', () => {
  it('draws up to four cards from the front of the queue', () => {
    expect(drawCards(['saber'], ['archer', 'lancer', 'rider', 'caster'])).toEqual({
      hand: ['saber', 'archer', 'lancer', 'rider'],
      queue: ['caster'],
    });
  });

  it('moves a played troop to the back and immediately refills the hand', () => {
    expect(cycleTroopCard(['saber', 'archer', 'lancer', 'rider'], ['caster', 'assassin'], 'archer')).toEqual({
      hand: ['saber', 'lancer', 'rider', 'caster'],
      queue: ['assassin', 'archer'],
    });
  });

  it('rejects cycling a card that is not in the hand', () => {
    expect(() => cycleTroopCard(['saber'], [], 'archer')).toThrow();
  });

  it('returns a Servant once without duplicating an existing queue entry', () => {
    expect(returnServantCard(['saber'], 'vanguard')).toEqual(['saber', 'vanguard']);
    expect(returnServantCard(['saber', 'vanguard'], 'vanguard')).toEqual(['saber', 'vanguard']);
  });
});

describe('seeded deck shuffling', () => {
  it('produces the same order for the same seed', () => {
    expect(createDrawQueue(DEFAULT_DECK, 12345)).toEqual(createDrawQueue(DEFAULT_DECK, 12345));
  });

  it('supports default and mirror AI deck modes', () => {
    const playerDeck: DeckConfig = {
      troops: ['rider', 'archer', 'lancer', 'assassin', 'berserker'],
      servants: ['dragoon', 'courier', 'shade'],
    };
    expect(createAiDeck('default', playerDeck, 123)).toEqual(DEFAULT_DECK);
    expect(createAiDeck('mirror', playerDeck, 123)).toEqual(playerDeck);
  });

  it('uses a seeded legal deck for random AI mode', () => {
    const first = createAiDeck('random', DEFAULT_DECK, 7654);
    expect(first).toEqual(createAiDeck('random', DEFAULT_DECK, 7654));
    expect(validateDeck(first).valid).toBe(true);
  });

  it('generates a valid reproducible AI deck from a seed', () => {
    const first = createRandomDeck(20261223);
    expect(first).toEqual(createRandomDeck(20261223));
    expect(validateDeck(first).valid).toBe(true);
    expect(first.troops).toHaveLength(5);
    expect(first.servants).toHaveLength(3);
    expect(new Set(first.troops).size).toBe(5);
    expect(new Set(first.servants).size).toBe(3);
  });

  it('produces a different deterministic order for a different seed', () => {
    expect(createDrawQueue(DEFAULT_DECK, 12345)).not.toEqual(createDrawQueue(DEFAULT_DECK, 54321));
  });

  it('preserves every selected card exactly once after shuffling', () => {
    const shuffled = createDrawQueue(DEFAULT_DECK, 77);
    expect(shuffled).toHaveLength(8);
    expect([...shuffled].sort()).toEqual(
      [...DEFAULT_DECK.troops, ...DEFAULT_DECK.servants].sort(),
    );
  });
});

describe('Atlas Servant deck entries', () => {
  it('accepts registered Atlas IDs as unique Servant choices', () => {
    registerExternalServants([
      { id: 9001, name: 'Atlas Saber', className: 'Saber', rarity: 5 },
    ], 'NA');
    const deck: DeckConfig = {
      troops: [...DEFAULT_DECK.troops],
      servants: ['atlas-NA-9001', 'marksman', 'support'],
    };
    expect(validateDeck(deck).valid).toBe(true);
    expect(createDrawQueue(deck)).toContain('atlas-NA-9001');
  });

  it('rejects Atlas IDs that have not been registered from the roster', () => {
    const deck: DeckConfig = {
      troops: [...DEFAULT_DECK.troops],
      servants: ['atlas-NA-999999', 'marksman', 'support'],
    };
    expect(validateDeck(deck).valid).toBe(false);
    expect(() => createDrawQueue(deck)).toThrow();
  });
});

it('rejects the same Atlas source Servant selected from two regions', () => {
  const record = { id: 9020, name: 'Same Servant', className: 'Saber' as const, rarity: 5 };
  registerExternalServants([record], 'NA');
  registerExternalServants([record], 'JP');
  const deck: DeckConfig = {
    troops: [...DEFAULT_DECK.troops],
    servants: ['atlas-NA-9020', 'atlas-JP-9020', 'support'],
  };
  expect(validateDeck(deck).valid).toBe(false);
});
