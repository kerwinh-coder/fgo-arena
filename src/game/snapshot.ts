import { byId, registerCardDefinitions, type CardDef } from './cards';
import type { Match, Player, Side, Tower, Unit } from './state';
import type { ClassName } from './rules';

export type MatchSnapshotEnvelope = {
  schemaVersion: 1;
  cardCatalogue: CardDef[];
  match: Match;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);
const isSide = (value: unknown): value is Side => value === 0 || value === 1;
const classes: ClassName[] = ['Saber', 'Archer', 'Lancer', 'Rider', 'Caster', 'Assassin', 'Berserker'];

function isCard(value: unknown): value is CardDef {
  if (!isRecord(value)) return false;
  const sourceIdValid = value.sourceId === undefined || isNumber(value.sourceId);
  const sourceRegionValid = value.sourceRegion === undefined || value.sourceRegion === 'NA' || value.sourceRegion === 'JP';
  const rarityValid = value.rarity === undefined || value.rarity === null || isNumber(value.rarity);
  const sourceIdentityValid = value.sourceId === undefined
    ? value.sourceRegion === undefined
    : sourceRegionValid && value.id === `atlas-${value.sourceRegion}-${value.sourceId}`;
  const skillValid = value.skill === undefined || value.skill === 'shield' || value.skill === 'heal' || value.skill === 'burst';
  const npTypeValid = value.npType === undefined || ['single', 'line', 'heal', 'shield', 'area', 'charge', 'execute'].includes(String(value.npType));
  const npNameValid = value.npName === undefined || (typeof value.npName === 'string' && value.npName.length <= 100);
  const npDescriptionValid = value.npDescription === undefined || (typeof value.npDescription === 'string' && value.npDescription.length <= 240);
  return typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    typeof value.role === 'string' &&
    (value.kind === 'troop' || value.kind === 'servant') &&
    classes.includes(value.cls as ClassName) &&
    ['cost', 'hp', 'damage', 'interval', 'range', 'speed', 'color'].every((key) => isNumber(value[key])) &&
    sourceIdValid && sourceRegionValid && rarityValid && sourceIdentityValid && skillValid && npTypeValid && npNameValid && npDescriptionValid;
}

function isUnit(value: unknown): value is Unit {
  if (!isRecord(value)) return false;
  return isNumber(value.id) &&
    isSide(value.owner) &&
    isCard(value.card) &&
    (value.lane === 0 || value.lane === 1) &&
    ['x', 'y', 'hp', 'maxHp', 'shield', 'shieldTime', 'attackCd', 'skillCd', 'np', 'damageBonus'].every((key) => isNumber(value[key])) &&
    (typeof value.targetId === 'string' || value.targetId === null);
}

function isTower(value: unknown): value is Tower {
  if (!isRecord(value)) return false;
  return typeof value.id === 'string' &&
    isSide(value.owner) &&
    (value.lane === 0 || value.lane === 1 || value.lane === 'core') &&
    ['x', 'y', 'hp', 'maxHp', 'cd'].every((key) => isNumber(value[key]));
}

function isPlayer(value: unknown): value is Player {
  if (!isRecord(value) || !isNumber(value.mana)) return false;
  if (!Array.isArray(value.hand) || value.hand.length > 4 || !value.hand.every((id) => typeof id === 'string')) return false;
  if (!Array.isArray(value.queue) || value.queue.length > 8 || !value.queue.every((id) => typeof id === 'string')) return false;
  if (!isRecord(value.servants) || Object.keys(value.servants).length > 3) return false;
  return Object.values(value.servants).every(isNumber);
}

export function validateMatchSnapshot(value: unknown): value is MatchSnapshotEnvelope {
  if (!isRecord(value) || value.schemaVersion !== 1 || !Array.isArray(value.cardCatalogue) || value.cardCatalogue.length > 32 || !value.cardCatalogue.every(isCard) || !isRecord(value.match)) return false;
  const match = value.match;
  if (
    !isNumber(match.seed) ||
    !isNumber(match.time) ||
    (match.phase !== 'battle' && match.phase !== 'overtime' && match.phase !== 'ended') ||
    (match.winner !== null && !isSide(match.winner)) ||
    !Array.isArray(match.units) || match.units.length > 256 || !match.units.every(isUnit) ||
    !Array.isArray(match.towers) || match.towers.length !== 6 || !match.towers.every(isTower) ||
    !Array.isArray(match.players) || match.players.length !== 2 || !match.players.every(isPlayer) ||
    !isNumber(match.nextId) ||
    !Array.isArray(match.events) || match.events.length > 32 || !match.events.every((event) => typeof event === 'string' && event.length <= 240)
  ) return false;

  const catalogue = value.cardCatalogue as CardDef[];
  const catalogueIds = new Set(catalogue.map((card) => card.id));
  if (catalogueIds.size !== catalogue.length) return false;
  const requiredIds = new Set<string>();
  for (const player of match.players as Player[]) {
    player.hand.forEach((id) => requiredIds.add(id));
    player.queue.forEach((id) => requiredIds.add(id));
    Object.keys(player.servants).forEach((id) => requiredIds.add(id));
  }
  (match.units as Unit[]).forEach((unit) => requiredIds.add(unit.card.id));
  return Array.from(requiredIds).every((id) => catalogueIds.has(id));
}

export function serializeMatchSnapshot(match: Match): string {
  const cardIds = new Set<string>();
  for (const player of match.players) {
    player.hand.forEach((id) => cardIds.add(id));
    player.queue.forEach((id) => cardIds.add(id));
    Object.keys(player.servants).forEach((id) => cardIds.add(id));
  }
  match.units.forEach((unit) => cardIds.add(unit.card.id));
  const cardCatalogue = Array.from(cardIds, (id) => byId(id));
  const envelope: MatchSnapshotEnvelope = { schemaVersion: 1, cardCatalogue, match };
  return JSON.stringify(envelope);
}

export function deserializeMatchSnapshot(serialized: string): Match {
  let parsed: unknown;
  try {
    parsed = JSON.parse(serialized);
  } catch {
    throw new Error('Invalid match snapshot JSON.');
  }
  if (!validateMatchSnapshot(parsed)) {
    throw new Error('Unsupported or malformed match snapshot.');
  }
  registerCardDefinitions(parsed.cardCatalogue);
  return parsed.match;
}
