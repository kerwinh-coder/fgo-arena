import { describe, expect, it } from 'vitest';
import { byId } from '../src/game/cards';
import { DEFAULT_DECK } from '../src/game/deck';
import { buildMatchReport } from '../src/game/match-report';
import { decodeDeckCode } from '../src/game/deck-code';
import { createInitialMatch } from '../src/game/state';
import { BattleSimulation } from '../src/game/simulation';

describe('shareable match reports', () => {
  it('includes the seed, match result, AI settings, and both legal decks', () => {
    const match = createInitialMatch(DEFAULT_DECK, DEFAULT_DECK, 424242);
    const report = buildMatchReport(match, {
      mode: 'AI',
      localSide: 0,
      aiDifficulty: 'hard',
      aiPersonality: 'defensive',
      aiDeckMode: 'mirror',
    });

    expect(report).toContain('# FGO Arena Match Report');
    expect(report).toContain('- Seed: 424242');
    expect(report).toContain('- Time: 0:00 (battle)');
    expect(report).toContain('- Result: In progress');
    expect(report).toContain('- AI difficulty: hard');
    expect(report).toContain('- AI personality: defensive');
    expect(report).toContain('- AI deck mode: mirror');
    expect(report).toContain('Troops: Archer, Berserker, Caster, Lancer, Saber');
    expect(report).toContain('Servants: Marksman, Support, Vanguard');
    const shareCodeLines = report.split(/\r?\n/).filter((line) => line.startsWith('Deck share code: '));
    expect(shareCodeLines).toHaveLength(2);
    for (const line of shareCodeLines) {
      const decoded = decodeDeckCode(line.slice('Deck share code: '.length));
      expect(decoded.valid).toBe(true);
    }
  });

  it('reports tower health, active units, recent events, and a terminal result', () => {
    const match = createInitialMatch(DEFAULT_DECK, DEFAULT_DECK, 0);
    match.players[0].mana = 10;
    match.players[1].mana = 10;
    const simulation = new BattleSimulation(match);
    expect(simulation.deploy(0, byId('saber'), 0, 260, 500).valid).toBe(true);
    expect(simulation.deploy(1, byId('archer'), 0, 260, 200).valid).toBe(true);
    match.time = 75;
    match.phase = 'ended';
    match.winner = 0;
    match.events.unshift('Test battle event');

    const report = buildMatchReport(match, { mode: 'Friend', localSide: 0 });
    expect(report).toContain('- Time: 1:15 (ended)');
    expect(report).toContain('- Result: You');
    expect(report).toContain('Bottom Lane Left: 3000/3000 HP');
    expect(report).toContain('- Saber × 1');
    expect(report).toContain('- Archer × 1');
    expect(report).toContain('- Test battle event');
    expect(report).not.toContain('AI difficulty:');
  });

  it('does not mutate match state while generating a report', () => {
    const match = createInitialMatch(DEFAULT_DECK, DEFAULT_DECK, 9876);
    const before = JSON.stringify(match);
    buildMatchReport(match, { mode: 'AI', localSide: 0 });
    expect(JSON.stringify(match)).toBe(before);
  });
});
