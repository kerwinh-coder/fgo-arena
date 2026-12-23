import type { Match, Side } from './state';

export type TimeoutSnapshot = {
  laneTowerHp: [number[], number[]];
  coreHp: [number, number];
};

/** Returns the winner, or 'tied' when sudden death should continue. */
export function resolveTimeoutWinner(snapshot: TimeoutSnapshot): Side | 'tied' {
  const destroyed = snapshot.laneTowerHp.map((hp) => hp.filter((value) => value <= 0).length);
  if (destroyed[0] !== destroyed[1]) return destroyed[0] < destroyed[1] ? 0 : 1;
  if (snapshot.coreHp[0] !== snapshot.coreHp[1]) {
    return snapshot.coreHp[0] > snapshot.coreHp[1] ? 0 : 1;
  }
  return 'tied';
}

/** Resolve immediate Core destruction, including a simultaneous-destruction draw. */
export function resolveCoreWinner(match: Match): Side | 'draw' | null {
  const playerCoreDestroyed = match.towers.find((tower) => tower.id === '0-core')!.hp <= 0;
  const aiCoreDestroyed = match.towers.find((tower) => tower.id === '1-core')!.hp <= 0;
  if (playerCoreDestroyed && aiCoreDestroyed) return 'draw';
  if (playerCoreDestroyed) return 1;
  if (aiCoreDestroyed) return 0;
  return null;
}
