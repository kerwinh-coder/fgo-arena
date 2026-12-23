export const MAX_MANA = 10;
export const NORMAL_MANA_REGEN_PER_SECOND = 0.5;
export const OVERTIME_MANA_REGEN_PER_SECOND = 1;

/** Pure resource update; render-frame timing never enters this function. */
export function regenerateMana(currentMana: number, deltaSeconds: number, overtime: boolean): number {
  const elapsed = Math.max(0, deltaSeconds);
  const rate = overtime ? OVERTIME_MANA_REGEN_PER_SECOND : NORMAL_MANA_REGEN_PER_SECOND;
  return Math.min(MAX_MANA, Math.max(0, currentMana) + rate * elapsed);
}
