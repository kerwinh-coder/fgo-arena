import { describe, expect, it } from 'vitest';
import { parseMatchSeed } from '../src/game/match-seed';

describe('match seed parsing', () => {
  it('treats an empty value as a request for a fresh random seed', () => {
    expect(parseMatchSeed('')).toBeNull();
    expect(parseMatchSeed('   ')).toBeNull();
  });

  it('accepts reproducible unsigned 32-bit integer seeds', () => {
    expect(parseMatchSeed('0')).toBe(0);
    expect(parseMatchSeed('123456789')).toBe(123456789);
    expect(parseMatchSeed('4294967295')).toBe(0xffffffff);
    expect(parseMatchSeed(' 42 ')).toBe(42);
  });

  it('rejects negative, fractional, non-numeric, and overflowing seeds', () => {
    for (const value of ['-1', '1.5', '1e3', 'abc', '4294967296', '9007199254740992']) {
      expect(parseMatchSeed(value)).toBeNull();
    }
  });
});
