import type { Tower, Unit } from './state';

export function towerAttackRange(tower: Tower): number {
  return tower.lane === 'core' ? 175 : 155;
}

export function towerAttackDamage(tower: Tower): number {
  return tower.lane === 'core' ? 150 : 120;
}

export function selectTowerTarget(tower: Tower, units: Unit[]): Unit | null {
  const range = towerAttackRange(tower);
  return (
    units
      .filter(
        (unit) =>
          unit.owner !== tower.owner &&
          unit.hp > 0 &&
          Math.hypot(unit.x - tower.x, unit.y - tower.y) < range,
      )
      .sort(
        (a, b) =>
          Math.hypot(a.x - tower.x, a.y - tower.y) -
          Math.hypot(b.x - tower.x, b.y - tower.y),
      )[0] ?? null
  );
}
