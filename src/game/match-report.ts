import { byId } from './cards';
import { encodeDeckCode } from './deck-code';
import type { DeckConfig } from './deck';
import type { Match, Player, Side } from './state';

export type MatchReportOptions = {
  mode: 'AI' | 'Friend';
  localSide: Side;
  aiDifficulty?: string;
  aiPersonality?: string;
  aiDeckMode?: string;
};

function cardName(id: string): string {
  try {
    return byId(id).name;
  } catch {
    return id;
  }
}

function describeDeck(player: Player): string {
  const troopIds = [...player.hand, ...player.queue]
    .filter((id) => {
      try {
        return byId(id).kind === 'troop';
      } catch {
        return false;
      }
    })
    .sort();
  const servantIds = Object.keys(player.servants).sort();
  return [
    `Troops: ${troopIds.map(cardName).join(', ')}`,
    `Servants: ${servantIds.map(cardName).join(', ')}`,
  ].join('\n');
}

function deckShareCode(player: Player): string {
  const troops = [...player.hand, ...player.queue].filter((id) => {
    try {
      return byId(id).kind === 'troop';
    } catch {
      return false;
    }
  });
  const deck: DeckConfig = {
    troops: troops as DeckConfig['troops'],
    servants: Object.keys(player.servants) as DeckConfig['servants'],
  };
  try {
    return encodeDeckCode(deck);
  } catch {
    return 'Unavailable — deck data is incomplete or its Atlas roster is not loaded.';
  }
}

function describeTowers(match: Match): string[] {
  return match.towers.map((tower) => {
    const side = tower.owner === 0 ? 'Bottom' : 'Top';
    const lane = tower.lane === 'core' ? 'Core' : `Lane ${tower.lane === 0 ? 'Left' : 'Right'}`;
    return `- ${side} ${lane}: ${Math.max(0, Math.round(tower.hp))}/${tower.maxHp} HP`;
  });
}

function describeUnits(match: Match, side: Side): string[] {
  const units = match.units.filter((unit) => unit.owner === side && unit.hp > 0);
  if (units.length === 0) return ['- None'];
  const counts = new Map<string, number>();
  for (const unit of units) {
    const key = unit.card.name;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, count]) => `- ${name} × ${count}`);
}

/** Build a compact, privacy-safe text report for reproducible balance and bug reports. */
export function buildMatchReport(match: Match, options: MatchReportOptions): string {
  const seconds = Math.max(0, Math.floor(match.time));
  const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  const winner = match.phase !== 'ended'
    ? 'In progress'
    : match.winner === null
      ? 'Draw'
      : match.winner === options.localSide
        ? 'You'
        : 'Opponent';
  const local = options.localSide;
  const opponent = (1 - local) as Side;
  const lines = [
    '# FGO Arena Match Report',
    '',
    `- Mode: ${options.mode}`,
    `- Seed: ${match.seed}`,
    `- Time: ${time} (${match.phase})`,
    `- Result: ${winner}`,
  ];
  if (options.mode === 'AI') {
    lines.push(
      `- AI difficulty: ${options.aiDifficulty ?? 'unknown'}`,
      `- AI personality: ${options.aiPersonality ?? 'unknown'}`,
      `- AI deck mode: ${options.aiDeckMode ?? 'unknown'}`,
    );
  }
  lines.push(
    '',
    '## Player deck',
    describeDeck(match.players[local]),
    `Deck share code: ${deckShareCode(match.players[local])}`,
    '',
    options.mode === 'AI' ? '## AI deck' : '## Opponent deck',
    describeDeck(match.players[opponent]),
    `Deck share code: ${deckShareCode(match.players[opponent])}`,
    '',
    '## Tower health',
    ...describeTowers(match),
    '',
    '## Active units',
    '### You',
    ...describeUnits(match, local),
    '### Opponent',
    ...describeUnits(match, opponent),
    '',
    '## Recent battle events',
    ...(match.events.length > 0 ? match.events.slice(0, 8).map((event) => `- ${event}`) : ['- None']),
    '',
  );
  return lines.join('\n');
}
