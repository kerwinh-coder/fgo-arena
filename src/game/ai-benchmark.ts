import type { AiDifficulty, AiPersonality } from './ai';
import type { DeckConfig } from './deck';
import { BattleSimulation } from './simulation';
import { createInitialMatch, type Side } from './state';

export type AiBenchmarkProfile = {
  difficulty: AiDifficulty;
  personality: AiPersonality;
};

export type AiDuelResult = {
  seed: number;
  decks: [DeckConfig, DeckConfig];
  phase: 'battle' | 'overtime' | 'ended';
  winner: Side | null;
  durationSeconds: number;
  deployments: number;
  npActivations: number;
  skillActivations: [number, number];
  destroyedLaneTowers: [number, number];
  remainingLaneTowerHp: [number, number];
  coreHp: [number, number];
};

export type AiBenchmarkProgress = {
  completed: number;
  total: number;
  latest: AiDuelResult;
};

export type AiBenchmarkOptions = {
  baseSeed: number;
  matches: number;
  makeDecks: (seed: number) => [DeckConfig, DeckConfig];
  profiles: [AiBenchmarkProfile, AiBenchmarkProfile];
  maxSeconds?: number;
  onProgress?: (progress: AiBenchmarkProgress) => void;
};

export type AiBenchmarkReport = {
  baseSeed: number;
  matches: number;
  profiles: [AiBenchmarkProfile, AiBenchmarkProfile];
  results: AiDuelResult[];
  sideAWins: number;
  sideBWins: number;
  draws: number;
  unfinished: number;
  averageDurationSeconds: number;
  averageDeployments: number;
  averageNpActivations: number;
  totalServantSkillActivations: [number, number];
  totalLaneTowersDestroyed: [number, number];
  averageRemainingLaneTowerHp: [number, number];
  averageCoreHp: [number, number];
};

/** Run one seeded self-play match without Phaser or browser rendering. */
export function runAiDuel(
  seed: number,
  decks: [DeckConfig, DeckConfig],
  profiles: [AiBenchmarkProfile, AiBenchmarkProfile],
  maxSeconds = 360,
): AiDuelResult {
  if (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffff_ffff) {
    throw new RangeError('AI benchmark seed must be an unsigned 32-bit integer.');
  }
  if (!Number.isFinite(maxSeconds) || maxSeconds < 1 || maxSeconds > 900) {
    throw new RangeError('AI benchmark duration must be between 1 and 900 seconds.');
  }

  const match = createInitialMatch(decks[0], decks[1], seed);
  const simulation = new BattleSimulation(match, profiles[1].difficulty);
  simulation.aiControlledSides = [0, 1];
  simulation.aiProfiles = { 0: profiles[0], 1: profiles[1] };
  simulation.collectServantSkillEvents = true;

  let npActivations = 0;
  const skillActivations: [number, number] = [0, 0];
  const steps = Math.ceil(maxSeconds / 0.05);
  for (let tick = 0; tick < steps && match.phase !== 'ended'; tick += 1) {
    simulation.step(0.05);
    npActivations += simulation.takeNoblePhantasmEvents().length;
    for (const owner of simulation.takeServantSkillEvents()) skillActivations[owner] += 1;
  }

  const laneTowersFor = (owner: Side) =>
    match.towers.filter((tower) => tower.owner === owner && tower.lane !== 'core');
  const coreHpFor = (owner: Side) =>
    Math.max(0, Math.round(match.towers.find((tower) => tower.id === `${owner}-core`)?.hp ?? 0));

  return {
    seed,
    decks: [
      { troops: [...decks[0].troops], servants: [...decks[0].servants] },
      { troops: [...decks[1].troops], servants: [...decks[1].servants] },
    ],
    phase: match.phase,
    winner: match.winner,
    durationSeconds: Number(match.time.toFixed(2)),
    deployments: match.nextId - 1,
    npActivations,
    skillActivations,
    destroyedLaneTowers: [0, 1].map((owner) =>
      laneTowersFor(owner as Side).filter((tower) => tower.hp <= 0).length,
    ) as [number, number],
    remainingLaneTowerHp: [0, 1].map((owner) =>
      laneTowersFor(owner as Side).reduce((sum, tower) => sum + Math.max(0, tower.hp), 0),
    ) as [number, number],
    coreHp: [0, 1].map((owner) => coreHpFor(owner as Side)) as [number, number],
  };
}

/** Run a reproducible batch and yield between matches so browser UI remains responsive. */
export async function runAiBenchmarkBatch(options: AiBenchmarkOptions): Promise<AiBenchmarkReport> {
  const { baseSeed, matches, makeDecks, profiles } = options;
  const maxSeconds = options.maxSeconds ?? 360;
  if (!Number.isSafeInteger(baseSeed) || baseSeed < 0 || baseSeed > 0xffff_ffff) {
    throw new RangeError('AI benchmark base seed must be an unsigned 32-bit integer.');
  }
  if (!Number.isSafeInteger(matches) || matches < 1 || matches > 50) {
    throw new RangeError('AI benchmark match count must be between 1 and 50.');
  }
  if (typeof makeDecks !== 'function') throw new TypeError('AI benchmark requires a deck factory.');

  const results: AiDuelResult[] = [];
  for (let index = 0; index < matches; index += 1) {
    const seed = (baseSeed + index) >>> 0;
    const result = runAiDuel(seed, makeDecks(seed), profiles, maxSeconds);
    results.push(result);
    options.onProgress?.({ completed: index + 1, total: matches, latest: result });
    if (index + 1 < matches) await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }

  const average = (selector: (result: AiDuelResult) => number) =>
    results.reduce((sum, result) => sum + selector(result), 0) / results.length;

  return {
    baseSeed,
    matches,
    profiles,
    results,
    sideAWins: results.filter((result) => result.phase === 'ended' && result.winner === 0).length,
    sideBWins: results.filter((result) => result.phase === 'ended' && result.winner === 1).length,
    draws: results.filter((result) => result.phase === 'ended' && result.winner === null).length,
    unfinished: results.filter((result) => result.phase !== 'ended').length,
    averageDurationSeconds: Number(average((result) => result.durationSeconds).toFixed(2)),
    averageDeployments: Number(average((result) => result.deployments).toFixed(2)),
    averageNpActivations: Number(average((result) => result.npActivations).toFixed(2)),
    totalServantSkillActivations: [0, 1].map((owner) =>
      results.reduce((sum, result) => sum + result.skillActivations[owner as Side], 0),
    ) as [number, number],
    totalLaneTowersDestroyed: [0, 1].map((owner) =>
      results.reduce((sum, result) => sum + result.destroyedLaneTowers[owner as Side], 0),
    ) as [number, number],
    averageRemainingLaneTowerHp: [0, 1].map((owner) =>
      Number(average((result) => result.remainingLaneTowerHp[owner as Side]).toFixed(1)),
    ) as [number, number],
    averageCoreHp: [0, 1].map((owner) =>
      Number(average((result) => result.coreHp[owner as Side]).toFixed(1)),
    ) as [number, number],
  };
}

function formatDuration(seconds: number): string {
  const total = Math.floor(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** Produce a copyable summary suitable for balance notes and issue reports. */
export function formatAiBenchmarkReport(report: AiBenchmarkReport): string {
  const [sideA, sideB] = report.profiles;
  const lines = [
    '# FGO Arena AI Balance Benchmark',
    '',
    `- Matches: ${report.matches}`,
    `- Seeds: ${report.baseSeed}–${(report.baseSeed + report.matches - 1) >>> 0}`,
    `- Side A: ${sideA.difficulty} / ${sideA.personality}`,
    `- Side B: ${sideB.difficulty} / ${sideB.personality}`,
    `- Results: A ${report.sideAWins} wins · B ${report.sideBWins} wins · ${report.draws} draws · ${report.unfinished} unfinished`,
    `- Average duration: ${formatDuration(report.averageDurationSeconds)}`,
    `- Average deployments: ${report.averageDeployments}`,
    `- Average NP activations: ${report.averageNpActivations}`,
    `- Servant skills activated: A ${report.totalServantSkillActivations[0]} · B ${report.totalServantSkillActivations[1]}`,
    `- Lane Towers destroyed: A ${report.totalLaneTowersDestroyed[0]} · B ${report.totalLaneTowersDestroyed[1]}`,
    `- Average remaining Lane Tower HP: A ${report.averageRemainingLaneTowerHp[0]} · B ${report.averageRemainingLaneTowerHp[1]}`,
    `- Average Core HP: A ${report.averageCoreHp[0]} · B ${report.averageCoreHp[1]}`,
    '',
    '## Per-match results',
    '| Seed | Winner | Phase | Duration | Deployments | NP | A Skills | B Skills | A Towers | B Towers | A Core | B Core |',
    '|---:|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|',
    ...report.results.map((result) => [
      result.seed,
      result.phase === 'ended' ? result.winner === null ? 'Draw' : result.winner === 0 ? 'A' : 'B' : 'Unfinished',
      result.phase,
      formatDuration(result.durationSeconds),
      result.deployments,
      result.npActivations,
      result.skillActivations[0],
      result.skillActivations[1],
      result.destroyedLaneTowers[0],
      result.destroyedLaneTowers[1],
      result.coreHp[0],
      result.coreHp[1],
    ].join(' | ').replace(/^/, '| ').concat(' |')),
    '',
    '## Decks by seed',
    ...report.results.map((result) =>
      `- ${result.seed}: A troops [${result.decks[0].troops.join(', ')}], Servants [${result.decks[0].servants.join(', ')}]; B troops [${result.decks[1].troops.join(', ')}], Servants [${result.decks[1].servants.join(', ')}]`,
    ),
    '',
  ];
  return lines.join('\n');
}
