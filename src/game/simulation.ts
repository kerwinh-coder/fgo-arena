import { byId, type CardDef } from './cards';
import { applyBattleCommand, type BattleCommand, type BattleCommandResult, type CommandValidation } from './commands';
import { applyShieldDamage, calculateDamage, isCoreUnlocked } from './combat';
import { aiDecisionInterval, chooseThreatLane, countNoblePhantasmOpportunities, scoreAiCard, shouldUseNoblePhantasm, shouldUseServantSkill, type AiDifficulty, type AiPersonality } from './ai';
import { resolveCoreWinner, resolveTimeoutWinner } from './match';
import { regenerateMana } from './economy';
import { findTarget } from './targeting';
import { moveUnit } from './movement';
import { selectTowerTarget, towerAttackDamage } from './towers';
import { activateServantSkill } from './skills';
import { processRespawnTick } from './respawn';
import type { NoblePhantasmActivation } from './noble-phantasm';
import type { Match, Side, Target, Unit } from './state';
import { classMultiplier } from './rules';
import { NoblePhantasmGaugeTracker } from './np-gauge';

export class BattleSimulation {
  readonly match: Match;
  aiDifficulty: AiDifficulty;
  aiPersonality: AiPersonality = 'balanced';
  training = false;
  aiEnabled = true;
  /** Sides controlled by the built-in AI. Default preserves player-vs-AI behavior. */
  aiControlledSides: Side[] = [1];
  /** Optional per-side profiles used by deterministic balance simulations. */
  aiProfiles: Partial<Record<Side, { difficulty: AiDifficulty; personality: AiPersonality }>> = {};
  private readonly aiTimers: [number, number] = [1, 1];
  private pendingNoblePhantasms: NoblePhantasmActivation[] = [];
  /** Opt-in diagnostics so normal matches do not retain benchmark-only events. */
  collectServantSkillEvents = false;
  private pendingServantSkillOwners: Side[] = [];
  private suddenDeathTowerHp: Map<string, number> | null = null;
  private readonly npGauge = new NoblePhantasmGaugeTracker();

  constructor(match: Match, aiDifficulty: AiDifficulty = 'normal') {
    this.match = match;
    this.aiDifficulty = aiDifficulty;
  }

  log(message: string): void {
    this.match.events.unshift(message);
    this.match.events = this.match.events.slice(0, 8);
  }

  executeCommand(command: BattleCommand): BattleCommandResult {
    const hpBefore = command.type === 'release-np'
      ? new Map(this.match.units.map((unit) => [unit.id, unit.hp]))
      : null;
    const npCaster = command.type === 'release-np'
      ? this.match.units.find((unit) => unit.id === command.unitId)
      : undefined;
    const result = applyBattleCommand(this.match, command);
    if (!result.accepted) return result;
    if (command.type === 'deploy') {
      const card = byId(command.cardId);
      this.log(`${command.owner === 0 ? 'You' : this.aiEnabled ? 'AI' : 'Opponent'} deployed ${card.name} on ${command.lane === 0 ? 'left' : 'right'} lane.`);
    } else if (result.activation) {
      if (hpBefore && npCaster) {
        for (const unitId of result.activation.affectedUnitIds) {
          const target = this.match.units.find((unit) => unit.id === unitId);
          const previousHp = hpBefore.get(unitId);
          if (!target || previousHp === undefined) continue;
          const hpLost = Math.max(0, previousHp - target.hp);
          this.npGauge.recordDamageTaken(target, hpLost, this.match.time);
          if (previousHp > 0 && target.hp <= 0) this.npGauge.awardServantKill(npCaster, target);
        }
      }
      this.pendingNoblePhantasms.push(result.activation);
      this.log(`${result.activation.servantName} released Noble Phantasm!`);
    } else if (result.skillMessage) {
      if (this.collectServantSkillEvents && command.type === 'activate-skill') {
        this.pendingServantSkillOwners.push(command.owner);
      }
      this.log(result.skillMessage);
    }
    return result;
  }

  deploy(owner: Side, card: CardDef, lane: 0 | 1, x: number, y: number): CommandValidation {
    const result = this.executeCommand({
      type: 'deploy',
      owner,
      cardId: card.id,
      lane,
      x,
      y,
    });
    return { valid: result.accepted, reason: result.reason };
  }

  releaseNoblePhantasm(owner: Side, unitId: number): boolean {
    const result = this.executeCommand({ type: 'release-np', owner, unitId });
    return result.accepted && result.activation !== undefined;
  }

  takeNoblePhantasmEvents(): NoblePhantasmActivation[] {
    const events = this.pendingNoblePhantasms;
    this.pendingNoblePhantasms = [];
    return events;
  }

  takeServantSkillEvents(): Side[] {
    const events = this.pendingServantSkillOwners;
    this.pendingServantSkillOwners = [];
    return events;
  }

  step(deltaSeconds: number): void {
    if (this.match.phase === 'ended') return;
    const match = this.match;
    const initialCoreOutcome = resolveCoreWinner(match);
    if (initialCoreOutcome !== null) {
      this.end(initialCoreOutcome === 'draw' ? null : initialCoreOutcome);
      return;
    }
    match.time += deltaSeconds;

    if (match.time >= 180 && match.phase === 'battle') {
      match.phase = 'overtime';
      this.log('Overtime! Mana regeneration doubled.');
    }

    for (const player of match.players) {
      player.mana = regenerateMana(player.mana, deltaSeconds, match.phase === 'overtime');
    }
    if (this.training) match.players[0].mana = 10;

    if (match.time >= 240 && match.time - deltaSeconds < 240 && match.phase === 'overtime') {
      const playerCore = match.towers.find((tower) => tower.id === '0-core')!;
      const aiCore = match.towers.find((tower) => tower.id === '1-core')!;
      const timeoutResult = resolveTimeoutWinner({
        laneTowerHp: [
          match.towers.filter((tower) => tower.owner === 0 && tower.lane !== 'core').map((tower) => tower.hp),
          match.towers.filter((tower) => tower.owner === 1 && tower.lane !== 'core').map((tower) => tower.hp),
        ],
        coreHp: [playerCore.hp, aiCore.hp],
      });
      if (timeoutResult !== 'tied') this.end(timeoutResult);
      else this.suddenDeathTowerHp = new Map(match.towers.map((tower) => [tower.id, tower.hp]));
    }
    if (match.phase === 'ended') return;

    for (const unit of [...match.units]) {
      if (unit.hp <= 0) continue;
      unit.attackCd = Math.max(0, unit.attackCd - deltaSeconds);
      unit.skillCd = Math.max(0, unit.skillCd - deltaSeconds);
      if (unit.shieldTime > 0) {
        unit.shieldTime = Math.max(0, unit.shieldTime - deltaSeconds);
        if (unit.shieldTime === 0) unit.shield = 0;
      }

      const target = findTarget(match, unit);
      if (target) {
        unit.targetId = target.id;
        const distance = Math.hypot(target.x - unit.x, target.y - unit.y);
        if (distance <= unit.card.range + (target.kind === 'tower' ? 22 : 10)) {
          if (unit.attackCd <= 0) {
            const multiplier = target.kind === 'unit'
              ? classMultiplier(unit.card.cls, target.unit.card.cls)
              : 1;
            const damage = calculateDamage(unit.card.damage, multiplier, unit.damageBonus);
            this.damage(target, damage, unit);
            unit.damageBonus = 0;
            unit.attackCd = unit.card.interval;
            unit.np = Math.min(100, unit.np + (unit.card.kind === 'servant' ? 4 : 0));
          }
        } else {
          moveUnit(unit, target.x, target.y, deltaSeconds);
        }
      } else {
        unit.targetId = null;
        const direction = unit.owner === 0 ? -1 : 1;
        unit.y += direction * unit.card.speed * deltaSeconds;
      }

      if (this.aiEnabled && this.aiControlledSides.includes(unit.owner) && unit.card.kind === 'servant' && unit.hp > 0 && unit.skillCd <= 0 && unit.card.skill) {
        const nearbyEnemyCount = match.units.filter((candidate) =>
          candidate.owner !== unit.owner &&
          candidate.hp > 0 &&
          candidate.lane === unit.lane &&
          Math.hypot(candidate.x - unit.x, candidate.y - unit.y) <= 180,
        ).length;
        const mostInjuredAllyMissingHp = match.units
          .filter((candidate) => candidate.owner === unit.owner && candidate.hp > 0)
          .reduce((highest, candidate) => Math.max(highest, candidate.maxHp - candidate.hp), 0);
        const inAttackRange = target !== null &&
          Math.hypot(target.x - unit.x, target.y - unit.y) <= unit.card.range + (target.kind === 'tower' ? 22 : 10);

        if (shouldUseServantSkill(unit.card.skill, {
          hpRatio: unit.hp / Math.max(1, unit.maxHp),
          shield: unit.shield,
          shieldTime: unit.shieldTime,
          nearbyEnemyCount,
          mostInjuredAllyMissingHp,
          inAttackRange,
          attackCooldown: unit.attackCd,
          damageBonus: unit.damageBonus,
        })) {
          const message = activateServantSkill(match, unit);
          if (message) {
            if (this.collectServantSkillEvents) this.pendingServantSkillOwners.push(unit.owner);
            this.log(message);
          }
        }
      }
    }

    for (const tower of match.towers) {
      if (tower.hp <= 0) continue;
      tower.cd = Math.max(0, tower.cd - deltaSeconds);
      const target = selectTowerTarget(tower, match.units);
      if (target && tower.cd <= 0) {
        this.damageUnit(target, towerAttackDamage(tower));
        tower.cd = 1;
      }
    }

    for (const message of processRespawnTick(match, deltaSeconds)) this.log(message);
    this.npGauge.retainUnitIds(new Set(match.units.map((unit) => unit.id)));

    const coreOutcome = resolveCoreWinner(match);
    if (coreOutcome !== null) {
      this.end(coreOutcome === 'draw' ? null : coreOutcome);
      return;
    }

    if (this.suddenDeathTowerHp) {
      const newlyDestroyed = match.towers.filter(
        (tower) => tower.hp <= 0 && (this.suddenDeathTowerHp?.get(tower.id) ?? tower.hp) > 0,
      );
      if (newlyDestroyed.length > 0) {
        const destroyedOwners = new Set(newlyDestroyed.map((tower) => tower.owner));
        if (destroyedOwners.size > 1) this.end(null);
        else this.end(destroyedOwners.has(0) ? 1 : 0);
        return;
      }
    }

    if (this.aiEnabled) {
      for (const owner of this.aiControlledSides) this.aiStep(owner, deltaSeconds);
    }
  }

  private aiStep(owner: Side, deltaSeconds: number): void {
    const profile = this.aiProfiles[owner];
    const difficulty = profile?.difficulty ?? this.aiDifficulty;
    const personality = profile?.personality ?? this.aiPersonality;
    const player = this.match.players[owner];
    const readyServants = this.match.units.filter(
      (unit) => unit.owner === owner && unit.card.kind === 'servant' && unit.np >= 100,
    );

    for (const servant of readyServants) {
      const opportunities = countNoblePhantasmOpportunities(
        { owner: servant.owner, lane: servant.lane, x: servant.x, y: servant.y, npType: servant.card.npType },
        this.match.units,
        this.match.towers,
      );
      if (
        shouldUseNoblePhantasm(
          difficulty,
          opportunities.nearbyEnemyCount,
          opportunities.nearbyTowerCount,
          servant.card.npType,
          opportunities.nearbyAllyCount,
          opportunities.injuredAllyCount,
        )
      ) {
        this.releaseNoblePhantasm(owner, servant.id);
      }
    }

    if (!player.hand.length || player.mana < 2) return;
    this.aiTimers[owner] -= deltaSeconds;
    if (this.aiTimers[owner] > 0) return;
    this.aiTimers[owner] = aiDecisionInterval(difficulty);

    const threats = this.match.units.filter((unit) =>
      unit.owner !== owner &&
      unit.hp > 0 &&
      (owner === 0 ? unit.y > 350 : unit.y < 350),
    );
    const candidates = player.hand
      .map((id) => byId(id))
      .filter((card) => player.mana >= card.cost && !(card.kind === 'servant' && player.servants[card.id] !== 0));
    if (candidates.length === 0) return;

    candidates.sort(
      (a, b) =>
        scoreAiCard(b, threats, player.mana, difficulty, personality) -
        scoreAiCard(a, threats, player.mana, difficulty, personality),
    );
    const card = candidates[0];
    const lane = threats.length > 0
      ? chooseThreatLane(threats, personality)
      : (Math.floor(this.match.time / 8) % 2 as 0 | 1);
    const spawnY = owner === 0 ? 580 : 120;
    const result = this.deploy(owner, card, lane, lane === 0 ? 260 : 540, spawnY);
    if (!result.valid) this.log(`AI (side ${owner}) command rejected: ${result.reason || 'invalid deployment'}`);
  }

  private damageUnit(unit: Unit, amount: number, attacker?: Unit): void {
    const previousHp = unit.hp;
    const result = applyShieldDamage(unit, amount);
    unit.hp = result.hp;
    unit.shield = result.shield;
    this.npGauge.recordDamageTaken(unit, Math.max(0, previousHp - unit.hp), this.match.time);
    if (attacker && previousHp > 0 && unit.hp <= 0) this.npGauge.awardServantKill(attacker, unit);
  }

  private damage(target: Target, amount: number, attacker?: Unit): void {
    if (target.kind === 'unit') {
      this.damageUnit(target.unit, amount, attacker);
    } else {
      const tower = this.match.towers.find((candidate) => candidate.id === target.id);
      if (tower) tower.hp -= amount;
    }
  }

  private end(winner: Side | null): void {
    if (this.match.phase === 'ended') return;
    this.match.phase = 'ended';
    this.match.winner = winner;
    this.log(winner === null ? 'Draw.' : winner === 0 ? 'You win!' : 'AI wins!');
  }
}

