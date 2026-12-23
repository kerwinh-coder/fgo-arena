import { describe, expect, it } from 'vitest';
import { classMultiplier, type ClassName } from '../src/game/rules';

const classes: ClassName[] = ['Saber', 'Archer', 'Lancer', 'Rider', 'Caster', 'Assassin', 'Berserker'];

describe('class matchup rules', () => {
  it('applies the three-class advantage cycle', () => {
    expect(classMultiplier('Saber', 'Lancer')).toBe(1.25);
    expect(classMultiplier('Lancer', 'Archer')).toBe(1.25);
    expect(classMultiplier('Archer', 'Saber')).toBe(1.25);
  });

  it('applies the reverse disadvantage multiplier', () => {
    expect(classMultiplier('Lancer', 'Saber')).toBe(0.8);
    expect(classMultiplier('Archer', 'Lancer')).toBe(0.8);
    expect(classMultiplier('Saber', 'Archer')).toBe(0.8);
  });

  it('applies the Rider-Caster-Assassin cycle', () => {
    expect(classMultiplier('Rider', 'Caster')).toBe(1.25);
    expect(classMultiplier('Caster', 'Assassin')).toBe(1.25);
    expect(classMultiplier('Assassin', 'Rider')).toBe(1.25);
  });

  it('keeps unrelated classes neutral', () => {
    expect(classMultiplier('Saber', 'Caster')).toBe(1);
    expect(classMultiplier('Rider', 'Archer')).toBe(1);
  });

  it('makes Berserker deal and receive increased damage against the other six classes', () => {
    for (const cls of classes.filter((value) => value !== 'Berserker')) {
      expect(classMultiplier('Berserker', cls)).toBe(1.2);
      expect(classMultiplier(cls, 'Berserker')).toBe(1.2);
    }
    expect(classMultiplier('Berserker', 'Berserker')).toBe(1);
  });
});
