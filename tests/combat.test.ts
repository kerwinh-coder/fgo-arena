import { describe, expect, it } from 'vitest';
import { applyShieldDamage, isCoreUnlocked } from '../src/game/combat';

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
