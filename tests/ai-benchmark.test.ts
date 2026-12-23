import { describe, expect, it } from 'vitest';
import { DEFAULT_DECK } from '../src/game/deck';
import {
  formatAiBenchmarkReport,
  runAiBenchmarkBatch,
  runAiDuel,
  type AiBenchmarkProfile,
} from '../src/game/ai-benchmark';

const decks = () => [{ ...DEFAULT_DECK, troops: [...DEFAULT_DECK.troops], servants: [...DEFAULT_DECK.servants] },
  { ...DEFAULT_DECK, troops: [...DEFAULT_DECK.troops], servants: [...DEFAULT_DECK.servants] }] as const;
const profiles: [AiBenchmarkProfile, AiBenchmarkProfile] = [
  { difficulty: 'easy', personality: 'aggressive' },
  { difficulty: 'hard', personality: 'defensive' },
];

describe('deterministic AI balance benchmark', () => {
  it('runs both sides with independent profiles and deploys on both halves', () => {
    const summary = runAiDuel(20261223, decks(), profiles);
    expect(summary.deployments).toBeGreaterThanOrEqual(2);
    expect(summary.durationSeconds).toBeGreaterThan(0);
    expect(summary.durationSeconds).toBeLessThanOrEqual(360);
    expect(summary.destroyedLaneTowers).toHaveLength(2);
    expect(summary.skillActivations).toHaveLength(2);
    expect(summary.skillActivations.every(Number.isSafeInteger)).toBe(true);
    expect(summary.decks[0].troops).toHaveLength(5);
    expect(summary.decks[1].servants).toHaveLength(3);
    expect(summary.remainingLaneTowerHp.every(Number.isFinite)).toBe(true);
    expect(summary.coreHp.every(Number.isFinite)).toBe(true);
  });

  it('replays the same seeded AI duel with identical results and metrics', () => {
    const first = runAiDuel(987654321, decks(), profiles);
    const second = runAiDuel(987654321, decks(), profiles);
    expect(first).toEqual(second);
  });

  it('alternates physical sides while preserving logical profile and deck identities', () => {
    const normal = runAiDuel(24680, decks(), profiles, 360, false);
    const swapped = runAiDuel(24680, decks(), profiles, 360, true);
    const replay = runAiDuel(24680, decks(), profiles, 360, true);

    expect(normal.sideSwapped).toBe(false);
    expect(swapped.sideSwapped).toBe(true);
    expect(swapped).toEqual(replay);
    expect(swapped.decks).toEqual(normal.decks);
    expect(swapped.skillActivations).toHaveLength(2);
    expect(swapped.destroyedLaneTowers).toHaveLength(2);
    expect(swapped.coreHp).toHaveLength(2);
  });

  it('runs batches, reports progress, aggregates wins, and formats a shareable report', async () => {
    const progress: number[] = [];
    const report = await runAiBenchmarkBatch({
      baseSeed: 101,
      matches: 3,
      makeDecks: () => decks(),
      profiles,
      maxSeconds: 30,
      onProgress: ({ completed }) => progress.push(completed),
    });

    expect(progress).toEqual([1, 2, 3]);
    expect(report.matches).toBe(3);
    expect(report.results.map((result) => result.seed)).toEqual([101, 101, 102]);
    expect(report.results.map((result) => result.sideSwapped)).toEqual([false, true, false]);
    expect(report.results[0].decks).toEqual(report.results[1].decks);
    expect(report.sideAWins + report.sideBWins + report.draws + report.unfinished).toBe(3);
    expect(report.averageDurationSeconds).toBeGreaterThan(0);
    expect(report.averageDeployments).toBeGreaterThan(0);
    expect(report.averageRemainingLaneTowerHp.every(Number.isFinite)).toBe(true);
    expect(report.averageCoreHp.every(Number.isFinite)).toBe(true);
    expect(report.totalLaneTowersDestroyed).toHaveLength(2);
    expect(report.totalServantSkillActivations).toHaveLength(2);
    expect(report.totalServantSkillActivations.every(Number.isSafeInteger)).toBe(true);

    const formatted = formatAiBenchmarkReport(report);
    expect(formatted).toContain('# FGO Arena AI Balance Benchmark');
    expect(formatted).toContain('easy / aggressive');
    expect(formatted).toContain('hard / defensive');
    expect(formatted).toContain('- Servant skills activated: A ');
    expect(formatted).toContain('| Seed | Side swap | Winner | Phase | Duration | Deployments | NP | A Skills | B Skills | A Towers | B Towers | A Core | B Core |');
    expect(formatted).toContain('physical lower / upper lanes alternate by match.');
    expect(formatted).toContain('each seed uses the same decks for both lower / upper seat assignments.');
    expect(formatted).toContain('## Decks by seed');
    expect(formatted).toContain('A troops [saber, archer, lancer, caster, berserker]');
  });

  it('rejects invalid seed and match-count inputs', async () => {
    expect(() => runAiDuel(-1, decks(), profiles)).toThrow(RangeError);
    expect(() => runAiDuel(1, decks(), profiles, 0)).toThrow(RangeError);
    await expect(runAiBenchmarkBatch({
      baseSeed: 1,
      matches: 0,
      makeDecks: () => decks(),
      profiles,
    })).rejects.toThrow(RangeError);
  });
});
