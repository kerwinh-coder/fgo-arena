export type Side = 0 | 1;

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
