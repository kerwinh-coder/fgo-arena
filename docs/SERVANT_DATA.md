# FGO Arena — Servant Data Mapping

Version: 0.1.0

## 1. Principle

Atlas Academy DB is a reference-data source, not the game's balance authority.

Keep three layers separate:
1. Source record: identifiers, names, class, profile metadata, skill / NP names and source descriptions.
2. Game design mapping: tactical role, targeting behavior, skill category, NP category, visual presentation key.
3. Game balance: HP, damage, cost, range, cooldowns, gauge rates, effect magnitudes.

Never use FGO's original attack values, NP multipliers, cooldowns, or damage formula directly as Arena combat values.

## 2. Internal Servant definition

Each playable Servant should have a stable internal id and fields similar to:
- id
- sourceId (optional Atlas Academy identifier)
- displayName
- class
- rarity (display metadata only; must not imply combat power)
- role: frontline / ranged / assassin / support / control / specialist
- stats: hp, attack, attackInterval, range, moveSpeed, deployCost
- skill: id, effectType, magnitude, duration, cooldown, targetRule, radius
- noblePhantasm: id, category, gaugeCost, magnitude, radius, targetRule
- respawnSeconds
- artKey / portraitKey (local asset key, not remote arbitrary URL)

## 3. Mapping rules

- Preserve canonical class identity where possible.
- Translate skills and NPs into a small set of readable gameplay primitives.
- A Servant's identity should affect playstyle, not just portrait and numerical strength.
- Avoid giving every Servant a unique bespoke mechanic in the first prototype.
- Rarity is not a direct stat multiplier.
- FGO source descriptions may inform design but do not automatically define Arena effect magnitude.

## 4. Current Atlas Academy adapter

The prototype now has an on-demand read-only adapter in `src/data/atlasAcademy.ts`:
- Endpoint: `https://api.atlasacademy.io/basic/{NA|JP}/svt/search`.
- Requests the seven basic classes through four small `className` batches to avoid oversized responses; JP requests English names with `lang=en`.
- Normalizes `id`, `collectionNo`, `name`, `className`, `rarity`, and `type` into a small internal record.
- The deck-builder panel can load and display the metadata roster and add selected entries to the playable deck; it does not download portraits, audio, or other copyrighted game assets.
- Loaded Atlas Servants can now be selected as the three Servant cards in the deck builder. Each selected record becomes a runtime card named after the source Servant and inherits combat values, skill pattern, and NP effect archetype from the generic template matching its class. Canonical NP name / description are display metadata only; they do not change the class-template effect. Rarity is display metadata only; source ATK/HP are not copied into PvP balance. Skill descriptions and character-specific gameplay effects remain future work.

Official endpoint reference: https://atlasacademy.readme.io/reference/find_svt_basic__region__svt_search_get

## 5. Initial prototype roster

Do not wait for the full DB import. The playable deck builder currently offers seven generic test templates, one per basic class:
- Vanguard (Saber): frontline / shield skill / defensive NP.
- Marksman (Archer): ranged damage / one-hit burst skill / single-target NP.
- Dragoon (Lancer): duelist / one-hit burst skill / line NP.
- Courier (Rider): raider / shield skill / charge NP.
- Support (Caster): healer / heal skill / area-heal NP.
- Shade (Assassin): assassin / one-hit burst skill / execute NP.
- Mad Knight (Berserker): bruiser / shield skill / area-damage NP.

Later, select real Servants to cover distinct tactical roles and map their source metadata to these templates.

## 6. Asset and licensing caution

Use placeholder portraits and original UI art for the public prototype unless rights to specific assets are clear. Keep source metadata and image URLs separate from bundled game assets. Respect upstream API terms, attribution requirements, rate limits, and caching guidance.
