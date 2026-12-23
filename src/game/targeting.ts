import type { Match, Target, Unit } from './state';
import { isCoreUnlocked } from './combat';

export function findTarget(match: Match, unit: Unit): Target | null {
  const enemies = match.units.filter(
    (enemy) => enemy.owner !== unit.owner && enemy.hp > 0 && enemy.lane === unit.lane,
  );
  const nearby = enemies
    .filter((enemy) => Math.hypot(enemy.x - unit.x, enemy.y - unit.y) < unit.card.range + 110)
    .sort(
      (a, b) =>
        Math.hypot(a.x - unit.x, a.y - unit.y) - Math.hypot(b.x - unit.x, b.y - unit.y),
    );
  if (nearby.length > 0) {
    const target = nearby[0];
    return { id: String(target.id), x: target.x, y: target.y, kind: 'unit', unit: target };
  }

  const enemyTower = match.towers
    .filter((tower) => tower.owner !== unit.owner && tower.lane === unit.lane && tower.hp > 0)
    .sort((a, b) => Math.abs(a.y - unit.y) - Math.abs(b.y - unit.y))[0];
  if (enemyTower) {
    return { id: enemyTower.id, x: enemyTower.x, y: enemyTower.y, kind: 'tower' };
  }

  const core = match.towers.find(
    (tower) => tower.owner !== unit.owner && tower.lane === 'core' && tower.hp > 0,
  );
  const laneTowerHp = match.towers
    .filter((tower) => tower.owner !== unit.owner && tower.lane !== 'core')
    .map((tower) => tower.hp);
  if (core && isCoreUnlocked(laneTowerHp)) {
    return { id: core.id, x: core.x, y: core.y, kind: 'tower' };
  }
  return null;
}
