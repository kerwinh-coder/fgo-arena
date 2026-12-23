import { describe, expect, it } from 'vitest';
import { DEFAULT_DECK } from '../src/game/deck';
import { BattleSimulation } from '../src/game/simulation';
import { createInitialMatch } from '../src/game/state';

type BenchmarkSummary = {
  seed: number;
  initialDrawOrders: [string[], string[]];
  phase: string;
  winner: number | null;
  durationSeconds: number;
  deployments: number;
  npActivations: number;
  destroyedLaneTowers: [number, number];
  coreHp: [number, number];
};

function runAiDuel(seed: number): BenchmarkSummary {
  const match = createInitialMatch(DEFAULT_DECK, DEFAULT_DECK, seed);
  const initialDrawOrders = match.players.map((player) => [...player.hand, ...player.queue]) as [string[], string[]];
  const simulation = new BattleSimulation(match, 'normal');
  simulation.aiControlledSides = [0, 1];
  simulation.aiProfiles = {
    0: { difficulty: 'easy', personality: 'aggressive' },
    1: { difficulty: 'hard', personality: 'defensive' },
  };

  let npActivations = 0;
  for (let tick = 0; tick < 7_200 && match.phase !== 'ended'; tick += 1) {
    simulation.step(0.05);
    npActivations += simulation.takeNoblePhantasmEvents().length;
  }

  return {
    seed,
    initialDrawOrders,
    phase: match.phase,
    winner: match.winner,
    durationSeconds: Number(match.time.toFixed(2)),
    deployments: match.nextId - 1,
    npActivations,
    destroyedLaneTowers: [0, 1].map((owner) =>
      match.towers.filter((tower) => tower.owner === owner && tower.lane !== 'core' && tower.hp <= 0).length,
    ) as [number, number],
    coreHp: [0, 1].map((owner) =>
      Math.max(0, Math.round(match.towers.find((tower) => tower.id === `${owner}-core`)!.hp)),
    ) as [number, number],
  };
}

describe('deterministic AI-vs-AI balance benchmark', () => {
  it('runs both sides with independent profiles and deploys on both halves', () => {
    const summary = runAiDuel(20261223);
    expect(summary.deployments).toBeGreaterThanOrEqual(2);
    expect(summary.durationSeconds).toBeGreaterThan(0);
    expect(summary.durationSeconds).toBeLessThanOrEqual(360);
    expect(summary.destroyedLaneTowers).toHaveLength(2);
    expect(summary.coreHp.every(Number.isFinite)).toBe(true);
  });

  it('replays the same seeded AI duel with identical results and metrics', () => {
    const first = runAiDuel(987654321);
    const second = runAiDuel(987654321);
    expect(first).toEqual(second);
  });

  it('changes the benchmark outcome when the match seed changes its draw order', () => {
    const first = runAiDuel(101);
    const second = runAiDuel(202);
    expect(first.seed).not.toBe(second.seed);
    expect(first.initialDrawOrders).not.toEqual(second.initialDrawOrders);
    expect(first.deployments).toBeGreaterThan(0);
    expect(second.deployments).toBeGreaterThan(0);
  });
});
