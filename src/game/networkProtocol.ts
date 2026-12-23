import type { BattleCommand } from './commands';
import { allCards, type CardDef } from './cards';
import type { DeckConfig } from './deck';
import type { NoblePhantasmActivation } from './noble-phantasm';

export const PEER_PROTOCOL_VERSION = 3 as const;

export type PeerMessage =
  | { type: 'join'; protocolVersion: 3; deck: DeckConfig; cardCatalogue: CardDef[] }
  | { type: 'joined'; protocolVersion: 3; snapshot: string }
  | { type: 'command'; protocolVersion: 3; sequence: number; command: BattleCommand }
  | { type: 'command-result'; protocolVersion: 3; sequence: number; accepted: boolean; reason?: string }
  | { type: 'snapshot'; protocolVersion: 3; snapshot: string }
  | { type: 'np-event'; protocolVersion: 3; activation: NoblePhantasmActivation }
  | { type: 'error'; protocolVersion: 3; message: string }
  | { type: 'leave'; protocolVersion: 3 };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isSide = (value: unknown): value is 0 | 1 => value === 0 || value === 1;
const classes = ['Saber', 'Archer', 'Lancer', 'Rider', 'Caster', 'Assassin', 'Berserker'];
const npTypes = ['single', 'line', 'heal', 'shield', 'area', 'charge', 'execute'];

const builtinCardFields: (keyof CardDef)[] = [
  'name', 'kind', 'cls', 'cost', 'hp', 'damage', 'interval', 'range',
  'speed', 'color', 'role', 'skill', 'npType', 'npName', 'npDescription',
];

const isCard = (value: unknown): value is CardDef => {
  if (!isRecord(value)) return false;
  const commonFieldsValid =
    typeof value.id === 'string' && value.id.length > 0 && value.id.length <= 100 &&
    typeof value.name === 'string' && value.name.length > 0 && value.name.length <= 80 &&
    typeof value.role === 'string' && value.role.length > 0 && value.role.length <= 80 &&
    (value.kind === 'troop' || value.kind === 'servant') &&
    classes.includes(String(value.cls)) &&
    isFinitePositive(value.cost, 100) &&
    isFinitePositive(value.hp, 100_000) &&
    isFinitePositive(value.damage, 100_000) &&
    isFinitePositive(value.interval, 120) &&
    isFinitePositive(value.range, 2_000) &&
    isFinitePositive(value.speed, 2_000) &&
    typeof value.color === 'number' && Number.isInteger(value.color) &&
      value.color >= 0 && value.color <= 0xffffff &&
    (value.skill === undefined || value.skill === 'shield' || value.skill === 'heal' || value.skill === 'burst') &&
    (value.npType === undefined || npTypes.includes(String(value.npType))) &&
    (value.npName === undefined || (typeof value.npName === 'string' && value.npName.length <= 100)) &&
    (value.npDescription === undefined || (typeof value.npDescription === 'string' && value.npDescription.length <= 240));
  if (!commonFieldsValid) return false;

  const hasSourceId = value.sourceId !== undefined;
  const hasSourceRegion = value.sourceRegion !== undefined;
  if (!hasSourceId && !hasSourceRegion) {
    const local = allCards.find((card) => card.id === value.id);
    return local !== undefined && builtinCardFields.every((field) => value[field] === local[field]);
  }

  return value.kind === 'servant' &&
    Number.isSafeInteger(value.sourceId) && (value.sourceId as number) > 0 &&
    (value.sourceRegion === 'NA' || value.sourceRegion === 'JP') &&
    value.id === `atlas-${value.sourceRegion}-${value.sourceId}` &&
    (value.rarity === undefined || value.rarity === null ||
      (typeof value.rarity === 'number' && Number.isFinite(value.rarity) && value.rarity >= 0 && value.rarity <= 5));
};

function isFinitePositive(value: unknown, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= max;
}

function isBattleCommand(value: unknown): value is BattleCommand {
  if (!isRecord(value) || !isSide(value.owner)) return false;
  if (value.type === 'deploy') {
    return typeof value.cardId === 'string' && value.cardId.length <= 100 &&
      (value.lane === 0 || value.lane === 1) &&
      typeof value.x === 'number' && Number.isFinite(value.x) &&
      typeof value.y === 'number' && Number.isFinite(value.y) &&
      value.validationY === undefined;
  }
  if (value.type === 'release-np' || value.type === 'activate-skill') return Number.isSafeInteger(value.unitId) && (value.unitId as number) > 0;
  return false;
}

export function decodePeerMessage(value: unknown): PeerMessage | null {
  if (!isRecord(value) || value.protocolVersion !== PEER_PROTOCOL_VERSION || typeof value.type !== 'string') {
    return null;
  }
  switch (value.type) {
    case 'join':
      if (
        !isRecord(value.deck) ||
        !Array.isArray(value.deck.troops) || value.deck.troops.length !== 5 ||
        !value.deck.troops.every((id) => typeof id === 'string' && id.length > 0 && id.length <= 100) ||
        !Array.isArray(value.deck.servants) || value.deck.servants.length !== 3 ||
        !value.deck.servants.every((id) => typeof id === 'string' && id.length > 0 && id.length <= 100) ||
        new Set([...value.deck.troops, ...value.deck.servants]).size !== 8 ||
        !Array.isArray(value.cardCatalogue) || value.cardCatalogue.length !== 8 ||
        !value.cardCatalogue.every(isCard) ||
        new Set(value.cardCatalogue.map((card) => (card as CardDef).id)).size !== value.cardCatalogue.length
      ) return null;
      {
        const catalogue = value.cardCatalogue as CardDef[];
        const byCardId = new Map(catalogue.map((card) => [card.id, card]));
        const selectedIds = [...value.deck.troops, ...value.deck.servants] as string[];
        if (
          selectedIds.some((id) => !byCardId.has(id)) ||
          catalogue.some((card) => !selectedIds.includes(card.id)) ||
          value.deck.troops.some((id) => byCardId.get(id)?.kind !== 'troop' ||
            byCardId.get(id)?.sourceId !== undefined) ||
          value.deck.servants.some((id) => byCardId.get(id)?.kind !== 'servant')
        ) return null;
        const externalIdentities = value.deck.servants
          .map((id) => byCardId.get(id)!)
          .filter((card) => card.sourceId !== undefined)
          .map((card) => card.sourceId);
        if (new Set(externalIdentities).size !== externalIdentities.length) return null;
      }
      return value as unknown as PeerMessage;
    case 'joined':
    case 'snapshot':
      return typeof value.snapshot === 'string' && value.snapshot.length <= 1_000_000 ? value as unknown as PeerMessage : null;
    case 'command':
      return Number.isSafeInteger(value.sequence) && (value.sequence as number) > 0 && (value.sequence as number) <= 0xffffffff &&
        isBattleCommand(value.command) ? value as unknown as PeerMessage : null;
    case 'command-result':
      return Number.isSafeInteger(value.sequence) && (value.sequence as number) > 0 && (value.sequence as number) <= 0xffffffff &&
        typeof value.accepted === 'boolean' &&
        (value.reason === undefined || (typeof value.reason === 'string' && value.reason.length <= 200))
        ? value as unknown as PeerMessage
        : null;
    case 'np-event': {
      const activation = value.activation;
      if (
        !isRecord(activation) ||
        typeof activation.activated !== 'boolean' ||
        !isSide(activation.owner) ||
        typeof activation.servantName !== 'string' || activation.servantName.length > 80 ||
        typeof activation.npName !== 'string' || activation.npName.length > 100 ||
        typeof activation.servantClass !== 'string' || !classes.includes(activation.servantClass) ||
        (activation.effectType !== 'damage' && activation.effectType !== 'heal' && activation.effectType !== 'shield') ||
        typeof activation.x !== 'number' || !Number.isFinite(activation.x) ||
        typeof activation.y !== 'number' || !Number.isFinite(activation.y) ||
        !Array.isArray(activation.affectedUnitIds) || activation.affectedUnitIds.length > 100 ||
        !activation.affectedUnitIds.every((id) => typeof id === 'number' && Number.isFinite(id)) ||
        !Array.isArray(activation.affectedTowerIds) || activation.affectedTowerIds.length > 10 ||
        !activation.affectedTowerIds.every((id) => typeof id === 'string' && id.length <= 40)
      ) return null;
      return value as unknown as PeerMessage;
    }
    case 'error':
      return typeof value.message === 'string' && value.message.length <= 200 ? value as unknown as PeerMessage : null;
    case 'leave':
      return value as unknown as PeerMessage;
    default:
      return null;
  }
}
