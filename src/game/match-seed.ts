/** Parse a reproducible 32-bit match seed from the deck / match setup UI. */
export function parseMatchSeed(value: string): number | null {
  const normalized = value.trim();
  if (normalized.length === 0 || !/^\d+$/.test(normalized)) return null;
  const seed = Number(normalized);
  return Number.isSafeInteger(seed) && seed >= 0 && seed <= 0xffffffff ? seed : null;
}
