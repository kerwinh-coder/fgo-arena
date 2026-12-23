import { allCards, byId, registerCardDefinitions, type CardDef } from './cards';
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
const isBetween = (value: unknown, min: number, max: number): value is number =>
  isNumber(value) && value >= min && value <= max;
const isSide = (value: unknown): value is Side => value === 0 || value === 1;
const classes: ClassName[] = ['Saber', 'Archer', 'Lancer', 'Rider', 'Caster', 'Assassin', 'Berserker'];
const npTypes = ['single', 'line', 'heal', 'shield', 'area', 'charge', 'execute'];

const builtinCardFields: (keyof CardDef)[] = [
  'name', 'kind', 'cls', 'cost', 'hp', 'damage', 'interval', 'range',
  'speed', 'color', 'role', 'skill', 'npType', 'npName', 'npDescription',
];

function isCard(value: unknown, requireCanonicalBuiltin = true): value is CardDef {
  if (!isRecord(value)) return false;
  const sourceIdValid = value.sourceId === undefined ||
    (Number.isSafeInteger(value.sourceId) && (value.sourceId as number) > 0);
  const sourceRegionValid = value.sourceRegion === undefined ||
    value.sourceRegion === 'NA' || value.sourceRegion === 'JP';
  const sourceIdentityValid = value.sourceId === undefined
    ? value.sourceRegion === undefined
    : value.kind === 'servant' && sourceRegionValid &&
      value.id === `atlas-${value.sourceRegion}-${value.sourceId}`;
  const rarityValid = value.rarity === undefined || value.rarity === null ||
    isBetween(value.rarity, 0, 5);
  const skillValid = value.skill === undefined ||
    value.skill === 'shield' || value.skill === 'heal' || value.skill === 'burst';
  const npTypeValid = value.npType === undefined || npTypes.includes(String(value.npType));
  const npNameValid = value.npName === undefined ||
    (typeof value.npName === 'string' && value.npName.length <= 100);
  const npDescriptionValid = value.npDescription === undefined ||
    (typeof value.npDescription === 'string' && value.npDescription.length <= 240);
  const commonValid =
    typeof value.id === 'string' && value.id.length > 0 && value.id.length <= 100 &&
    typeof value.name === 'string' && value.name.length > 0 && value.name.length <= 80 &&
    typeof value.role === 'string' && value.role.length > 0 && value.role.length <= 80 &&
    (value.kind === 'troop' || value.kind === 'servant') &&
    classes.includes(value.cls as ClassName) &&
    isBetween(value.cost, 1, 100) &&
    isBetween(value.hp, 1, 100_000) &&
    isBetween(value.damage, 1, 100_000) &&
    isBetween(value.interval, 0.01, 120) &&
    isBetween(value.range, 0.01, 2_000) &&
    isBetween(value.speed, 0.01, 2_000) &&
    isBetween(value.color, 0, 0xffffff) &&
    sourceIdValid && sourceIdentityValid && rarityValid && skillValid && npTypeValid &&
    npNameValid && npDescriptionValid;
  if (!commonValid) return false;

  if (value.sourceId !== undefined) return value.kind === 'servant';
  if (!requireCanonicalBuiltin) return true;
  const local = allCards.find((card) => card.id === value.id);
  return local !== undefined && builtinCardFields.every((field) => value[field] === local[field]);
}

function isUnit(value: unknown): value is Unit {
  if (!isRecord(value)) return false;
  return Number.isSafeInteger(value.id) && (value.id as number) > 0 &&
    isSide(value.owner) &&
    isCard(value.card, false) &&
    (value.lane === 0 || value.lane === 1) &&
    isBetween(value.x, -1_000, 2_000) &&
    isBetween(value.y, -1_000, 2_000) &&
    isBetween(value.hp, -100_000, 100_000) &&
    isBetween(value.maxHp, 1, 100_000) &&
    value.hp <= value.maxHp &&
    isBetween(value.shield, 0, 100_000) &&
    isBetween(value.shieldTime, 0, 3_600) &&
    isBetween(value.attackCd, 0, 3_600) &&
    isBetween(value.skillCd, 0, 3_600) &&
    isBetween(value.np, 0, 100) &&
    isBetween(value.damageBonus, 0, 100_000) &&
    (value.targetId === null || (typeof value.targetId === 'string' && value.targetId.length <= 60));
}

function isTower(value: unknown): value is Tower {
  if (!isRecord(value) || !isSide(value.owner) ||
      !(value.lane === 0 || value.lane === 1 || value.lane === 'core')) return false;
  const expectedId = value.lane === 'core'
    ? `${value.owner}-core`
    : `${value.owner}-lane-${value.lane}`;
  return value.id === expectedId &&
    isBetween(value.x, -1_000, 2_000) &&
    isBetween(value.y, -1_000, 2_000) &&
    isBetween(value.hp, -100_000, 100_000) &&
    isBetween(value.maxHp, 1, 100_000) &&
    value.hp <= value.maxHp &&
    isBetween(value.cd, 0, 3_600);
}

function isPlayer(value: unknown): value is Player {
  if (!isRecord(value) || !isBetween(value.mana, 0, 10)) return false;
  if (!Array.isArray(value.hand) || value.hand.length > 4 ||
      !value.hand.every((id) => typeof id === 'string' && id.length > 0 && id.length <= 100)) return false;
  if (!Array.isArray(value.queue) || value.queue.length > 8 ||
      !value.queue.every((id) => typeof id === 'string' && id.length > 0 && id.length <= 100)) return false;
  if (new Set([...value.hand, ...value.queue]).size !== value.hand.length + value.queue.length) return false;
  if (!isRecord(value.servants) || Object.keys(value.servants).length !== 3) return false;
  return Object.entries(value.servants).every(([id, timer]) =>
    id.length > 0 && id.length <= 100 &&
    (timer === -1 || isBetween(timer, 0, 30)));
}

export function validateMatchSnapshot(value: unknown): value is MatchSnapshotEnvelope {
  if (!isRecord(value) || value.schemaVersion !== 1 ||
      !Array.isArray(value.cardCatalogue) || value.cardCatalogue.length > 16 ||
      !value.cardCatalogue.every((card) => isCard(card)) || !isRecord(value.match)) return false;

  const match = value.match;
  if (
    !Number.isSafeInteger(match.seed) || (match.seed as number) < 0 || (match.seed as number) > 0xffffffff ||
    !isBetween(match.time, 0, 1_000_000_000) ||
    (match.phase !== 'battle' && match.phase !== 'overtime' && match.phase !== 'ended') ||
    (match.winner !== null && !isSide(match.winner)) ||
    (match.phase !== 'ended' && match.winner !== null) ||
    !Array.isArray(match.units) || match.units.length > 256 || !match.units.every(isUnit) ||
    !Array.isArray(match.towers) || match.towers.length !== 6 || !match.towers.every(isTower) ||
    !Array.isArray(match.players) || match.players.length !== 2 || !match.players.every(isPlayer) ||
    !Number.isSafeInteger(match.nextId) || (match.nextId as number) < 1 ||
    !Array.isArray(match.events) || match.events.length > 32 ||
    !match.events.every((event) => typeof event === 'string' && event.length <= 240)
  ) return false;

  const units = match.units as Unit[];
  const unitIds = new Set(units.map((unit) => unit.id));
  if (unitIds.size !== units.length ||
      units.some((unit) => unit.id >= (match.nextId as number))) return false;

  const towers = match.towers as Tower[];
  if (new Set(towers.map((tower) => tower.id)).size !== 6) return false;
  for (const owner of [0, 1] as Side[]) {
    if (!towers.some((tower) => tower.id === `${owner}-lane-0`) ||
        !towers.some((tower) => tower.id === `${owner}-lane-1`) ||
        !towers.some((tower) => tower.id === `${owner}-core`)) return false;
  }

  const catalogue = value.cardCatalogue as CardDef[];
  const catalogueById = new Map(catalogue.map((card) => [card.id, card]));
  if (catalogueById.size !== catalogue.length) return false;

  for (const playerSide of [0, 1] as Side[]) {
    const player = (match.players as [Player, Player])[playerSide];
    const servantIds = Object.keys(player.servants);
    if (new Set(servantIds).size !== 3 ||
        servantIds.some((id) => catalogueById.get(id)?.kind !== 'servant')) return false;
    const externalIdentityIds = servantIds
      .map((id) => catalogueById.get(id)?.sourceId)
      .filter((id): id is number => id !== undefined);
    if (new Set(externalIdentityIds).size !== externalIdentityIds.length) return false;

    const inDeck = [...player.hand, ...player.queue];
    const troopIds = inDeck.filter((id) => catalogueById.get(id)?.kind === 'troop');
    if (troopIds.length !== 5 || new Set(troopIds).size !== 5 ||
        inDeck.some((id) => !catalogueById.has(id))) return false;

    for (const [servantId, timer] of Object.entries(player.servants)) {
      const held = inDeck.includes(servantId);
      const activeUnits = units.filter((unit) =>
        unit.owner === playerSide && unit.card.id === servantId).length;
      if (timer === -1) {
        if (held || activeUnits !== 1) return false;
      } else if (timer > 0) {
        if (held || activeUnits !== 0) return false;
      } else if (activeUnits !== 0 || !held) {
        // A ready Servant must be in the hand or draw queue; otherwise its
        // card has been lost from the deck state.
        return false;
      }
    }
  }

  const referencedCardIds = new Set<string>();
  for (const player of match.players as [Player, Player]) {
    player.hand.forEach((id) => referencedCardIds.add(id));
    player.queue.forEach((id) => referencedCardIds.add(id));
    Object.keys(player.servants).forEach((id) => referencedCardIds.add(id));
  }
  if (
    referencedCardIds.size !== catalogue.length ||
    catalogue.some((card) => !referencedCardIds.has(card.id)) ||
    !units.every((unit) => referencedCardIds.has(unit.card.id) && catalogueById.has(unit.card.id))
  ) return false;
  return true;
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
  // Unit payloads are untrusted transport data. Always bind them back to
  // the local troop / class templates after registering validated Atlas IDs.
  for (const unit of parsed.match.units) unit.card = byId(unit.card.id);
  return parsed.match;
}
