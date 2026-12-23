import { describe, expect, it } from 'vitest';
import { byId, registerExternalServants } from '../src/game/cards';
import { applyBattleCommand, applyDeployment, validateDeployment } from '../src/game/commands';
import { DEFAULT_DECK, type DeckConfig } from '../src/game/deck';
import { createInitialMatch, createPlayerState } from '../src/game/state';

describe('deployment command validation', () => {
  it('accepts an affordable card in the hand inside the deployment zone', () => {
    const player = createPlayerState(DEFAULT_DECK);
    expect(validateDeployment(player, byId('saber'), 500).valid).toBe(true);
  });

  it('rejects deployment on the opponent half', () => {
    const player = createPlayerState(DEFAULT_DECK);
    expect(validateDeployment(player, byId('saber'), 349)).toEqual({
      valid: false,
      reason: 'Deploy only on your lower half.',
    });
  });

  it('rejects a card that is not currently in the hand', () => {
    const player = createPlayerState(DEFAULT_DECK);
    expect(validateDeployment(player, byId('shade'), 500).valid).toBe(false);
  });

  it('rejects insufficient Mana without mutating player state', () => {
    const player = createPlayerState(DEFAULT_DECK);
    player.mana = 2;
    const before = structuredClone(player);
    expect(validateDeployment(player, byId('saber'), 500).valid).toBe(false);
    expect(player).toEqual(before);
  });

  it('rejects a Servant that is already deployed or respawning', () => {
    const player = createPlayerState(DEFAULT_DECK);
    player.hand.push('vanguard');
    player.servants.vanguard = -1;
    expect(validateDeployment(player, byId('vanguard'), 500).valid).toBe(false);
    player.servants.vanguard = 12;
    expect(validateDeployment(player, byId('vanguard'), 500).valid).toBe(false);
  });
});

describe('shared AI deployment validation', () => {
  it('accepts an AI card in the upper deployment zone', () => {
    const aiPlayer = createPlayerState(DEFAULT_DECK);
    expect(validateDeployment(aiPlayer, byId('saber'), 120, 1).valid).toBe(true);
  });

  it('rejects an AI deployment in the player half', () => {
    const aiPlayer = createPlayerState(DEFAULT_DECK);
    expect(validateDeployment(aiPlayer, byId('saber'), 500, 1)).toEqual({
      valid: false,
      reason: 'Deploy only on your upper half.',
    });
  });
});

describe('shared deployment command application', () => {
  it('spends Mana, spawns a troop, and cycles its card', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    const result = applyDeployment(match, 0, byId('saber'), 0, 260, 500);
    expect(result.valid).toBe(true);
    expect(match.players[0].mana).toBe(2);
    expect(match.units).toHaveLength(1);
    expect(match.units[0].owner).toBe(0);
    expect(match.players[0].hand).toEqual(['archer', 'lancer', 'caster', 'berserker']);
    expect(match.players[0].queue.at(-1)).toBe('saber');
  });

  it('locks a deployed Servant until its death and respawn cycle', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    match.players[0].hand = ['vanguard'];
    match.players[0].queue = [];
    const result = applyDeployment(match, 0, byId('vanguard'), 1, 540, 500);
    expect(result.valid).toBe(true);
    expect(match.players[0].servants.vanguard).toBe(-1);
    expect(match.units[0].card.id).toBe('vanguard');
    expect(match.units[0].skillCd).toBe(7);
  });

  it('applies the same command rules to AI deployments', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    const result = applyDeployment(match, 1, byId('saber'), 1, 540, 120);
    expect(result.valid).toBe(true);
    expect(match.units[0].owner).toBe(1);
    expect(match.players[1].mana).toBe(2);
  });

  it('has no side effects when a deployment command is invalid', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    match.players[0].mana = 2;
    const before = structuredClone(match);
    const result = applyDeployment(match, 0, byId('saber'), 0, 260, 500);
    expect(result.valid).toBe(false);
    expect(match).toEqual(before);
  });
});

it('rejects deployment commands after the match ends', () => {
  const match = createInitialMatch(DEFAULT_DECK);
  match.phase = 'ended';
  const before = structuredClone(match);
  const result = applyDeployment(match, 0, byId('saber'), 0, 260, 500);
  expect(result).toEqual({ valid: false, reason: 'The match has ended.' });
  expect(match).toEqual(before);
});

it('rejects the actual spawn coordinate when a remote client supplies a spoofed legacy validation override', () => {
  const match = createInitialMatch(DEFAULT_DECK);
  const before = structuredClone(match);
  const spoofedCommand = {
    type: 'deploy',
    owner: 1,
    cardId: 'saber',
    lane: 1,
    x: 540,
    y: 600,
    validationY: 120,
  } as never;
  const result = applyBattleCommand(match, spoofedCommand);
  expect(result).toEqual({ accepted: false, reason: 'Deploy only on your upper half.' });
  expect(match).toEqual(before);
});

it('rejects invalid lane coordinates without changing match state', () => {
  const match = createInitialMatch(DEFAULT_DECK);
  const before = structuredClone(match);
  const result = applyDeployment(match, 0, byId('saber'), 0, 540, 500);
  expect(result).toEqual({ valid: false, reason: 'Invalid lane coordinates.' });
  expect(match).toEqual(before);
});

it('rejects non-finite and out-of-arena deployment coordinates', () => {
  const player = createPlayerState(DEFAULT_DECK);
  expect(validateDeployment(player, byId('saber'), Number.NaN).valid).toBe(false);
  expect(validateDeployment(player, byId('saber'), 701).valid).toBe(false);
  expect(validateDeployment(player, byId('saber'), -1, 1).valid).toBe(false);
});

it('deploys a registered Atlas Servant using its class template', () => {
  registerExternalServants([
    { id: 9002, name: 'Atlas Archer', className: 'Archer', rarity: 4 },
  ], 'NA');
  const deck: DeckConfig = {
    troops: [...DEFAULT_DECK.troops],
    servants: ['atlas-NA-9002', 'vanguard', 'support'],
  };
  const match = createInitialMatch(deck);
  match.players[0].hand = ['atlas-NA-9002'];
  const card = byId('atlas-NA-9002');
  const result = applyDeployment(match, 0, card, 1, 540, 500);
  expect(result.valid).toBe(true);
  expect(match.units[0].card.name).toBe('Atlas Archer');
  expect(match.units[0].card.cls).toBe('Archer');
  expect(match.players[0].servants['atlas-NA-9002']).toBe(-1);
});

describe('serializable BattleCommand envelope', () => {
  it('accepts a deployment command and mutates the match through shared validation', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    const command = { type: 'deploy', owner: 0, cardId: 'saber', lane: 0, x: 260, y: 500 } as const;
    const result = applyBattleCommand(match, command);
    expect(result.accepted).toBe(true);
    expect(match.units[0].card.id).toBe('saber');
    expect(match.players[0].mana).toBe(2);
  });

  it('rejects unknown card IDs without mutating the match', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    const before = structuredClone(match);
    const result = applyBattleCommand(match, {
      type: 'deploy', owner: 0, cardId: 'unknown-card', lane: 0, x: 260, y: 500,
    });
    expect(result.accepted).toBe(false);
    expect(match).toEqual(before);
  });

  it('prevents one side from activating the opposing Servant', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    const card = byId('vanguard');
    match.units.push({
      id: 900, owner: 0, card, lane: 0, x: 260, y: 500,
      hp: card.hp, maxHp: card.hp, shield: 0, shieldTime: 0,
      attackCd: 0, skillCd: 0, np: 100, damageBonus: 0, targetId: null,
    });
    const result = applyBattleCommand(match, { type: 'release-np', owner: 1, unitId: 900 });
    expect(result.accepted).toBe(false);
    expect(match.units[0].np).toBe(100);
  });

  it('accepts a valid NP command and returns a presentation payload', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    const card = byId('vanguard');
    match.units.push({
      id: 901, owner: 0, card, lane: 0, x: 260, y: 500,
      hp: card.hp, maxHp: card.hp, shield: 0, shieldTime: 0,
      attackCd: 0, skillCd: 0, np: 100, damageBonus: 0, targetId: null,
    });
    const result = applyBattleCommand(match, { type: 'release-np', owner: 0, unitId: 901 });
    expect(result.accepted).toBe(true);
    expect(result.activation?.servantName).toBe('Vanguard');
    expect(match.units[0].np).toBe(0);
  });

  it('round-trips through JSON for future network transport', () => {
    const command = {
      type: 'deploy',
      owner: 1,
      cardId: 'atlas-NA-1234',
      lane: 1,
      x: 540,
      y: 120,
    } as const;
    expect(JSON.parse(JSON.stringify(command))).toEqual(command);
  });
});
