import { describe, expect, it } from 'vitest';
import { DEFAULT_DECK } from '../src/game/deck';
import { registerExternalServants } from '../src/game/cards';
import {
  DECK_PRESET_STORAGE_KEY,
  deleteDeckPreset,
  formatDeckPresetSummary,
  loadDeckPreset,
  readDeckPresetCodes,
  saveDeckPreset,
  type StoragePort,
} from '../src/game/deck-presets';

class MemoryStorage implements StoragePort {
  private values = new Map<string, string>();
  getItem(key: string): string | null { return this.values.get(key) ?? null; }
  setItem(key: string, value: string): void { this.values.set(key, value); }
}

describe('browser-local deck presets', () => {
  it('saves and loads a valid deck in the selected slot', () => {
    const storage = new MemoryStorage();
    saveDeckPreset(storage, 2, DEFAULT_DECK);

    expect(Object.keys(readDeckPresetCodes(storage))).toEqual(['2']);
    const loaded = loadDeckPreset(storage, 2);
    expect(loaded.valid).toBe(true);
    if (loaded.valid) expect(loaded.deck).toEqual(DEFAULT_DECK);
    expect(formatDeckPresetSummary(storage)).toBe('Slot 1: empty · Slot 2: saved · Slot 3: empty');
  });

  it('keeps preset slots independent and deletes only the selected slot', () => {
    const storage = new MemoryStorage();
    saveDeckPreset(storage, 1, DEFAULT_DECK);
    saveDeckPreset(storage, 3, DEFAULT_DECK);
    deleteDeckPreset(storage, 1);

    expect(loadDeckPreset(storage, 1)).toMatchObject({ valid: false, error: 'Preset slot 1 is empty.' });
    expect(loadDeckPreset(storage, 3).valid).toBe(true);
  });

  it('requires Atlas rosters to be loaded before restoring an Atlas preset', () => {
    const storage = new MemoryStorage();
    const atlasDeck = {
      troops: [...DEFAULT_DECK.troops],
      servants: ['atlas-NA-765432', 'marksman', 'support'],
    };
    const code = 'FGOA1:' + encodeURIComponent(JSON.stringify(atlasDeck));
    storage.setItem(DECK_PRESET_STORAGE_KEY, JSON.stringify({ version: 1, slots: { 1: code } }));

    const beforeRoster = loadDeckPreset(storage, 1);
    expect(beforeRoster.valid).toBe(false);
    if (!beforeRoster.valid) expect(beforeRoster.error).toContain('Load the same NA / JP roster');

    registerExternalServants([{
      id: 765432,
      name: 'Preset Atlas Test',
      className: 'Lancer',
      rarity: 4,
    }], 'NA');
    const afterRoster = loadDeckPreset(storage, 1);
    expect(afterRoster.valid).toBe(true);
    if (afterRoster.valid) expect(afterRoster.deck).toEqual(atlasDeck);
  });

  it('treats corrupted, unknown-version, and malformed storage as empty', () => {
    const storage = new MemoryStorage();
    storage.setItem(DECK_PRESET_STORAGE_KEY, '{bad json');
    expect(readDeckPresetCodes(storage)).toEqual({});
    storage.setItem(DECK_PRESET_STORAGE_KEY, JSON.stringify({ version: 2, slots: { 1: 'FGOA1:abc' } }));
    expect(readDeckPresetCodes(storage)).toEqual({});
    storage.setItem(DECK_PRESET_STORAGE_KEY, JSON.stringify({ version: 1, slots: { 1: 'bad', 2: 'x'.repeat(2_049), 3: 'FGOA1:valid' } }));
    expect(readDeckPresetCodes(storage)).toEqual({ 3: 'FGOA1:valid' });
  });

  it('rejects invalid slots and propagates storage quota errors to the caller', () => {
    const storage = new MemoryStorage();
    expect(() => saveDeckPreset(storage, 4 as never, DEFAULT_DECK)).toThrow('Choose preset slot 1, 2, or 3.');
    expect(() => deleteDeckPreset(storage, 0 as never)).toThrow('Choose preset slot 1, 2, or 3.');
    expect(() => saveDeckPreset({
      getItem: () => null,
      setItem: () => { throw new Error('storage quota exceeded'); },
    }, 1, DEFAULT_DECK)).toThrow('storage quota exceeded');
  });
});
