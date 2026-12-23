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

  it('rejects unknown message kinds', () => {
    expect(decodePeerMessage({ type: 'teleport', protocolVersion: 1 })).toBeNull();
  });
});
