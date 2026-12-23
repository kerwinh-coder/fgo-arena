export type SimulationSpeed = 1 | 2 | 4;

export function parseSimulationSpeed(value: string): SimulationSpeed | null {
  switch (value) {
    case '1': return 1;
    case '2': return 2;
    case '4': return 4;
    default: return null;
  }
}

/** Scale a clamped render-frame delta while preserving the simulation's fixed step. */
export function scaledFrameDelta(deltaMs: number, speed: SimulationSpeed): number {
  if (!Number.isFinite(deltaMs) || deltaMs <= 0) return 0;
  return Math.min(deltaMs, 100) * speed;
}
