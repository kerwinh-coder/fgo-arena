# FGO Arena — Game Design Baseline

Version: 0.1.0  
Status: prototype specification; subject to playtest revision.

## 1. Design pillars

1. **Readable real-time tactics:** two lanes, automatic unit combat, meaningful deployment decisions.
2. **FGO identity:** seven basic classes, distinct Servants, recognizable Skill and Noble Phantasm roles.
3. **Short complete matches:** target 3–4 minutes, with a clear result and immediate rematch.
4. **Single-player first, online-compatible:** local AI and future human opponents issue the same validated battle commands.

## 2. Match format

- Two opposing players, each with a mirrored half of the arena.
- Two lanes: left and right.
- Each side has one Lane Tower per lane and one Core Tower behind them.
- Units move toward the enemy side along their assigned lane. A unit may only change lane through a specific future ability; no free lane switching in v0.1.
- Units are deployed inside the owner's deployment zone. The zone extends to the river/center boundary; no deployment directly beside enemy towers.
- Towers attack enemy units in range. Core Tower becomes an active target only after at least one Lane Tower on that side is destroyed.

### Win conditions

- Destroy the enemy Core Tower: immediate victory.
- At 180 seconds, enter overtime and double Mana regeneration.
- At 240 seconds, if no Core Tower has fallen, compare destroyed Lane Towers.
- If tied, compare remaining Core Tower HP percentage.
- If still tied, continue sudden-death overtime until a tower is destroyed. (A later production rule may add a hard draw cap.)

## 3. Deck and hand

Each player brings exactly 8 cards:
- 3 unique Servant cards.
- 5 basic troop cards selected from the seven classes: Saber, Archer, Lancer, Rider, Caster, Assassin, Berserker.

The battle begins with 4 cards in hand. Playing a basic troop sends it to the bottom of the draw queue; the next card is drawn immediately. The queue cycles continuously.

Servants are unique battlefield pieces:
- A Servant card can only have one active copy at a time.
- When deployed, its card enters a locked/cooldown state rather than the normal troop cycle.
- If the Servant dies, its respawn timer starts. When the timer expires, the card returns to the back of the draw queue.
- If a Servant is still alive, its card remains unavailable.
- This prevents duplicate copies of one Servant and makes losing a Servant a meaningful tempo cost.

Initial hand order is shuffled using the match seed. A deterministic seed makes tests reproducible.

## 4. Mana and deployment

- Maximum Mana: 10.
- Starting Mana: 5.
- Normal regeneration: 0.5 Mana/second.
- Overtime regeneration: 1.0 Mana/second.
- Mana is continuous and may be fractional; costs are integers.
- A card can be played only if the player has sufficient Mana, the card is available, and the placement is legal.
- Invalid commands do not consume Mana or advance the card queue.

## 5. Unit behavior

Units are autonomous after deployment:
- Move along their lane toward the enemy side.
- Acquire valid targets within their acquisition radius.
- Prefer nearby enemy units over towers, unless a unit has an explicit target preference.
- Stop to attack when within attack range.
- Resume movement when the target dies or leaves range.
- Use a short attack wind-up and recovery, represented in simulation time.
- On reaching a tower, attack it.
- Units do not body-block friendly units in v0.1; collision is simplified to prevent deadlocks.

Target priority defaults:
1. Enemy units within acquisition radius.
2. Enemy Servants within the same radius (weighted higher for Assassin).
3. Enemy Lane Tower / unlocked Core Tower.
4. Other valid structures.

The priority list is a scoring system, not an unconditional hard ordering: distance and unit-specific target preferences can adjust the score.

## 6. Class matchup

Use the FGO-inspired triangle:
- Saber deals advantage damage to Lancer.
- Lancer deals advantage damage to Archer.
- Archer deals advantage damage to Saber.
- Rider deals advantage damage to Caster.
- Caster deals advantage damage to Assassin.
- Assassin deals advantage damage to Rider.
- Berserker deals and receives increased damage against the other six classes.

Advantage and disadvantage are applied to damage, not HP or attack speed. Exact multipliers live in BALANCE.md.

## 7. Servants

Each Servant definition has:
- Class, HP, attack, attack interval, range, movement speed, deployment cost.
- One active Skill with a cooldown.
- One Noble Phantasm with a gauge cost of 100.
- A tactical role and target preference.
- A respawn delay after death.

The playable prototype offers seven generic Servant class templates. The deck builder can also load NA/JP Atlas Academy Basic metadata and select real Servant names; each selected Servant inherits its class template's prototype combat values and skill. The deck requires three unique Servants. Portraits, audio, source stat conversion, character-specific skills, and character-specific NP definitions are not yet implemented.

### Skills

Skills are deterministic effects with explicit duration, cooldown, target rules, and stacking rules. Current prototype patterns:
- Shield: 500 shield for 4 seconds.
- Burst: +35 damage on the next successful hit.
- Heal: restore 350 HP to the most injured ally.
Skills have an 18-second cooldown. The human player activates their own Servant skills manually; local AI activates its skills automatically. In friend matches both players issue skill commands through the host-authoritative command resolver.

### Noble Phantasms

The seven generic Servant class templates now use distinct prototype NP archetypes:
- Saber: defensive shield.
- Archer: single-target strike.
- Lancer: forward line attack.
- Rider: lane charge.
- Caster: area healing.
- Assassin: low-HP execute.
- Berserker: area damage.

Atlas Academy Servants inherit the matching class template's NP until character-specific effects are authored. A left/right cinematic cut-in displays the NP name; it is presentation only, so simulation and match time continue.

## 8. Modes

### Training
- Local only.
- Free placement/testing tools.
- Optional invulnerable towers and resource controls.
- Shows unit stats, target, damage modifiers, and event log.
- Not counted as a competitive result.

### AI Match
- Full rules and win conditions.
- Player deck versus selected AI deck/personality/difficulty.
- No network connection required.
- Difficulty changes decision quality, not hidden combat stats or resources.

### Friend match (experimental)
- Browser-to-browser data channel using PeerJS / WebRTC; PeerJS Cloud is used for signaling.
- The host browser runs the authoritative simulation with AI disabled. The guest sends validated deployment / skill / NP commands with monotonic sequence numbers and receives versioned match snapshots.
- Both sides use the same deck validation, command resolver, battle rules, and result rules.
- This is suitable only for casual friend testing: the host is still a player's browser, there is no anti-cheat or dedicated server, and some NAT / firewall combinations may prevent a direct WebRTC connection.

### Production online (later)
- Move the authoritative simulation to a dedicated server.
- Add room lifecycle, command sequence numbers / deduplication, reconnect, rate limiting, server-side roster validation, and anti-cheat.

## 9. Match loop

1. Build/select deck.
2. Initialize seeded match state and shuffled draw queues.
3. Show 4-card hand; start match clock and Mana regeneration.
4. Accept player and AI commands.
5. Validate commands and apply deployments / skills / NP.
6. Advance fixed-step simulation: movement, target selection, attacks, damage, death, respawn, towers, gauge.
7. Check Core Tower, timer, overtime, and result.
8. Show result summary and replay/rematch controls.
9. Reset all transient state for a fresh match.

## 10. Explicit non-goals for v0.1

- Full FGO roster and production art.
- Gacha, progression, account systems, ranked matchmaking.
- Complex terrain, destructible objects, status-effect catalogue.
- Network multiplayer before local match loop is stable.
- Machine-learning AI.
