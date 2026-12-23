import { describe, expect, it } from 'vitest';
import { byId } from '../src/game/cards';
import { DEFAULT_DECK } from '../src/game/deck';
import { createInitialMatch, type Unit } from '../src/game/state';
import { selectTowerTarget, towerAttackDamage, towerAttackRange } from '../src/game/towers';

function makeUnit(owner: 0 | 1, x: number, y: number): Unit {
  const card = byId('saber');
  return {
    id: Math.round(x + y),
    owner,
    card,
    lane: 0,
    x,
    y,
    hp: card.hp,
    maxHp: card.hp,
    shield: 0,
    shieldTime: 0,
    attackCd: 0,
    skillCd: 0,
    np: 0,
    damageBonus: 0,
    targetId: null,
  };
}

describe('tower attack rules', () => {
  it('uses distinct Lane and Core ranges and damage', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    const lane = match.towers.find((tower) => tower.id === '0-lane-0')!;
    const core = match.towers.find((tower) => tower.id === '0-core')!;
    expect(towerAttackRange(lane)).toBe(155);
    expect(towerAttackRange(core)).toBe(175);
    expect(towerAttackDamage(lane)).toBe(120);
    expect(towerAttackDamage(core)).toBe(150);
  });

  it('selects the nearest living enemy in range', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    const tower = match.towers.find((candidate) => candidate.id === '0-lane-0')!;
    const near = makeUnit(1, 260, 500);
    const far = makeUnit(1, 260, 450);
    expect(selectTowerTarget(tower, [far, near])?.id).toBe(near.id);
  });

  it('ignores friendly, dead, and out-of-range units', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    const tower = match.towers.find((candidate) => candidate.id === '0-lane-0')!;
    const friendly = makeUnit(0, 260, 500);
    const dead = makeUnit(1, 260, 500);
    dead.hp = 0;
    const far = makeUnit(1, 260, 300);
    expect(selectTowerTarget(tower, [friendly, dead, far])).toBeNull();
  });
});
