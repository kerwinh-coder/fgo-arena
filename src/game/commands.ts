import type { CardDef } from './cards';
import type { Player, Side } from './state';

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
  if (!player.hand.includes(card.id)) return { valid: false, reason: 'That card is not in your hand.' };
  if ((owner === 0 && y < deploymentLine) || (owner === 1 && y > deploymentLine)) {
    return { valid: false, reason: owner === 0 ? 'Deploy only on your lower half.' : 'Deploy only on your upper half.' };
  }
  if (player.mana < card.cost) return { valid: false, reason: 'Not enough Mana.' };
  if (card.kind === 'servant' && player.servants[card.id] !== 0) {
    return { valid: false, reason: 'That Servant is already deployed or respawning.' };
  }
  return { valid: true };
}
