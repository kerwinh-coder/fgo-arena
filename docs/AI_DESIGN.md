# FGO Arena — Local AI Design

Version: 0.1.0

## 1. Requirements

The AI must:
- Play a full match using the same legal commands as a human.
- Operate locally in the browser without a network connection.
- Use the same deck, Mana rules, card hand, unit rules, and victory conditions.
- Have no hidden HP, damage, Mana, cooldown, or information advantages.
- Be deterministic when supplied the same match seed and decision inputs, except for explicitly seeded tie-breaking.

## 2. Decision cycle

Evaluate the battlefield every 0.5 seconds, and immediately after major events (tower destroyed, Servant deployed/died, NP ready, large push detected). Avoid deciding every render frame.

Pipeline:
1. Observe public battle state.
2. Identify threats and opportunities per lane.
3. Estimate the value of available cards.
4. Select an action or wait.
5. Submit the action through the same command validator used by the player.

## 3. State features

- Current / maximum Mana.
- Available hand cards and next draw order (AI knows its own deck only).
- Friendly and enemy units by lane, HP, class, distance, and role.
- Tower HP and active targetability.
- Servant availability, skill cooldown, NP gauge.
- Current lane pressure and estimated time-to-tower.
- Recent actions, to avoid repeated wasteful deployments.

Do not give the AI hidden information about the player's future draw order or unobserved commands.

## 4. Tactical scoring

For each legal candidate action, calculate a weighted score:

Score =
- threat response value
- lane pressure / tower damage opportunity
- class matchup value
- expected survival time
- support synergy
- Mana efficiency
- objective urgency
- minus overcommitment and redundancy penalties.

Use simple, inspectable heuristics first. Log score components so poor decisions can be diagnosed.

## 5. Tactical personalities

Personality changes weights, not combat stats. Implemented:
- Aggressive: values fast pressure roles and chooses the less-defended lane when responding to a push.
- Defensive: values frontline, healer, and anti-ranged responses; chooses the lane with greater threat pressure.
- Balanced: uses the baseline class-counter and threat-pressure scoring.

Control and Assassin personalities remain future work.

## 6. Difficulty

Implemented prototype settings:
- Easy: 1.5 s decision cadence; multi-target damage NP requires two targets in its true hit geometry, single-target / execute NP requires one valid target, healing NP requires two injured allies, and shield NP requires pressure plus two eligible allies.
- Normal: 0.75 s cadence, class-aware card scoring, ranged-role bonus, and archetype-aware NP use (one injured ally for healing, pressure plus two eligible allies for shield, or one target / valid tower inside the specific NP geometry for damage).
- Hard: 0.4 s decision cadence, stronger threat scoring / lane choice, overcommitment penalty, and the same archetype-aware NP thresholds as Normal.

These are heuristic tiers, not a finished expert AI. All levels use identical unit stats and Mana regeneration. Higher difficulty must not read hidden player commands or future draws.

## 7. Opening behavior

The AI should not always make the same first move:
- If starting Mana is low, wait for a useful card / resource threshold.
- Prefer low-risk deployment when no threat exists.
- Avoid spending all Mana on a slow, expensive unit without a plan.
- The current prototype alternates lanes on a fixed timer when no threat exists; seeded variation among near-equal opening actions is not implemented.

## 8. Defense and counterplay

- Detect a developing push by counting enemy effective HP and threat value in a lane.
- Select a counter with class advantage when available, but do not deploy a counter into an already lost fight without objective value.
- Preserve enough Mana for a response when the enemy has a dangerous Servant or NP ready.
- Avoid stacking fragile ranged units inside the same area-NP radius.
- Defend the threatened tower before attacking the opposite lane unless a trade is clearly favorable.

## 9. NP and Skill policy

Current implementation evaluates every ready AI Servant against the actual resolver geometry:
- Single-target / execute: nearest enemy within 165 px, otherwise a valid tower within 165 px. Easy can use one valid target.
- Line: same-lane enemies in a 58 px-wide corridor up to 220 px forward; lane towers up to 240 px forward.
- Charge: same-lane enemies in an 82 px-wide corridor up to 260 px forward; lane towers up to 280 px forward.
- Area: enemies and valid towers within 115 px. Easy requires at least two enemy units for multi-target damage NPs.
- Healing: allies within 145 px with missing HP. Easy requires two injured allies; Normal / Hard require one.
- Shield: only allies whose shield or shield duration can improve are counted; requires enemy pressure and at least two eligible allies, including the Servant.
- Protected Core towers are excluded until a Lane Tower has fallen. All effects use the same resolver and values as player activation. Both the resolver and AI use the shared pure hit-geometry functions in `src/game/np-geometry.ts`, so their target boundaries cannot drift independently.

Player-controlled skill use is manual through validated commands. Local AI chooses when to activate the same effects: Shield waits for same-lane enemy pressure plus a low or expiring shield; Mend waits until a living ally is missing at least 250 HP; Focus waits until a target is in attack range, the next attack is imminent, and no damage bonus is already pending. This remains a lightweight intent heuristic; cross-Servant cooldown coordination and deeper target-value scoring are future work.

## 10. Current implementation boundary

The decision scoring, cadence, threat-lane selection, three implemented personalities, and NP policy are isolated in `src/game/ai.ts`. The framework-independent `BattleSimulation` owns AI decisions and battlefield observation. Player and AI actions use the same serializable `BattleCommand` resolver in `src/game/commands.ts`; invalid commands do not consume Mana or alter the queue. AI NP activations use the same pure NP resolver as player activations. The AI can use a default deck, mirror the player's deck, or generate a seeded random legal deck (including currently registered Atlas Servants). The simulation defaults to AI control of side 1, preserving player-vs-AI behavior; the AI Balance Lab can also run isolated AI-vs-AI matches by setting `aiControlledSides = [0, 1]` and independent `aiProfiles`. The browser tool runs 1–20 matches, allows Side A to use Normal / Aggressive and Side B to use the currently selected difficulty / personality, and pairs seat assignments on identical seeds and deck pairs: Side A starts lower in the first match, then starts upper in the paired match. Results remain attributed to logical profiles rather than physical sides. It exports a Markdown report with per-match results and aggregate metrics including per-side Servant skill activations. Skill event collection is opt-in and enabled only by the benchmark runner. It creates independent `BattleSimulation` instances and does not modify the active match. Decks follow the current player deck and selected AI deck mode. Adaptive deck drafting, skill coordination, and Control / Assassin personalities are not implemented.

## 11. Testing

Run the AI against:
- A passive opponent to validate basic deployment.
- AI vs AI with independent profiles and fixed seeds; compare the same matchup across repeat runs.
- A mirror AI to identify deterministic loops.
- Each tactical personality.
- Random legal decks.
- Scripted edge cases: no playable cards, full Mana, Servant dead / respawning, tower nearly destroyed, simultaneous tower destruction.

Track win rate, average match time, invalid command count, unused Mana, card usage, NP usage, and tower damage. The deterministic AI-vs-AI harness in `src/game/ai-benchmark.ts` powers both `tests/ai-benchmark.test.ts` and the browser AI Balance Lab. It checks repeatability and produces per-match metrics; it is a practical balance aid, not an optimizer, statistical certification, or substitute for human playtests. Run focused tests with `npm test -- tests/ai-benchmark.test.ts`. AI must never submit invalid actions repeatedly or freeze the match.
