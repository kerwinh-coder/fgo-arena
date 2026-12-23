# FGO Arena

A browser-based real-time lane strategy game inspired by Fate/Grand Order's Servant classes and Noble Phantasms.

## First playable target

Build one complete match loop before expanding the roster:

1. Select a deck of 3 Servants and 5 class troops.
2. Enter a two-lane arena with 3 towers per side.
3. Generate Mana over time and deploy cards from a rotating 4-card hand.
4. Units navigate, acquire targets, attack, take class modifiers, and die.
5. Servants charge and release Noble Phantasms; defeated Servants return after a respawn delay.
6. Win by destroying the enemy Core Tower, or by tower count / Core HP at time limit.
7. Play against a local AI without a network connection; restart and play again.

The same deterministic battle rules are intended to power both local AI matches and later authoritative online matches.

## Documents

- [Game design](docs/GAME_DESIGN.md)
- [Initial balance sheet](docs/BALANCE.md)
- [AI design](docs/AI_DESIGN.md)
- [Battle core and simulation contract](docs/BATTLE_CORE.md)
- [Servant data mapping](docs/SERVANT_DATA.md)

## Technology direction

- Client/rendering: Phaser + TypeScript
- Battle rules: framework-independent TypeScript simulation
- Local mode: browser-hosted AI, no server required
- Online mode (later): authoritative server and room transport
- Servant reference data: Atlas Academy DB, mapped into game-specific definitions

## Status

Design baseline only. Numeric values are hypotheses for the first playable prototype, not claims of tested balance. Keep balance changes versioned and validate them through repeatable simulations and human playtests.

## Scope guard

Do not import copyrighted Fate/Grand Order art/audio into the public build without permission. Start with original placeholders and data fields that can be populated from permitted sources.