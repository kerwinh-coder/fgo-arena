# FGO Arena

A browser-based real-time lane strategy game inspired by Fate/Grand Order's Servant classes and Noble Phantasms.

## First playable target

Build one complete match loop before expanding the roster:

1. Build a deck of 3 Servants (generic templates or loaded Atlas Academy Servants) and 5 basic troops selected from the 7 classes.
2. Enter a two-lane arena with 3 towers per side.
3. Generate Mana over time and deploy cards from a rotating 4-card hand.
4. Units navigate, acquire targets, attack, take class modifiers, and die.
5. Servants charge and release Noble Phantasms; defeated Servants return after a respawn delay.
6. Win by destroying the enemy Core Tower, or by tower count / Core HP at time limit.
7. Play against a local AI or create / join an experimental friend room; restart and play again.

A framework-independent `BattleSimulation` runs the fixed-step battle loop; Phaser is the input and presentation layer. Match seeds make opening hands and seeded AI deck selection reproducible. PeerJS / WebRTC friend rooms use one host browser as the authoritative simulation, while guests send validated, sequenced commands and receive versioned snapshots.

## Experimental friend match

1. Open the deployed game in two browsers or devices.
2. Each player chooses a deck first. Load the Atlas Academy roster before selecting Atlas Servants.
3. One player opens **Friend match** and clicks **Host room**.
4. The host can share either the room code or **Copy invite link**. Opening an invite link fills the guest's room-code field; it never connects automatically.
5. The guest checks their deck, then clicks **Join**.
6. The host plays from the bottom half; the guest plays from the top half. The host browser runs the canonical simulation and sends snapshots to the guest.
7. Either player can leave; the host can restart the match.

This uses PeerJS Cloud for signaling and a direct WebRTC data channel for match messages. It is an experimental casual-play feature, not a secure competitive service. Both peers limit inbound traffic to 60 messages per second; the host additionally limits guest battle commands to 12 per second. Both sides reject malformed peer data, the host rejects duplicate / stale / skipped command sequence numbers, and snapshots are validated before restoring them with local card templates. A restrictive NAT / firewall can prevent peers from connecting; there is no dedicated server, reconnect flow, or competitive anti-cheat.

## Offline simulation speed

Use **Simulation speed** to play offline / training matches at 1×, 2×, or 4×. The game still advances in fixed 50 ms simulation steps; the control only changes how many steps are accumulated per real second. Friend rooms force 1× and disable the selector so both browsers remain synchronized. AI Balance Lab simulations are independent and unaffected.

## Reproducible matches

The **Match seed** field displays the current 32-bit seed. Enter a seed and restart to reproduce the same opening draw order and seeded AI deck; use **New random seed** to generate another test case. This is intended for repeatable balance checks and bug reports.

After a match, use **Copy match report** to export the seed, mode / AI settings, both decks, FGOA1 share codes for both decks, tower HP, active units, and recent battle events. The deck codes can be imported by the other player (after loading the same Atlas roster when needed). If browser clipboard access is unavailable, the report appears in a selectable text area. The report contains no account identifiers or player names.

The **Share / import deck** tools create a versioned `FGOA1:` code from the current 5+3 draft. Import checks the deck shape, uniqueness, known troop IDs, and the currently loaded Servant catalogue; it changes only the draft until you apply it. Load the correct NA / JP Atlas roster before importing a deck that contains those Servants. **Browser-local presets** provide three save slots for the same 5+3 deck code. Presets remain in this browser's local storage, are not uploaded, and restore into the draft only; load the matching Atlas roster before loading a preset that uses Atlas Servants.

## AI Balance Lab

Open **AI Balance Lab** in the battle controls and run 1–20 seeded AI-vs-AI matches. Side A uses Normal / Aggressive; Side B uses the selected AI difficulty and personality. The benchmark uses the current deck-builder draft and AI deck mode in a separate simulation. Each seed runs a paired set: A starts lower, then A starts upper with the exact same deck pair and seed. Reports include per-match deck compositions, outcomes, per-side skill usage, tower / Core health, and aggregate metrics; they can be copied as Markdown without changing the live match. Re-run the same base seed to reproduce the same batch. This is a local heuristic comparison tool, not a statistically complete balance certification.

## Documents

- [Game design](docs/GAME_DESIGN.md)
- [Initial balance sheet](docs/BALANCE.md)
- [AI design](docs/AI_DESIGN.md)
- [Battle core and simulation contract](docs/BATTLE_CORE.md)
- [Servant data mapping](docs/SERVANT_DATA.md)
- [Playtest checklist](docs/PLAYTEST_CHECKLIST.md)
- [Deployment](docs/DEPLOYMENT.md)

## Run locally

Requirements: Node.js 22 or compatible recent LTS.

```bash
npm install
npm run dev
```

Run the automated rules tests with `npm test`.

Open the local Vite URL printed in the terminal. Production build:

```bash
npm run build
npm run preview
```

## Current prototype status

- Phaser 3 + TypeScript browser prototype is in place, with a visual pass for lane depth, bridges, tower states, unit class glyphs, HP / NP bars, and class-colored hand cards.
- Two-lane arena, towers, Mana, card cycling, troop movement, targeting, class modifiers, Servant skills, seven class-template NP archetypes, NP charge/release, Servant respawn, local AI, match timer, overtime, result and restart are implemented as the first playable loop.
- GitHub Actions runs `npm run build` and `npm test` on pushes and pull requests.
- Automated coverage includes class matchup, card catalogue integrity, deck validation/cycling, Atlas card registration, AI skill/NP heuristics, deterministic AI-vs-AI simulation and batch reporting, initial match state, deployment validation, targeting/movement, tower behavior, Servant skills/respawns, NP effects, damage/shields, Core unlock, overtime tiebreaks, Mana regeneration, seeded replay determinism, match-report determinism, and long-run simulation stability.

This is an early playable prototype, not a balanced release. The AI has selectable default / mirror / random legal deck modes but does not adapt its deck during a match. The AI Balance Lab provides reproducible short batches, but statistical balance validation still requires larger samples and human playtesting.

## Known gaps

- Deck builder lets the player choose exactly 5 of 7 troop classes and 3 generic or loaded Atlas Servants. Atlas Servants inherit class-template combat stats. The AI can use its default deck, mirror the player's deck, or generate a seeded random legal deck.
- AI difficulty changes decision cadence and tactical scoring only; it does not modify combat stats or Mana.
- AI has Easy / Normal / Hard difficulty, Balanced / Aggressive / Defensive personalities, and Default / Mirror / Random legal deck modes. Prediction, cross-Servant skill coordination, and adaptive deck drafting remain future work.
- Player-controlled Servant skills use the shared validated command path (shield, one-hit burst, heal); local AI chooses timing from nearby threat pressure, ally injury, and imminent attacks. Selectable skill targets and character-specific skill kits remain future work.
- Noble Phantasms have seven class-template effects plus opposing-side text cut-ins and effect-colored impact rings. Selected Atlas Servants display their canonical NP name / description, while gameplay still uses the class-template effect; character-specific mechanics, art, audio, and bespoke animations remain future work.
- Atlas Academy Basic roster is connected on demand for NA/JP; selected Servants fetch canonical NP display metadata from the Nice API. Portraits/audio, source skill descriptions, character-specific kits, and source-stat conversion remain unimplemented.
- GitHub Pages is active at https://kerwinh-coder.github.io/fgo-arena/.
- Experimental friend matches use PeerJS Cloud signaling and a direct WebRTC data channel. The host browser is authoritative, applies 60-message/s and 12-command/s inbound limits, rejects duplicate / stale v3 command sequences, and restores snapshots using validated local card definitions. There is no dedicated server, reconnect flow, or competitive anti-cheat. NAT / firewall conditions may prevent some peers from connecting.

## Technology direction

- Client/rendering: Phaser 3 + TypeScript
- Battle rules: framework-independent `BattleSimulation` and pure TypeScript modules under `src/game/`; each match records a seed and uses deterministic deck shuffling; shared serializable commands and versioned snapshots now define the network boundary; Phaser handles input, presentation, and rendering
- Local mode: browser-hosted AI, no server required
- Friend matches (experimental): PeerJS / WebRTC, host-authoritative browser simulation, versioned snapshots and validated commands
- Production online (later): dedicated authoritative server, room service, reconnect, anti-cheat and server-side roster verification
- Servant reference data: Atlas Academy DB, mapped into game-specific definitions

## Scope guard

Do not import copyrighted Fate/Grand Order art/audio into the public build without permission. Start with original placeholders and data fields that can be populated from permitted sources.