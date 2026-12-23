import { describe, expect, it } from 'vitest';
import { byId, registerExternalServants } from '../src/game/cards';
import { DEFAULT_DECK, type DeckConfig } from '../src/game/deck';
import { BattleSimulation } from '../src/game/simulation';
import { createInitialMatch } from '../src/game/state';
import { deserializeMatchSnapshot, serializeMatchSnapshot, validateMatchSnapshot } from '../src/game/snapshot';

describe('versioned match snapshots', () => {
  it('round-trips a live match without losing simulation state', () => {
    const match = createInitialMatch(DEFAULT_DECK, DEFAULT_DECK, 112233);
    const simulation = new BattleSimulation(match);
    simulation.step(0.05);
    const serialized = serializeMatchSnapshot(match);
    const restored = deserializeMatchSnapshot(serialized);
    expect(restored).toEqual(match);
  });

  it('round-trips metadata-backed Atlas Servant cards and units', () => {
    registerExternalServants([
      { id: 9030, name: 'Snapshot Saber', className: 'Saber', rarity: 5 },
    ], 'NA');
    const deck: DeckConfig = {
      troops: [...DEFAULT_DECK.troops],
      servants: ['atlas-NA-9030', 'marksman', 'support'],
    };
    const match = createInitialMatch(deck);
    match.players[0].hand = ['atlas-NA-9030'];
    match.players[0].queue = match.players[0].queue.filter((id) => id !== 'atlas-NA-9030');
    const simulation = new BattleSimulation(match);
    simulation.deploy(0, byId('atlas-NA-9030'), 0, 260, 500);
    const restored = deserializeMatchSnapshot(serializeMatchSnapshot(match));
    expect(restored.units[0].card.id).toBe('atlas-NA-9030');
    expect(restored.units[0].card.name).toBe('Snapshot Saber');
    expect(restored.units[0].card.sourceRegion).toBe('NA');
  });

  it('rejects snapshots with unbounded battlefield and player collections', () => {
    const baseline = JSON.parse(serializeMatchSnapshot(createInitialMatch(DEFAULT_DECK)));
    const tooManyUnits = structuredClone(baseline);
    tooManyUnits.match.units = Array.from({ length: 257 }, (_, index) => ({
      id: index + 1,
      owner: 0,
      card: byId('saber'),
      lane: 0,
      x: 260,
      y: 500,
      hp: 900,
      maxHp: 900,
      shield: 0,
      shieldTime: 0,
      attackCd: 0,
      skillCd: 0,
      np: 0,
      damageBonus: 0,
      targetId: null,
    }));
    expect(validateMatchSnapshot(tooManyUnits)).toBe(false);

    const tooManyTowers = structuredClone(baseline);
    tooManyTowers.match.towers.pop();
    expect(validateMatchSnapshot(tooManyTowers)).toBe(false);

    const oversizedHand = structuredClone(baseline);
    oversizedHand.match.players[0].hand = Array.from({ length: 5 }, () => 'saber');
    expect(validateMatchSnapshot(oversizedHand)).toBe(false);
  });

  it('rejects unsupported snapshot schema versions', () => {
    const envelope = JSON.parse(serializeMatchSnapshot(createInitialMatch(DEFAULT_DECK)));
    envelope.schemaVersion = 2;
    expect(validateMatchSnapshot(envelope)).toBe(false);
    expect(() => deserializeMatchSnapshot(JSON.stringify(envelope))).toThrow('Unsupported or malformed');
  });

  it('rejects malformed JSON and invalid match structures', () => {
    expect(() => deserializeMatchSnapshot('{broken')).toThrow('Invalid match snapshot JSON');
    expect(validateMatchSnapshot({ schemaVersion: 1, match: { time: 1 } })).toBe(false);
  });
});

it('rejects incomplete or duplicate card catalogues', () => {
  const envelope = JSON.parse(serializeMatchSnapshot(createInitialMatch(DEFAULT_DECK)));
  const incomplete = structuredClone(envelope);
  incomplete.cardCatalogue.pop();
  expect(validateMatchSnapshot(incomplete)).toBe(false);
  const duplicate = structuredClone(envelope);
  duplicate.cardCatalogue.push(duplicate.cardCatalogue[0]);
  expect(validateMatchSnapshot(duplicate)).toBe(false);
});
