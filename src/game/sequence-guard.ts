/** Reject duplicate, stale, malformed, or unreasonably large peer command sequences. */
export class MonotonicSequenceGuard {
  private lastAccepted = 0;

  accept(sequence: number): boolean {
    if (!Number.isSafeInteger(sequence) || sequence < 1 || sequence > 0xffffffff) {
      return false;
    }
    if (sequence !== this.lastAccepted + 1) return false;
    this.lastAccepted = sequence;
    return true;
  }

  reset(): void {
    this.lastAccepted = 0;
  }
}
