import { describe, expect, it } from 'vitest';
import { resolveTimeoutWinner } from '../src/game/match';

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
