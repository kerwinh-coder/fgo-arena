export const TROOP_CARD_IDS = [
  'saber',
  'archer',
  'lancer',
  'rider',
  'caster',
  'assassin',
  'berserker',
] as const;

export const SERVANT_CARD_IDS = [
  'vanguard',
  'marksman',
  'support',
  'dragoon',
  'courier',
  'shade',
  'mad-knight',
] as const;

export type TroopCardId = (typeof TROOP_CARD_IDS)[number];
export type ServantCardId = (typeof SERVANT_CARD_IDS)[number];

export type DeckConfig = {
  troops: TroopCardId[];
  servants: ServantCardId[];
};

export const DEFAULT_DECK: DeckConfig = {
  troops: ['saber', 'archer', 'lancer', 'caster', 'berserker'],
  servants: ['vanguard', 'marksman', 'support'],
};

export type DeckValidation = {
  valid: boolean;
  errors: string[];
};

function validateSelection<T extends string>(
  label: string,
  selected: string[],
  allowed: readonly T[],
  requiredCount: number,
): string[] {
  const errors: string[] = [];
  if (selected.length !== requiredCount) {
    errors.push(`Choose exactly ${requiredCount} ${label} cards.`);
  }
  if (new Set(selected).size !== selected.length) {
    errors.push(`${label} cards must be unique.`);
  }
  if (selected.some((id) => !allowed.includes(id as T))) {
    errors.push(`Unknown ${label} card detected.`);
  }
  return errors;
}

export function validateDeck(deck: DeckConfig): DeckValidation {
  const errors = [
    ...validateSelection('troop', deck.troops, TROOP_CARD_IDS, 5),
    ...validateSelection('Servant', deck.servants, SERVANT_CARD_IDS, 3),
  ];
  return { valid: errors.length === 0, errors };
}

/** Keep order explicit for reproducible matches; seeded shuffling can be added later. */
export function createDrawQueue(deck: DeckConfig): string[] {
  const validation = validateDeck(deck);
  if (!validation.valid) {
    throw new Error(validation.errors.join(' '));
  }
  return [...deck.troops, ...deck.servants];
}
