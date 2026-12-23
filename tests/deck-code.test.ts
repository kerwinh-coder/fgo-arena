import { describe, expect, it } from 'vitest';
import { DEFAULT_DECK } from '../src/game/deck';
import { decodeDeckCode, encodeDeckCode } from '../src/game/deck-code';

describe('deck sharing codes', () => {
  it('round-trips a legal default deck without changing its card order', () => {
    const code = encodeDeckCode(DEFAULT_DECK);
    expect(code.startsWith('FGOA1:')).toBe(true);
    const decoded = decodeDeckCode(code);
    expect(decoded.valid).toBe(true);
    if (decoded.valid) expect(decoded.deck).toEqual(DEFAULT_DECK);
  });

  it('rejects invalid decks when encoding', () => {
    expect(() => encodeDeckCode({
      troops: ['saber'] as unknown as typeof DEFAULT_DECK.troops,
      servants: [...DEFAULT_DECK.servants],
    })).toThrow('Choose exactly 5 troop cards');
    expect(() => encodeDeckCode({
      troops: [...DEFAULT_DECK.troops],
      servants: ['vanguard', 'vanguard', 'support'],
    })).toThrow('Servant cards must be unique');
  });

  it('rejects unknown versions, malformed URI payloads, and oversized codes', () => {
    expect(decodeDeckCode('OLD1:abc').valid).toBe(false);
    expect(decodeDeckCode('FGOA1:%E0%A4%A').valid).toBe(false);
    expect(decodeDeckCode('FGOA1:' + 'x'.repeat(2_050)).valid).toBe(false);
  });

  it('rejects malformed identifiers and illegal deck shapes', () => {
    const malformed = 'FGOA1:' + encodeURIComponent(JSON.stringify({
      troops: ['saber', 'archer', 'lancer', 'caster', 'berserker', '../rider'],
      servants: ['vanguard', 'marksman', 'support'],
    }));
    expect(decodeDeckCode(malformed).valid).toBe(false);

    const duplicate = 'FGOA1:' + encodeURIComponent(JSON.stringify({
      troops: ['saber', 'saber', 'lancer', 'caster', 'berserker'],
      servants: ['vanguard', 'marksman', 'support'],
    }));
    expect(decodeDeckCode(duplicate).valid).toBe(false);
  });
});
