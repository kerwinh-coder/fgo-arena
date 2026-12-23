import { describe, expect, it } from 'vitest';
import { byId } from '../src/game/cards';
import { DEFAULT_DECK } from '../src/game/deck';
import { activateServantSkill } from '../src/game/skills';
import { createInitialMatch, type Unit } from '../src/game/state';

function makeServant(id: string): Unit {
  const card = byId(id);
  return {
    id: 100,
    owner: 0,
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

describe('automatic Servant skills', () => {
  it('grants a timed shield and starts cooldown', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    const vanguard = makeServant('vanguard');
    match.units.push(vanguard);
    expect(activateServantSkill(match, vanguard)).toBe('Vanguard used Aegis.');
    expect(vanguard.shield).toBe(500);
    expect(vanguard.shieldTime).toBe(4);
    expect(vanguard.skillCd).toBe(18);
  });

  it('heals the ally with the greatest missing HP', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    const support = makeServant('support');
    const heavilyWounded = makeServant('vanguard');
    heavilyWounded.id = 101;
    heavilyWounded.hp = 500;
    const lightlyWounded = makeServant('marksman');
    lightlyWounded.id = 102;
    lightlyWounded.hp = 1400;
    match.units.push(support, heavilyWounded, lightlyWounded);
    expect(activateServantSkill(match, support)).toBe('Support healed an ally.');
    expect(heavilyWounded.hp).toBe(850);
    expect(lightlyWounded.hp).toBe(1400);
    expect(support.skillCd).toBe(18);
  });

  it('does not consume cooldown when no ally needs healing', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    const support = makeServant('support');
    match.units.push(support);
    expect(activateServantSkill(match, support)).toBeNull();
    expect(support.skillCd).toBe(0);
  });

  it('adds a one-hit damage bonus and starts cooldown', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    const marksman = makeServant('marksman');
    match.units.push(marksman);
    expect(activateServantSkill(match, marksman)).toBe('Marksman used Focus.');
    expect(marksman.damageBonus).toBe(35);
    expect(marksman.skillCd).toBe(18);
  });

  it('does not reactivate while the cooldown is active', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    const vanguard = makeServant('vanguard');
    vanguard.skillCd = 3;
    expect(activateServantSkill(match, vanguard)).toBeNull();
    expect(vanguard.shield).toBe(0);
  });
});
