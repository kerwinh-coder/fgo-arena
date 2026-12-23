import { describe, expect, it } from 'vitest';
import { parseSimulationSpeed, scaledFrameDelta } from '../src/game/simulation-speed';

describe('offline simulation speed', () => {
  it('accepts only the supported 1x, 2x, and 4x speeds', () => {
    expect(parseSimulationSpeed('1')).toBe(1);
    expect(parseSimulationSpeed('2')).toBe(2);
    expect(parseSimulationSpeed('4')).toBe(4);
    for (const value of ['0.5', '3', '8', '-1', 'NaN', '', 'fast']) {
      expect(parseSimulationSpeed(value)).toBeNull();
    }
  });

  it('scales render delta but clamps background-tab spikes', () => {
    expect(scaledFrameDelta(16, 1)).toBe(16);
    expect(scaledFrameDelta(16, 2)).toBe(32);
    expect(scaledFrameDelta(16, 4)).toBe(64);
    expect(scaledFrameDelta(500, 4)).toBe(400);
    expect(scaledFrameDelta(-10, 2)).toBe(0);
    expect(scaledFrameDelta(Number.NaN, 4)).toBe(0);
  });
});
