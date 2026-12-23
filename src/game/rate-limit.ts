/** Small deterministic sliding-window limiter for untrusted peer commands. */
export class SlidingWindowRateLimiter {
  private timestamps: number[] = [];

  constructor(
    private readonly maximumActions: number,
    private readonly windowMs: number,
  ) {
    if (!Number.isSafeInteger(maximumActions) || maximumActions < 1) {
      throw new Error('maximumActions must be a positive integer.');
    }
    if (!Number.isFinite(windowMs) || windowMs <= 0) {
      throw new Error('windowMs must be positive.');
    }
  }

  tryAcquire(now: number): boolean {
    if (!Number.isFinite(now)) return false;
    this.timestamps = this.timestamps.filter(
      (timestamp) => timestamp > now - this.windowMs && timestamp <= now,
    );
    if (this.timestamps.length >= this.maximumActions) return false;
    this.timestamps.push(now);
    return true;
  }

  reset(): void {
    this.timestamps = [];
  }
}
