import type { CardDef } from './cards';
import { servants } from './cards';
import { createDrawQueue, DEFAULT_DECK, type DeckConfig } from './deck';

export type Side = 0 | 1;
export type Unit = {
  id: number;
  owner: Side;
  card: CardDef;
  lane: 0 | 1;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  shield: number;
  shieldTime: number;
  attackCd: number;
  skillCd: number;
  np: number;
  damageBonus: number;
  targetId: string | null;
};
export type Tower = {
  id: string;
  owner: Side;
  lane: 0 | 1 | 'core';
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  cd: number;
};
export type Player = {
  mana: number;
  hand: string[];
  queue: string[];
  servants: Record<string, number>;
};
export type Target =
  | { kind: 'unit'; id: string; x: number; y: number; unit: Unit }
  | { kind: 'tower'; id: string; x: number; y: number };
export type Match = {
  seed: number;
  time: number;
  phase: 'battle' | 'overtime' | 'ended';
  winner: Side | null;
  units: Unit[];
  towers: Tower[];
  players: [Player, Player];
  nextId: number;
  events: string[];
};

export function createPlayerState(deck: DeckConfig, startingMana = 5, seed = 0): Player {
  const queue = createDrawQueue(deck, seed === 0 ? undefined : seed);
  const hand = queue.splice(0, 4);
  return {
    mana: startingMana,
    hand,
    queue,
    servants: Object.fromEntries(servants.map((card) => [card.id, 0])),
  };
}

export function createTowerState(): Tower[] {
  const towers: Tower[] = [];
  for (const owner of [0, 1] as Side[]) {
    const y = owner === 0 ? 625 : 75;
    for (const lane of [0, 1] as const) {
      towers.push({
        id: `${owner}-lane-${lane}`,
        owner,
        lane,
        x: lane === 0 ? 260 : 540,
        y: y + (owner === 0 ? -55 : 55),
        hp: 3000,
        maxHp: 3000,
        cd: 0,
      });
    }
    towers.push({ id: `${owner}-core`, owner, lane: 'core', x: 400, y, hp: 4500, maxHp: 4500, cd: 0 });
  }
  return towers;
}

export function createInitialMatch(
  playerDeck: DeckConfig,
  aiDeck: DeckConfig = DEFAULT_DECK,
  seed = 0,
): Match {
  const aiSeed = seed === 0 ? 0 : (seed ^ 0x9e3779b9) >>> 0;
  return {
    seed,
    time: 0,
    phase: 'battle',
    winner: null,
    units: [],
    towers: createTowerState(),
    players: [createPlayerState(playerDeck, 5, seed), createPlayerState(aiDeck, 5, aiSeed)],
    nextId: 1,
    events: [`Match started · Seed ${seed}. Deploy a card into either lane.`],
  };
}
