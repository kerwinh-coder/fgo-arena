import { describe, expect, it } from 'vitest';
import { PEER_PROTOCOL_VERSION, decodePeerMessage } from '../src/game/networkProtocol';

describe('Peer room protocol', () => {
  it('accepts a valid guest join request with a deck catalogue', () => {
    const message = {
      type: 'join',
      protocolVersion: PEER_PROTOCOL_VERSION,
      deck: { troops: ['saber', 'archer', 'lancer', 'rider', 'caster'], servants: ['vanguard', 'marksman', 'support'] },
      cardCatalogue: [
        { id: 'vanguard', name: 'Vanguard', kind: 'servant', cls: 'Saber', cost: 5, hp: 2200, damage: 180 },
      ],
    };
    expect(decodePeerMessage(message)?.type).toBe('join');
  });

  it('rejects unsupported protocol versions and malformed commands', () => {
    expect(decodePeerMessage({ type: 'leave', protocolVersion: 99 })).toBeNull();
    expect(decodePeerMessage({
      type: 'command',
      protocolVersion: 1,
      command: { type: 'deploy', owner: 3, cardId: 'saber', lane: 0, x: 1, y: 1 },
    })).toBeNull();
  });

  it('accepts only structurally valid command and snapshot messages', () => {
    expect(decodePeerMessage({
      type: 'command',
      protocolVersion: 1,
      command: { type: 'release-np', owner: 1, unitId: 42 },
    })?.type).toBe('command');
    expect(decodePeerMessage({ type: 'snapshot', protocolVersion: 1, snapshot: '{"schemaVersion":1}' })?.type).toBe('snapshot');
    expect(decodePeerMessage({ type: 'snapshot', protocolVersion: 1, snapshot: 42 })).toBeNull();
  });

  it('rejects legacy deployment commands with a second validation coordinate', () => {
    expect(decodePeerMessage({
      type: 'command',
      protocolVersion: 1,
      command: { type: 'deploy', owner: 1, cardId: 'saber', lane: 1, x: 540, y: 600, validationY: 120 },
    })).toBeNull();
  });

  it('validates class-specific NP presentation events', () => {
    const activation = {
      activated: true,
      owner: 0,
      servantName: 'Vanguard',
      npName: 'Aegis of the Vanguard',
      servantClass: 'Saber',
      effectType: 'shield',
      x: 260,
      y: 500,
      affectedUnitIds: [1, 2],
      affectedTowerIds: [],
    };
    expect(decodePeerMessage({ type: 'np-event', protocolVersion: 1, activation })?.type).toBe('np-event');
    expect(decodePeerMessage({ type: 'np-event', protocolVersion: 1, activation: { ...activation, effectType: 'fire' } })).toBeNull();
  });

  it('rejects unknown message kinds', () => {
    expect(decodePeerMessage({ type: 'teleport', protocolVersion: 1 })).toBeNull();
  });
});
