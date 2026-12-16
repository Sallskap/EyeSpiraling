# Boons and Blights: Code Audit

This audit maps the 53 requested updates to their runtime consumers. Catalog data lives in `src/modifiers/ModifierCatalogSpecData.ts` and is normalized by `ModifierCatalog.ts`; stack aggregation is in `ModifierRuntime.ts`; offers/inventory are handled by `DraftManager.ts` and `ShopEngine.ts`; round effects are handled by `RoundEngine.ts` and `CultMechanics.ts`; scanner/field/Heart rendering is in `BottomScanner.tsx`, `RitualCanvas.tsx`, and `App.tsx`.

## Behavior audit

Recent mechanics: Fading Clue (`CLUE_WINDOW_FRACTION`) gates clue visibility to `1 / (1 + stacks)` of target expiry; Tent-So-Cruel x2 + Fecundity activates coral ropes independently of phase, while Cthulhu Boss Phase 2 activates them without the modifier. Both paths feed one RoundEngine scheduler. `MECHANIC_DEPENDENCIES` audits every explicitly tagged consumer; `MECHANIC_ACTIVATOR_BY_NAME` identifies polarity. Same-polarity Blight dependencies receive the activator on acquisition, and cross-polarity Boons stay ineligible until the mechanic is present from a cult or owned inventory. DraftManager applies that predicate to standard, forced, and ShopEngine priced offers and refreshes offers after grants/removals.

The numbered status list in [BOONS_AND_BLIGHTS_BEHAVIOR.md](BOONS_AND_BLIGHTS_BEHAVIOR.md) is the item-by-item audit, with status labels tied to concrete consumers. Key additions in this pass:

A source scan found all 106 catalog IDs referenced in non-test `src/` files. It also checked all 39 lowercase fields in `RUNTIME_DELTAS` and the catalog's declared `statDeltas`; each field has a consumer outside the catalog definition. The unused legacy `VAULT_LOCK.preservedSouls` delta was removed.

- `EARLY_WARNING_RING`: `RoundEngine` publishes per-entity warning pulse state; `RitualCanvas` renders yellow target and blue ambient rings.
- `THESPIAN_S_GRACE`: successful target excisions roll the refresh chance; `App` calls the DraftManager scanner-Blight reroll hook and refreshes active modifiers.
- `DEMAND_OF_KAREN_S`: each new shop initializes free picks from owned stacks; normal and Nyarlathotep purchases decrement the counter.
- `FROM_THE_SHALLOWS`: successful spawn chance primes Girly-Pop hit state so the target has one bubble hit remaining and adds the shallowed bubble layers to its Soul payout.
- `W4Y`: Spot the Difference is auto-granted; three target segments occupy three quadrants and reflect the source target's local coordinates across both axes. `RitualCanvas` draws matching horizontal/vertical guides; the fourth quadrant remains the target-free segment.
- `W4Y` ambient mirrors: `addAmbientEntity` produces reflected copies across all four quadrants and `removeAmbient` removes the mirror group together.
- `TEST`: `testActiveRegion` and its clock constrain newly created entities, switch halves/quadrants without relocating existing entities, and are exposed in snapshots.
- `QUADRANT_LOCK`: `targetHighlightRegions` selects the occupied target half/quadrants; `RitualCanvas` renders the highlights only while the split field is active.
- `BLINDSPOT`: `App` forces `BottomScanner` into category rendering whenever the Blight is active; max-stack protection override remains in the scanner clue/masking path.
- Scanner clue Blights: `scannerBlightsForceCategoryMode` covers Attribute Lock, Blindspot, Chromatic Blindness, Sub-Tag Scramble, Blind Horizon, Scrambled Frequencies, Complete Eclipse, Directional Indication, and Static Flicker. `PlainDescriptions` and the catalog spec describe each category-mode switch.
- Lilith boss and Homecoming: `App` supplies `DraftManager.eligibleBlightIds()` to `BossEngine`; both Lilith encounter types sample that live eligible pool, with stack-cap filtering.
- `CORRALLING`: `RoundEngine` chooses horizontal/vertical lines, adds diagonal choices at three stacks, and publishes a half-second preview state. `RitualCanvas` renders previews at 30% opacity; hit detection and damage begin only after the warning window.
- Sudden hazard telegraphs: tentacle overlays, Corner Tendril repositioning, the Machine laser, PointOut arrows, Imposter Impasta copies, and Mirror Mirage phantoms also publish faint 500 ms previews. Entity click handling, Heart damage, and cursor corruption are gated until activation.
- Mirror Mirage and Imposter Im🍝 roll separately for each spawned copy: a `50%` result selects an emoji distinct from the active target (avoiding its categories when available), while the other `50%` preserves the matching emoji.
- Homecoming Lilith Blight draws: `BossEngine` samples the current eligible Blight pool supplied by `DraftManager`, excluding capped or otherwise ineligible inventory entries.
- Nyarlathotep Phase 1: the shared `GameConfig` forced-pick threshold is 15 and drives the shop's remaining-pick enforcement and UI text.
- `LINGERING_CURSE`: target expiry rolls conversion and `DraftManager.convertTemporaryHazardsToPermanent` promotes the requested number.
- `LEAKING_LIFE`: the snapshot includes cadence progress; Vital Signs animates the ghost ring and apparition sprites; the simulation catches up elapsed spawn intervals and resolves Heart clicks/overflow.
- `VOLATILE_DECK`: `DraftManager` opens all tier pools, preserves standard offer-slot counts, and bypasses modifier inventory stack caps; `ModifierRuntime.count` scales numeric effects, while `baseCount` preserves acquired-stack thresholds for special cases. Shop rerolls, Demand of Karen's picks, and Vault payouts scale as numeric effects.
- `SCRAMBLED_FREQUENCIES`: `BottomScanner` reshuffles MAIN/SUB/COLOR every 650 ms and applies that order independently to each active-target panel.
- Nyarlcoleptic cadence: `RoundEngine.snapshot()` exposes the round duration; `App` converts remaining time to current-round progress and `shopPause.ts` queues crossed `i / (stacks + 1)` milestones once. The scheduler is gated to active rounds strictly before completion, leaving the normal end-of-round shop intact and avoiding an overlapping final shop. DraftManager's existing Nyarl shop path continues to create the regular offers and purchase effects.
- Loki/Fecundity target copies: `RoundEngine.spawnTarget()` selects distinct emoji variants for copies in OddOut, Spot the Difference, and EyeSpy contexts while retaining the normal linked-copy lifecycle. OddOut candidates are chosen outside the cluster's shared clues, and Spot the Difference copies retain their original target side. Ordinary Fecundity behavior remains same-emoji.
- `OMNISCIENT_LENS`: `App` passes the owned stack count to `RitualCanvas`; the canvas slices taxonomy tiers in main/sub/color order before omitting unavailable fields, so stack 1 cannot reveal sub/color, stack 2 cannot reveal color, and stack 3+ can reveal all available tiers.
- Vault Lock has a three-stack catalog cap, a round-start selection dialog, and payout branches at round completion, first shop entry, and three-stack boss reset.
- Target expiry baselines are configured as 10 seconds for standard rounds and 7 seconds for campaign bosses. Azathoth adds a configured 1-second bonus to the boss baseline before RoundEngine applies modifiers and caps; the separate Homecoming gauntlet window remains 5 seconds.

## Completion status

All 53 requested modifier behaviors are marked wired in the behavior checklist. The Homecoming encounter updates and hazard telegraph mechanics have focused regressions. The Nyarlcoleptic cadence, mode-specific Loki/Fecundity target copies, and progressive Omniscient Lens reveal are covered by focused regression tests. The source scan verifies IDs and stat fields have consumers; special-case tests verify that Volatile Deck does not change offer counts or acquired-stack thresholds.

`vercel.json` is present and rewrites non-asset paths to `/index.html` for Vite SPA routing.

## Scanner interaction and catalog copy follow-up

- `BottomScanner` renders cards keyed by target ID. `useDraggableDock` stores fixed CSS-pixel viewport anchors for each card, restores them after removal/re-add, clamps on resize, and keeps scanner z-index above page HUDs. Touch-action suppression is limited to the active drag; card text and badges retain normal pointer behavior.
- Page HUD docks store document anchors and apply them directly through absolute `left`/`top`; a hidden placeholder preserves each original layout slot. Phase updates do not reset an anchor. The same anchor persists after removal/re-add and reload.
- While the menu backdrop blurs the rest of the interface, the Vital Signs panel is promoted above it with its own unblurred, interactive layer.
- Scanner cards use stable CSS-pixel default slots, with a narrow/short viewport cap instead of viewport-height scaling on ordinary screens. The scanner stack does not intercept pointer events in the empty gaps between cards.
- `PLAIN_DESCRIPTIONS` now has a reviewed entry for every catalog item, including modifiers that previously fell back to mechanically formatted spec prose. Catalog descriptions and summaries are built from these entries; Vitest verifies complete coverage, no raw identifier formatting, and selected detailed mechanics copy.

## HUD and Pinball follow-up

- Every docked HUD panel uses a stable storage key and dedicated drag grip. Release snaps within 12 CSS pixels of an edge (including a pushed-past edge); interior releases remain at their dropped anchor after clamping.
- The menu's persisted HUD collision setting defaults to enabled and pushes overlapping panels only within their own coordinate space. Turning it off preserves overlapping layouts. HUD sizes use CSS pixels with caps for narrow/short screens rather than `vh` scaling for ordinary laptop/desktop dimensions.
- `PinballWidget` and `PinballTable` share exported playfield, launcher, guide, bumper, and flipper geometry. The 🤔 ball rises through the separated right launcher lane before release. Compact bumpers are the only static surfaces with rebound restitution; walls and slopes project inward velocity to zero. Squid head tips align with the animated flipper segment, whose surface velocity is derived from per-step angular movement.
- The UI has no manual drain button or Space drain shortcut. Draining from play still applies the Heart penalty and automatically relaunches after cooldown.

## Commands

- `npm run typecheck`
- `npm test`
- `npm run build`

## Follow-up audit corrections

- `ShopEngine.shopOfferSlots` normalizes stack counts to whole numbers and clamps category totals to 1–6. Draft picks reject out-of-range indices instead of falling back to a random offer. `DraftManager.configureDraft` rebuilds regular offers and prunes frozen/empty markers against the new slot bounds; `clearInventory` also clears purchase markers, quotas, and freezes before regenerating offers. A fresh shop therefore opens with its usable slots immediately, without rerolling to clear stale empties or gaining overflow picks.
- Nya-rcoleptic mid-round shops own separate priced Boon offers, empty/frozen slots, reroll price, and free-pick count. Opening that shop leaves regular offers, Blight quota, free Blight-granted rerolls, and regular freezes untouched; it displays zero Blight slots/picks, and closing it restores the regular shop view. The regular round-end shop remains the normal Boon/Blight draft even when the Nya-rcoleptic Boon is owned. Nyarlathotep boss bundle drafts remain separately selected for that encounter.
- `BLIGHT_BARGAIN` lives in the canonical Boon catalog. `DraftManager.recordHazard` grants its free-reroll credits only after a Blight was successfully added to permanent inventory, scaled by owned Boon copies. `rerollBoons` spends those credits before Souls.
- Chain Lightning builds a shuffled candidate order, then performs a fresh stack-scaled probability roll for each continuation hop. Volatile Deck adds capped target slots per wave, multiplies ambient/decoy spawn counts within chamber population limits, and tracks per-target expiry channels so a hit or timeout replaces only that target. Machine Learning counters reset at round start and ignore interior empty/absorbed clicks; Blight Bargain rolls immutable per-offer discounts in both regular and Nya-rcoleptic Boon pools.
- TECH scanner visibility applies flash bonuses first, then doubles the active window while a scanner-forced category mode is active. Static Flicker remains an independent update delay.
- `App` sends Vital Signs and shop Boon/Blight hover/focus through the shared modifier preview state without a menu-open gate. `BottomScanner` keeps Scanner 1 rendered beside additional target scanners and raises it while a description is active; Scanner 2+ retain their normal layer and stable target positions.
- `RoundEngine.tickIndependentSpawnTimers()` owns separate finite countdowns for Intruding Intruders, Addition's extra OddOut waves, and Double Agent replenishment. They advance only during active, unfrozen ticks and do not reset when the primary target is excised; timer-triggered targets retain the existing target group expiry and resolution hooks.
- `spawnMirrorPhantoms` and `spawnImposterCopies` run on every `spawnTarget`. The ambient tick uses a stable ID cohort because target expiry can insert modifier copies and evict ambient roots during the same tick; using a mutable array length/index caused new phantoms to be aged or removed immediately. Spot the Difference copies now use explicit opposite-half/non-target-quadrant placement, with W4Y mirrors across the three available quadrants.

## TEST cult / hold / mini-game audit

- `DraftManager.configureDraft(..., { cult: 'TEST' })` enables the debug inventory path. `testAddModifier` and `testRemoveModifier` directly edit one inventory copy at a time; additions record a zero-Soul payment and do not call prerequisite activation or apply normal stack caps. The TEST shop pool also bypasses tier and mechanic eligibility. UI controls refresh the active RoundEngine loadout.
- Please Hold is registered in the catalog with player-facing copy. `RoundEngine` accumulates hold time while a pointer remains over the selected unbubbled target, retains per-target progress after pointer exit, exempts bubble layers, and completes through standard click resolution. Echo Pop targets selected at hold start share the same accumulated progress.
- `A` and `D` are the only keyboard flipper bindings in `App`; UI buttons still call the existing `PinballWidget` press/release API.
- `ChesterChessGame` in `mechanics/TestMinigames.ts` owns the K/Q and optional backline/pawn board, legal moves, player/enemy turns, valid target clear cadence, check/mate/stalemate outcomes, and stack-scaled reward. Player-side orientation is a game property; the opponent is resolved as the opposite side. `RoundEngine.setChamberClockPaused` freezes only the `round` timer channel; target expiry, spawn timers, and simulation continue. App routes checkmate loss through `loseExternalHearts` before rebuilding the same round with the remaining Hearts.
- Chester's two paired Boon/Blight families are catalog entries in `ModifierCatalogSpecData.ts`. `DraftManager.recordBoon` and TEST's `testAddModifier` each grant the paired Blight once when absent; direct Blight acquisition has no reverse grant. Backline Blights place Bishop/Knight/Rook progression on opponent-side back-rank squares only; pawn Blights add random pawns to open opponent frontline squares. Matching Boons place their additions on both sides, with occupied-square fallback. `ChesterChessGame` preserves configured stacks on each new round and stalemate reset.
- `PINBALL_BLIGHT` is a run-independent Pinball activation source. Brotherhood deselection in TEST tears down the widget immediately when the Blight and other activation sources are absent; the shared activation predicate also controls ritual setup previews and normal-round launch.
- `PaulPoolGame` owns the shot timer, pointer aim lock/power, friction and ball collisions, pocket scoring, scratches, motion-stop handoff, default 8-ball behavior, and companion early-8 reset. `App` ticks it with the fixed simulation step and routes Hearts/Souls/round completion through RoundEngine.
- `ChessWidget` and `PoolWidget` remain dock-enabled while visible in TEST previews/shop intermissions as well as active rounds. The previous TEST-shop condition disabled their dock effects while still rendering them; removing that gate restores pointer grip listeners and saved positions. `App` returns to the slot-free TEST shop after every completed TEST round and initializes the next deferred round with an incremented counter; DraftManager forces TEST offer slots and required picks to zero. TEST's saved Boon/Blight ID lists restore into a fresh DraftManager without replaying acquisition side effects. Round counters use `/ 5`, `/ 6`, or `/ ∞` by mode.
- Scanner stack labels aggregate every owned copy for a modifier into one badge, including counts above the catalog stack cap; temporary and permanent groups remain separate.
- `TestMinigames.test.ts` covers board setup, the chess backline and random pawn stacks, turn cadence, clock state, chess outcomes, pool pointer controls, timeout, scratch, scoring, motion, and 8-ball paths; `DraftManager.test.ts` covers one-way paired grants and the slot-free TEST shop across round numbers. `RoundEngine.test.ts` verifies the chamber clock and Heart/Soul APIs.
