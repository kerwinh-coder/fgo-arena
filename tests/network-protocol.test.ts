import { describe, expect, it } from 'vitest';
import { byId } from '../src/game/cards';
import { PEER_PROTOCOL_VERSION, decodePeerMessage } from '../src/game/networkProtocol';

const defaultCardIds = ['saber', 'archer', 'lancer', 'rider', 'caster', 'vanguard', 'marksman', 'support'];
const defaultCatalogue = () => defaultCardIds.map((id) => ({ ...byId(id) }));

describe('Peer room protocol', () => {
  it('accepts a valid guest join request with a deck catalogue', () => {
    const message = {
      type: 'join',
      protocolVersion: PEER_PROTOCOL_VERSION,
      deck: { troops: ['saber', 'archer', 'lancer', 'rider', 'caster'], servants: ['vanguard', 'marksman', 'support'] },
      cardCatalogue: defaultCatalogue(),
    };
    expect(decodePeerMessage(message)?.type).toBe('join');
  });

  it('rejects unsupported protocol versions and malformed commands', () => {
    expect(decodePeerMessage({ type: 'leave', protocolVersion: PEER_PROTOCOL_VERSION })?.type).toBe('leave');
    expect(decodePeerMessage({ type: 'leave', protocolVersion: 99 })).toBeNull();
    expect(decodePeerMessage({
      type: 'command',
      protocolVersion: PEER_PROTOCOL_VERSION,
      sequence: 1,
      command: { type: 'deploy', owner: 3, cardId: 'saber', lane: 0, x: 1, y: 1 },
    })).toBeNull();
  });

  it('accepts only structurally valid command and snapshot messages', () => {
    expect(decodePeerMessage({
      type: 'command',
      protocolVersion: PEER_PROTOCOL_VERSION,
      sequence: 1,
      command: { type: 'release-np', owner: 1, unitId: 42 },
    })?.type).toBe('command');
    expect(decodePeerMessage({ type: 'snapshot', protocolVersion: PEER_PROTOCOL_VERSION, snapshot: '{"schemaVersion":1}' })?.type).toBe('snapshot');
    expect(decodePeerMessage({ type: 'snapshot', protocolVersion: PEER_PROTOCOL_VERSION, snapshot: 42 })).toBeNull();
  });

  it('rejects legacy deployment commands with a second validation coordinate', () => {
    expect(decodePeerMessage({
      type: 'command',
      protocolVersion: PEER_PROTOCOL_VERSION,
      sequence: 1,
      command: { type: 'deploy', owner: 1, cardId: 'saber', lane: 1, x: 540, y: 600, validationY: 120 },
    })).toBeNull();
  });

  it('requires positive safe command sequences and validates acknowledgements', () => {
    const command = {
      type: 'command',
      protocolVersion: PEER_PROTOCOL_VERSION,
      sequence: 1,
      command: { type: 'release-np', owner: 1, unitId: 42 },
    };
    expect(decodePeerMessage(command)?.type).toBe('command');
    expect(decodePeerMessage({ ...command, sequence: 0 })).toBeNull();
    expect(decodePeerMessage({ ...command, sequence: Number.MAX_SAFE_INTEGER + 1 })).toBeNull();
    expect(decodePeerMessage({ ...command, sequence: 0x1_0000_0000 })).toBeNull();
    const { sequence: _sequence, ...missingSequence } = command;
    expect(decodePeerMessage(missingSequence)).toBeNull();

    expect(decodePeerMessage({
      type: 'command-result', protocolVersion: PEER_PROTOCOL_VERSION,
      sequence: 1, accepted: true,
    })?.type).toBe('command-result');
    expect(decodePeerMessage({
      type: 'command-result', protocolVersion: PEER_PROTOCOL_VERSION,
      sequence: 0, accepted: true,
    })).toBeNull();
  });

  it('accepts sequenced manual skill commands and rejects invalid unit IDs', () => {
    const message = { type: 'command', protocolVersion: PEER_PROTOCOL_VERSION, sequence: 2,
      command: { type: 'activate-skill', owner: 1, unitId: 42 } };
    expect(decodePeerMessage(message)?.type).toBe('command');
    expect(decodePeerMessage({ ...message, command: { ...message.command, unitId: 0 } })).toBeNull();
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
    expect(decodePeerMessage({ type: 'np-event', protocolVersion: PEER_PROTOCOL_VERSION, activation })?.type).toBe('np-event');
    expect(decodePeerMessage({ type: 'np-event', protocolVersion: PEER_PROTOCOL_VERSION, activation: { ...activation, effectType: 'fire' } })).toBeNull();
  });

  it('rejects duplicate card catalogue ids and malformed deck selections', () => {
    const card = byId('vanguard');
    const base = {
      type: 'join',
      protocolVersion: PEER_PROTOCOL_VERSION,
      deck: { troops: ['saber', 'archer', 'lancer', 'rider', 'caster'], servants: ['vanguard', 'marksman', 'support'] },
      cardCatalogue: defaultCatalogue(),
    };
    expect(decodePeerMessage({ ...base, cardCatalogue: [...base.cardCatalogue, { ...card }] })).toBeNull();
    expect(decodePeerMessage({
      ...base,
      deck: { ...base.deck, troops: ['saber', 'saber', 'lancer', 'rider', 'caster'] },
    })).toBeNull();
    expect(decodePeerMessage({
      ...base,
      deck: { ...base.deck, servants: ['vanguard', 'marksman'] },
    })).toBeNull();
  });

  it('accepts a well-formed Atlas identity and rejects spoofed source metadata', () => {
    const atlasCard = {
      ...byId('vanguard'),
      id: 'atlas-NA-1234', name: 'Atlas Example', sourceId: 1234, sourceRegion: 'NA' as const, rarity: 5,
    };
    const base = {
      type: 'join',
      protocolVersion: PEER_PROTOCOL_VERSION,
      deck: { troops: ['saber', 'archer', 'lancer', 'rider', 'caster'], servants: ['atlas-NA-1234', 'marksman', 'support'] },
      cardCatalogue: [
        ...['saber', 'archer', 'lancer', 'rider', 'caster'].map((id) => ({ ...byId(id) })),
        atlasCard, { ...byId('marksman') }, { ...byId('support') },
      ],
    };
    expect(decodePeerMessage(base)?.type).toBe('join');
    expect(decodePeerMessage({
      ...base,
      cardCatalogue: base.cardCatalogue.map((card) => card.id === 'atlas-NA-1234' ? { ...card, id: 'atlas-JP-1234' } : card),
    })).toBeNull();
    expect(decodePeerMessage({
      ...base,
      cardCatalogue: base.cardCatalogue.map((card) => card.id === 'atlas-NA-1234' ? { ...card, sourceId: 1.5 } : card),
    })).toBeNull();
  });

  it('rejects spoofed built-in stats and unselected Atlas records', () => {
    const base = {
      type: 'join',
      protocolVersion: PEER_PROTOCOL_VERSION,
      deck: { troops: ['saber', 'archer', 'lancer', 'rider', 'caster'], servants: ['vanguard', 'marksman', 'support'] },
      cardCatalogue: defaultCatalogue(),
    };
    const spoofed = base.cardCatalogue.map((card) =>
      card.id === 'saber' ? { ...card, hp: card.hp * 10 } : card,
    );
    expect(decodePeerMessage({ ...base, cardCatalogue: spoofed })).toBeNull();

    const extraAtlas = {
      ...byId('vanguard'),
      id: 'atlas-NA-5678', name: 'Unselected Servant',
      sourceId: 5678, sourceRegion: 'NA',
    };
    expect(decodePeerMessage({
      ...base,
      cardCatalogue: [...base.cardCatalogue, extraAtlas],
    })).toBeNull();
  });

  it('rejects unknown message kinds', () => {
    expect(decodePeerMessage({ type: 'teleport', protocolVersion: PEER_PROTOCOL_VERSION })).toBeNull();
  });
});
