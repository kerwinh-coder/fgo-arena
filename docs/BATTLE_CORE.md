# FGO Arena — Battle Core Contract

Version: 0.1.0

## 1. Separation of concerns

The battle core must not import Phaser, DOM APIs, rendering assets, audio, or network transport.

Suggested layers:
- `shared/rules`: classes, constants, damage rules, card definitions.
- `battle/state`: serializable match state.
- `battle/commands`: deploy, skill, NP, surrender (later).
- `battle/systems`: economy, hand/deck, movement, targeting, combat, towers, death/respawn, victory.
- `ai`: observes state and emits commands.
- `client`: Phaser rendering, input, UI, animation, audio.
- `server` (later): command validation, authoritative ticking, snapshots.

## 2. Fixed-step simulation

- Simulation tick: 20 ticks/second (50 ms).
- Rendering may run at any frame rate; it interpolates between simulation snapshots.
- All timers, movement, cooldowns, Mana, NP gauge, and match clock use simulation time.
- Do not use wall-clock time inside pure battle rules.
- Use the match seed for deterministic deck shuffling; current AI tie-breaking is deterministic and does not use random values.
- Given the same initial state and ordered command stream, the battle core should produce the same state sequence.

## 3. State model

Match state must be serializable and contain:
- match id / seed / simulation tick / elapsed time / phase.
- each player's Mana, deck order, hand, draw queue, and Servant availability.
- units: stable id, owner, card id, class, lane, position, HP, shield, cooldowns, target id, NP gauge, active effects.
- towers: stable id, owner, lane/core type, HP, target id, attack cooldown.
- pending respawns and timed effects.
- result / winner / reason.

Avoid storing derived presentation data (animation frame, particles, camera shake) in battle state.

## 4. Commands

Commands are intent, not direct state mutation:
- DeployCard(cardId, lane, position)
- ActivateSkill(servantId, target)
- ActivateNoblePhantasm(servantId, target)
- Surrender (online/later)

Each command includes the owning side and only the canonical world position used for the spawn. The core validates ownership, card availability, cost, deployment zone, target validity, cooldown, and match phase. Never accept a second client-supplied “validation position” that differs from the actual spawn position. In friend matches, the host revalidates the guest command against the host's current hand, Mana, card catalogue, side, and actual spawn coordinates. Invalid commands return a structured reason and have no side effects.

AI must submit the same command types as a player.

## 5. Tick order

Use a stable, documented order:
1. Advance match clock and Mana regeneration.
2. Resolve queued valid commands.
3. Update statuses, shields, and cooldowns.
4. Move units.
5. Acquire / refresh targets.
6. Resolve attacks whose wind-up has completed.
7. Apply damage and class modifiers.
8. Resolve deaths, Servant respawns, and card returns.
9. Update NP gauge from combat events.
10. Resolve tower destruction / Core unlock.
11. Evaluate win, timeout, overtime, and draw state.
12. Emit immutable battle events for presentation and logs.

If an implementation changes tick order, update this document and tests. Prevent same-tick event ordering from depending on JavaScript object iteration order.

## 6. Pathing and coordinates

- Use a normalized arena coordinate system independent of canvas pixels.
- Each lane has a path from own deployment zone to enemy tower.
- v0.1 uses lane-constrained movement; units cannot freely cross lanes.
- Attack range is measured in world units.
- Towers and units use circle/capsule collision for range checks, but no full rigid-body simulation.
- Keep a small separation radius for friendly units to avoid visual overlap; simulation can use simple deterministic lane slots.

## 7. Events

Emit typed events such as:
- CardDeployed, ManaChanged, UnitMoved (optional / sampled), TargetChanged.
- AttackStarted, DamageApplied, ShieldApplied, UnitDied.
- SkillActivated, NoblePhantasmActivated.
- TowerDamaged, TowerDestroyed, CoreUnlocked.
- ServantRespawnStarted, ServantRespawned.
- MatchPhaseChanged, MatchEnded.

The client uses events for effects and UI. Event listeners must not mutate battle state.

## 8. Testing contract

Minimum automated tests:
- Every class matchup and Berserker edge case.
- Mana cap, regen, insufficient Mana, overtime regen.
- Card hand cycle and Servant lock / respawn return.
- Legal / illegal deployment.
- Attack interval and range boundaries.
- Shield absorbs before HP.
- NP gain caps and reset on Servant death.
- Core cannot be damaged before unlock.
- Core destruction ends match immediately.
- Timeout tie-break and overtime.
- Determinism for same seed and command sequence.
- AI never bypasses command validation.

## 9. Current extraction status

The following framework-independent TypeScript modules exist under `src/game/` and do not import Phaser or the DOM:

- `rules.ts`: class matchup multipliers.
- `cards.ts`: seven troop definitions, seven generic Servant templates, and runtime Atlas Servant card registration.
- `state.ts`: serializable match, player, unit, and tower state.
- `commands.ts`: shared serializable `BattleCommand` envelope for deployments and NP activations; validation and state application have no side effects on rejection.
- `simulation.ts`: fixed-step battle loop, AI orchestration, attacks, resources, respawns, and match outcomes.
- `snapshot.ts`: versioned match snapshots, embedded card catalogue (including loaded Atlas Servants), and structural validation.
- `targeting.ts`: deterministic same-lane enemy / tower target selection.
- `movement.ts`: unit movement math.
- `towers.ts`: tower attack range, damage, and nearest-target selection.
- `skills.ts`: automatic Servant shield, heal, and burst skill effects.
- `noble-phantasm.ts`: shared class-scaled NP damage and Core protection.
- `respawn.ts`: unit death cleanup, Servant cooldowns, and card return.
- `deck.ts`: deck validation, seeded queue creation, hand refill, troop cycling, and Servant return.
- `economy.ts`: Mana regeneration.
- `combat.ts`: shield absorption and Core unlock rule.
- `match.ts`: immediate Core winner and overtime tiebreak rules.
- `ai.ts`: AI decision cadence, threat-lane choice, card scoring, and NP policy.

`BattleSimulation` now owns the mutable match state and fixed-step orchestration. The Phaser `Arena` scene handles player input, rendering, UI, and NP presentation events. The simulation can disable its AI opponent while still accepting commands for either side, which is the execution mode needed for a future PvP host.

An experimental friend-match transport now uses PeerJS / WebRTC. The host browser runs the authoritative simulation with AI disabled; the guest sends validated commands and receives versioned snapshots. PeerJS Cloud brokers signaling while gameplay data travels over the peer data channel. This is not production multiplayer: there is no dedicated server, command sequence / deduplication, reconnection, rate limiting, server-side Atlas identity verification, or anti-cheat. Direct WebRTC connectivity may fail under some NAT / firewall conditions.
## 10. Future online authority

The server owns the canonical battle state and validates commands. Clients send commands and render snapshots/events. Do not trust client-reported damage, HP, Mana, target selection, or match result. Local AI mode runs the same core in the browser.
