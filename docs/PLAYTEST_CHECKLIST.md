# FGO Arena — First Loop Playtest Protocol

Version: 0.1.0

This checklist is for the first playable prototype. Passing the TypeScript production build only confirms compilation; it does not prove the match is fun or balanced.

## A. Start-up

- [ ] Deck builder defaults to five troops and three Servants.
- [ ] Loading Atlas Academy NA or JP data populates real Servant options.
- [ ] Atlas roster search filters by name, class, or ID without losing unsaved selections.
- [ ] Selecting anything other than exactly five troops and three unique Servants is rejected.
- [ ] The same Atlas source Servant cannot be selected twice through different regions.
- [ ] On first page load, the current match seed is immediately visible in the seed input; clicking Restart reuses that exact value.
- [ ] Applying a valid deck starts a fresh match with that deck.

- [ ] `npm install` completes.
- [ ] `npm run dev` opens the arena.
- [ ] The initial hand contains four cards.
- [ ] Mana starts at 5 and regenerates to a cap of 10.
- [ ] Normal regeneration is 0.5 / second; overtime regeneration is 1 / second.
- [ ] The AI starts acting without network access.
- [ ] Easy / Normal / Hard change decision cadence and scoring, not combat stats or Mana.
- [ ] Balanced AI uses baseline class-counter and lane-pressure scoring.
- [ ] Aggressive AI favors fast-pressure cards and the less-defended lane.
- [ ] Defensive AI favors frontline / healer / anti-ranged responses and the more-threatened lane.
- [ ] Default, Mirror my deck, and Random legal deck modes initialize the AI with the expected 5 troops / 3 Servants.
- [ ] Random AI deck mode is reproducible for a given match seed and avoids duplicate Atlas identities.
- [ ] The Match seed field accepts unsigned 32-bit decimal values; the same seed reproduces the same opening hands and seeded AI deck.
- [ ] New random seed generates a different starting case; invalid seed text is rejected and replaced with a displayed random seed.

- [ ] Applying a deck loads canonical NP names / descriptions for selected Atlas Servants; combat effect remains the matching class template.

## Visual readability

- [ ] Both lanes, river, and bridges are visually distinct.
- [ ] Player / opponent territory colors remain readable.
- [ ] Tower HP bars and Core lock state are legible.
- [ ] Unit class glyphs, HP bars, and Servant NP bars remain readable at normal browser zoom.
- [ ] Class-colored cards and selected-card state remain legible on desktop and mobile widths.

## Browser-local deck presets

- [ ] Save a valid current draft to slot 1, 2, and 3.
- [ ] Reload the page and verify each saved slot remains available in the same browser.
- [ ] Loading a preset changes the deck-builder draft only; it does not change the active match until Apply deck is clicked.
- [ ] Saving an invalid / incomplete draft displays validation errors and does not overwrite the previous preset.
- [ ] An Atlas preset requires the matching NA / JP roster to be loaded before it can be restored.
- [ ] Deleting one slot does not modify the other two slots.
- [ ] Corrupt or unknown-version local storage is treated as empty; storage quota / privacy errors are shown without crashing the game.
- [ ] Preset data remains local to the browser and is not sent to the friend-room peer.

## Deck share codes

- [ ] Export current 5+3 draft to an FGOA1 deck code.
- [ ] Copy works; clipboard fallback selects the code for manual copy.
- [ ] Import a valid code and verify it changes the draft only, not the active match.
- [ ] Imported draft displays the exact same five troop and three Servant selections.
- [ ] An invalid version, malformed payload, invalid ID, duplicate card, or incorrect deck count is rejected with a readable message.
- [ ] Importing an Atlas deck without loading its matching NA / JP roster explains what must be loaded first.
- [ ] After loading the correct Atlas roster, the same Atlas deck code imports and can be applied.

## B. Card and economy loop

- [ ] A troop can be selected and deployed in the player's half.
- [ ] Each selected troop card cycles through the 4-card hand.
- [ ] The player can select any 5 of the 7 basic troop classes and any 3 generic or loaded Atlas Servants.
- [ ] An Atlas Servant uses its real name and class but inherits the matching generic class template's prototype combat values.
- [ ] A deployment in the opponent's half is rejected.
- [ ] Insufficient Mana rejects the deployment without consuming the card.
- [ ] Playing a troop cycles it to the back of the queue.
- [ ] The hand refills to four cards when the queue has cards.
- [ ] A Servant cannot be deployed twice while alive.
- [ ] A defeated Servant waits 30 seconds, then becomes available in the draw queue.
- [ ] Training toggle grants the player unlimited Mana; turn it off to restore normal regeneration.

- [ ] AI Easy / Normal / Hard changes decision cadence and tactical behavior without changing combat stats.
- [ ] Hard AI responds to the lane with greater weighted pressure and avoids unnecessary expensive deployments.

## C. Combat

- [ ] Units move toward the enemy side.
- [ ] Units acquire and attack enemies in the same lane.
- [ ] Ranged units stop at their attack range.
- [ ] Melee units close distance before attacking.
- [ ] Advantage / disadvantage multipliers are applied.
- [ ] Berserker deals and receives increased damage against non-Berserkers.
- [ ] Towers attack units in range.
- [ ] A destroyed Lane Tower unlocks the enemy Core Tower.
- [ ] Destroying the Core Tower ends the match.

## D. Servants

- [ ] Clicking a friendly Servant selects it and exposes its skill in the action panel.
- [ ] Vanguard shield skill can be activated manually and grants 500 shield for 4 seconds.
- [ ] Marksman Focus adds +35 damage to the next successful attack after manual activation.
- [ ] Support Mend heals the most injured eligible ally by 350 HP.
- [ ] A skill cannot be used during cooldown; the UI shows remaining cooldown.
- [ ] Local AI continues to activate its own skills automatically; friend-match skill commands are host-validated and synchronized.
- [ ] Servant NP gauge charges through attacks.
- [ ] A ready player Servant is marked with a gold indicator.
- [ ] Clicking a ready player Servant releases its area NP.
- [ ] Player NP cut-ins enter from the right; AI NP cut-ins enter from the left.
- [ ] NP impact rings render without pausing the battle simulation.
- [ ] AI evaluates every ready Servant and uses NP according to its difficulty policy.
- [ ] AI healing NP waits for injured allies; AI shield NP waits for nearby enemy pressure and a friendly group.

## E. Match end

- [ ] At 180 seconds the match enters overtime.
- [ ] Mana regeneration doubles in overtime.
- [ ] At 240 seconds tower count is compared.
- [ ] If tower count is tied, remaining Core HP is compared.
- [ ] If both are tied, sudden death continues until a newly destroyed tower decides the result; simultaneous tower destruction on both sides is a draw.
- [ ] Restart creates a fresh match with reset Mana, towers, units, queue, and timers.

## F. Experimental friend-match checks

- [ ] Host can create a room and copy the generated room code.
- [ ] Host can copy an invite link that contains the room ID.
- [ ] Opening an invite link fills the guest room-code field but does not auto-connect.
- [ ] Starting a new host room or leaving clears stale room code and invite-link fields.
- [ ] A guest can join with a valid 5-troop / 3-Servant deck.
- [ ] The host starts the match with the AI disabled and controls the lower side.
- [ ] The guest controls the upper side and both command paths use the same battle validator.
- [ ] A guest command with the wrong owner, an unknown card, insufficient Mana, or an out-of-zone spawn is rejected without changing state.
- [ ] More than 60 inbound messages inside one second closes the offending connection on either host or guest client.
- [ ] More than 12 guest battle commands inside one second closes the offending connection without applying further commands.
- [ ] Duplicate, stale, or skipped command sequence numbers are rejected without applying the command.
- [ ] Missing or skipped command acknowledgements close the guest connection rather than allowing a desynchronized match to continue.
- [ ] A malformed or oversized host snapshot causes the guest to leave the room and return to offline play.
- [ ] Disconnecting the guest leaves the host room open; leaving returns each client to offline play.
- [ ] NP cut-ins and match snapshots remain synchronized during a match.

This is a casual experimental PeerJS / WebRTC room, not a secure competitive service. The host limits inbound traffic to 60 messages / second and 12 battle commands / second, command messages use monotonically increasing v3 sequence numbers, and snapshots have strict structural limits plus local card-template rebinding. Manual browser-to-browser testing is still required.

## Simulation speed

- [ ] Offline match and training offer 1×, 2×, and 4× speeds.
- [ ] 2× / 4× progress faster while damage, movement, and attack timing continue to use the same fixed 50 ms simulation step.
- [ ] Returning to 1× restores normal wall-clock pacing.
- [ ] Hosting or joining a friend room forces 1× and disables the speed selector.
- [ ] Leaving a friend room returns to offline mode with a valid 1× selector.
- [ ] AI Balance Lab results do not change when the active match speed selector changes.

## Reproducible bug reports

- [ ] Enter a valid 32-bit seed and restart; the opening hands and seeded AI deck match a second run with the same seed.
- [ ] Finish or pause a match and click **Copy match report**.
- [ ] The report includes mode, seed, elapsed time / phase, result, AI settings when applicable, both decks, tower HP, active units, and recent events.
- [ ] The report includes a valid FGOA1 share code for each deck when the required card catalogues are loaded.
- [ ] When clipboard permission is denied or unavailable, the report appears in a selectable text area.
- [ ] Generating a report does not modify the battle state.
- [ ] Reports contain no account identifiers, room codes, or personal player names.

## AI Balance Lab

- [ ] The lab is unavailable during an active friend match.
- [ ] Run 1, 5, and 20 match batches; the UI reports progress after each match.
- [ ] Side A uses Normal / Aggressive; Side B uses the selected difficulty / personality.
- [ ] Each seed runs a paired lower / upper seat assignment with the exact same two deck definitions; reported Side A / B identities stay tied to their AI profiles.
- [ ] Changing the match seed changes the benchmark's base seed; repeating a batch with the same seed reproduces all per-match results and paired seat assignments.
- [ ] The selected player deck and AI deck mode are used for the benchmark deck pair.
- [ ] The report includes win / draw / unfinished counts, average duration, deployments, NP activations, per-side skill activations, tower destruction, and per-match seed results.
- [ ] Copy report works; when clipboard access is unavailable, the report remains selectable.
- [ ] Running a benchmark does not modify the active match's time, units, towers, hand, Mana, or result.
- [ ] The page remains responsive between matches; room creation / joining is blocked while the benchmark is running.

## G. Balance observation sheet

For each match, record:
- Player / AI deck and AI behavior.
- Winner and match duration.
- Lane Towers lost by each side.
- Core HP at match end.
- Mana wasted at cap (estimate).
- Number of deployments by card.
- Servant deployment count, deaths, and survival duration.
- NP activations.
- Most important turning point.
- Any unit that appears mandatory, useless, or oppressive.

Do not change several unrelated values after one match. Identify the dominant problem, change one variable group, then replay the same matchup and a counter-matchup.

## H. First balance questions

1. Do 3-cost troops provide enough value compared with 4- and 5-cost cards?
2. Does Archer/Caster range create safe tower damage without making melee irrelevant?
3. Does Berserker's 1.20 dealt / received multiplier create meaningful risk?
4. Can towers defend without making pushes impossible?
5. Does the 30-second Servant respawn create meaningful downtime?
6. Is 4 NP gauge per Servant hit too slow or too fast?
7. Does the AI spend Mana too quickly or leave too much unused?

## Known prototype limitations

- The deck builder, three AI difficulty tiers, and three AI personalities are implemented, but need human playtesting and balance validation.
- AI offers Default, Mirror, and seeded Random deck modes; automatic adaptive drafting is not implemented.
- Player-controlled Servant skill activation is implemented without selectable targets; local AI retains automatic activation. Character-specific skill kits and targeting remain future work.
- Atlas Academy metadata is loaded on demand; portraits, audio, source ATK/HP conversion, and character-specific NP/skill kits are not implemented.
- Atlas Servants currently inherit balanced class-template stats and one of three generic skill patterns.
- Friend matches are experimental PeerJS / WebRTC with a host-authoritative browser simulation, 60-message/s and 12-command/s limits, v3 command sequence checks, and strict snapshot validation; there is no dedicated server, reconnect, or competitive anti-cheat.
- GitHub Pages deployment is active at https://kerwinh-coder.github.io/fgo-arena/.
