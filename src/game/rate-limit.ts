/**
 * Per-connection sliding-window limiter for untrusted peer commands.
 *
 * Timestamps are supplied by the host so this class remains deterministic
 * and straightforward to test. Non-finite or out-of-order times fail closed.
 */
export class SlidingWindowRateLimiter {
  private timestamps: number[] = [];
  private lastTimestamp = Number.NEGATIVE_INFINITY;

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
  ) {
    if (!Number.isSafeInteger(limit) || limit < 1) {
      throw new RangeError('Rate limit must be a positive safe integer.');
    }
    if (!Number.isFinite(windowMs) || windowMs <= 0) {
      throw new RangeError('Rate-limit window must be a positive finite duration.');
    }
  }

  tryAcquire(now: number): boolean {
    if (!Number.isFinite(now) || now < this.lastTimestamp) return false;
    this.lastTimestamp = now;

    const cutoff = now - this.windowMs;
    while (this.timestamps.length > 0 && this.timestamps[0] <= cutoff) {
      this.timestamps.shift();
    }

    if (this.timestamps.length >= this.limit) return false;
    this.timestamps.push(now);
    return true;
  }

  reset(): void {
    this.timestamps = [];
    this.lastTimestamp = Number.NEGATIVE_INFINITY;
  }
}
