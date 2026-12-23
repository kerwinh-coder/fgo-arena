import { decodeDeckCode, encodeDeckCode, type DeckCodeResult } from './deck-code';
import type { DeckConfig } from './deck';

export type DeckPresetSlot = 1 | 2 | 3;
export type DeckPresetCodes = Partial<Record<DeckPresetSlot, string>>;

export interface StoragePort {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const DECK_PRESET_STORAGE_KEY = 'fgo-arena.deck-presets.v1';

const isSlot = (value: unknown): value is DeckPresetSlot =>
  value === 1 || value === 2 || value === 3;

export function readDeckPresetCodes(storage: StoragePort): DeckPresetCodes {
  const raw = storage.getItem(DECK_PRESET_STORAGE_KEY);
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed !== 'object' || parsed === null || Array.isArray(parsed) ||
      (parsed as Record<string, unknown>).version !== 1
    ) return {};
    const slots = (parsed as Record<string, unknown>).slots;
    if (typeof slots !== 'object' || slots === null || Array.isArray(slots)) return {};
    const result: DeckPresetCodes = {};
    for (const slot of [1, 2, 3] as const) {
      const code = (slots as Record<string, unknown>)[String(slot)];
      if (
        typeof code === 'string' && code.length <= 2_048 &&
        code.startsWith('FGOA1:')
      ) result[slot] = code;
    }
    return result;
  } catch {
    return {};
  }
}

function writeDeckPresetCodes(storage: StoragePort, presets: DeckPresetCodes): void {
  storage.setItem(DECK_PRESET_STORAGE_KEY, JSON.stringify({
    version: 1,
    slots: presets,
  }));
}

/** Persist a validated deck code in one of three browser-local slots. */
export function saveDeckPreset(storage: StoragePort, slot: DeckPresetSlot, deck: DeckConfig): void {
  if (!isSlot(slot)) throw new RangeError('Choose preset slot 1, 2, or 3.');
  const code = encodeDeckCode(deck);
  const presets = readDeckPresetCodes(storage);
  presets[slot] = code;
  writeDeckPresetCodes(storage, presets);
}

/** Load a saved preset against the currently registered card catalogue. */
export function loadDeckPreset(storage: StoragePort, slot: DeckPresetSlot): DeckCodeResult {
  if (!isSlot(slot)) return { valid: false, error: 'Choose preset slot 1, 2, or 3.' };
  const code = readDeckPresetCodes(storage)[slot];
  if (!code) return { valid: false, error: `Preset slot ${slot} is empty.` };
  return decodeDeckCode(code);
}

export function deleteDeckPreset(storage: StoragePort, slot: DeckPresetSlot): void {
  if (!isSlot(slot)) throw new RangeError('Choose preset slot 1, 2, or 3.');
  const presets = readDeckPresetCodes(storage);
  delete presets[slot];
  writeDeckPresetCodes(storage, presets);
}

export function formatDeckPresetSummary(storage: StoragePort): string {
  const presets = readDeckPresetCodes(storage);
  return ([1, 2, 3] as const)
    .map((slot) => `Slot ${slot}: ${presets[slot] ? 'saved' : 'empty'}`)
    .join(' · ');
}
