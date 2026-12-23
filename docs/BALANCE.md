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

World units are abstract pixels/meters; use one consistent world-unit scale. The following ranges are relative and should be tuned together.

| Class | Cost | HP | Damage | Attack interval | Range | Move speed | Role |
|---|---:|---:|---:|---:|---:|---:|---|
| Saber | 3 | 900 | 110 | 1.00 s | 1.0 | 1.00 | balanced melee |
| Archer | 3 | 550 | 100 | 1.20 s | 5.0 | 0.85 | ranged damage |
| Lancer | 3 | 700 | 125 | 1.10 s | 1.2 | 1.05 | anti-ranged bruiser |
| Rider | 4 | 750 | 140 | 1.00 s | 1.1 | 1.35 | fast pressure |
| Caster | 4 | 500 | 90 | 1.40 s | 4.5 | 0.80 | ranged support |
| Assassin | 3 | 450 | 150 | 1.00 s | 1.0 | 1.15 | fragile burst |
| Berserker | 5 | 1100 | 200 | 1.20 s | 1.0 | 0.95 | high-risk bruiser |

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

The prototype provides seven generic templates, one per class, until real Servant mappings are designed. These are deliberately not named after specific Fate characters. All added templates are preliminary balance hypotheses and require playtesting.

| Template | Class | Cost | HP | Damage | Interval | Range | Speed | Skill |
|---|---|---:|---:|---:|---:|---:|---:|---|
| Vanguard | Saber | 5 | 2200 | 180 | 1.0 s | 1.2 | 0.95 | 500 shield for 4 s |
| Marksman | Archer | 5 | 1500 | 230 | 1.4 s | 6.0 | 0.80 | 2.0 s attack-speed boost |
| Support | Caster | 5 | 1600 | 90 | 1.5 s | 4.5 | 0.80 | heal nearest ally 350 |
| Dragoon | Lancer | 5 | 1950 | 205 | 1.1 s | 1.4 | 1.10 | next hit +35 damage |
| Courier | Rider | 5 | 1800 | 190 | 1.0 s | 1.4 | 1.44 | 500 shield for 4 s |
| Shade | Assassin | 5 | 1350 | 260 | 1.05 s | 1.3 | 1.24 | next hit +35 damage |
| Mad Knight | Berserker | 6 | 2600 | 245 | 1.2 s | 1.4 | 0.96 | 500 shield for 4 s |

Prototype skill cooldown: 18 s. Skills should have explicit target and range constraints. The first build may expose a manual Skill button; automatic skill AI comes after the player flow works.

Servant respawn delay: 30 s after death. One active copy per Servant. The card returns to the draw queue only after the timer expires.

## 5. Towers

| Structure | HP | Damage | Interval | Range |
|---|---:|---:|---:|---:|
| Lane Tower | 3000 | 120 | 1.0 s | 6.0 |
| Core Tower | 4500 | 150 | 1.0 s | 6.5 |

Core Tower is invulnerable / not targetable while both Lane Towers remain standing. It becomes targetable when either Lane Tower is destroyed. Tower range and damage must be evaluated against a basic troop's HP and expected support; towers must support defense without independently erasing a full push.

## 6. Noble Phantasm gauge

- Maximum gauge: 100.
- Normal attack hit: +4 gauge.
- Each 10% of maximum HP lost: +2 gauge, capped at +6 per second.
- Defeating a basic troop: +5 gauge.
- Defeating a Servant: +12 gauge.
- Gauge does not increase while the Servant is dead or waiting to respawn.
- Gauge persists through the Servant's lifetime and resets to 0 on respawn.
- NP activation consumes 100 gauge.

The initial gauge gain is intentionally slower than the earlier rough concept of 5 per hit and large damage-based gains. Target 1–2 NP activations per Servant in a typical match, subject to actual fight duration.

## 7. Prototype NP effects

Use generic, class-neutral test effects to validate the system:
- Single target: 700 base damage to one enemy in range.
- Area: 350 base damage in radius 2.5.
- Defensive: grant 700 shield to allies in radius 3 for 4 s.
- Support: heal 500 HP to allies in radius 3.

These values must be normalized by target count and compared against the 100-gauge opportunity cost. Do not add all four to every Servant; each Servant has one NP definition.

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
