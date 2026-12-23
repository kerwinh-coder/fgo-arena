import { validateDeck, type DeckConfig } from './deck';

const PREFIX = 'FGOA1:';
const ID_PATTERN = /^[A-Za-z0-9_-]{1,100}$/;

export type DeckCodeResult =
  | { valid: true; deck: DeckConfig }
  | { valid: false; error: string };

/** Encode the currently selected 5-troop / 3-Servant deck as a copyable share code. */
export function encodeDeckCode(deck: DeckConfig): string {
  const validation = validateDeck(deck);
  if (!validation.valid) {
    throw new Error(validation.errors.join(' '));
  }
  return PREFIX + encodeURIComponent(JSON.stringify({
    troops: deck.troops,
    servants: deck.servants,
  }));
}

/** Parse and validate a share code against the recipient's currently loaded card catalogue. */
export function decodeDeckCode(value: string): DeckCodeResult {
  const code = value.trim();
  if (!code.startsWith(PREFIX)) {
    return { valid: false, error: 'Unknown deck code version.' };
  }
  if (code.length > 2_048) {
    return { valid: false, error: 'Deck code is too long.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(decodeURIComponent(code.slice(PREFIX.length)));
  } catch {
    return { valid: false, error: 'Deck code is malformed or incomplete.' };
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { valid: false, error: 'Deck code payload must be an object.' };
  }
  const record = parsed as Record<string, unknown>;
  if (
    !Array.isArray(record.troops) ||
    !Array.isArray(record.servants) ||
    !record.troops.every((id) => typeof id === 'string' && ID_PATTERN.test(id)) ||
    !record.servants.every((id) => typeof id === 'string' && ID_PATTERN.test(id))
  ) {
    return { valid: false, error: 'Deck code contains invalid card identifiers.' };
  }

  const deck = {
    troops: record.troops as DeckConfig['troops'],
    servants: record.servants as DeckConfig['servants'],
  };
  const validation = validateDeck(deck);
  if (!validation.valid) {
    const atlasMissing = validation.errors.some((error) => error.includes('Unknown Servant'));
    return {
      valid: false,
      error: atlasMissing
        ? 'This deck contains Atlas Servants. Load the same NA / JP roster before importing it.'
        : validation.errors.join(' '),
    };
  }
  return { valid: true, deck };
}
