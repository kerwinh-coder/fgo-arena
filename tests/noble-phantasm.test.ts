import { describe, expect, it } from 'vitest';
import { byId } from '../src/game/cards';
import { DEFAULT_DECK } from '../src/game/deck';
import { resolveNoblePhantasm } from '../src/game/noble-phantasm';
import { createInitialMatch, type Unit } from '../src/game/state';

let nextUnitId = 1;
function makeUnit(id: string, owner: 0 | 1, x: number, y: number): Unit {
  const card = byId(id);
  return {
    id: nextUnitId++,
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

  it('Vanguard grants a defensive shield to nearby allies', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    const servant = makeUnit('vanguard', 0, 260, 500);
    const ally = makeUnit('saber', 0, 260, 490);
    const enemy = makeUnit('lancer', 1, 260, 400);
    match.units.push(servant, ally, enemy);
    const result = resolveNoblePhantasm(match, servant);
    expect(result.effectType).toBe('shield');
    expect(result.npName).toBe('Aegis of the Vanguard');
    expect(result.affectedUnitIds).toContain(ally.id);
    expect(ally.shield).toBe(650);
    expect(ally.shieldTime).toBe(5);
    expect(enemy.hp).toBe(enemy.maxHp);
  });

  it('Support heals injured allies but does not heal enemies', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    const servant = makeUnit('support', 0, 260, 500);
    const ally = makeUnit('saber', 0, 260, 490);
    ally.hp = 500;
    const enemy = makeUnit('lancer', 1, 260, 400);
    enemy.hp = 300;
    match.units.push(servant, ally, enemy);
    const result = resolveNoblePhantasm(match, servant);
    expect(result.effectType).toBe('heal');
    expect(ally.hp).toBe(900);
    expect(enemy.hp).toBe(300);
    expect(result.affectedUnitIds).toContain(ally.id);
  });

  it('Marksman focuses the nearest enemy with class-scaled single-target damage', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    const servant = makeUnit('marksman', 0, 260, 500);
    const near = makeUnit('lancer', 1, 260, 400);
    const far = makeUnit('saber', 1, 260, 360);
    match.units.push(servant, near, far);
    const result = resolveNoblePhantasm(match, servant);
    expect(result.npName).toBe("Archer's Verdict");
    expect(result.affectedUnitIds).toEqual([near.id]);
    expect(near.hp).toBe(92);
    expect(far.hp).toBe(far.maxHp);
  });

  it('Dragoon damages enemies in a forward line on its own lane', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    const servant = makeUnit('dragoon', 0, 260, 500);
    const inLine = makeUnit('saber', 1, 260, 400);
    const offLane = makeUnit('saber', 1, 360, 400);
    const behind = makeUnit('saber', 1, 260, 540);
    match.units.push(servant, inLine, offLane, behind);
    const result = resolveNoblePhantasm(match, servant);
    expect(result.npName).toBe('Piercing Gale');
    expect(result.affectedUnitIds).toEqual([inLine.id]);
    expect(inLine.hp).toBe(484);
    expect(offLane.hp).toBe(offLane.maxHp);
    expect(behind.hp).toBe(behind.maxHp);
  });

  it('Courier charges forward through a wider lane corridor', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    const servant = makeUnit('courier', 0, 260, 500);
    const inCharge = makeUnit('saber', 1, 330, 400);
    const outside = makeUnit('saber', 1, 350, 400);
    match.units.push(servant, inCharge, outside);
    const result = resolveNoblePhantasm(match, servant);
    expect(result.npName).toBe('Riding Star');
    expect(result.affectedUnitIds).toEqual([inCharge.id]);
    expect(inCharge.hp).toBe(340);
    expect(outside.hp).toBe(outside.maxHp);
  });

  it('Shade executes the lowest-HP nearby enemy', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    const servant = makeUnit('shade', 0, 260, 500);
    const low = makeUnit('rider', 1, 260, 400);
    low.hp = 100;
    const healthy = makeUnit('rider', 1, 260, 390);
    healthy.hp = 700;
    match.units.push(servant, low, healthy);
    const result = resolveNoblePhantasm(match, servant);
    expect(result.npName).toBe('Silent Requiem');
    expect(result.affectedUnitIds).toEqual([low.id]);
    expect(low.hp).toBeLessThanOrEqual(0);
    expect(healthy.hp).toBe(700);
  });

  it('Mad Knight deals class-scaled area damage and respects shields', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    const servant = makeUnit('mad-knight', 0, 260, 500);
    const lancer = makeUnit('lancer', 1, 260, 400);
    lancer.shield = 100;
    match.units.push(servant, lancer);
    const result = resolveNoblePhantasm(match, servant);
    expect(result.effectType).toBe('damage');
    expect(result.affectedUnitIds).toContain(lancer.id);
    expect(lancer.shield).toBe(0);
    expect(lancer.hp).toBe(380);
    expect(servant.np).toBe(0);
  });

  it('does not damage friendly, dead, or distant units with an area NP', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    const servant = makeUnit('mad-knight', 0, 260, 500);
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
    const servant = makeUnit('mad-knight', 0, 260, 500);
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
