import { describe, expect, it } from 'vitest';
import { MonotonicSequenceGuard } from '../src/game/sequence-guard';

describe('MonotonicSequenceGuard', () => {
  it('accepts increasing command sequences and rejects duplicate or stale replays', () => {
    const guard = new MonotonicSequenceGuard();
    expect(guard.accept(1)).toBe(true);
    expect(guard.accept(2)).toBe(true);
    expect(guard.accept(2)).toBe(false);
    expect(guard.accept(1)).toBe(false);
    expect(guard.accept(4)).toBe(false);
    expect(guard.accept(3)).toBe(true);
  });

  it('rejects malformed and out-of-range sequence numbers', () => {
    const guard = new MonotonicSequenceGuard();
    for (const value of [0, -1, Number.NaN, Number.POSITIVE_INFINITY, 1.5, Number.MAX_SAFE_INTEGER, 0x1_0000_0000]) {
      expect(guard.accept(value)).toBe(false);
    }
    expect(guard.accept(1)).toBe(true);
  });

  it('can reset for a new host match or guest connection', () => {
    const guard = new MonotonicSequenceGuard();
    expect(guard.accept(1)).toBe(true);
    expect(guard.accept(2)).toBe(true);
    guard.reset();
    expect(guard.accept(1)).toBe(true);
  });
});
