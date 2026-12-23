import type { Match, Side, Unit } from './state';
import { applyShieldDamage, calculateDamage, isCoreUnlocked } from './combat';
import { classMultiplier } from './rules';

export type NoblePhantasmActivation = {
  activated: boolean;
  owner: Side;
  servantName: string;
  servantClass: string;
  x: number;
  y: number;
  affectedUnitIds: number[];
  affectedTowerIds: string[];
};

export function resolveNoblePhantasm(match: Match, servant: Unit): NoblePhantasmActivation {
  const result: NoblePhantasmActivation = {
    activated: false,
    owner: servant.owner,
    servantName: servant.card.name,
    servantClass: servant.card.cls,
    x: servant.x,
    y: servant.y,
    affectedUnitIds: [],
    affectedTowerIds: [],
  };
  if (servant.card.kind !== 'servant' || servant.np < 100 || servant.hp <= 0) return result;

  servant.np = 0;
  for (const enemy of match.units) {
    if (enemy.owner === servant.owner || enemy.hp <= 0) continue;
    if (Math.hypot(enemy.x - servant.x, enemy.y - servant.y) > 115) continue;
    const damage = calculateDamage(350, classMultiplier(servant.card.cls, enemy.card.cls));
    const after = applyShieldDamage(enemy, damage);
    enemy.hp = after.hp;
    enemy.shield = after.shield;
    result.affectedUnitIds.push(enemy.id);
  }

  const enemyOwner = (1 - servant.owner) as Side;
  const coreUnlocked = isCoreUnlocked(
    match.towers.filter((tower) => tower.owner === enemyOwner && tower.lane !== 'core').map((tower) => tower.hp),
  );
  for (const tower of match.towers) {
    if (tower.owner !== enemyOwner || tower.hp <= 0) continue;
    if (tower.lane === 'core' && !coreUnlocked) continue;
    if (Math.hypot(tower.x - servant.x, tower.y - servant.y) > 115) continue;
    tower.hp -= 180;
    result.affectedTowerIds.push(tower.id);
  }

  result.activated = true;
  return result;
}
