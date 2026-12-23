import { describe, expect, it } from 'vitest';
import { MAX_MANA, regenerateMana } from '../src/game/economy';

describe('Mana economy', () => {
  it('regenerates at 0.5 per second in normal time', () => {
    expect(regenerateMana(5, 4, false)).toBe(7);
  });

  it('doubles regeneration during overtime', () => {
    expect(regenerateMana(5, 4, true)).toBe(9);
  });

  it('never exceeds the Mana cap', () => {
    expect(regenerateMana(9.5, 10, true)).toBe(MAX_MANA);
  });

  it('does not regenerate for negative elapsed time', () => {
    expect(regenerateMana(5, -3, false)).toBe(5);
  });

  it('normalizes negative current Mana to zero', () => {
    expect(regenerateMana(-4, 0, false)).toBe(0);
  });
});
