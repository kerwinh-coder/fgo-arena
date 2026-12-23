import type { BattleCommand } from './commands';
import type { CardDef } from './cards';
import type { DeckConfig } from './deck';
import type { NoblePhantasmActivation } from './noble-phantasm';

export const PEER_PROTOCOL_VERSION = 1 as const;

export type PeerMessage =
  | { type: 'join'; protocolVersion: 1; deck: DeckConfig; cardCatalogue: CardDef[] }
  | { type: 'joined'; protocolVersion: 1; snapshot: string }
  | { type: 'command'; protocolVersion: 1; command: BattleCommand }
  | { type: 'command-result'; protocolVersion: 1; accepted: boolean; reason?: string }
  | { type: 'snapshot'; protocolVersion: 1; snapshot: string }
  | { type: 'np-event'; protocolVersion: 1; activation: NoblePhantasmActivation }
  | { type: 'error'; protocolVersion: 1; message: string }
  | { type: 'leave'; protocolVersion: 1 };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isSide = (value: unknown): value is 0 | 1 => value === 0 || value === 1;
const isCard = (value: unknown): value is CardDef =>
  isRecord(value) &&
  typeof value.id === 'string' && value.id.length <= 100 &&
  typeof value.name === 'string' && value.name.length <= 80 &&
  (value.kind === 'troop' || value.kind === 'servant') &&
  ['Saber', 'Archer', 'Lancer', 'Rider', 'Caster', 'Assassin', 'Berserker'].includes(String(value.cls)) &&
  [value.cost, value.hp, value.damage].every((number) => typeof number === 'number' && Number.isFinite(number));

function isBattleCommand(value: unknown): value is BattleCommand {
  if (!isRecord(value) || !isSide(value.owner)) return false;
  if (value.type === 'deploy') {
    return typeof value.cardId === 'string' && value.cardId.length <= 100 &&
      (value.lane === 0 || value.lane === 1) &&
      typeof value.x === 'number' && Number.isFinite(value.x) &&
      typeof value.y === 'number' && Number.isFinite(value.y) &&
      (value.validationY === undefined || (typeof value.validationY === 'number' && Number.isFinite(value.validationY)));
  }
  return value.type === 'release-np' && typeof value.unitId === 'number' && Number.isFinite(value.unitId);
}

export function decodePeerMessage(value: unknown): PeerMessage | null {
  if (!isRecord(value) || value.protocolVersion !== PEER_PROTOCOL_VERSION || typeof value.type !== 'string') {
    return null;
  }
  switch (value.type) {
    case 'join':
      if (
        !isRecord(value.deck) ||
        !Array.isArray(value.deck.troops) || value.deck.troops.length > 7 ||
        !value.deck.troops.every((id) => typeof id === 'string' && id.length <= 100) ||
        !Array.isArray(value.deck.servants) || value.deck.servants.length > 3 ||
        !value.deck.servants.every((id) => typeof id === 'string' && id.length <= 100) ||
        !Array.isArray(value.cardCatalogue) || value.cardCatalogue.length > 32 ||
        !value.cardCatalogue.every(isCard)
      ) return null;
      return value as unknown as PeerMessage;
    case 'joined':
    case 'snapshot':
      return typeof value.snapshot === 'string' && value.snapshot.length <= 1_000_000 ? value as unknown as PeerMessage : null;
    case 'command':
      return isBattleCommand(value.command) ? value as unknown as PeerMessage : null;
    case 'command-result':
      return typeof value.accepted === 'boolean' &&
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
        typeof activation.servantClass !== 'string' || activation.servantClass.length > 20 ||
        (activation.effectType !== 'damage' && activation.effectType !== 'heal' && activation.effectType !== 'shield') ||
        typeof activation.x !== 'number' || !Number.isFinite(activation.x) ||
        typeof activation.y !== 'number' || !Number.isFinite(activation.y) ||
        !Array.isArray(activation.affectedUnitIds) || activation.affectedUnitIds.length > 100 ||
        !activation.affectedUnitIds.every((id) => typeof id === 'number' && Number.isFinite(id)) ||
        !Array.isArray(activation.affectedTowerIds) || activation.affectedTowerIds.length > 10 ||
        !activation.affectedTowerIds.every((id) => typeof id === 'string')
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
