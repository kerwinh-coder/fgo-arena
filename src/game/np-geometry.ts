export type NoblePhantasmType =
  | 'single'
  | 'line'
  | 'heal'
  | 'shield'
  | 'area'
  | 'charge'
  | 'execute';

export type NpSource = {
  owner: 0 | 1;
  lane: 0 | 1;
  x: number;
  y: number;
};

export type NpUnitPosition = {
  lane: 0 | 1;
  x: number;
  y: number;
};

export type NpTowerPosition = {
  lane: 0 | 1 | 'core';
  x: number;
  y: number;
};

const distance = (source: NpSource, target: { x: number; y: number }) =>
  Math.hypot(target.x - source.x, target.y - source.y);

const forwardDistance = (source: NpSource, target: { y: number }) =>
  (target.y - source.y) * (source.owner === 0 ? -1 : 1);

/** Shared unit hit geometry used by both the combat resolver and the AI. */
export function isNoblePhantasmUnitInRange(
  source: NpSource,
  npType: NoblePhantasmType,
  target: NpUnitPosition,
): boolean {
  if (npType === 'heal' || npType === 'shield') return distance(source, target) <= 145;
  if (npType === 'single' || npType === 'execute') return distance(source, target) <= 165;
  if (npType === 'area') return distance(source, target) <= 115;

  const charge = npType === 'charge';
  const forward = forwardDistance(source, target);
  const maxForward = charge ? 260 : 220;
  const halfWidth = charge ? 82 : 58;
  return target.lane === source.lane &&
    forward >= -12 &&
    forward <= maxForward &&
    Math.abs(target.x - source.x) <= halfWidth;
}

/** Shared tower hit geometry; healing and shielding NPs never target towers. */
export function isNoblePhantasmTowerInRange(
  source: NpSource,
  npType: NoblePhantasmType,
  target: NpTowerPosition,
): boolean {
  if (npType === 'heal' || npType === 'shield') return false;
  if (npType === 'single' || npType === 'execute') return distance(source, target) <= 165;
  if (npType === 'area') return distance(source, target) <= 115;

  const forward = forwardDistance(source, target);
  const maxForward = npType === 'charge' ? 280 : 240;
  return target.lane === source.lane && forward >= -12 && forward <= maxForward;
}
