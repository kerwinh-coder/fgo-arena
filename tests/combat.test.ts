import { describe, expect, it } from 'vitest';
import { applyShieldDamage, calculateDamage, isCoreUnlocked } from '../src/game/combat';

describe('shield damage', () => {
  it('absorbs incoming damage before HP', () => {
    expect(applyShieldDamage({ hp: 100, shield: 60 }, 40)).toEqual({ hp: 100, shield: 20 });
  });

  it('spills excess damage into HP', () => {
    expect(applyShieldDamage({ hp: 100, shield: 25 }, 60)).toEqual({ hp: 65, shield: 0 });
  });

  it('does not create negative shields or amplify negative damage', () => {
    expect(applyShieldDamage({ hp: 100, shield: -5 }, 20)).toEqual({ hp: 80, shield: 0 });
    expect(applyShieldDamage({ hp: 100, shield: 20 }, -10)).toEqual({ hp: 100, shield: 20 });
  });
});

describe('Core Tower unlock', () => {
  it('stays locked while both Lane Towers stand', () => {
    expect(isCoreUnlocked([3000, 3000])).toBe(false);
  });

  it('unlocks when either Lane Tower is destroyed', () => {
    expect(isCoreUnlocked([0, 3000])).toBe(true);
    expect(isCoreUnlocked([3000, -1])).toBe(true);
  });
});

describe('attack damage calculation', () => {
  it('applies class multipliers and rounds to an integer', () => {
    expect(calculateDamage(110, 1.25)).toBe(138);
    expect(calculateDamage(110, 0.8)).toBe(88);
  });

  it('applies a temporary flat bonus before the multiplier', () => {
    expect(calculateDamage(230, 1, 35)).toBe(265);
    expect(calculateDamage(230, 1.25, 35)).toBe(331);
  });

  it('does not return negative damage', () => {
    expect(calculateDamage(-10, 1)).toBe(0);
  });
});
