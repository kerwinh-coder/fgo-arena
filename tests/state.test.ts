import { describe, expect, it } from 'vitest';
import { DEFAULT_DECK, type DeckConfig } from '../src/game/deck';
import { registerExternalServants } from '../src/game/cards';
import { createInitialMatch, createPlayerState, createTowerState } from '../src/game/state';

describe('initial battle state', () => {
  it('creates a fresh two-player match with six towers and no units', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    expect(match.phase).toBe('battle');
    expect(match.time).toBe(0);
    expect(match.units).toEqual([]);
    expect(match.towers).toHaveLength(6);
    expect(match.players).toHaveLength(2);
  });

  it('deals four cards and retains four cards in the draw queue', () => {
    const player = createPlayerState(DEFAULT_DECK);
    expect(player.mana).toBe(5);
    expect(player.hand).toHaveLength(4);
    expect(player.queue).toHaveLength(4);
    expect([...player.hand, ...player.queue].sort()).toEqual(
      [...DEFAULT_DECK.troops, ...DEFAULT_DECK.servants].sort(),
    );
  });

  it('initializes every generic Servant as available', () => {
    const player = createPlayerState(DEFAULT_DECK);
    expect(Object.keys(player.servants)).toHaveLength(3);
    expect(Object.values(player.servants).every((timer) => timer === 0)).toBe(true);
  });

  it('creates mirrored lane and Core Tower positions', () => {
    const towers = createTowerState();
    expect(towers.filter((tower) => tower.lane !== 'core')).toHaveLength(4);
    expect(towers.filter((tower) => tower.lane === 'core')).toHaveLength(2);
    expect(towers.find((tower) => tower.id === '0-core')?.y).toBe(625);
    expect(towers.find((tower) => tower.id === '1-core')?.y).toBe(75);
  });

  it('keeps player and AI queues independent', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    match.players[0].hand.pop();
    expect(match.players[1].hand).toHaveLength(4);
  });
});

it('records the seed and creates reproducible player and AI queues', () => {
  const first = createInitialMatch(DEFAULT_DECK, DEFAULT_DECK, 12345);
  const second = createInitialMatch(DEFAULT_DECK, DEFAULT_DECK, 12345);
  expect(first.seed).toBe(12345);
  expect(first.players[0].hand).toEqual(second.players[0].hand);
  expect(first.players[1].hand).toEqual(second.players[1].hand);
  expect(first.players[0].hand).not.toEqual(first.players[1].hand);
});

it('tracks availability for selected Atlas Servants by their region-specific IDs', () => {
  registerExternalServants([
    { id: 9010, name: 'Atlas Support', className: 'Caster', rarity: 4 },
  ], 'JP');
  const deck: DeckConfig = {
    troops: [...DEFAULT_DECK.troops],
    servants: ['atlas-JP-9010', 'vanguard', 'marksman'],
  };
  const match = createInitialMatch(deck);
  expect(match.players[0].servants['atlas-JP-9010']).toBe(0);
  expect(Object.keys(match.players[0].servants)).toHaveLength(3);
});
