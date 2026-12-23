import type { ClassName } from './rules';
import type { NoblePhantasmType } from './np-geometry';

export type CardDef = {
  id: string;
  name: string;
  kind: 'troop' | 'servant';
  cls: ClassName;
  cost: number;
  hp: number;
  damage: number;
  interval: number;
  range: number;
  speed: number;
  color: number;
  role: string;
  skill?: 'shield' | 'heal' | 'burst';
  npType?: NoblePhantasmType;
  npName?: string;
  npDescription?: string;
  sourceId?: number;
  sourceRegion?: 'NA' | 'JP';
  rarity?: number | null;
};

export const troopCards: CardDef[] = [
  { id: 'saber', name: 'Saber', kind: 'troop', cls: 'Saber', cost: 3, hp: 900, damage: 110, interval: 1, range: 34, speed: 48, color: 0x4e8de8, role: 'balanced melee' },
  { id: 'archer', name: 'Archer', kind: 'troop', cls: 'Archer', cost: 3, hp: 550, damage: 100, interval: 1.2, range: 145, speed: 40, color: 0x5ca7d9, role: 'ranged' },
  { id: 'lancer', name: 'Lancer', kind: 'troop', cls: 'Lancer', cost: 3, hp: 700, damage: 125, interval: 1.1, range: 38, speed: 52, color: 0x46b78d, role: 'anti-ranged' },
  { id: 'rider', name: 'Rider', kind: 'troop', cls: 'Rider', cost: 4, hp: 750, damage: 140, interval: 1, range: 38, speed: 68, color: 0xd3a34c, role: 'fast pressure' },
  { id: 'caster', name: 'Caster', kind: 'troop', cls: 'Caster', cost: 4, hp: 500, damage: 90, interval: 1.4, range: 132, speed: 37, color: 0x9a78dc, role: 'ranged support' },
  { id: 'assassin', name: 'Assassin', kind: 'troop', cls: 'Assassin', cost: 3, hp: 450, damage: 150, interval: 1, range: 34, speed: 58, color: 0x8795a8, role: 'fragile burst' },
  { id: 'berserker', name: 'Berserker', kind: 'troop', cls: 'Berserker', cost: 5, hp: 1100, damage: 200, interval: 1.2, range: 38, speed: 45, color: 0xd65a65, role: 'high-risk bruiser' },
];

export const servants: CardDef[] = [
  { id: 'vanguard', name: 'Vanguard', kind: 'servant', cls: 'Saber', cost: 5, hp: 2200, damage: 180, interval: 1, range: 42, speed: 45, color: 0x77aaff, role: 'frontline', skill: 'shield', npType: 'shield', npName: 'Aegis of the Vanguard' },
  { id: 'marksman', name: 'Marksman', kind: 'servant', cls: 'Archer', cost: 5, hp: 1500, damage: 230, interval: 1.4, range: 165, speed: 36, color: 0x74c5e8, role: 'ranged', skill: 'burst', npType: 'single', npName: "Archer's Verdict" },
  { id: 'support', name: 'Support', kind: 'servant', cls: 'Caster', cost: 5, hp: 1600, damage: 90, interval: 1.5, range: 135, speed: 36, color: 0xc39bff, role: 'healer', skill: 'heal', npType: 'heal', npName: 'Sanctuary' },
  { id: 'dragoon', name: 'Dragoon', kind: 'servant', cls: 'Lancer', cost: 5, hp: 1950, damage: 205, interval: 1.1, range: 42, speed: 55, color: 0x55c7a4, role: 'duelist', skill: 'burst', npType: 'line', npName: 'Piercing Gale' },
  { id: 'courier', name: 'Courier', kind: 'servant', cls: 'Rider', cost: 5, hp: 1800, damage: 190, interval: 1, range: 42, speed: 72, color: 0xe3b45c, role: 'raider', skill: 'shield', npType: 'charge', npName: 'Riding Star' },
  { id: 'shade', name: 'Shade', kind: 'servant', cls: 'Assassin', cost: 5, hp: 1350, damage: 260, interval: 1.05, range: 38, speed: 62, color: 0x8998b2, role: 'assassin', skill: 'burst', npType: 'execute', npName: 'Silent Requiem' },
  { id: 'mad-knight', name: 'Mad Knight', kind: 'servant', cls: 'Berserker', cost: 6, hp: 2600, damage: 245, interval: 1.2, range: 42, speed: 48, color: 0xd96875, role: 'bruiser', skill: 'shield', npType: 'area', npName: 'Madness Unleashed' },
];

export const allCards: CardDef[] = [...troopCards, ...servants];

const externalServantCards = new Map<string, CardDef>();

export type ExternalServantRecord = {
  id: number;
  name: string;
  className: ClassName;
  rarity: number | null;
  npName?: string;
  npDescription?: string;
};

/** Register metadata-backed Servants using the matching generic class template for game balance. */
export function registerExternalServants(
  records: ExternalServantRecord[],
  region: 'NA' | 'JP',
): void {
  for (const record of records) {
    const template = servants.find((card) => card.cls === record.className);
    if (!template) continue;
    const id = `atlas-${region}-${record.id}`;
    externalServantCards.set(id, {
      ...template,
      id,
      name: record.name.slice(0, 80),
      sourceId: record.id,
      sourceRegion: region,
      rarity: record.rarity,
      npName: record.npName?.slice(0, 100) ?? template.npName,
      npDescription: record.npDescription?.slice(0, 240),
    });
  }
}

export function registerCardDefinitions(definitions: CardDef[]): void {
  for (const card of definitions) {
    if (
      card.kind !== 'servant' ||
      typeof card.sourceId !== 'number' ||
      !Number.isInteger(card.sourceId) ||
      (card.sourceRegion !== 'NA' && card.sourceRegion !== 'JP') ||
      card.id !== `atlas-${card.sourceRegion}-${card.sourceId}`
    ) continue;
    const template = servants.find((candidate) => candidate.cls === card.cls);
    if (!template) continue;
    // Never trust remote combat stats; rebuild from the local class balance template.
    externalServantCards.set(card.id, {
      ...template,
      id: card.id,
      name: card.name.slice(0, 80),
      sourceId: card.sourceId,
      sourceRegion: card.sourceRegion,
      rarity: typeof card.rarity === 'number' && Number.isFinite(card.rarity) ? card.rarity : null,
      npName: typeof card.npName === 'string' ? card.npName.slice(0, 100) : template.npName,
      npDescription: typeof card.npDescription === 'string' ? card.npDescription.slice(0, 240) : undefined,
    });
  }
}

export function getServantIdentityKey(id: string): string {
  const external = externalServantCards.get(id);
  return external?.sourceId === undefined ? id : `atlas-${external.sourceId}`;
}

export function isKnownServantCardId(id: string): boolean {
  return servants.some((card) => card.id === id) || externalServantCards.has(id);
}

export function getAvailableServantIds(): string[] {
  return [...servants.map((card) => card.id), ...externalServantCards.keys()];
}

export function getCardDefinitions(ids: string[]): CardDef[] {
  return Array.from(new Set(ids), (id) => byId(id));
}

export function byId(id: string): CardDef {
  const card = allCards.find((candidate) => candidate.id === id) ?? externalServantCards.get(id);
  if (!card) throw new Error(`Unknown card id: ${id}`);
  return card;
}
