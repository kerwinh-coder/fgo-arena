import { describe, expect, it } from 'vitest';
import { byId } from '../src/game/cards';
import { validateDeployment } from '../src/game/commands';
import { DEFAULT_DECK } from '../src/game/deck';
import { createPlayerState } from '../src/game/state';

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
