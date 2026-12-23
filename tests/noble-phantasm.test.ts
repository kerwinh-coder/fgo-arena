import { describe, expect, it } from 'vitest';
import { byId } from '../src/game/cards';
import { DEFAULT_DECK } from '../src/game/deck';
import { resolveNoblePhantasm } from '../src/game/noble-phantasm';
import { createInitialMatch, type Unit } from '../src/game/state';

function makeUnit(id: string, owner: 0 | 1, x: number, y: number): Unit {
  const card = byId(id);
  return {
    id: owner * 100 + x + y,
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
    np: 100,
    damageBonus: 0,
    targetId: null,
  };
}

describe('Noble Phantasm resolution', () => {
  it('does not activate below full gauge or for a troop', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    const servant = makeUnit('vanguard', 0, 260, 500);
    servant.np = 99;
    expect(resolveNoblePhantasm(match, servant).activated).toBe(false);
    expect(servant.np).toBe(99);
    const troop = makeUnit('saber', 0, 260, 500);
    expect(resolveNoblePhantasm(match, troop).activated).toBe(false);
  });

  it('applies class-scaled area damage and shield absorption', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    const servant = makeUnit('vanguard', 0, 260, 500);
    const lancer = makeUnit('lancer', 1, 260, 400);
    lancer.shield = 100;
    match.units.push(servant, lancer);
    const result = resolveNoblePhantasm(match, servant);
    expect(result.activated).toBe(true);
    expect(result.affectedUnitIds).toContain(lancer.id);
    expect(lancer.shield).toBe(0);
    expect(lancer.hp).toBe(362);
    expect(servant.np).toBe(0);
  });

  it('does not damage friendly, dead, or distant units', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    const servant = makeUnit('vanguard', 0, 260, 500);
    const friendly = makeUnit('saber', 0, 260, 490);
    const dead = makeUnit('lancer', 1, 260, 490);
    dead.hp = 0;
    const distant = makeUnit('archer', 1, 260, 300);
    match.units.push(servant, friendly, dead, distant);
    const result = resolveNoblePhantasm(match, servant);
    expect(result.affectedUnitIds).toEqual([]);
  });

  it('cannot damage the Core until a Lane Tower has fallen', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    const servant = makeUnit('vanguard', 0, 260, 500);
    const lane = match.towers.find((tower) => tower.id === '1-lane-0')!;
    const core = match.towers.find((tower) => tower.id === '1-core')!;
    lane.x = 700;
    lane.y = 100;
    core.x = 260;
    core.y = 500;
    resolveNoblePhantasm(match, servant);
    expect(core.hp).toBe(4500);
    servant.np = 100;
    lane.hp = 0;
    resolveNoblePhantasm(match, servant);
    expect(core.hp).toBe(4320);
  });
});
