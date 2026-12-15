# Boons and Blights: Behavior Status (53 requested updates)

This checklist reflects the current implementation and tests in `src/`. **Wired** means the requested behavior has a runtime, UI, or shop consumer, with its requested cross-system interactions implemented.

## Boons

1. `UN_RE_CUNDITY` — Wired: one-shot removal/refund refreshes both shop pools and opens all tiers.
2. `BROOD_VITALITY` — Wired: +20 ms per stack per active intruder.
3. `CRISP_TELEMETRY` — Wired: color clues bypass scanner blanking and masking paths.
4. `TWIN_RESONANCE` — Wired: expiry deltas and two-target click at three stacks.
5. `SOAP_NEEDLE` — Wired: extra bubble hit power and corruption healing roll.
6. `ECHO_POP` — Wired: extra target clicks prioritize bubbled targets.
7. `RECAPTCHA` — Wired: 10×10 placement grid interpolation.
8. `DIVISION` — Wired: OddOut cluster count division and growth roll.
9. `THESPIAN_S_GRACE` — Wired: target excision roll refreshes scanner Blights.
10. `WHISPERING_DECOY` — Wired: ambient spawn opacity roll.
11. `GROUP_MENTALITY` — Wired: target positions compress toward the active target.
12. `EARLY_WARNING_RING` — Wired: all entities pulse at round start, then stack-count pulses repeat on its stack-scaled interval.
13. `HARPOON` — Wired: projectile excision grants Souls.
14. `FROM_THE_SHALLOWS` — Wired: at most `stack` targets are shallowed per target spawn, each successful `25% * stack` roll leaves one bubble hit and awards Souls for all bubble layers on excision.
15. `R_LYEH_BENEDICTION` — Wired: ambient drift velocity is reduced by 5% per stack.
16. `TEST` — Wired: new spawns are constrained to the active half (top/bottom with W4Y) or randomly selected quadrant at three stacks; the region switches every stack-scaled interval without moving existing entities.
17. `MONOCHROME_LENS` — Wired: penalty reduction and max-stack in-color lookalike behavior.
18. `QUADRANT_LOCK` — Wired: canvas highlights every half or quadrant currently containing target emojis while Spot the Difference is active.
19. `HOME_WARD` — Wired: end-round payout or stack-limited healing based on health threshold.
20. `OUTLIER_INTUITION` — Wired: OddOut cluster members receive timed spawn highlights.
21. `DEMAND_OF_KAREN_S` — Wired: one free Boon purchase per stack in each generated shop.
22. `LUCID_ANCHOR` — Wired: stack-scaled misclick corruption and correct-click healing.
23. `BLACK_PHARAOH_FAVOR` — Wired: 10 Souls per stack on round completion.
24. `HUMAN_MACHINE_LEARNING` — Wired: click-heart prevention roll with cooldown.
25. `TRANSFUSION_PACT` — Wired: Souls granted for each lost Heart.
26. `OMNISCIENT_LENS` — Wired: field labels unlock progressively by stack: main category at 1, main plus subcategory at 2, and main, subcategory, and color at 3 or more. Missing taxonomy levels do not cause a later level to appear early.
27. `VAULT_LOCK` — Wired: three-stack cap, round-start pause/selection UI, 25-Soul first-stack round payout, 50-Soul first Nya-rcoleptic shop payout at stack 2, and 100-Soul Nyarlathotep reset payout at stack 3.
28. `COSMIC_DIVIDEND` — Wired: current-Souls percentage payout at round completion.
29. `QUANTUM_RETICLE` — Wired: initial and replenished ambient caps reduced by three per stack.

## Blights

30. `WILD_PROLIFERATION` — Wired: chance-based extra active targets.
31. `DOUBLE_BUBBLE` — Wired: acquisition activates Popit-Girl and its bubble hit/timer deltas apply.
32. `BUBBLE_DRIFT` — Wired: seeded drift scope grows exponentially by stack.
33. `W4Y` — Wired: Spot the Difference auto-activates, three target segments occupy three of the four quadrants, and their positions reflect the source target across both center axes; non-target ambient emojis mirror into all quadrants and their hitboxes resolve/remove as one group. TEST limits mirrors to its active region. Both center axes render matching split guides.
34. `MIRROR_JITTER` — Wired: click roll teleports the emoji instead of registering the click.
35. `CHROMATIC_BLINDNESS` — Wired: color clue exclusions are handled in scanner rendering.
36. `CORRALLING` — Wired: half-second faint preview precedes an active horizontal/vertical coral line; at three stacks diagonal lines are also eligible. Active lines last one second and the existing click-radius penalty remains.
37. `THICKENED_MEMBRANE` — Wired: bubble click can grant Soul without reducing required hits.
38. `BLINDSPOT` — Wired: switches the scanner to category mode and masks random category clues; at three stacks, masking overrides Attribute Lock, Crisp Telemetry, and scanner-immunity Boons that would otherwise protect clues.
39. `CORNER_TENDRIL` — Wired: periodic repositioning also refreshes targets, scanner data, and arrows at max stacks.
40. `EXPANDED_FLOCK` — Wired: cluster size and odd-target count deltas.
41. `FLEETING_OMEN` — Wired: clue window delta and expiry cap.
42. `SUB_TAG_SCRAMBLE` — Wired: subcategory clue exclusions are handled in scanner rendering.
43. `LINGERING_CURSE` — Wired: expiry roll calls the temporary-to-permanent inventory conversion hook.
44. `ABYSSAL_SWARM` — Wired: Tent-So-Cruel activation and overlay/invulnerability scaling.
45. `FEVERED_WHISPERS` — Wired: three-stack double-damage branch across boards.
46. `LEAKING_LIFE` — Wired: stack-scaled cadence and apparition cap, animated ghosts and progress ring around a random Heart, safe completion at the cap, and Heart damage on early/wrong clicks or overflow.
47. `BLIND_HORIZON` — Wired: target-spawn scanner concealment scales by 500 ms per stack, with Crisp Telemetry exception.
48. `VOLATILE_DECK` — Wired: all tiers are available, inventory stack caps are removed, normal offer counts are preserved, target spawns add one target per stack, ambient and decoy spawns multiply by stack, and every target has an independent expiry/replacement timer. Other numeric modifier effects scale by Volatile stacks; trigger thresholds use acquired stack counts.
49. `SOUL_BANKRUPTCY` — Wired: base reroll cost is multiplied by stack count.
50. `SCRAMBLED_FREQUENCIES` — Wired: forces category mode, shows all three clue tags, and reshuffles their positions every 650 ms in every scanner unit.

## Additional updates

51. Separate scanner cards per active target — Wired: `BottomScanner` renders one card per active target.
52. `POP_HELPER` Legendary, stack limit 1 — Wired in catalog and helper runtime.
53. This numbered behavior checklist and the matching code audit are maintained with the implementation.

- Chain Lightning applies its stack-scaled continuation probability independently at every connection; the chain ends on the first failed hop and never exceeds its existing target limit.
- Blight Bargain grants the existing free rerolls and gives each generated paid Boon offer a `5% × stack` discount chance, reducing a successful offer's price by `5% × stack`. Base catalog prices are unchanged, and regular and Nya-rcoleptic offer rolls stay separate.
- Machine Learning begins each round with fresh accuracy counters and its stack-scaled first evaluation interval. Only target hits, ambient hits, chamber-edge misses, and target escapes count toward learning; interior empty clicks and absorbed clicks do not.

## Homecoming encounter and hazard timing updates

- Lilith boss and Homecoming Lilith encounters draw temporary Blights from the currently eligible catalog pool, respecting each Blight's stack limit and eligibility rules instead of selecting the first catalog entry repeatedly.
- Nyarlathotep Phase 1 requires 15 Hazard picks. The same configured threshold drives both the shop manager and visible progress text.
- Sudden field hazards show a faint (`30%` opacity) warning for `500 ms` before they can penalize play. This is wired for tentacle overlays, Corralling lines, Corner Tendril repositioning, the Machine laser, PointOut arrows, Imposter Impasta copies, and Mirror Mirage phantoms; telegraphed entities and repositioned targets remain non-damaging until activation.
- Each Mirror Mirage phantom and Imposter Im🍝 copy independently has a `50%` chance to use an emoji distinct from its active target. The other `50%` keeps the existing matching emoji; distinct picks avoid the target's category traits when the catalog allows it.
- Both copy effects are rebuilt for every Spot the Difference target. The ambient tick captures entity IDs before processing a frame, so copies added by a target-expiry callback cannot be mistaken for old array entries and expired immediately when ambient cleanup changes array indices. Imposters clear with the replaced target group; Mirror Mirage phantoms keep their `1.5s` lifetime.
- During two-way Spot the Difference, Imposter Im🍝 spawns in the half opposite its target; Mirror Mirage spawns on the opposite half. With `w4y`, Imposters use a non-target quadrant and each Mirror Mirage stack places phantoms in all three quadrants other than the target's. Placement stays inside the chamber and creates hitboxes for every copy.

## Nyarlcoleptic shop cadence and target copies

- Nyarlcoleptic shop milestones are measured against elapsed time in the current round. With `n` active stacks, a shop is scheduled at each `i / (n + 1)` milestone (`i = 1…n`): one stack fires at 1/2, two at 1/3 and 2/3, and three at 1/4, 2/4, and 3/4. Higher stack counts extend the same evenly spaced cadence.
- Discrete ticks queue every crossed milestone and consume each milestone once, preventing duplicate openings when a tick crosses multiple thresholds. The cadence ends before round completion; the ordinary end-of-round shop remains the only shop at completion. Nyarlcoleptic's ordinary shop offers, purchase behavior, and modifier effects remain enabled.
- Loki and Fecundity copies retain their linked-copy lifecycle and mode placement rules. In ordinary play, Fecundity keeps its same-emoji copy behavior. In OddOut, Spot the Difference, and EyeSpy contexts, spawned target copies use distinct emoji; OddOut copies remain valid outliers, and Spot the Difference copies retain the target's assigned side.
- Omniscient Lens reveals emoji taxonomy in ordered tiers: stack 1 shows main category, stack 2 adds subcategory, and stack 3 or higher adds color.

## Menu and scanner follow-ups

- Boon and Blight hover/focus descriptions are available through Scanner 1 from Vital Signs and shop offers whether the pause menu is open or closed. With the menu open, Vital Signs remains visible above the backdrop and an active description raises Scanner 1 to its layer; when the preview ends, Scanner 1 returns beneath the menu. Scanner 1 remains rendered alongside the independently positioned Scanner 2+ cards.
- Attribute Lock, Blindspot, Chromatic Blindness, Sub-Tag Scramble, Blind Horizon, Scrambled Frequencies, Complete Eclipse, Directional Indication, and Static Flicker all put the scanner in category mode while active. Their catalog descriptions state that category-mode behavior.
- During TECH's active scanner flash window, forced category mode uses twice the adjusted image-mode duration; flash bonuses apply before the category multiplier, and Static Flicker continues to delay updates.
- Page HUD panels use their own absolute document-space `left`/`top` anchors. A hidden layout placeholder preserves the original flow slot; dragging updates the panel's anchor directly, independently of other panels, with edge snapping, viewport-safe clamping, and persisted coordinates.

## Verified checks

Vitest also covers Nyarlcoleptic 1/2/3+ round milestones, tick catch-up without repeat firing, exclusion at round completion, the retained shop flow, distinct Loki/Fecundity copy emojis and mode constraints, and Omniscient Lens's ordered 1/2/3+ reveal tiers. TEST region switching and immobility, four-quadrant W4Y ambient mirrors, Quadrant Lock regions, Blindspot max-stack masking, dynamic scanner order, Volatile Deck scaling/shop limits, and Leaking Life cadence and Heart handling are covered alongside the other modifier tests.

## Scanner cards and catalog copy

- Each active target has a separate scanner card keyed by target ID and stored at its own viewport position. Cards start in deterministic CSS-pixel slots and can be moved using a dedicated grip with mouse, pen, or touch.
- During a drag, pointer movement is captured, touch gestures are disabled for the panel, and bounds are clamped to the appropriate document or viewport. Releasing within 12 pixels of an edge or past it snaps flush; an interior release stays where dropped. Scanner cards remain fixed while scrolling and above page HUDs. Their sizes do not scale with ordinary laptop/desktop viewport height.
- Vital Signs labels the active modifier inventory as Boons and Blights. Scanner cards remain at a 260px maximum width with bounded, internally scrollable height; longer category clues wrap inside each card.
- Page HUD positions persist as document coordinates and follow scrolling naturally. Each panel updates its own absolute `left`/`top` anchor while a hidden placeholder preserves its layout slot, so phase reflows and sibling panels do not move it. Removed panels keep their saved anchors for re-add and reload.
- The menu's persisted **HUD COLLISION** checkbox defaults to on. Dragging pushes overlapping page HUDs only within the page group and viewport panels only within the viewport group. With collision off, panels in either group can overlap freely; the two coordinate spaces never push one another.
- `PlainDescriptions.ts` supplies reviewed player-facing text for every catalog entry. Catalog `description` and `summary` use that text, so shop, inventory, and scanner previews share consistent descriptions. Coverage tests require an override for every Boon and Blight and check high detail entries against their runtime triggers and stack rules.

## HUD and Pinball presentation

- HUD panels use separate saved anchors. Page panels clamp within the document and snap within 12 CSS pixels of a visible edge; scanners clamp and snap in viewport space. The menu collision setting controls peer pushing independently within those two groups.
- Pinball starts each ball inside the outer-right launcher lane and animates it upward before release into the wider field. The smaller bumpers provide strong rebounds; walls and sloped guides add no bounce. Squid flippers swing smoothly with head-first inward tips and apply collision velocity from their current swing. The manual drain control and its keyboard shortcut are removed.

## Target expiry baselines

- Standard rounds use a 10-second (`10,000 ms`) base target expiry.
- Campaign bosses use a 7-second (`7,000 ms`) base target expiry.
- Azathoth uses the boss baseline plus a configured one-second bonus, for an 8-second (`8,000 ms`) base expiry.
- These are base windows: active Boon, Blight, and mechanic deltas still apply, followed by the normal minimum and any `Fleeting Omen` ceiling. Homecoming's six-round gauntlet continues to use its separate 5-second base window.

## Shop and scanner corrections

- End-of-round draft setup now rebuilds offer arrays to the computed slot count and caps expansion at six slots per category. Frozen entries are restored only into valid slots, so stale or oversized state cannot expose phantom slots on the first shop open.
- Offer counts are whole numbers capped at six, and draft picks cannot address an out-of-range offer slot. Clearing inventory clears purchased-slot markers, frozen pools, forced picks, and reroll credits before generating the next clean set, so empty slots do not persist until a reroll and overflow indices cannot create extra picks.
- Nya-rcoleptic mid-round shop offers, purchased slots, freezes, reroll price, and free picks are separate from the regular round-end shop. It exposes Boons and stack-scaled Heart recovery only, with zero Blight slots/picks. Its rerolls cannot consume regular `BLIGHT_BARGAIN` credits, and opening or closing it leaves regular offers and forced Blight quota intact. The ordinary round-end shop stays the standard Boon/Blight draft even when the Nya-rcoleptic Boon is owned.
- `BLIGHT_BARGAIN` is a stackable Boon: each accepted Blight acquisition grants one free Boon reroll per owned copy. Those free rerolls are used before paid rerolls; without the Boon Blight picks grant no rerolls.
- Scanner 1 remains rendered alongside Scanner 2+ and sits under the pause-menu backdrop by default. Hovering or focusing a Vital Signs Boon/Blight raises Scanner 1 to Vital Signs's layer and displays that modifier's description; ending the inspection returns it under the backdrop. Scanner 2+ retain their normal layer and independent target positions.

## Independent target spawn cadences

- Intruding Intruders, Addition's extra OddOut groups, and Double Agent replenishment each keep a separate countdown in `RoundEngine`. Each cadence matches the active target expiry interval, advances during active gameplay even when targets are excised early, and pauses with the simulation. Their spawned targets continue to use the existing active target expiry and excision lifecycle.
- Timer values are clamped at zero while counting down and reset to a finite cadence after one spawn wave. Round completion and failure stop the tick loop and clear entities, preventing overdue timers from producing post-round spawns.
