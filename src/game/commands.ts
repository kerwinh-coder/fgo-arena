import { byId, type CardDef } from './cards';
import { cycleTroopCard, drawCards } from './deck';
import type { Match, Player, Side } from './state';
import { resolveNoblePhantasm, type NoblePhantasmActivation } from './noble-phantasm';
import { activateServantSkill } from './skills';

export type CommandValidation = {
  valid: boolean;
  reason?: string;
};

export function validateDeployment(
  player: Player,
  card: CardDef,
  y: number,
  owner: Side = 0,
  deploymentLine = 350,
): CommandValidation {
  if (!Number.isFinite(y)) return { valid: false, reason: 'Invalid deployment coordinates.' };
  if (!player.hand.includes(card.id)) return { valid: false, reason: 'That card is not in your hand.' };
  if ((owner === 0 && (y < deploymentLine || y > 700)) || (owner === 1 && (y < 0 || y > deploymentLine))) {
    return { valid: false, reason: owner === 0 ? 'Deploy only on your lower half.' : 'Deploy only on your upper half.' };
  }
  if (player.mana < card.cost) return { valid: false, reason: 'Not enough Mana.' };
  if (card.kind === 'servant' && player.servants[card.id] !== 0) {
    return { valid: false, reason: 'That Servant is already deployed or respawning.' };
  }
  return { valid: true };
}

/** Validate and apply a complete deployment command for either side. */
export function applyDeployment(
  match: Match,
  owner: Side,
  card: CardDef,
  lane: 0 | 1,
  x: number,
  y: number,
): CommandValidation {
  if (match.phase === 'ended') return { valid: false, reason: 'The match has ended.' };
  if (!Number.isFinite(x) || x < 140 || x > 660 || (lane === 0 && x >= 400) || (lane === 1 && x < 400)) {
    return { valid: false, reason: 'Invalid lane coordinates.' };
  }
  if (!Number.isFinite(y)) return { valid: false, reason: 'Invalid deployment coordinates.' };
  const player = match.players[owner];
  const validation = validateDeployment(player, card, y, owner);
  if (!validation.valid) return validation;

  player.mana -= card.cost;
  match.units.push({
    id: match.nextId++,
    owner,
    card,
    lane,
    x,
    y,
    hp: card.hp,
    maxHp: card.hp,
    shield: 0,
    shieldTime: 0,
    attackCd: 0,
    skillCd: card.kind === 'servant' ? 7 : 0,
    np: 0,
    damageBonus: 0,
    targetId: null,
  });

  if (card.kind === 'troop') {
    const next = cycleTroopCard(player.hand, player.queue, card.id);
    player.hand = next.hand;
    player.queue = next.queue;
  } else {
    player.hand = player.hand.filter((id) => id !== card.id);
    player.servants[card.id] = -1;
    const refilled = drawCards(player.hand, player.queue);
    player.hand = refilled.hand;
    player.queue = refilled.queue;
  }
  return { valid: true };
}

export type BattleCommand =
  | {
      type: 'deploy';
      owner: Side;
      cardId: string;
      lane: 0 | 1;
      x: number;
      y: number;
    }
  | {
      type: 'release-np';
      owner: Side;
      unitId: number;
    }
  | {
      type: 'activate-skill';
      owner: Side;
      unitId: number;
    };

export type BattleCommandResult = {
  accepted: boolean;
  reason?: string;
  activation?: NoblePhantasmActivation;
  skillMessage?: string;
};

/** Shared serializable command envelope for local AI, UI input, and future online transport. */
export function applyBattleCommand(match: Match, command: BattleCommand): BattleCommandResult {
  if (match.phase === 'ended') return { accepted: false, reason: 'The match has ended.' };

  if (command.type === 'deploy') {
    let card: CardDef;
    try {
      card = byId(command.cardId);
    } catch {
      return { accepted: false, reason: 'Unknown card id.' };
    }
    const result = applyDeployment(
      match,
      command.owner,
      card,
      command.lane,
      command.x,
      command.y,
    );
    return { accepted: result.valid, reason: result.reason };
  }

  const unit = match.units.find((candidate) => candidate.id === command.unitId && candidate.hp > 0);
  if (!unit) return { accepted: false, reason: 'Servant not found or defeated.' };
  if (unit.owner !== command.owner) return { accepted: false, reason: 'Cannot command the opposing Servant.' };
  if (command.type === 'activate-skill') {
    if (unit.card.kind !== 'servant' || !unit.card.skill) return { accepted: false, reason: 'Only Servants with a skill can use this command.' };
    if (unit.skillCd > 0) return { accepted: false, reason: 'Skill is on cooldown.' };
    const skillMessage = activateServantSkill(match, unit);
    if (!skillMessage) return { accepted: false, reason: 'No valid target or effect is available.' };
    return { accepted: true, skillMessage };
  }
  const activation = resolveNoblePhantasm(match, unit);
  if (!activation.activated) return { accepted: false, reason: 'Noble Phantasm is not ready.' };
  return { accepted: true, activation };
}
