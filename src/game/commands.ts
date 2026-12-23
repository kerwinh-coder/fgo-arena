import type { CardDef } from './cards';
import type { Player } from './state';

export type CommandValidation = {
  valid: boolean;
  reason?: string;
};

export function validateDeployment(
  player: Player,
  card: CardDef,
  y: number,
  deploymentLine = 350,
): CommandValidation {
  if (!player.hand.includes(card.id)) return { valid: false, reason: 'That card is not in your hand.' };
  if (y < deploymentLine) return { valid: false, reason: 'Deploy only on your lower half.' };
  if (player.mana < card.cost) return { valid: false, reason: 'Not enough Mana.' };
  if (card.kind === 'servant' && player.servants[card.id] !== 0) {
    return { valid: false, reason: 'That Servant is already deployed or respawning.' };
  }
  return { valid: true };
}
