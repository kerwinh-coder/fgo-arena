import { getAvailableServantIds, getServantIdentityKey, isKnownServantCardId } from './cards';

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
  servants: string[];
};

export const DEFAULT_DECK: DeckConfig = {
  troops: ['saber', 'archer', 'lancer', 'caster', 'berserker'],
  servants: ['vanguard', 'marksman', 'support'],
};

/** Create a reproducible legal AI deck from all currently registered troop and Servant options. */
export function createRandomDeck(seed: number): DeckConfig {
  const random = seededRandom(seed);
  const sample = <T>(items: T[], count: number): T[] => {
    const pool = [...items];
    for (let index = pool.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(random() * (index + 1));
      [pool[index], pool[swapIndex]] = [pool[swapIndex], pool[index]];
    }
    return pool.slice(0, count);
  };
  const uniqueServants = new Map<string, string>();
  for (const id of getAvailableServantIds()) {
    const identity = getServantIdentityKey(id);
    if (!uniqueServants.has(identity)) uniqueServants.set(identity, id);
  }
  const deck: DeckConfig = {
    troops: sample([...TROOP_CARD_IDS], 5),
    servants: sample([...uniqueServants.values()], 3),
  };
  const validation = validateDeck(deck);
  if (!validation.valid) throw new Error(validation.errors.join(' '));
  return deck;
}

export type AiDeckMode = 'default' | 'mirror' | 'random';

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
  ];
  if (deck.servants.length !== 3) errors.push('Choose exactly 3 Servant cards.');
  if (new Set(deck.servants.map(getServantIdentityKey)).size !== deck.servants.length) errors.push('Servant cards must be unique.');
  if (deck.servants.some((id) => !isKnownServantCardId(id))) {
    errors.push('Unknown Servant card detected.');
  }
  return { valid: errors.length === 0, errors };
}

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  if (state === 0) state = 0x9e3779b9;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 0x100000000;
  };
}

/** Build a reproducible queue; omit seed to preserve the authored order in tests/tools. */
export function createDrawQueue(deck: DeckConfig, seed?: number): string[] {
  const validation = validateDeck(deck);
  if (!validation.valid) {
    throw new Error(validation.errors.join(' '));
  }
  const queue = [...deck.troops, ...deck.servants];
  if (seed === undefined) return queue;
  const random = seededRandom(seed);
  for (let index = queue.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [queue[index], queue[swapIndex]] = [queue[swapIndex], queue[index]];
  }
  return queue;
}

export function createAiDeck(mode: AiDeckMode, playerDeck: DeckConfig, seed: number): DeckConfig {
  if (mode === 'mirror') return { troops: [...playerDeck.troops], servants: [...playerDeck.servants] };
  if (mode === 'random') return createRandomDeck(seed);
  return { troops: [...DEFAULT_DECK.troops], servants: [...DEFAULT_DECK.servants] };
}

export type DeckCycleResult = {
  hand: string[];
  queue: string[];
};

export function drawCards(hand: string[], queue: string[], handSize = 4): DeckCycleResult {
  const nextHand = [...hand];
  const nextQueue = [...queue];
  while (nextHand.length < handSize && nextQueue.length > 0) {
    nextHand.push(nextQueue.shift()!);
  }
  return { hand: nextHand, queue: nextQueue };
}

/** Play one troop, move it to the back of the queue, then refill the hand. */
export function cycleTroopCard(
  hand: string[],
  queue: string[],
  cardId: string,
  handSize = 4,
): DeckCycleResult {
  if (!hand.includes(cardId)) {
    throw new Error(`Card ${cardId} is not in the current hand.`);
  }
  return drawCards(hand.filter((id) => id !== cardId), [...queue, cardId], handSize);
}

/** A Servant returns only once after its respawn timer has elapsed. */
export function returnServantCard(queue: string[], servantId: string): string[] {
  return queue.includes(servantId) ? [...queue] : [...queue, servantId];
}
