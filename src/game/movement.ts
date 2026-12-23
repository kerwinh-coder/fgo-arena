import type { Unit } from './state';

export function moveUnit(unit: Unit, targetX: number, targetY: number, deltaSeconds: number): void {
  const dx = targetX - unit.x;
  const dy = targetY - unit.y;
  const distance = Math.hypot(dx, dy) || 1;
  unit.x += (dx / distance) * unit.card.speed * deltaSeconds;
  unit.y += (dy / distance) * unit.card.speed * deltaSeconds;
}
