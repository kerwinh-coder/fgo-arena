import type { Unit } from './state';

type DamageGaugeEvent = {
  time: number;
  gain: number;
};

/** Tracks per-Servant NP gained from HP damage over a rolling one-second window. */
export class NoblePhantasmGaugeTracker {
  private readonly damageEvents = new Map<number, DamageGaugeEvent[]>();

  recordDamageTaken(unit: Unit, hpDamage: number, now: number): number {
    if (
      unit.card.kind !== 'servant' ||
      unit.hp <= 0 ||
      !Number.isFinite(hpDamage) ||
      hpDamage <= 0 ||
      !Number.isFinite(now)
    ) return 0;

    const recent = (this.damageEvents.get(unit.id) ?? [])
      .filter((event) => event.time > now - 1 && event.time <= now);
    const alreadyGained = recent.reduce((sum, event) => sum + event.gain, 0);
    const remainingCapacity = Math.max(0, 6 - alreadyGained);
    const desiredGain = (hpDamage / Math.max(1, unit.maxHp)) * 20;
    const gain = Math.min(desiredGain, remainingCapacity, Math.max(0, 100 - unit.np));

    if (gain > 0) {
      unit.np = Math.min(100, unit.np + gain);
      recent.push({ time: now, gain });
    }
    this.damageEvents.set(unit.id, recent);
    return gain;
  }

  /** Award kill gauge only when a Servant personally defeats an enemy. */
  awardServantKill(attacker: Unit, victim: Unit): number {
    if (attacker.card.kind !== 'servant' || attacker.owner === victim.owner) return 0;
    const gain = victim.card.kind === 'servant' ? 12 : 5;
    const applied = Math.max(0, Math.min(gain, 100 - attacker.np));
    attacker.np += applied;
    return applied;
  }

  retainUnitIds(activeUnitIds: ReadonlySet<number>): void {
    for (const unitId of this.damageEvents.keys()) {
      if (!activeUnitIds.has(unitId)) this.damageEvents.delete(unitId);
    }
  }

  reset(): void {
    this.damageEvents.clear();
  }
}
