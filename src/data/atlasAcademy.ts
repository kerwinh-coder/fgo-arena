import type { ClassName } from '../game/rules';

export type AtlasRegion = 'NA' | 'JP';

export type AtlasServant = {
  id: number;
  collectionNo: number | null;
  name: string;
  className: ClassName;
  rarity: number | null;
  type: string | null;
  npName?: string;
  npDescription?: string;
};

const ATLAS_CLASS_NAMES = [
  'saber',
  'archer',
  'lancer',
  'rider',
  'caster',
  'assassin',
  'berserker',
] as const;

const CLASS_MAP: Record<string, ClassName> = {
  saber: 'Saber',
  archer: 'Archer',
  lancer: 'Lancer',
  rider: 'Rider',
  caster: 'Caster',
  assassin: 'Assassin',
  berserker: 'Berserker',
};

export function normalizeAtlasServant(value: unknown): AtlasServant | null {
  if (typeof value !== 'object' || value === null) return null;
  const record = value as Record<string, unknown>;
  if (typeof record.id !== 'number' || typeof record.name !== 'string' || typeof record.className !== 'string') {
    return null;
  }
  const className = CLASS_MAP[record.className.toLowerCase()];
  if (!className) return null;
  return {
    id: record.id,
    collectionNo: typeof record.collectionNo === 'number' ? record.collectionNo : null,
    name: record.name,
    className,
    rarity: typeof record.rarity === 'number' ? record.rarity : null,
    type: typeof record.type === 'string' ? record.type : null,
  };
}


export type AtlasServantDetails = {
  npName: string | null;
  npDescription: string | null;
  skillNames: string[];
};

/** Fetch detailed NP / skill display metadata only for selected Servants. */
export async function fetchAtlasServantDetails(
  region: AtlasRegion,
  servantId: number,
  signal?: AbortSignal,
): Promise<AtlasServantDetails> {
  const url = new URL(`https://api.atlasacademy.io/nice/${region}/servant/${servantId}`);
  url.searchParams.set('lang', 'en');
  const response = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });
  if (!response.ok) {
    throw new Error(`Atlas Academy returned HTTP ${response.status} while loading Servant ${servantId} details.`);
  }
  const payload: unknown = await response.json();
  if (typeof payload !== 'object' || payload === null) {
    throw new Error('Atlas Academy returned an unexpected Servant detail format.');
  }
  const record = payload as Record<string, unknown>;
  const noblePhantasms = Array.isArray(record.noblePhantasms) ? record.noblePhantasms : [];
  const firstNp = noblePhantasms.find((entry) => typeof entry === 'object' && entry !== null) as Record<string, unknown> | undefined;
  const skills = Array.isArray(record.skills) ? record.skills : [];
  return {
    npName: typeof firstNp?.name === 'string' ? firstNp.name.slice(0, 100) : null,
    npDescription: typeof firstNp?.detail === 'string' ? firstNp.detail.slice(0, 240) : null,
    skillNames: skills
      .map((entry) => (typeof entry === 'object' && entry !== null ? (entry as Record<string, unknown>).name : null))
      .filter((name): name is string => typeof name === 'string')
      .slice(0, 10)
      .map((name) => name.slice(0, 80)),
  };
}

/** Fetch the Basic Servant roster from Atlas Academy; no art/audio assets are downloaded. */
export async function fetchAtlasServants(
  region: AtlasRegion = 'NA',
  signal?: AbortSignal,
): Promise<AtlasServant[]> {
  const records: unknown[] = [];
  // Keep responses small; Atlas Academy can reject overly broad searches.
  for (let index = 0; index < ATLAS_CLASS_NAMES.length; index += 2) {
    const url = new URL(`https://api.atlasacademy.io/basic/${region}/svt/search`);
    for (const className of ATLAS_CLASS_NAMES.slice(index, index + 2)) {
      url.searchParams.append('className', className);
    }
    url.searchParams.append('type', 'normal');
    url.searchParams.append('type', 'heroine');
    if (region === 'JP') url.searchParams.set('lang', 'en');

    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal,
    });
    if (!response.ok) {
      throw new Error(`Atlas Academy returned HTTP ${response.status} while loading ${region} roster.`);
    }

    const payload: unknown = await response.json();
    if (!Array.isArray(payload)) {
      throw new Error('Atlas Academy returned an unexpected roster format.');
    }
    records.push(...payload);
  }

  const servants = records
    .map(normalizeAtlasServant)
    .filter((servant): servant is AtlasServant => servant !== null);

  return servants.sort((a, b) => a.className.localeCompare(b.className) || a.name.localeCompare(b.name));
}
