import { describe, expect, it } from 'vitest';
import { resolveCoreWinner, resolveTimeoutWinner } from '../src/game/match';
import { DEFAULT_DECK } from '../src/game/deck';
import { createInitialMatch } from '../src/game/state';

describe('overtime result', () => {
  it('awards the win to the side that destroyed fewer Lane Towers', () => {
    expect(resolveTimeoutWinner({ laneTowerHp: [[0, 2500], [3000, 3000]], coreHp: [100, 4000] })).toBe(1);
    expect(resolveTimeoutWinner({ laneTowerHp: [[3000, 3000], [0, 0]], coreHp: [4000, 100] })).toBe(0);
  });

  it('uses remaining Core HP when Lane Tower losses are tied', () => {
    expect(resolveTimeoutWinner({ laneTowerHp: [[0, 3000], [3000, 0]], coreHp: [2500, 3200] })).toBe(1);
  });

  it('continues sudden death when both comparisons are tied', () => {
    expect(resolveTimeoutWinner({ laneTowerHp: [[0, 3000], [3000, 0]], coreHp: [2200, 2200] })).toBe('tied');
  });

  it('handles an undamaged match as a tie', () => {
    expect(resolveTimeoutWinner({ laneTowerHp: [[3000, 3000], [3000, 3000]], coreHp: [4500, 4500] })).toBe('tied');
  });
});

describe('immediate Core destruction', () => {
  it('awards victory when one Core falls', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    match.towers.find((tower) => tower.id === '0-core')!.hp = 0;
    expect(resolveCoreWinner(match)).toBe(1);
    match.towers.find((tower) => tower.id === '0-core')!.hp = 4500;
    match.towers.find((tower) => tower.id === '1-core')!.hp = 0;
    expect(resolveCoreWinner(match)).toBe(0);
  });

  it('returns a draw if both Cores fall in the same tick', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    match.towers.find((tower) => tower.id === '0-core')!.hp = 0;
    match.towers.find((tower) => tower.id === '1-core')!.hp = 0;
    expect(resolveCoreWinner(match)).toBe('draw');
  });

  it('returns no result while both Cores are standing', () => {
    expect(resolveCoreWinner(createInitialMatch(DEFAULT_DECK))).toBeNull();
  });
});
