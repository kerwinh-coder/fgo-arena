import { describe, expect, it } from 'vitest';
import { SlidingWindowRateLimiter } from '../src/game/rate-limit';

describe('sliding-window rate limiter', () => {
  it('allows a bounded burst and releases capacity at the exact window boundary', () => {
    const limiter = new SlidingWindowRateLimiter(2, 1_000);
    expect(limiter.tryAcquire(0)).toBe(true);
    expect(limiter.tryAcquire(0)).toBe(true);
    expect(limiter.tryAcquire(999)).toBe(false);
    expect(limiter.tryAcquire(1_000)).toBe(true);
    expect(limiter.tryAcquire(1_000)).toBe(true);
    expect(limiter.tryAcquire(1_001)).toBe(false);
  });

  it('rejects non-finite timestamps and supports reset', () => {
    const limiter = new SlidingWindowRateLimiter(1, 500);
    expect(limiter.tryAcquire(Number.NaN)).toBe(false);
    expect(limiter.tryAcquire(10)).toBe(true);
    expect(limiter.tryAcquire(11)).toBe(false);
    limiter.reset();
    expect(limiter.tryAcquire(11)).toBe(true);
  });

  it('rejects out-of-order timestamps so a clock rollback cannot bypass the window', () => {
    const limiter = new SlidingWindowRateLimiter(2, 1_000);
    expect(limiter.tryAcquire(100)).toBe(true);
    expect(limiter.tryAcquire(99)).toBe(false);
    expect(limiter.tryAcquire(101)).toBe(true);
    expect(limiter.tryAcquire(102)).toBe(false);
  });

  it('requires valid constructor limits', () => {
    expect(() => new SlidingWindowRateLimiter(0, 1_000)).toThrow();
    expect(() => new SlidingWindowRateLimiter(1, 0)).toThrow();
  });
});
