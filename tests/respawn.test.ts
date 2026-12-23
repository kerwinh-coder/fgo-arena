import { describe, expect, it } from 'vitest';
import { byId } from '../src/game/cards';
import { DEFAULT_DECK } from '../src/game/deck';
import { advanceServantRespawns, processRespawnTick, resolveUnitDeaths } from '../src/game/respawn';
import { createInitialMatch, type Unit } from '../src/game/state';

function makeUnit(id: string, owner: 0 | 1 = 0): Unit {
  const card = byId(id);
  return {
    id: 1,
    owner,
    card,
    lane: 0,
    x: 260,
    y: 500,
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

describe('unit death and Servant respawn', () => {
  it('removes defeated troops without starting a Servant timer', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    const troop = makeUnit('saber');
    troop.hp = 0;
    match.units.push(troop);
    expect(resolveUnitDeaths(match)).toEqual([]);
    expect(match.units).toHaveLength(0);
    expect(match.players[0].servants.vanguard).toBe(0);
  });

  it('starts a 30-second respawn timer when a Servant dies', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    const servant = makeUnit('vanguard');
    servant.hp = 0;
    match.units.push(servant);
    expect(resolveUnitDeaths(match)).toEqual(['Vanguard defeated; respawn in 30s.']);
    expect(match.players[0].servants.vanguard).toBe(30);
  });

  it('does not return a Servant card before its timer expires', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    const player = match.players[0];
    player.hand = ['saber'];
    player.queue = [];
    player.servants.vanguard = 30;
    expect(advanceServantRespawns(match, 29)).toEqual([]);
    expect(player.servants.vanguard).toBe(1);
    expect(player.hand).toEqual(['saber']);
  });

  it('returns the card exactly once when the timer expires', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    const player = match.players[0];
    player.hand = ['saber'];
    player.queue = [];
    player.servants.vanguard = 1;
    expect(advanceServantRespawns(match, 1)).toEqual(['Vanguard is ready to redeploy.']);
    expect(player.servants.vanguard).toBe(0);
    expect(player.hand).toContain('vanguard');
    expect(advanceServantRespawns(match, 1)).toEqual([]);
    expect(player.hand.filter((id) => id === 'vanguard')).toHaveLength(1);
  });
});

describe('respawn tick ordering', () => {
  it('starts a newly defeated Servant at the full 30 seconds', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    const servant = makeUnit('vanguard');
    servant.hp = 0;
    match.units.push(servant);
    processRespawnTick(match, 0.05);
    expect(match.players[0].servants.vanguard).toBe(30);
  });

  it('advances an existing timer before processing new deaths', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    match.players[0].servants.support = 0.05;
    const servant = makeUnit('vanguard');
    servant.hp = 0;
    match.units.push(servant);
    const messages = processRespawnTick(match, 0.05);
    expect(match.players[0].servants.support).toBe(0);
    expect(match.players[0].servants.vanguard).toBe(30);
    expect(messages).toContain('Support is ready to redeploy.');
    expect(messages).toContain('Vanguard defeated; respawn in 30s.');
  });
});
