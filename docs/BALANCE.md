# FGO Arena — Initial Balance Sheet

Version: 0.1.0  
All numbers below are **prototype hypotheses**, not playtested final values. Change values here first, then keep implementation data in sync.

## 1. Economy

| Parameter | Value |
|---|---:|
| Starting Mana | 5 |
| Maximum Mana | 10 |
| Normal regeneration | 0.5 / second |
| Overtime regeneration | 1.0 / second |
| Normal match duration | 180 s |
| Overtime begins | 180 s |
| Sudden-death check | 240 s |

At 0.5 Mana/s, a player gains 1 Mana every 2 seconds. A 3-cost card takes 6 seconds to regenerate from empty; a 5-cost card takes 10 seconds. This creates room for small deployments while preserving a meaningful choice before expensive Servants.

## 2. Damage modifiers

Apply class modifier after base damage and before shield absorption:
- Advantage: x1.25
- Disadvantage: x0.80
- Neutral: x1.00
- Berserker dealt damage to another basic class: x1.20
- Berserker receives damage from another basic class: x1.20

For a normal triangle matchup, the advantaged class deals x1.25 and receives x0.80 from its disadvantaged opponent. Do not apply both a generic advantage and a separate class-specific bonus; each attacker/defender pair resolves to one final class multiplier.

Berserker's dealt and received modifiers are independent. Against Berserker, other classes use x1.20 received damage. Against a Berserker attacker, the Berserker deals x1.20. Against another Berserker, use neutral x1.00 in v0.1.

## 3. Basic troop baseline

The current Phaser prototype uses canvas pixels for range and pixels per second for movement. These are implementation values, not final world-space units; normalize them when the battle core moves to its own coordinate system.

| Class | Cost | HP | Damage | Attack interval | Range (px) | Move speed (px/s) | Role |
|---|---:|---:|---:|---:|---:|---:|---|
| Saber | 3 | 900 | 110 | 1.00 s | 34 | 48 | balanced melee |
| Archer | 3 | 550 | 100 | 1.20 s | 145 | 40 | ranged damage |
| Lancer | 3 | 700 | 125 | 1.10 s | 38 | 52 | anti-ranged bruiser |
| Rider | 4 | 750 | 140 | 1.00 s | 38 | 68 | fast pressure |
| Caster | 4 | 500 | 90 | 1.40 s | 132 | 37 | ranged support |
| Assassin | 3 | 450 | 150 | 1.00 s | 34 | 58 | fragile burst |
| Berserker | 5 | 1100 | 200 | 1.20 s | 38 | 45 | high-risk bruiser |

Damage per second before modifiers:
- Saber: 110
- Archer: 83.3
- Lancer: 113.6
- Rider: 140
- Caster: 64.3
- Assassin: 150
- Berserker: 166.7

These are not directly comparable without considering range, movement, target access, and class multipliers. In particular, Archer/Caster should gain value from safe range; Assassin's high single-target DPS is offset by low HP and short range.

## 4. Servant prototype templates

The deck builder offers seven generic class templates. Atlas Academy Servants selected by the player inherit the matching class template's combat values; source rarity and ATK/HP are not used to scale PvP stats.

| Template | Class | Cost | HP | Damage | Interval | Range | Speed | Skill |
|---|---|---:|---:|---:|---:|---:|---:|---|
| Vanguard | Saber | 5 | 2200 | 180 | 1.00 s | 42 | 45 | 500 shield / 4 s |
| Marksman | Archer | 5 | 1500 | 230 | 1.40 s | 165 | 36 | +35 damage on next hit |
| Dragoon | Lancer | 5 | 1950 | 205 | 1.10 s | 42 | 55 | +35 damage on next hit |
| Courier | Rider | 5 | 1800 | 190 | 1.00 s | 42 | 72 | 500 shield / 4 s |
| Support | Caster | 5 | 1600 | 90 | 1.50 s | 135 | 36 | heal 350 to most injured ally |
| Shade | Assassin | 5 | 1350 | 260 | 1.05 s | 38 | 62 | +35 damage on next hit |
| Mad Knight | Berserker | 6 | 2600 | 245 | 1.20 s | 42 | 48 | 500 shield / 4 s |

All Servant skills have an 18 s cooldown. Skills trigger automatically in the current prototype. A shield replaces the current shield value and lasts 4 s; burst adds +35 to the next successful attack and is then consumed; Support heals one injured ally by 350. Atlas Servants inherit the matching class template's values and skill pattern.

Servant respawn delay: 30 s after death. One active copy per Servant. The card returns to the back of the draw queue only after the timer expires.

## 5. Towers

| Structure | HP | Damage | Interval | Range (px) |
|---|---:|---:|---:|---:|
| Lane Tower | 3000 | 120 | 1.0 s | 155 |
| Core Tower | 4500 | 150 | 1.0 s | 175 |

Core Tower is invulnerable / not targetable while both Lane Towers remain standing. It becomes targetable when either Lane Tower is destroyed. Tower range and damage must be evaluated against a basic troop's HP and expected support; towers must support defense without independently erasing a full push.

## 6. Noble Phantasm gauge

- Maximum gauge: 100.
- Each successful Servant attack adds +4 gauge.
- A living Servant gains +2 gauge for each 10% of maximum HP lost.
- Damage-derived gauge is capped at +6 within any rolling one-second window per Servant. HP damage from simultaneous attacks shares the same cap.
- Shield absorption does not count as HP lost. A Servant does not gain damage gauge from a lethal hit.
- A Servant receives +5 gauge for defeating a basic troop and +12 for defeating another Servant. Only Servant-caused kills grant this reward.
- Gauge does not increase while the Servant is dead or waiting to respawn.
- Gauge resets to 0 when a Servant is redeployed after respawn.
- NP activation consumes 100 gauge.

These values are initial tuning hypotheses. Revisit them using match telemetry: the goal is for positioning and surviving pressure to matter, without making a Servant charge an NP too quickly from being focused.

## 7. Class-template Noble Phantasms

Each generic Servant class template has a distinct prototype NP. Atlas Servants inherit the matching class template's NP; these are gameplay archetypes, not canonical Fate character effects.

| Template | NP archetype | Prototype effect |
|---|---|---|
| Vanguard (Saber) | Shield | Allies within 145 px gain at least 650 shield for 5 s. |
| Marksman (Archer) | Single target | Nearest enemy within 165 px takes 760 base damage; if no enemy is in range, a valid tower takes 360. |
| Dragoon (Lancer) | Line | Same-lane enemies within a 58 px corridor and 220 px forward take 520 base damage; a valid lane tower takes 280. |
| Courier (Rider) | Charge | Same-lane enemies within an 82 px corridor and 260 px forward take 560 base damage; a valid lane tower takes 320. |
| Support (Caster) | Heal | Allies within 145 px recover up to 450 HP. |
| Shade (Assassin) | Execute | Lowest-HP enemy within 165 px takes 760 base damage, or 980 if already at 35% HP or lower; if no enemy is in range, a valid tower takes 320. |
| Mad Knight (Berserker) | Area | Enemy units within 115 px take 350 base damage; enemy towers within 115 px take 180. |

Damage NPs apply the attacker's class multiplier and shield absorption. The Core Tower remains protected until at least one Lane Tower has been destroyed. Healing and shield NPs affect living allies in range. All NPs consume 100 gauge, including activations that find no valid target.

A side-specific cut-in displays the Servant's NP name and an expanding impact ring. The player enters from the right; the opponent enters from the left. The simulation does not pause.

## 8. Damage and combat rules

- Base damage = attack damage × class multiplier × active damage modifiers.
- Round final damage to nearest integer, minimum 1.
- Shields absorb damage before HP.
- No armor/resistance stat in v0.1.
- No critical hits, random damage, or hit chance in v0.1.
- Attack cooldown uses simulation time, not render frame time.
- A unit can only execute one attack at a time.
- Damage-over-time and complex status effects are deferred.

## 9. Balance acceptance targets

After automated matchup batches and human playtests, aim for:
- No basic class with a sustained mirror-adjusted win rate outside 40–60% across representative decks.
- No single deck with a dominant win rate across all AI personalities.
- Typical match duration: 150–240 seconds.
- No single card accounting for an overwhelming share of tower damage or kills.
- Every class has at least one clear tactical use and at least one meaningful counter.
- Servants feel distinctive without making basic troops irrelevant.

Do not force 50% class win rates in every matchup: classes have intentional counters. Evaluate full decks and role coverage, not only isolated 1v1 duels.

## 10. Tuning order

1. Fix pathing, target selection, attack timing, and deployment validation.
2. Tune tower survivability and match duration.
3. Tune Mana costs/regeneration and card cycle.
4. Tune unit HP, DPS, movement, and range.
5. Tune class multipliers.
6. Tune Servant skills, NP effects, and gauge gain.
7. Tune AI difficulty only after combat values are stable.
