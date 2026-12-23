import { describe, expect, it } from 'vitest';
import { byId } from '../src/game/cards';
import { DEFAULT_DECK } from '../src/game/deck';
import { createInitialMatch, type Unit } from '../src/game/state';
import { BattleSimulation } from '../src/game/simulation';

function makeBattleUnit(
  id: number,
  owner: 0 | 1,
  cardId: string,
  x: number,
  y: number,
  overrides: Partial<Unit> = {},
): Unit {
  const card = byId(cardId);
  return {
    id, owner, card, lane: 0, x, y,
    hp: card.hp, maxHp: card.hp, shield: 0, shieldTime: 0,
    attackCd: 0, skillCd: 10, np: 0, damageBonus: 0, targetId: null,
    ...overrides,
  };
}

describe('framework-independent BattleSimulation', () => {
  it('advances time and resource regeneration at a fixed step', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    const simulation = new BattleSimulation(match);
    simulation.step(0.05);
    expect(match.time).toBeCloseTo(0.05);
    expect(match.players[0].mana).toBeCloseTo(5.025);
  });

  it('enters overtime and doubles Mana regeneration', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    match.time = 179.99;
    const simulation = new BattleSimulation(match);
    simulation.step(0.05);
    expect(match.phase).toBe('overtime');
    expect(match.players[0].mana).toBeCloseTo(5.05);
    expect(match.events[0]).toContain('Overtime');
  });

  it('supports training Mana without changing the AI resource rule', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    const simulation = new BattleSimulation(match);
    simulation.training = true;
    simulation.step(0.05);
    expect(match.players[0].mana).toBe(10);
    expect(match.players[1].mana).toBeCloseTo(5.025);
  });

  it('keeps player skills manual and makes the AI wait for a useful shield opportunity', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    const card = byId('vanguard');
    const playerServant = { id: 801, owner: 0 as const, card, lane: 0 as const, x: 260, y: 500,
      hp: card.hp, maxHp: card.hp, shield: 0, shieldTime: 0, attackCd: 0, skillCd: 0,
      np: 0, damageBonus: 0, targetId: null };
    const aiServant = { id: 802, owner: 1 as const, card, lane: 1 as const, x: 540, y: 200,
      hp: card.hp, maxHp: card.hp, shield: 0, shieldTime: 0, attackCd: 0, skillCd: 0,
      np: 0, damageBonus: 0, targetId: null };
    match.players[1].hand = [];
    match.units.push(playerServant, aiServant);
    const simulation = new BattleSimulation(match);
    expect(simulation.collectServantSkillEvents).toBe(false);
    simulation.collectServantSkillEvents = true;
    simulation.step(0.05);
    expect(playerServant.shield).toBe(0);
    expect(playerServant.skillCd).toBe(0);
    expect(aiServant.shield).toBe(0);
    expect(aiServant.skillCd).toBe(0);

    match.units.push(
      makeBattleUnit(803, 0, 'saber', 540, 290, { lane: 1, attackCd: 10 }),
      makeBattleUnit(804, 0, 'lancer', 550, 300, { lane: 1, attackCd: 10 }),
    );
    simulation.step(0.05);
    expect(aiServant.shield).toBe(500);
    expect(aiServant.shieldTime).toBe(4);
    expect(aiServant.skillCd).toBe(18);
    expect(simulation.takeServantSkillEvents()).toEqual([1]);
    expect(simulation.takeServantSkillEvents()).toEqual([]);
  });

  it('records manual Servant skill activation for the acting side when metrics are enabled', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    const servant = makeBattleUnit(810, 0, 'vanguard', 260, 500, { skillCd: 0 });
    match.units.push(servant);
    const simulation = new BattleSimulation(match);
    simulation.collectServantSkillEvents = true;
    const result = simulation.executeCommand({ type: 'activate-skill', owner: 0, unitId: servant.id });
    expect(result.accepted).toBe(true);
    expect(simulation.takeServantSkillEvents()).toEqual([0]);
    expect(simulation.takeServantSkillEvents()).toEqual([]);
  });

  it('routes deployment through the shared command system', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    const simulation = new BattleSimulation(match);
    const result = simulation.deploy(0, byId('saber'), 0, 260, 500);
    expect(result.valid).toBe(true);
    expect(match.units).toHaveLength(1);
    expect(match.players[0].mana).toBe(2);
    expect(match.events[0]).toContain('You deployed Saber');
  });

  it('runs the AI through the same deployment command after its decision delay', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    const simulation = new BattleSimulation(match);
    simulation.step(1.05);
    expect(match.units.some((unit) => unit.owner === 1)).toBe(true);
    expect(match.events.some((event) => event.startsWith('AI deployed'))).toBe(true);
  });

  it('supports deterministic AI-vs-AI matches with independent side profiles', () => {
    const match = createInitialMatch(DEFAULT_DECK, DEFAULT_DECK, 1234);
    for (const player of match.players) {
      player.hand = ['rider', 'saber'];
      player.queue = [];
      player.mana = 10;
    }

    const simulation = new BattleSimulation(match, 'normal');
    simulation.aiControlledSides = [0, 1];
    simulation.aiProfiles = {
      0: { difficulty: 'normal', personality: 'aggressive' },
      1: { difficulty: 'normal', personality: 'balanced' },
    };

    for (let tick = 0; tick < 22; tick += 1) simulation.step(0.05);

    expect(match.units.filter((unit) => unit.owner === 0).map((unit) => unit.card.id)).toEqual(['rider']);
    expect(match.units.filter((unit) => unit.owner === 1).map((unit) => unit.card.id)).toEqual(['saber']);
    expect(match.units.every((unit) => unit.y >= 0 && unit.y <= 700)).toBe(true);
  });

  it('uses the selected AI personality when choosing which card to deploy', () => {
    const aiDeck = {
      troops: ['rider', 'saber', 'lancer', 'archer', 'caster'],
      servants: ['vanguard', 'marksman', 'support'],
    } as const;

    const firstAiDeployment = (personality: 'balanced' | 'aggressive') => {
      const match = createInitialMatch(DEFAULT_DECK, {
        troops: [...aiDeck.troops],
        servants: [...aiDeck.servants],
      });
      match.players[1].hand = ['rider', 'saber'];
      match.players[1].queue = [];
      match.players[1].mana = 10;
      const simulation = new BattleSimulation(match, 'normal');
      simulation.aiPersonality = personality;
      simulation.step(1.05);
      return match.units.find((unit) => unit.owner === 1)?.card.id;
    };

    expect(firstAiDeployment('balanced')).toBe('saber');
    expect(firstAiDeployment('aggressive')).toBe('rider');
  });

  it('charges a Servant +4 for a hit and +5 for defeating a basic unit', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    const simulation = new BattleSimulation(match);
    const servant = makeBattleUnit(301, 0, 'vanguard', 260, 500);
    const troop = makeBattleUnit(302, 1, 'lancer', 260, 500, { hp: 50, attackCd: 10 });
    match.units.push(servant, troop);
    simulation.step(0.05);
    expect(servant.np).toBe(9);
    expect(match.units.some((unit) => unit.id === troop.id)).toBe(false);
  });

  it('charges a Servant +12 for defeating another Servant with an NP', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    const simulation = new BattleSimulation(match);
    const attacker = makeBattleUnit(311, 0, 'marksman', 260, 500, { np: 100 });
    const victim = makeBattleUnit(312, 1, 'vanguard', 260, 400, { hp: 100 });
    match.units.push(attacker, victim);
    expect(simulation.releaseNoblePhantasm(0, attacker.id)).toBe(true);
    expect(attacker.np).toBe(12);
    expect(victim.hp).toBeLessThanOrEqual(0);
  });

  it('charges a living Servant for HP damage taken', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    const simulation = new BattleSimulation(match);
    const defender = makeBattleUnit(321, 0, 'vanguard', 260, 500, { attackCd: 10 });
    const attacker = makeBattleUnit(322, 1, 'berserker', 260, 500);
    match.units.push(defender, attacker);
    simulation.step(0.05);
    expect(defender.np).toBeCloseTo((240 / defender.maxHp) * 20);
  });

  it('does not grant damage-derived gauge for shield-absorbed hits', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    const simulation = new BattleSimulation(match);
    const defender = makeBattleUnit(341, 0, 'vanguard', 260, 500, {
      attackCd: 10, shield: 500, shieldTime: 5,
    });
    const attacker = makeBattleUnit(342, 1, 'berserker', 260, 500);
    match.units.push(defender, attacker);
    simulation.step(0.05);
    expect(defender.hp).toBe(defender.maxHp);
    expect(defender.shield).toBe(260);
    expect(defender.np).toBe(0);
  });

  it('caps damage-derived NP gain at 6 across simultaneous attacks in one second', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    const simulation = new BattleSimulation(match);
    const defender = makeBattleUnit(331, 0, 'vanguard', 260, 500, { attackCd: 10 });
    match.units.push(defender);
    for (let index = 0; index < 5; index += 1) {
      match.units.push(makeBattleUnit(332 + index, 1, 'berserker', 260, 500));
    }
    simulation.step(0.05);
    expect(defender.np).toBe(6);
  });

  it('does not spend a line NP on a nearby enemy outside the forward corridor', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    const simulation = new BattleSimulation(match);
    const dragoon = {
      id: 69, owner: 1 as const, card: byId('dragoon'), lane: 0 as const,
      x: 260, y: 200, hp: 1950, maxHp: 1950, shield: 0, shieldTime: 0,
      attackCd: 0, skillCd: 10, np: 100, damageBonus: 0, targetId: null,
    };
    const offCorridor = {
      id: 68, owner: 0 as const, card: byId('saber'), lane: 0 as const,
      x: 340, y: 260, hp: 900, maxHp: 900, shield: 0, shieldTime: 0,
      attackCd: 10, skillCd: 0, np: 0, damageBonus: 0, targetId: null,
    };
    match.units.push(dragoon, offCorridor);
    simulation.step(0.05);
    expect(dragoon.np).toBe(100);
    expect(simulation.takeNoblePhantasmEvents()).toHaveLength(0);
  });

  it('AI uses a healing NP when an ally is injured', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    const simulation = new BattleSimulation(match);
    const support = {
      id: 70, owner: 1 as const, card: byId('support'), lane: 0 as const,
      x: 540, y: 200, hp: 1600, maxHp: 1600, shield: 0, shieldTime: 0,
      attackCd: 0, skillCd: 10, np: 100, damageBonus: 0, targetId: null,
    };
    const ally = {
      id: 71, owner: 1 as const, card: byId('saber'), lane: 0 as const,
      x: 540, y: 210, hp: 500, maxHp: 900, shield: 0, shieldTime: 0,
      attackCd: 0, skillCd: 10, np: 0, damageBonus: 0, targetId: null,
    };
    match.units.push(support, ally);
    simulation.step(0.05);
    expect(support.np).toBe(0);
    expect(ally.hp).toBe(900);
    expect(simulation.takeNoblePhantasmEvents()[0].effectType).toBe('heal');
  });

  it('AI uses a shield NP when enemies pressure a nearby group', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    const simulation = new BattleSimulation(match);
    const vanguard = {
      id: 72, owner: 1 as const, card: byId('vanguard'), lane: 0 as const,
      x: 540, y: 200, hp: 2200, maxHp: 2200, shield: 0, shieldTime: 0,
      attackCd: 0, skillCd: 10, np: 100, damageBonus: 0, targetId: null,
    };
    const ally = {
      id: 73, owner: 1 as const, card: byId('saber'), lane: 0 as const,
      x: 540, y: 210, hp: 900, maxHp: 900, shield: 0, shieldTime: 0,
      attackCd: 0, skillCd: 10, np: 0, damageBonus: 0, targetId: null,
    };
    const enemy = {
      id: 74, owner: 0 as const, card: byId('lancer'), lane: 0 as const,
      x: 540, y: 300, hp: 700, maxHp: 700, shield: 0, shieldTime: 0,
      attackCd: 2, skillCd: 0, np: 0, damageBonus: 0, targetId: null,
    };
    match.units.push(vanguard, ally, enemy);
    simulation.step(0.05);
    expect(vanguard.np).toBe(0);
    expect(ally.shield).toBe(650);
    expect(ally.shieldTime).toBe(5);
    expect(simulation.takeNoblePhantasmEvents()[0].effectType).toBe('shield');
  });

  it('emits a presentation event when a ready Servant releases NP', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    const simulation = new BattleSimulation(match);
    const servant = {
      id: 50,
      owner: 0 as const,
      card: byId('vanguard'),
      lane: 0 as const,
      x: 260,
      y: 500,
      hp: 2200,
      maxHp: 2200,
      shield: 0,
      shieldTime: 0,
      attackCd: 0,
      skillCd: 0,
      np: 100,
      damageBonus: 0,
      targetId: null,
    };
    match.units.push(servant);
    expect(simulation.releaseNoblePhantasm(0, servant.id)).toBe(true);
    const events = simulation.takeNoblePhantasmEvents();
    expect(events).toHaveLength(1);
    expect(events[0].servantName).toBe('Vanguard');
    expect(simulation.takeNoblePhantasmEvents()).toEqual([]);
  });

  it('ends sudden death when one additional tower is destroyed', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    match.time = 239.95;
    match.phase = 'overtime';
    const simulation = new BattleSimulation(match);
    simulation.aiEnabled = false;

    simulation.step(0.05);
    expect(match.phase).toBe('overtime');

    match.towers.find((tower) => tower.id === '1-lane-0')!.hp = 0;
    simulation.step(0.05);

    expect(match.phase).toBe('ended');
    expect(match.winner).toBe(0);
  });

  it('draws if both sides lose a tower in the same sudden-death tick', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    match.time = 239.95;
    match.phase = 'overtime';
    const simulation = new BattleSimulation(match);
    simulation.aiEnabled = false;

    simulation.step(0.05);
    match.towers.find((tower) => tower.id === '0-lane-0')!.hp = 0;
    match.towers.find((tower) => tower.id === '1-lane-0')!.hp = 0;
    simulation.step(0.05);

    expect(match.phase).toBe('ended');
    expect(match.winner).toBeNull();
  });

  it('does not advance after the match has ended', () => {
    const match = createInitialMatch(DEFAULT_DECK);
    match.phase = 'ended';
    const simulation = new BattleSimulation(match);
    simulation.step(5);
    expect(match.time).toBe(0);
  });
});

it('rejects Noble Phantasm commands after the match ends', () => {
  const match = createInitialMatch(DEFAULT_DECK);
  match.phase = 'ended';
  const simulation = new BattleSimulation(match);
  const servant = {
    id: 55,
    owner: 0 as const,
    card: byId('vanguard'),
    lane: 0 as const,
    x: 260,
    y: 500,
    hp: 2200,
    maxHp: 2200,
    shield: 0,
    shieldTime: 0,
    attackCd: 0,
    skillCd: 0,
    np: 100,
    damageBonus: 0,
    targetId: null,
  };
  match.units.push(servant);
  expect(simulation.releaseNoblePhantasm(servant.id)).toBe(false);
  expect(servant.np).toBe(100);
});

it('ends immediately if a Core is already destroyed before the next tick', () => {
  const match = createInitialMatch(DEFAULT_DECK);
  match.towers.find((tower) => tower.id === '1-core')!.hp = 0;
  const simulation = new BattleSimulation(match);
  simulation.step(0.05);
  expect(match.phase).toBe('ended');
  expect(match.winner).toBe(0);
  expect(match.time).toBe(0);
});

it('replays the same fixed-step sequence identically from the same seed', () => {
  const first = createInitialMatch(DEFAULT_DECK, DEFAULT_DECK, 98765);
  const second = createInitialMatch(DEFAULT_DECK, DEFAULT_DECK, 98765);
  const firstSimulation = new BattleSimulation(first);
  const secondSimulation = new BattleSimulation(second);
  for (let tick = 0; tick < 80; tick += 1) {
    firstSimulation.step(0.05);
    secondSimulation.step(0.05);
  }
  expect(first).toEqual(second);
});

it('does not let a unit act after it is defeated earlier in the same tick', () => {
  const match = createInitialMatch(DEFAULT_DECK);
  const attackerCard = byId('saber');
  const defenderCard = byId('saber');
  const attacker = {
    id: 201, owner: 0 as const, card: attackerCard, lane: 0 as const,
    x: 260, y: 500, hp: attackerCard.hp, maxHp: attackerCard.hp,
    shield: 0, shieldTime: 0, attackCd: 0, skillCd: 0, np: 0,
    damageBonus: 0, targetId: null,
  };
  const defender = {
    id: 202, owner: 1 as const, card: defenderCard, lane: 0 as const,
    x: 260, y: 500, hp: 50, maxHp: defenderCard.hp,
    shield: 0, shieldTime: 0, attackCd: 0, skillCd: 0, np: 0,
    damageBonus: 0, targetId: null,
  };
  match.units.push(attacker, defender);
  const simulation = new BattleSimulation(match);
  simulation.step(0.05);
  expect(attacker.hp).toBe(attacker.maxHp);
  expect(match.units.map((unit) => unit.id)).toContain(attacker.id);
  expect(match.units.map((unit) => unit.id)).not.toContain(defender.id);
});

it('survives a long deterministic AI simulation without invalid numeric state', () => {
  const match = createInitialMatch(DEFAULT_DECK, DEFAULT_DECK, 24680);
  const simulation = new BattleSimulation(match, 'hard');
  for (let tick = 0; tick < 1200 && match.phase !== 'ended'; tick += 1) {
    simulation.step(0.05);
  }
  for (const player of match.players) {
    expect(Number.isFinite(player.mana)).toBe(true);
    expect(player.mana).toBeGreaterThanOrEqual(0);
    expect(player.mana).toBeLessThanOrEqual(10);
  }
  for (const unit of match.units) {
    expect(Number.isFinite(unit.x)).toBe(true);
    expect(Number.isFinite(unit.y)).toBe(true);
    expect(Number.isFinite(unit.hp)).toBe(true);
    expect(Number.isFinite(unit.np)).toBe(true);
  }
  for (const tower of match.towers) {
    expect(Number.isFinite(tower.hp)).toBe(true);
  }
});

it('can disable AI while keeping both player command paths active', () => {
  const match = createInitialMatch(DEFAULT_DECK);
  const simulation = new BattleSimulation(match);
  simulation.aiEnabled = false;
  simulation.step(1.05);
  expect(match.units).toHaveLength(0);
  const guestCommand = simulation.deploy(1, byId('saber'), 1, 540, 120);
  expect(guestCommand.valid).toBe(true);
  expect(match.units[0].owner).toBe(1);
});
