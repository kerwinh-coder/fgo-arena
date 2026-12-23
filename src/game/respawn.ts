import { byId } from './cards';
import { drawCards, returnServantCard } from './deck';
import type { Match } from './state';

/** Remove defeated units and start the 30-second Servant respawn timer. */
export function resolveUnitDeaths(match: Match): string[] {
  const messages: string[] = [];
  match.units = match.units.filter((unit) => {
    if (unit.hp > 0) return true;
    if (unit.card.kind === 'servant') {
      match.players[unit.owner].servants[unit.card.id] = 30;
      messages.push(`${unit.card.name} defeated; respawn in 30s.`);
    }
    return false;
  });
  return messages;
}

/** Advance respawn timers; return each Servant card to the queue exactly once. */
export function advanceServantRespawns(match: Match, deltaSeconds: number): string[] {
  const messages: string[] = [];
  const elapsed = Math.max(0, deltaSeconds);
  for (const player of match.players) {
    for (const [servantId, timer] of Object.entries(player.servants)) {
      if (timer <= 0) continue;
      const remaining = Math.max(0, timer - elapsed);
      player.servants[servantId] = remaining;
      if (remaining === 0) {
        player.queue = returnServantCard(player.queue, servantId);
        const refilled = drawCards(player.hand, player.queue);
        player.hand = refilled.hand;
        player.queue = refilled.queue;
        messages.push(`${byId(servantId).name} is ready to redeploy.`);
      }
    }
  }
  return messages;
}

/** Tick existing timers before starting new ones so a newly defeated Servant gets the full delay. */
export function processRespawnTick(match: Match, deltaSeconds: number): string[] {
  return [
    ...advanceServantRespawns(match, deltaSeconds),
    ...resolveUnitDeaths(match),
  ];
}
