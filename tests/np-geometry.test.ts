import { describe, expect, it } from 'vitest';
import {
  isNoblePhantasmTowerInRange,
  isNoblePhantasmUnitInRange,
  type NpSource,
} from '../src/game/np-geometry';

describe('shared Noble Phantasm hit geometry', () => {
  it('uses the correct forward direction for both attacking sides', () => {
    const lowerSide: NpSource = { owner: 0, lane: 0, x: 260, y: 500 };
    const upperSide: NpSource = { owner: 1, lane: 0, x: 260, y: 200 };
    expect(isNoblePhantasmUnitInRange(lowerSide, 'line', { lane: 0, x: 260, y: 280 })).toBe(true);
    expect(isNoblePhantasmUnitInRange(upperSide, 'line', { lane: 0, x: 260, y: 420 })).toBe(true);
    expect(isNoblePhantasmUnitInRange(lowerSide, 'line', { lane: 0, x: 260, y: 520 })).toBe(false);
    expect(isNoblePhantasmUnitInRange(upperSide, 'line', { lane: 0, x: 260, y: 180 })).toBe(false);
  });

  it('enforces the line corridor width, lane and forward boundary', () => {
    const source: NpSource = { owner: 0, lane: 0, x: 260, y: 500 };
    expect(isNoblePhantasmUnitInRange(source, 'line', { lane: 0, x: 318, y: 280 })).toBe(true);
    expect(isNoblePhantasmUnitInRange(source, 'line', { lane: 0, x: 319, y: 280 })).toBe(false);
    expect(isNoblePhantasmUnitInRange(source, 'line', { lane: 1, x: 260, y: 280 })).toBe(false);
    expect(isNoblePhantasmUnitInRange(source, 'line', { lane: 0, x: 260, y: 279 })).toBe(false);
    expect(isNoblePhantasmUnitInRange(source, 'line', { lane: 0, x: 260, y: 512 })).toBe(true);
    expect(isNoblePhantasmUnitInRange(source, 'line', { lane: 0, x: 260, y: 513 })).toBe(false);
  });

  it('uses the wider and longer charge corridor', () => {
    const source: NpSource = { owner: 0, lane: 1, x: 540, y: 500 };
    expect(isNoblePhantasmUnitInRange(source, 'charge', { lane: 1, x: 622, y: 240 })).toBe(true);
    expect(isNoblePhantasmUnitInRange(source, 'charge', { lane: 1, x: 623, y: 240 })).toBe(false);
    expect(isNoblePhantasmUnitInRange(source, 'charge', { lane: 1, x: 540, y: 239 })).toBe(false);
    expect(isNoblePhantasmUnitInRange(source, 'charge', { lane: 0, x: 540, y: 240 })).toBe(false);
  });

  it('uses radial boundaries for single, execute, area, heal and shield effects', () => {
    const source: NpSource = { owner: 0, lane: 0, x: 260, y: 500 };
    const at145 = { lane: 0 as const, x: 260, y: 355 };
    const at165 = { lane: 0 as const, x: 260, y: 335 };
    const at115 = { lane: 0 as const, x: 260, y: 385 };
    expect(isNoblePhantasmUnitInRange(source, 'heal', at145)).toBe(true);
    expect(isNoblePhantasmUnitInRange(source, 'shield', { ...at145, y: 354 })).toBe(false);
    expect(isNoblePhantasmUnitInRange(source, 'single', at165)).toBe(true);
    expect(isNoblePhantasmUnitInRange(source, 'execute', { ...at165, y: 334 })).toBe(false);
    expect(isNoblePhantasmUnitInRange(source, 'area', at115)).toBe(true);
    expect(isNoblePhantasmUnitInRange(source, 'area', { ...at115, y: 384 })).toBe(false);
  });

  it('matches the corresponding line and charge tower corridors', () => {
    const source: NpSource = { owner: 0, lane: 0, x: 260, y: 500 };
    expect(isNoblePhantasmTowerInRange(source, 'line', { lane: 0, x: 260, y: 260 })).toBe(true);
    expect(isNoblePhantasmTowerInRange(source, 'line', { lane: 0, x: 260, y: 259 })).toBe(false);
    expect(isNoblePhantasmTowerInRange(source, 'line', { lane: 1, x: 260, y: 260 })).toBe(false);
    expect(isNoblePhantasmTowerInRange(source, 'charge', { lane: 0, x: 260, y: 220 })).toBe(true);
    expect(isNoblePhantasmTowerInRange(source, 'charge', { lane: 0, x: 260, y: 219 })).toBe(false);
  });

  it('never treats support NP types as tower damage', () => {
    const source: NpSource = { owner: 1, lane: 1, x: 540, y: 200 };
    const tower = { lane: 1 as const, x: 540, y: 300 };
    expect(isNoblePhantasmTowerInRange(source, 'heal', tower)).toBe(false);
    expect(isNoblePhantasmTowerInRange(source, 'shield', tower)).toBe(false);
  });
});
