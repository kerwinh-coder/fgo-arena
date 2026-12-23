import type { Match, Side, Unit } from './state';
import { applyShieldDamage, calculateDamage, isCoreUnlocked } from './combat';
import { classMultiplier } from './rules';

export type NoblePhantasmEffect = 'damage' | 'heal' | 'shield';

export type NoblePhantasmActivation = {
  activated: boolean;
  owner: Side;
  servantName: string;
  npName: string;
  servantClass: string;
  effectType: NoblePhantasmEffect;
  x: number;
  y: number;
  affectedUnitIds: number[];
  affectedTowerIds: string[];
};

function applyDamage(target: Unit, baseDamage: number, attacker: Unit): void {
  const damage = calculateDamage(baseDamage, classMultiplier(attacker.card.cls, target.card.cls));
  const result = applyShieldDamage(target, damage);
  target.hp = result.hp;
  target.shield = result.shield;
}

function damageTower(match: Match, towerId: string, amount: number): boolean {
  const tower = match.towers.find((candidate) => candidate.id === towerId);
  if (!tower || tower.hp <= 0) return false;
  if (tower.lane === 'core') {
    const laneHp = match.towers
      .filter((candidate) => candidate.owner === tower.owner && candidate.lane !== 'core')
      .map((candidate) => candidate.hp);
    if (!isCoreUnlocked(laneHp)) return false;
  }
  tower.hp -= amount;
  return true;
}

function forwardDistance(servant: Unit, target: { y: number }): number {
  const direction = servant.owner === 0 ? -1 : 1;
  return (target.y - servant.y) * direction;
}

export function resolveNoblePhantasm(match: Match, servant: Unit): NoblePhantasmActivation {
  const npType = servant.card.npType ?? 'area';
  const effectType: NoblePhantasmEffect =
    npType === 'heal' ? 'heal' : npType === 'shield' ? 'shield' : 'damage';
  const result: NoblePhantasmActivation = {
    activated: false,
    owner: servant.owner,
    servantName: servant.card.name,
    npName: servant.card.npName ?? `${servant.card.name} Noble Phantasm`,
    servantClass: servant.card.cls,
    effectType,
    x: servant.x,
    y: servant.y,
    affectedUnitIds: [],
    affectedTowerIds: [],
  };
  if (servant.card.kind !== 'servant' || servant.np < 100 || servant.hp <= 0) return result;

  servant.np = 0;
  const enemyOwner = (1 - servant.owner) as Side;
  const enemies = match.units.filter((unit) => unit.owner === enemyOwner && unit.hp > 0);
  const allies = match.units.filter((unit) => unit.owner === servant.owner && unit.hp > 0);

  if (npType === 'heal') {
    for (const ally of allies) {
      if (Math.hypot(ally.x - servant.x, ally.y - servant.y) > 145 || ally.hp >= ally.maxHp) continue;
      ally.hp = Math.min(ally.maxHp, ally.hp + 450);
      result.affectedUnitIds.push(ally.id);
    }
  } else if (npType === 'shield') {
    for (const ally of allies) {
      if (Math.hypot(ally.x - servant.x, ally.y - servant.y) > 145) continue;
      ally.shield = Math.max(ally.shield, 650);
      ally.shieldTime = Math.max(ally.shieldTime, 5);
      result.affectedUnitIds.push(ally.id);
    }
  } else if (npType === 'single') {
    const target = enemies
      .filter((unit) => Math.hypot(unit.x - servant.x, unit.y - servant.y) <= 165)
      .sort((a, b) => Math.hypot(a.x - servant.x, a.y - servant.y) - Math.hypot(b.x - servant.x, b.y - servant.y))[0];
    if (target) {
      applyDamage(target, 760, servant);
      result.affectedUnitIds.push(target.id);
    } else {
      const tower = match.towers
        .filter((candidate) => candidate.owner === enemyOwner && candidate.hp > 0)
        .filter((candidate) => candidate.lane !== 'core' || isCoreUnlocked(match.towers.filter((entry) => entry.owner === enemyOwner && entry.lane !== 'core').map((entry) => entry.hp)))
        .sort((a, b) => Math.hypot(a.x - servant.x, a.y - servant.y) - Math.hypot(b.x - servant.x, b.y - servant.y))[0];
      if (tower && Math.hypot(tower.x - servant.x, tower.y - servant.y) <= 165 && damageTower(match, tower.id, 360)) result.affectedTowerIds.push(tower.id);
    }
  } else if (npType === 'line' || npType === 'charge') {
    const isCharge = npType === 'charge';
    for (const enemy of enemies) {
      const forward = forwardDistance(servant, enemy);
      const maxForward = isCharge ? 260 : 220;
      const width = isCharge ? 82 : 58;
      if (enemy.lane !== servant.lane || forward < -12 || forward > maxForward || Math.abs(enemy.x - servant.x) > width) continue;
      applyDamage(enemy, isCharge ? 560 : 520, servant);
      result.affectedUnitIds.push(enemy.id);
    }
    for (const tower of match.towers) {
      const forward = forwardDistance(servant, tower);
      if (tower.owner !== enemyOwner || tower.hp <= 0 || tower.lane !== servant.lane || forward < -12 || forward > (isCharge ? 280 : 240)) continue;
      if (damageTower(match, tower.id, isCharge ? 320 : 280)) result.affectedTowerIds.push(tower.id);
    }
  } else if (npType === 'execute') {
    const target = enemies
      .filter((unit) => Math.hypot(unit.x - servant.x, unit.y - servant.y) <= 165)
      .sort((a, b) => a.hp - b.hp)[0];
    if (target) {
      const finisher = target.hp / Math.max(1, target.maxHp) <= 0.35 ? 980 : 760;
      applyDamage(target, finisher, servant);
      result.affectedUnitIds.push(target.id);
    } else {
      const tower = match.towers
        .filter((candidate) => candidate.owner === enemyOwner && candidate.hp > 0)
        .filter((candidate) => candidate.lane !== 'core' || isCoreUnlocked(match.towers.filter((entry) => entry.owner === enemyOwner && entry.lane !== 'core').map((entry) => entry.hp)))
        .sort((a, b) => Math.hypot(a.x - servant.x, a.y - servant.y) - Math.hypot(b.x - servant.x, b.y - servant.y))[0];
      if (tower && Math.hypot(tower.x - servant.x, tower.y - servant.y) <= 165 && damageTower(match, tower.id, 320)) result.affectedTowerIds.push(tower.id);
    }
  } else {
    for (const enemy of enemies) {
      if (Math.hypot(enemy.x - servant.x, enemy.y - servant.y) > 115) continue;
      applyDamage(enemy, 350, servant);
      result.affectedUnitIds.push(enemy.id);
    }
    for (const tower of match.towers) {
      if (tower.owner !== enemyOwner || tower.hp <= 0 || Math.hypot(tower.x - servant.x, tower.y - servant.y) > 115) continue;
      if (damageTower(match, tower.id, 180)) result.affectedTowerIds.push(tower.id);
    }
  }

  result.activated = true;
  return result;
}
