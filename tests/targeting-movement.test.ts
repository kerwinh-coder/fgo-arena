import { describe, expect, it } from 'vitest';
import { byId } from '../src/game/cards';
import { DEFAULT_DECK } from '../src/game/deck';
import { moveUnit } from '../src/game/movement';
import { createInitialMatch, type Unit } from '../src/game/state';
import { findTarget } from '../src/game/targeting';

function makeUnit(owner: 0 | 1, lane: 0 | 1, x: number, y: number, cardId = 'saber'): Unit {
  const card = byId(cardId);
  return {
    id: 99,
    owner,
    card,
    lane,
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

describe('target selection', () => {
  it('prefers the nearest enemy unit in the same lane', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    const attacker = makeUnit(0, 0, 260, 500);
    const farther = makeUnit(1, 0, 260, 250);
    const nearer = makeUnit(1, 0, 260, 350);
    match.units.push(attacker, farther, nearer);
    expect(findTarget(match, attacker)?.id).toBe(String(nearer.id));
  });

  it('ignores enemies in the opposite lane', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    const attacker = makeUnit(0, 0, 260, 500);
    match.units.push(attacker, makeUnit(1, 1, 260, 490));
    expect(findTarget(match, attacker)?.id).toBe('1-lane-0');
  });

  it('targets a standing Lane Tower before the Core', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    const attacker = makeUnit(0, 0, 260, 500);
    expect(findTarget(match, attacker)?.id).toBe('1-lane-0');
  });

  it('targets the Core after either enemy Lane Tower falls', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    const attacker = makeUnit(0, 0, 260, 500);
    match.towers.find((tower) => tower.id === '1-lane-0')!.hp = 0;
    expect(findTarget(match, attacker)?.id).toBe('1-core');
  });

  it('does not target dead enemy units', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    const attacker = makeUnit(0, 0, 260, 500);
    const dead = makeUnit(1, 0, 260, 450);
    dead.hp = 0;
    match.units.push(attacker, dead);
    expect(findTarget(match, attacker)?.id).toBe('1-lane-0');
  });
});

describe('unit movement', () => {
  it('moves at card speed along the target direction', () => {
    const unit = makeUnit(0, 0, 0, 0);
    moveUnit(unit, 100, 0, 0.5);
    expect(unit.x).toBe(24);
    expect(unit.y).toBe(0);
  });

  it('moves diagonally at a normalized speed', () => {
    const unit = makeUnit(0, 0, 0, 0);
    moveUnit(unit, 100, 100, 0.5);
    expect(Math.hypot(unit.x, unit.y)).toBeCloseTo(24);
  });
});
