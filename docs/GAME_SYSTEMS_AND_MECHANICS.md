# EyeSpiraling: Current Game Systems and Mechanics

This reference describes the behavior implemented in the repository's runtime code and configuration. It is based on `src/`, `public/`, `scripts/`, package/build configuration, and the checked-in tests; older design documents are not treated as specifications. Numbers below refer to the current defaults in `src/config/GameConfig.ts` unless stated otherwise.

## Runtime architecture

Whenever any pair or all three of Spot the Difference (StD), OddOut, and EyeSpy are active, `resolveActiveModeComposition` resolves ownership independently: StD owns ambient spawning, split/chamber layout, and target regions; OddOut owns outlier target definition and shared-category clues; EyeSpy owns scanner clue progression and converts click-caused Heart damage into one third corruption. Every scanner card retains both OddOut and EyeSpy layers when both are active, so multiple targets cannot split away the shared-category clue. Target expiry and other non-click damage continue through their existing Heart-loss and fatal-save rules. The same resolved state is exposed in the round snapshot and consumed by the canvas, scanner, and App UI.

The application mounts Preact's `App` from `src/main.tsx`. `App` owns the user-facing run flow and connects the independent campaign, round, boss, Homecoming, modifier, and Pinball models. `RoundEngine` owns field entities, heart and Soul changes, the two round timers, scanner state, click resolution, and callbacks to the outer run systems. `BossEngine`, `CampaignManager`, `GauntletManager`, `DraftManager`, and `PinballWidget` each own their respective state. React-style UI state is a rendered snapshot of those models; the game rules live in the models.

`GameStateMachine` defines allowed transitions among `TITLE`, `CULT_SELECT`, `ROUND_ACTIVE`, `ROUND_ENDING`, `SHOP`, `DRAFT`, `RESET`, boss and Gauntlet states, and endings. `App` calls it through `transitionTo`; illegal transitions throw. Its optional timer-freeze integration is not connected to the app's `RoundEngine` timer manager: the app's animation loop advances the engine while it exists and the menu is not paused. A completed or failed engine stops its own round updates by status. The menu pause is a separate `paused`/`pausedRef` gate that suppresses simulation ticks and gameplay clicks.

### Simulation and timers

The app uses `requestAnimationFrame` and advances gameplay in fixed 16 ms steps. Each frame contributes at most 100 ms to the accumulator, limiting catch-up after a stalled frame. A step ticks the round, boss, Gauntlet, and Pinball models. The game can therefore update the same real-time interval in fixed increments rather than using variable-step gameplay updates.

`TimerManager` stores channels with a kind, remaining and total duration, freeze state, and optional expiry callback. `RoundEngine` uses a `round` channel and a `target-shrink` channel. The round channel ends the round; the target channel expires the current target/pair, removes it, costs a Heart, and spawns a replacement if play continues. Ambient entities have individual elapsed/lifetime fields updated by the round tick rather than timer channels. Boss and Gauntlet clocks are separate counters ticked by `App`.

Target and ambient entities grow from scale 1 to the configured maximum scale 2 as their respective lifetime elapses. `RoundEngine` updates their hitbox dimensions to their current visual scale. Targets have z-index 100 and ambient hitboxes z-index 0; raycasting checks targets before other entities. After a target is excised, a click absorber covers its former hitbox for the 200 ms input grace period so an immediate second click is absorbed instead of hitting an overlapping entity.

### Field, rendering, and input

`RitualCanvas` draws the arena grid, OpenMoji assets, target bubbles, squid/octopus markers, split-field divider, and (when enabled) coral chains. Canvas dimensions follow the element's `ResizeObserver` size and device pixel ratio. `fieldBackground.ts` selects a theme color (Lilith `#09090b`, Cthulhu `#237040`, TECH `#f5f5f0`, Hastur `#e9c632`, Brotherhood `#234d9a`, Nyarlathotep `#a92935`, Homecoming `#693493`) and can invert it based on catalog color tags or sampled asset pixels to improve contrast. The catalog and assets are loaded from `/data/emoji_catalog.json` and `/assets/openmoji/...`; assets are registered by uppercase hexcode in `AssetRegistry`.

Field clicks are converted from canvas screen coordinates to local canvas coordinates and passed to `RoundEngine.clickAt`. The raycaster returns target, ambient, absorbed, or miss. Ordinary interior misses and absorbed clicks do not affect Machine Learning's accuracy; target hits, ambient hits, empty clicks within the chamber edge, coral hits, and target escapes are round-scoped learning samples. Clicking a target resolves the active target (or its Fecundity copy); clicking a non-tentacled ambient entity normally costs a Heart, subject to the active OddOut and God-Machine rules below. Cthulhu Phase 2 canvas clicks within 12 px of a drawn coral segment are sent to the coral/Heart handler instead of hit-testing an icon.

ReCaptcha and the active Grid Anchor synergy align placements to a 20-column by 10-row chamber grid. Spot the Difference halves use 10×10 cells each; W4Y quadrants use 10×5 cells each. Grid Anchor keeps targets within `max(1, 4 − G)` cells, gives collision priority to targets over decoys over ambients, and shifts lower-priority entities into available cells first.

Sudden hazards use a faint 30%-opacity field preview for 500 ms before activation. Tentacle overlays, PointOut arrows, Imposter copies, and Mirror Mirage phantoms ignore clicks during the preview; Corralling line hits, Corner Tendril repositioning, and Machine laser cursor corruption also remain inactive until the warning has ended. Corralling selects horizontal or vertical paths, adding diagonal paths at maximum stack.

Ambient entities start at a base of 15 before modifier deltas, then spawn on a random 350–1,600 ms cadence while space remains; their lifetime is 6–8 seconds. The base chamber cap is 30. Added Ambience adds five per stack to the starting population and cap, and immediately replaces each ordinary ambient that expires while the Blight is active. At x5, the cap is 55 before Quantum Reticle reductions, allowing 30+ active ambient emojis when the field has room. Quantum Reticle removes three per stack from the starting count and cap; capacity is floored at zero. Each new target also has a 35% chance to cause an additional untied ambient spawn. These general spawns are not owned by a target and are not removed when it is excised or expires. Lilith may add a Fecundity ambient duplicate with `ambientCopyOfEntityId` metadata; the runtime does not bind it to a target. TECH ambient icons are mirrored into the other half and the two visible mirror hitboxes are removed together on click. In the split TECH field, capacity checks reserve two entity slots for each mirrored spawn.

With W4Y active alongside Spot the Difference, the chamber is divided on both the horizontal and vertical center axes. Three target segments occupy three quadrants; each is positioned as a reflection of the source target across those axes, leaving the fourth quadrant as the target-free segment. Ambient emojis mirror into corresponding positions in all four quadrants, with grouped hitboxes removed together. Mirror Mirage phantoms and Imposter Im🍝 copies independently roll a 50% chance to use an emoji different from the active target; the other half retain the target emoji.

## Standard round loop, Hearts, and Souls

A standard round lasts 48 seconds and gives each target a 10-second shrink window. Campaign boss targets use a 7-second base window; Homecoming Gauntlet targets use 5 seconds; Azathoth uses the 7-second boss base plus its configured 1-second bonus (8 seconds total before modifier adjustments). These timer values are runtime defaults, not lore canon. A round starts with one target and 15 base ambient emojis before modifier deltas, with a base capacity of 30. Added Ambience increases initial population and cap by five per stack and refills its ordinary ambient population immediately on expiry; Quantum Reticle reductions remain applied to both values. In a TECH split field, each ambient spawn is mirrored across the center, so the snapshot contains both instances. Every target expiry costs one Heart and starts another target. Reaching zero Hearts ends the encounter immediately with a Bad End. Reaching the round timer with the encounter still active completes the round.

There are three Hearts per new `RoundEngine`. The campaign and Gauntlet launch a new engine for every round, so the engine resets Hearts to the configured maximum at each round start. Hearts do not carry over between rounds. Each fresh patron campaign starts with 10 Souls for the opening shop; Homecoming carries the existing `SoulWallet` balance into its opening shop. A normal target excision awards one Soul. The shared `SoulWallet` is passed from `App` to each successive engine, so Banked Souls persist through campaign rounds, shops, bosses, and Homecoming transitions unless a specific flow spends or refunds them. The ready field prompt currently says “FIRST ROUND · NO CULT EFFECTS,” but `startRound` activates the selected patron's mechanic immediately; the prompt is not a rule.

Vessel Ward (`VESSEL_WARD`, Ancient, x1) is a once-per-run fatal-loss save. It does not prevent ordinary Heart losses. When damage would remove the last Heart, it restores 1 Heart (within the active maximum, including Fragile Vessel), clears fatal corruption, and pauses round simulation and clicks for one second. The spent charge is saved with run progress and is not replenished between rounds or shops.

Ambient clicks ordinarily cost one Heart. A blank miss has no effect. Nyarlathotep's active EyeSpy mechanic changes an ordinary misclick into one-third corruption; every third such failure removes one Heart and resets corruption. An expired target still costs a full Heart directly. Corruption is also shown on the currently endangered Heart in Vital Signs.

Two special ambient rules are active:

- **OddOut:** Standard ambient emojis match all three categories shown by the scanner. Each marked decoy shares exactly two independently selected scanner categories; with Narrowed Decoy Tuning (`NARROWED_DECOY_TUNING`, Rare, x1), it shares one independently selected category. Clicking a current-cluster ambient/decoy costs a Heart; a lingering entity from an earlier cluster that no longer matches the current set is removed and deducts 100 ms from the target timer instead. The target remains disjoint from all three shared categories.
- **God-Machine Phase 2:** In a TECH boss encounter during Phase 2, clicking an ambient emoji whose normalized hexcode identity matches the current target (skin-tone and presentation codepoints removed) removes that ambient and deducts 100 ms from the target timer. Other ambient clicks cost a Heart.

The scanner's target window is the current `target-shrink` remainder. Target expiry advances the target and its timer; a leeway deduction changes only that target timer, not the overall round clock.

## Campaign progression and economy

The campaign manager runs five standard rounds for the selected patron. A fresh run opens Shop 1 before Round 1; subsequent round completion opens each next shop/intermission. Continuing from the fifth shop launches that patron's boss encounter. Boss victory enters `GOOD_END`; boss failure enters `BAD_END`. The good-end UI offers a return to selection and Homecoming.

Each of the three local save slots stores the current/shop target round, last cult, initialized run `cultId`, Souls, shop-start Soul snapshot, active-run state, persistent Boon and Blight IDs, identity-prompt completion, and Pinball board snapshot including both floors and socket inventories. The initialized patron cult is read-only for the entire patron or Homecoming run, including shops, rounds, bosses, and reloads; only exiting/resetting to Cult Select (`startAgain` / To Cult Select) unlocks cult selection. Homecoming round mechanics still accumulate by their ordered cult prefix while the saved run `cultId` remains fixed. TEST active-cult toggles are isolated to TEST runs. Active saves reopen directly in the appropriate shop, including Shop 1 before Round 1; idle/completed saves return to Cult Select. Every shop checkpoint is persisted. A mid-round shop captures its opening balance and restores that balance when dismissed. Starting a new run resets Souls to the configured starting amount. Existing saves normalize missing checkpoint fields safely and continue using `lastRound` as their round number.

Chess Boons remain out of the shop pool until Chester's Favorite Game is held; Pool Boons remain out until Paul's Favorite Game is held. Chess and Pool Blight purchases also grant the matching favorite-game Blight once, enabling the associated minigame and unlocking its Boons.

`GameConfig` declares total-active-after-round values `[0, 1, 3, 6, 10]` and 1-based per-shop draft quotas `[1, 2, 3, 4, 5]`. Shop 1 before Round 1 requires one Blight, Shop 2 requires two, and later shops increment by one through the configured cap; the pre-boss shop doubles the prior-round quota. The total-active-after-round array is not consumed by current runtime code. The app blocks campaign continuation until required picks are taken.

Souls are fungible integer balances in `SoulWallet`. Every fresh patron campaign starts at the configured initial balance of 10 Souls; Homecoming carries its current `SoulWallet` balance into the opening shop. `RoundEngine` adds Souls on target hits/excisions and Pinball milestones; the balance persists through one campaign and its shop checkpoints. A new campaign resets the balance rather than carrying over the previous run. Modifier prices and the canonical Boon and Blight definitions are maintained in `docs/BOONS_AND_BLIGHTS_BEHAVIOR.md` and `docs/BOONS_AND_BLIGHTS_CODE_AUDIT.md`.

### Shop, drafts, inventory, and modifier scope

`ModifierHooks.ts` defines the extension interfaces for `GLOBAL`, `CULT_SPECIFIC`, `GOD_SPECIFIC`, and `SCANNER` scopes and the six canonical tiers (`Common` through `Ancient`). `ModifierCatalog.ts` exposes separate canonical Boon and Blight catalogs; `DraftManager` and `ShopEngine` filter those typed pools separately. The current catalogs contain no Dud or placeholder modifiers.

Boons are held in a Boon inventory and Blights in a separate inventory; each modifier carries its own canonical stack cap. Shop Boon copies cost `baseCost × (ownedStacks + 1)`; a bundle sums the successive copy prices, and active shop discounts apply afterward. Blights remain cost-free. A `DraftManager` also tracks temporary Blights attached to a specific intruder id; resolving that intruder removes its temporary Blights. Permanent and temporary Blights are exposed together by `inventory()`, but the Vital Signs display formats permanent entries in square brackets and temporary entries in parentheses.

Home Ward (`HOME_WARD`) reacts when damage crosses Hearts from at/above half their maximum to below half: `HEART_LOST` records the damaged total before the same event restores up to one Heart per stack. Each crossing consumes one use, with at most `stack` trigger uses per round; further hits while health remains below half do not burn charges or retrigger. It uses the normal restoration path, which clamps at maximum Hearts and clears corruption. If Hearts never fall below half during a round, Home Ward instead awards `50 × stack` Souls at round end.

During Nyarlathotep Phase 1, the app enforces 10 required Blight picks and makes the required Boon reselection controls available. The shared `GameConfig` threshold drives the shop counter and progress labels. Phase 2 randomizes inventory on entry; repeat shuffles occur every 10 seconds in Homecoming only. Standard Nyarlathotep Phase 2 has no repeat shuffle cadence.

Nyarlcoleptic's mid-run shops use cumulative campaign/Homecoming progress, not a fresh schedule each round. For `n` stacks, milestones occur at `i / (n + 1)` across the run (one stack at 1/2, two at 1/3 and 2/3, three at 1/4, 2/4, and 3/4). Crossed milestones are queued and fired once even when a simulation tick or round transition crosses more than one. They are suppressed while a round is completing, allowing its ordinary end-of-round shop to run; any crossed milestone becomes eligible in the next active round. TEST has no finite campaign and uses per-round progress. The mid-round shop has its own priced Boon offers, freezes, reroll price, and free-pick count; it has no Blight slots or mandatory Blight picks. Opening and closing it preserve regular round-end offers, forced Blight quota, free Blight-granted rerolls, and freezes. Owning the Nya-rcoleptic Boon does not convert the regular round-end shop to priced bundles.

The app can add temporary Blight entries on Lilith Phase 1 intruder spawn; both Lilith boss encounters and Homecoming Lilith draw from the full currently eligible Blight pool, respecting each definition's eligibility and stack cap. BossEngine can also award two permanent Blight entries on Phase 2 spawns for a Lilith boss or any Homecoming encounter. App adds permanent returns during boss, Gauntlet, and Azathoth runs. Homecoming clears temporary entries after each round. The Nyarlathotep transition explicitly clears and rebuilds inventory as described above.

## Cult mechanics

In a standard campaign, the selected patron's mechanic is active from the first round. In Homecoming, each successive round gets the ordered prefix of cult mechanics: Lilith, Cthulhu, TECH, Hastur, Brotherhood, then Nyarlathotep. The `RoundEngine` constructs one runtime per distinct cult id in that prefix. Mechanics compose: target hits are sent to all runtimes and a target clears only when every runtime reports it cleared. Encounter-only BossEngine behavior is separately supplied by `App`; it does not automatically carry with the cult stack.

| Cult / runtime mechanic | Current behavior |
| --- | --- |
| **Lilith — Fecundity** | Creates a linked target copy with a shared shrink timer. In ordinary play the copy uses the same emoji; in OddOut, Spot the Difference, and EyeSpy contexts it uses a distinct emoji while preserving the mode's puzzle rules (including OddOut outlier clues and the Spot the Difference target side). Each copy must be hit independently; after one is cleared, the other keeps the target active. A target expiration revokes Souls recorded for its pair. Ambient spawns made while Lilith is active have a 50% chance to create a linked duplicate; those are ambient only and are not tied to target completion. |
| **Cthulhu — Girly-Pop** | Each target needs two hits. Each hit awards one Soul; the first hit adds a bubble visual, and the second clears that target. With Fecundity stacked in Homecoming, each copy independently needs both hits while the pair shares the shrink timer. |
| **TECH — Spot the Difference** | The arena is split into left/right halves; the target is assigned a side. The target-icon scanner flashes for 500 ms after a spawn. Imposter Im🍝 copies spawn on the opposite half, while Mirror Mirage phantoms spawn across the split; both refresh on each target wave. With `w4y`, imposters use a quadrant other than the target's and Mirage copies occupy the three other quadrants. Imposter copies are removed when their target group is replaced; Mirage keeps its 1.5-second lifetime. The ambient simulation processes a stable set of entity IDs per tick so entities added during target-expiry callbacks survive until the next tick. In a TECH boss encounter, the field renders OpenMoji black line art in both phases; Phase 2 scanner display becomes directional only. The Phase 2 lookalike leeway rule is described above. |
| **Hastur — OddOut** | Generates a target outlier and a six-member cluster (cluster size 7 including the target) sharing main, subcategory, and color tags. The scanner exposes shared tags and the “find outlier” clue. New ambient entries are constrained to the current shared categories where possible. If cluster generation cannot find a valid combination, `RoundEngine` catches the error and continues with the ordinary drawn target. See the standard ambient rules for clicks. |
| **Brotherhood — Pinball** | Activates the Pinball panel in a Brotherhood run and in Homecoming from round 5 onward. This is a separate minigame model described below. |
| **Nyarlathotep — EyeSpy** | Changes scanner clue from MAIN to SUB to COLOR as misclick corruption accumulates; each ordinary failure advances one third and reveals the next clue, and a Heart loss resets corruption. The clue resets on each target spawn. |

`nyarlathotepReducedClusterSize` is retired: OddOut always uses the configured cluster size of 7. `tentacledAmbientChance` gates ambient overlay selection; a deterministic fallback still fills the configured minimum of five overlays.

## Patron boss encounters

`BossEngine` owns phases, which cycles are live, and when tricks (interventions) fire; `BossRules` (`src/mechanics/BossRules.ts`) turns each cycle and trick into something that happens on the field, scanner, clocks, loadout or side boards. `App` only relays events between them. The engine's `boss` snapshot (`BossView`) carries everything the field, scanner and HUD draw. A lone patron runs one cycle at a time and hands over by the arrows below. Random tricks arrive every 5-8 seconds; action tricks answer what the player just did, each on its own cooldown, so a trick can never set itself off again. Together tricks can take at most 45% of a wave's clock (25% at Azathoth). Pay to Win appears once per fight, in the last second: refusing runs the last 50 seconds again, once. Prompts pause the ritual, and no answer counts as refusing. The StD/OddOut/EyeSpy resolver stays the single source of layer precedence.

Every patron boss encounter uses a 100-second round and 7-second base target expiry. BossEngine owns phase and overdrive state and emits the transitions consumed by the HUD. Patron Phase 2 starts at 50 seconds remaining; Azathoth has three 60-second phases and enters overdrive for Phase 3. Phase progression is timer-based, not based on intruder count.

Instant minigame clears during a boss fight advance to the next BossEngine phase and align the RoundEngine timer to that phase boundary. The current field is cleared and the minigame state resets, with Soul rewards applied once. The final phase uses normal encounter completion. Azathoth advances through its configured Phase 1 → Phase 2 → Phase 3 boundaries.

| Boss | Runtime and Phase 2 behavior | Visible/current UI effect |
| --- | --- | --- |
| **Lilith** | Phase 1 intruder spawns receive one temporary Blight selected from the eligible pool per spawned target/copy. Phase 2 adds one permanent Blight per wave, or two in Homecoming. Eligibility excludes Blights at their current stack cap. | Blight inventory marks temporary entries with parentheses; permanent entries use brackets. |
| **Cthulhu** | During Cthulhu boss and Homecoming Cthulhu rounds, tentacle overlays are active from Phase 1. A minimum of five active entity overlays is maintained; each overlay lasts 1 second and the entity is immune to another for 2 seconds. Tentacled target clicks or ambient clicks send squid/octopus markers to the Heart instead of normal resolution. If a marker lands while the Heart already has one, one Heart is removed and the marker state clears. | Squid/octopus sprites appear on affected field icons and Heart. In Phase 2, coral chains connect tentacled icons; clicking within the chain tolerance invokes the Heart overlay rule. Directly clicking the Heart clears its marker without costing a Heart. |
| **The God-Machine (TECH)** | Phase 2 provides directional target information only; a matching monochrome ambient lookalike gets the 100 ms target-window deduction. Phase transition opens the configured interactive Puzzle Prison overlay. | The ritual field uses black OpenMoji line-art rendering for TECH boss phases. In Phase 2 the scanner is directional only. Homecoming TECH Phase 2 composes configured `blurStrength` with Line Noise and shop blur. Puzzle dimensions come from `GAME_CONFIG.godMachine`. |
| **Hastur** | The OddOut cluster remains the cult mechanic. Boss scanner emoji is selected from the cluster's shared main category and prioritizes an emoji absent from the active cluster. Phase 1 scanner window is 5 seconds; Phase 2 is 1 second. In Homecoming Phase 1 the window is 3 seconds; Homecoming Phase 2 is blank. Phase 2 turns the chamber upside down every 9-14 seconds; a button turns it back. | Boss scanner shows the clue emoji rather than taxonomy tags. Homecoming Phase 2 scanner is blank. The field shell exposes the viewport flip control; control overlays are suppressed while exclusive control cycles are active. |
| **Dagon (Brotherhood boss)** | Starts with 200 Pinball points. Phase 1 adds 100 points per target excision and drains at 50 points/sec. Phase 2 drains at 100 points/sec in a normal boss encounter and 200 points/sec in Homecoming. Pool, when owned, has its own 8-point clock that loses 1 point a second (2 in Phase 2, 4 in Homecoming Phase 2), waits while a shot is drawn or rolling, and costs a Heart at 0. | Brotherhood Pinball is shown; score and active/cooldown state update while the encounter runs. Existing minigame play and hole/drain pause gates remain active. |
| **Nyarlathotep** | Phase 1 strips the loadout, asks for one Blight pick per Blight removed, and lets the player buy Boons back. Phase 2 randomizes inventory on entry; repeat shuffles run every 10 seconds in Homecoming only. | Scanner is blank in Phase 2. The inventory/reselection controls appear during the encounter as needed. |

Puzzle Prison is an interactive non-blocking `rows × columns` overlay; its timer behavior is separate from blocking prompt modals. `blurStrength` is converted to the phase blur CSS variable and composes with modifier and shop blur. The separate `total-active-after-round` array `[0, 1, 3, 6, 10]` remains intentionally unconsumed by CampaignManager; 1-based shop draft quotas continue to come from their own curve.

## Homecoming, Final Gauntlet, and endings

Homecoming can be opened from the ready patron selector or after the standard campaign's `GOOD_END`. Its setup offers a starting round from 1 through 6 and a 0–100% elapsed-time slider. The live readout shows remaining seconds against the 100-second duration; 0% starts at 100 seconds, 50% at 50 seconds, and 100% starts with 1 ms remaining. The selected timestamp initializes both the round timer and BossEngine phase timing. Launch is blocked while the catalog is empty or the ritual field has no width. Souls carry forward from the current wallet. A fresh `GauntletManager` starts the selected round and activates the matching prefix of cult mechanics.

Each Homecoming round normally lasts 100 seconds with a 5-second target shrink window. Starting at 50% or later initializes the round and BossEngine at that timestamp, including Phase 2/overdrive when the selected time reaches those thresholds. Homecoming round 6 completion advances to the separate Azathoth waiting state. Rounds 1–5 advance through transition/shop controls; required Blight picks follow the 1-based shop number (opening Shop 1 requires one, then each shop increments by one through its configured cap). The six cults are ordered as Lilith, Cthulhu, TECH, Hastur, Brotherhood, Nyarlathotep.

Cult mechanics stack by prefix, but boss encounter behavior is tied to the round's chosen cult. For example, the Cthulhu overlay callback is supplied only on a Cthulhu boss/Homecoming round; the Cthulhu target-hit mechanic remains in later Homecoming prefixes, but its boss tentacle encounter callback is not supplied there. Similarly, Hastur boss scanner mode is enabled only when Hastur is the chosen encounter, while its OddOut cult mechanic continues through later prefixes. A Homecoming run is saved as it goes: loading it reopens the shop before the round it had reached, with the cult still locked.

Azathoth is an 180-second encounter with an 8-second base target expiry: the 7-second boss base plus a configured 1-second Azathoth bonus. All six cult mechanics are active, and modifier deltas and expiry caps are applied after that bonus. BossEngine phases transition at 120 seconds remaining (Phase 2) and 60 seconds remaining (Phase 3). Its overdrive flag is limited to Phase 3 and the final 50 seconds. When the timer completes with at least one Heart, the Gauntlet manager enters `TRUE_GOOD_END`. A zero-Heart failure or unsuccessful Azathoth completion enters `TRUE_BAD_END`. A Heart loss during an earlier Homecoming round ends the Gauntlet with its Bad End path. Ending screens offer return to patron selection; `startAgain` resets campaign, shop, boss, Gauntlet, and Pinball model references. Phase 1 runs every Phase 1 cycle of two patrons at once and changes the pair every 5 seconds; Phase 2 does the same with three patrons' Phase 2 cycles every 10 seconds; Phase 3 turns all six patrons on and adds two cycles from anywhere every 5 seconds. Cycles always end on their own clocks. Volleys fire 1 trick a second, then 2 a second, then 2 every half second.

## Peripheral minigames and HUD

### Pinball

Floor 2's canvas initializes blank. The Floor 2 part tray contains unplaced copies of Floor 1's four default bumpers and acquired Boons and Blights, and its socket inventory contains copies of Floor 1's active and removed sockets; neither pool is pre-mounted on the Floor 2 playfield. Placing/restoring them creates an independent Floor 2 layout. New acquisitions and Floor 1 sockets added after unlock are added to the matching Floor 2 inventory. The `ceil(N / 2)` quota counts all part copies, including the four default bumpers, and excludes sockets.

Boundary crossings are directional: touching the Floor 1 ceiling enters Floor 2 through its bottom hole at the same x position, with an upward launch impulse of at least 0.9 so the ball exits the hole even after a gentle ceiling touch. Stronger incoming upward velocity is retained. Falling through the Floor 2 bottom returns to Floor 1 near its top. Both transitions preserve x and acceleration; the Floor 2 entry adjusts vertical velocity to launch the ball. Solid board parts continue resolving physical collisions during effect cooldowns. The Pass-through Gate is non-blocking and uses swept overlap detection so fast crossings still fire its score and movement/floor effect. Hover or keyboard-focus a Pinball part in the shop/editor inventory to show its effect description in Scanner 1.

The Pinball model starts with the configured score supplied by App (normally 0; Dagon/Brotherhood encounter starts with 200). Left/right arrow keys or A/D, and the two UI flipper buttons, control the squid flippers. Purchased small/large left squid flipper parts swing from their own pivots with A/left input; small/large right parts swing with D/right input. Their collision segments use each size, board position, rotation, and flip transforms. The 🤔 ball rises through a dedicated launcher channel outside the right edge of the main playfield, then releases into the field. Its compact bumpers supply the strong rebounds; walls and sloping guides have no extra bounce, while smooth flipper swings transfer velocity according to their instantaneous angular speed. Every 1,000 points produces one Soul. A ball that drains loses one Heart and starts a 3-second cooldown before automatically relaunching. Passive score drain accrues fractional points precisely; if it drains a positive score to zero, one Heart is lost, score resets to 400, and the cooldown starts. When Pinball is active, its in-machine shop and board editor are available outside a live round without any Boon. Circuitwright enables both while the round is actively running; without it, live-round board edits remain locked. The part shop spends the main Soul wallet and raises non-socket part prices by two Souls after each purchase of that type; Mounting Socket starts at 2 Souls and doubles after each purchase. The Mounting Socket starts at 2 Souls and doubles in price after each purchase; acquired-part counts preserve its price across checkpoints and save slots. It adds a movable board attachment point. Parts snap to socket centers or rails and remain aligned to a moved socket. Campaign and Homecoming Pinball shops seed the 1-based incremental Hex quota (1 at Shop 1, 2 at Shop 2, 3 at Shop 3, capped by the shared quota curve); seeded parts must be placed before continuing or resuming, and the serialized board preserves both the seed key and required placement count. TEST is exempt from Blight seeding. Each Pinball shop visit deals five random Charms. Every part has a distinct canvas/editor icon, silhouette, and color; signed scores and concise movement/hazard tags sit centered over the part on the board and in shop/editor cards. Socket badges use distinct glyphs/colors. Edit mode supports scoring bumpers, gates and flippers; pass-through Speed Kick and Directional Boost Rail parts; and detrimental drains, reducers, two-way pistons, drain holes, cursed bumpers, and speed dampers. Parts rotate and flip on either axis. Second Floor starts with no active sockets or placed parts. Its part inventory contains unplaced copies of Floor 1's four default bumpers and every acquired Boon and Blight; its socket inventory contains copies of Floor 1's active and removed sockets. The `ceil(N / 2)` quota counts the full part pool, including default bumpers but excluding sockets. New acquisitions and Floor 1 sockets added after unlock enter the corresponding Floor 2 inventories. Mounting sockets and parts placed on each floor persist independently across rounds. Boon point values double and movement kicks gain 50% on Floor 2. Speed Kick passes through and increases velocity along the ball’s current direction; Directional Boost Rail passes through and redirects velocity along its rotated/flipped axis while preserving momentum magnitude and applying the floor movement scaling. Floor transitions preserve the ball's x position and acceleration. Reaching `99,999` clears the ritual or advances the boss phase and resets score to `45,454`. A shared first-trigger gate resolves only one Pinball threshold, Pool result, or Chess checkmate per round.

Each new ritual explicitly resets the active Pinball play floor to Floor 1 while retaining both floor layouts. If the ball escapes past either outer wall or beyond a yellow table guide, the physics model recenters only its x coordinate to the playfield center and keeps its y coordinate and velocity state.

On the active playfield, Pinball tracks ball movement over rolling eight-second windows. If both accumulated travel and net displacement remain at or below `.035` normalized units, the ball is moved to a seeded-random open position clear of walls, bumpers, placed parts, and sockets; velocity and stuck tracking are reset before play continues.

### Bottom Scanner

`BottomScanner` can display the target emoji, taxonomy chips, OddOut shared categories, an encounter clue emoji, direction, or a blank state. Standard scanner metadata comes from the target's catalog categories; the scanner timer displays the target shrink timer. TECH image mode uses the base 500 ms scanner flash; when a scanner-forced category mode is active, its flash window is twice the image-mode window after applicable flash bonuses. Hastur and Nyarlathotep stack precedence is derived in `RoundEngine.snapshot`: Nyarlathotep's active clue takes scanner clue priority, and taxonomy display is active when Nyarlathotep or non-boss Hastur is in the stack. Blindspot, Chromatic Blindness, Sub-Tag Scramble, Blind Horizon, Scrambled Frequencies, Complete Eclipse, Directional Indication, and Static Flicker can force category mode while active; encounter rules may also select it. Boons never force category mode, including Court Crier, Attribute Lock, Sub-Tag Tether, Crisp Telemetry, and True Sight Matrix, though their clue/protection effects still apply in the active mode. Directional Indication x1 shows category plus direction clues; x2 adds Spot the Difference split placement and suppresses category, subcategory, color, and emoji readouts so only direction remains. Seal Breaker x1 hides MAIN and overrides Attribute Lock unless True Sight Matrix protects the scanner; max-stack Blindspot overrides that protection. Boss Hastur switches to the timed clue-emoji display; Phase 2 blanking is handled by App. Omniscient Lens labels field emojis separately from scanner clues and reveals taxonomy in order: main at stack 1, main and sub at stack 2, and main, sub, and color at stack 3 or higher.

### Vital Signs and draggable panels

Vital Signs shows the three Heart icons, current Heart corruption, the squid/octopus Heart marker, Banked Souls, and grouped Boon/Hex inventory. Clicking a Heart slot clears the marker only. When the pause menu is open, Vital Signs stays visible and unblurred above the backdrop while other HUD pieces and scanner cards remain blurred beneath it. The top bar, Ritual Chamber, Vital Signs, contract, patron, Pinball, and footer use independent drag grips and absolute document-space anchors. A hidden placeholder preserves each panel's layout slot while its own `left`/`top` anchor moves directly in document coordinates and follows page scrolling. Page anchors persist through removal/re-add, reload, and phase updates. Scanner cards use fixed viewport coordinates, stable target-ID storage keys, and remain above page HUDs while scrolling. HUD geometry uses CSS pixels; the canvas alone uses device-pixel ratio for its backing bitmap. Scanner cards have a 260px maximum width and 420px maximum height, sharing available vertical space when multiple rows are needed. Releasing within 12 pixels of an edge snaps to it; interior drops remain at their placed coordinates. The menu's persisted HUD Collision checkbox controls peer pushing separately for document HUDs and viewport panels. Escape toggles the pause menu while leaving text entry and required Vault Lock selection alone. See `docs/HUD_LAYOUT_AND_INTERACTION.md` for the coordinate and collision model.

The Asset Gallery is a manifest-backed debug view of registered scene and sprite compositions; it does not change gameplay. `AudioEngineStub` is intentionally silent, so event emissions such as SFX are not audible in the current build.

## Catalog, assets, and tooling

The runtime fetches `public/data/emoji_catalog.json`, whose records carry hexcode, annotation, asset path, primary/subcategory/color tags, OpenMoji group/subgroup, and tags. The source schema and taxonomy mappings are in `src/data/emoji_taxonomy.ts`; catalog parsing, validation, SVG color analysis, and generated reports are in `src/data/openmoji_loader.ts`. OpenMoji SVG files are served from `public/assets/openmoji/`. `scripts/import_openmoji.ts` builds the catalog and copies eligible color SVGs from OpenMoji 17.0.0, accepting a local source directory or downloading the release; `scripts/recolor_existing_catalog.ts` refreshes color tags/cache for an existing catalog.

Project commands in `package.json` are `npm run dev`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, and `npm run catalog`. Production build runs TypeScript project build followed by Vite. `npm run catalog` runs the OpenMoji importer; `scripts/import_openmoji.ts` writes the runtime catalog, generated metadata/review files under `src/data/generated`, and public emoji SVG assets. `scripts/recolor_existing_catalog.ts` rewrites the generated and public catalog/color metadata from the existing assets. Tests are Vitest tests colocated with source modules and cover the state machine, timers/hitboxes, campaign, bosses, Gauntlet, cult runtime, round engine, modifiers, scanner/background helpers, assets, and UI utility helpers.

## Primary implementation map

- App lifecycle and UI wiring: `src/ui/App.tsx`
- Tunable values: `src/config/GameConfig.ts`
- Round rules, spawning, click resolution, Hearts/Souls: `src/core/RoundEngine.ts`
- State transitions, campaign, and wallet: `src/core/GameStateMachine.ts`, `src/core/CampaignManager.ts`, `src/core/SoulWallet.ts`
- Timers and hit testing: `src/core/TimerManager.ts`, `src/core/HitboxManager.ts`
- Bosses and Homecoming: `src/mechanics/BossEngine.ts`, `src/mechanics/GauntletManager.ts`
- Cult composition and OddOut: `src/mechanics/CultMechanics.ts`
- Shop/inventory contracts: `src/modifiers/ModifierHooks.ts`, `src/modifiers/DraftManager.ts`
- Canvas, scanner, HUD, Pinball, and visual helpers: `src/ui/RitualCanvas.tsx`, `src/ui/BottomScanner.tsx`, `src/ui/vitalSigns.ts`, `src/minigames/PinballWidget.ts`
- Tests: colocated `*.test.ts` files under `src/`

End-of-round shops rebuild their Boon and Blight offers from the active slot count on configuration; slot expansion is capped at six per category and frozen offers restore only to valid indices. The shop immediately before the patron boss requires twice the previous round's Blight pick count (eight after standard Round 5); this quota is independent of offer slots, which remain governed by Omen Variety and Narrowed Fate and capped at six even with Volatile Deck. This prevents phantom open slots or multi-reroll recovery. The `BLIGHT_BARGAIN` Boon grants one free shop reroll for each accepted Blight per owned stack; baseline Blight picks do not grant rerolls. Scanner 1 remains rendered with the other target scanners beneath the pause-menu backdrop. Hovering or focusing a Vital Signs Boon/Blight raises Scanner 1 to Vital Signs's layer for its preview; Scanner 2+ remain independently positioned and on their normal scanner layer.

`CHAIN_LIGHTNING` rolls its stack-scaled continuation chance independently for every target connection. Each `BLIGHT_BARGAIN` stack adds five percentage points to both the chance of a generated Boon offer discount and the discount amount; prices are stored on offers, leaving catalog costs unchanged and keeping the regular and Nya-rcoleptic shops independent. `VOLATILE_DECK` adds one target per stack to each target wave, multiplies ambient and decoy spawn counts within chamber caps, and gives each active target its own expiry/replacement timer. Machine Learning accuracy resets per round; its stack-scaled evaluation interval is set at round start and interior blank/absorbed clicks do not pollute its hit/miss ratio.

`RoundEngine` tracks independent cadence countdowns for Intruding Intruders, Addition's extra OddOut target groups, and Double Agent target replenishment. Each uses the active target expiry duration as its interval but advances independently of early target excision and the primary target's next-spawn event. Timed targets join the current target group and retain its existing shared shrink/expiry rules; the round status and global freeze gate their timers with the rest of active gameplay.
# Recent modifier rules

Scorched Ground (`SCORCHED_GROUND`) leaves a burning patch where each target is cleared; a counted click inside it corrupts one third of a Heart. Tent-So-Cruel at x2 with Fecundity enables coral ropes at any phase; Cthulhu Boss Phase 2 enables ropes automatically without that modifier. `MECHANIC_DEPENDENCIES` audits modifiers that consume Fecundity, Girly-Pop, Spot the Difference, or OddOut, while `MECHANIC_ACTIVATOR_BY_NAME` records the current activator and its polarity. Acquiring a same-polarity dependent modifier grants its prerequisite activator (including an entity-bound temporary activator for temporary Blights). Cross-polarity offers stay hidden until the prerequisite is active through the current cult or an owned inventory modifier. DraftManager uses this check for standard and priced offers, and refreshes pools when a mechanic becomes active or expires.

## TEST cult and prototype mini-game rules

Choosing TEST now initializes a complete round engine and immediately enters a dedicated TEST shop phase. The round snapshot, timer channel, Hearts, Souls, and Vital Signs are ready, but initial targets/ambients are deferred and the chamber timer cannot drain until **START RITUAL**. The TEST shop contains only free single-copy Boon/Blight add/remove controls, zero-or-more active-cult toggles, and the ready Start Ritual action. It has no offer slots, reroll controls, or required picks. Starting or restarting a TEST ritual preserves the active-cult selection; a fresh RoundEngine resets the target field and round timers. An explicitly empty cult stack means no selected cult, while one or multiple selected cults initialize their corresponding mechanics.

The TEST cult is listed below Homecoming. Every catalog Boon and Blight can be added or removed in single copies without cost, offer-slot limits, pool/prerequisite checks, or stack-cap checks. Please Hold (`PLEASE_HOLD`, Uncommon Blight) requires `0.5 seconds × stack count` of pointer hold on a target's final layer; bubble layers remain ordinary clicks. Per-target hold progress survives pointer leave, and Echo Pop targets share progress while the primary hold continues. Pinball flippers use A/D and the on-screen buttons.

Pinball's board model owns the four starting bumpers and eleven base attachment sockets; bumpers can be picked up, moved, and returned to inventory like other parts. During a shop outside an active ritual round, or during a live round with Circuitwright, press a tray part to pick it up and drag it to an open socket. A valid nearby socket captures it on release; an occupied or out-of-range drop returns it to inventory. Clicking a socketed part picks it up again, and its Remove control also returns it to inventory. Floor one and floor two each track socket occupancy independently. While the ritual is active, board movement and removal require Circuitwright (`PINBALL_PARTS_BOON`); without it, edits remain disabled until the live round ends. All four left/right small/large flippers use the curved squid body silhouette with fins, eyes, and tentacles, scaled to the swing segment and oriented by the selected side and transforms.

Chester's Favorite Game starts with a King and Queen per side. Backline Reinforcements adds Bishops at stack 1, Knights at stack 2, and Rooks at stack 3 exclusively to the opponent's back rank. Pawn Rush adds `2 × stack` random Pawns each round to open opponent frontline squares and caps at four stacks. The matching Boons apply their progression/pawns to both sides and grant their paired Blight once; acquiring a Blight alone never grants its Boon. Pawn's Wild Gambit (`CHESTER_RANDOM_PROMOTION_BOON`) randomly promotes one player pawn per board to a Queen, Rook, Bishop, or Knight; it no-ops if none is available. Side orientation is resolved per board, so opponent pieces are never assumed to be black. Each player move pauses only the ritual clock; the enemy responds after `max(2, 10 − stack)` successful target clears. A stalemate resets the configured board, player checkmate loss invokes the Heart-loss path and restarts the round with remaining Hearts, and a winning checkmate clears the ritual for `40 × stack` Souls. During a boss fight, instant clears advance to the next phase, while a final-phase clear ends the encounter. Target expiry and spawning keep ticking during a player's turn.

Paul's Favorite Game runs a solo pool table. Pointer movement inside the table aims, pointer-down locks direction, drag adjusts shot power, and pointer-up fires. The widget suppresses text selection and captures/relinquishes pointer events for aim drags, including cancellation, without affecting the shot timer or scoring. The timer is `max(4, 10 − stack)` seconds; timeout and striker scratches each use the normal external Heart-loss path. Ball collisions and friction continue until all balls stop before the next shot. Object balls award face values and clearing them all completes the ritual for `30 × stack` Souls. The 8-ball is ordinary by default; the companion 8-Ball Blight makes an early 8 cost a Heart and restart the round. Shrinking Pockets removes one random pocket per stack each round while retaining at least one. Paul's Rival alternates player shots and opponent pockets and displays both object-ball scores. A higher opponent score costs a Heart and restarts the ritual round; a higher player score clears the ritual and awards the player's object-ball score as Souls. A tie clears and restarts the pool board and scoreboard without a Heart loss or ritual restart.

`ChesterChessGame` and `PaulPoolGame` live in `src/mechanics/TestMinigames.ts`; `ChessWidget` and `PoolWidget` render and route input. Both widgets are regular movable HUD panels. The chess board is a compact square 8×8 grid with fixed square cells, centered piece glyphs, and distinct King/Queen silhouettes. The pool rack starts in five triangular rows; its cue stick follows the locked aim line and pulls backward in proportion to shot power. `RoundEngine` freezes its `round` timer channel during a chess player turn or a Please Unlock Ritual prompt, leaving target expiry and spawn timers active. The prompt requires grabbing the arrow handle and dragging across the green progress bar to its far end; the main round clock is paused while target and spawn timers keep running. Its circular hitbox radius is `36 / sqrt(stacks)` CSS pixels with a 14 px minimum, and leaving the lesser of that radius or 24 px perpendicular band resets the attempt. Two stacks with `w4y` preserve the existing four-direction selection and tighter prompt cadence. Clearing the unlock prompt resumes the chamber clock unless another pause source, such as the chess player turn, still applies. `App` ticks the pool model and routes minigame outcomes through RoundEngine's completion, Heart, and Soul methods.

Inventory-driven widgets are mounted as movable previews as soon as their matching Blight or cult is selected, including before ritual initialization and while configuring the next round. The preview and active game share a single widget instance and dock storage key. TEST shops reopen after every completed TEST round with only free single-copy modifier controls and active-cult toggles; the next round is prepared with deferred spawning and no offer slots or required picks. The counter displays normal cult rounds as `X / 5`, Homecoming as `X / 6`, and TEST as `X / ∞`.

TEST's selected Boon and Blight copies, active cult mechanics, and shop-open state are stored in each save slot's `progress.testSetup`, independently across all three saves, round transitions, restarts, collapse, and reload/re-entry; restore does not replay Boon auto-grants. Add/remove/toggle actions update only the active save. Legacy installations with the old global TEST setup migrate it once to the first save that enters TEST, then remove the shared key. New saves start with an empty TEST setup; renaming retains it, while deleting a save removes it with that slot. Randall's Favorite Game (`PINBALL_BLIGHT`, preserving its existing save ID) enables Pinball without Brotherhood. Removing Brotherhood from TEST active cults tears down the widget immediately unless this Blight or another supported source remains active. Chess and Pool dock listeners remain enabled while previews render in TEST setup. Scanner Blight badges aggregate every matching copy into one total count, including stacks above x3. The pause menu's persisted **SHOW ALL SCANNERS** checkmark hides or restores all scanner panels without unmounting them, preserving their positions and drag state.

Chester's chess board gives the player White by default and White makes the opening move on every board reset. White King's Gambit (`OPPONENT_WHITE_BLIGHT`) is a Legendary, one-stack Blight that gives White to the opponent, which makes the opponent play the opening move. Both sides' pawn direction and opponent-only reinforcement placement follow their actual color/rank. Pool upgrades are capped at x5: Felt of the Abyss reduces drag by 10% per stack (50% maximum), Elastic Communion adds 5% ball restitution per stack, and Cushion of the Deep adds 5% cushion restitution per stack. Pool restitution coefficients never exceed 1.0. Borrowed Seconds (`MINIGAME_TIME_DILATION`) is an active Legendary Boon: activate its HUD button to slow Chess opponent-turn progress and Pool/Pinball timers and physics by 20% per stack (60% maximum) for three seconds; its cooldown equals the encounter's starting target-expiry duration.

### Title screen

The app opens on the EyeSpiraling title screen with replaceable title-art and background placeholders. The title art steps from 25% opacity at launch to 50% at one second and 100% at two seconds. Menu buttons then fade in sequentially at 1% per 10 ms tick in Play, Settings, Challenges (Coming Soon), Randall’s Pinball Dungeon!, and Exit order. Clicking non-button space skips the remaining fades and persists the `impatient_patient` milestone flag; clicking a button does not trigger the skip. Play opens the three-slot save-file flow, then enters the cult selection / ritual setup flow. Randall’s Pinball Dungeon! opens a dedicated full-viewport screen with a scoped pixel-grid overlay, an empty background layer, and a launcher whose shaft extends above the viewport. Its Play, Settings, and Skill Tree buttons are inert placeholders; EyeSpiraling! returns to the title screen. Exit calls `window.close()` and shows the shared browser-close fallback message if the tab remains open. A failed ritual returns to Cult Select; the pause menu has separate To Cult Select and Title actions.


Save files use the `eyespiraling.save-files.v1` local-storage record. Three slots support create with immediate naming, rename, and delete. Each slot tracks its name, creation/open times, one-time identity choice, ritual progress (ritual count, last cult, round, Souls, run activity, and shop-start snapshot), and shop state. A new file prompts once with the Yahir/Nahia circle; Flip changes which name is selected and the checkmark confirms it. The choice is saved before the white expanding-circle transition enters ritual setup when the fill reaches the viewport corners, so reopening the same file skips the prompt. The title-skip milestone is stored in the separate achievement-flags registry.
# Synergy runtime

Modifier synergies are defined centrally in `src/modifiers/SynergyCatalog.ts`; `ModifierRuntime` enables a synergy only when all members are owned and exposes its shared `G` value and event hooks. The group ceiling is the highest member stack cap. Member counts clamp to their own cap, then `G` is their highest count clamped to the group ceiling. The complete 20 Boon and 20 Blight rebound/primary descriptions are maintained in `BOONS_AND_BLIGHTS_BEHAVIOR.md`.

The catalog also contains Omniscient Sightline, Anchored Sanctuary, Fortune of Vault, Arcing Barrage, Reticle Lock, Static Spotter, Proliferating Swarm, Girly Pop Galvanic, Mirage Flock, and Chaotic Decay. Fortune of Vault uses **1** for its healing cast and **2** for its freeze cast on Vital Signs; window-level game shortcuts pass through the centralized text-entry, modal, repeat, and duplicate-dispatch guard. Full combo members, effects, G-scaled values, and HUD notes are in `BOONS_AND_BLIGHTS_BEHAVIOR.md`.
# Synergy Runtime

Synergies activate only when all catalog members are owned. `ModifierRuntime.executeComboHooks` dispatches named combo callers at gameplay event boundaries and `RoundEngine` applies their gameplay effects. DraftManager owns temporary Blight synergy members for Chaotic Decay and expires them with their round token. App routes Fortune of Vault's guarded **1** and **2** casts, Nya-rcoleptic shop procs, and HUD state. RitualCanvas and BottomScanner render combo-driven target and scanner visuals. Blind Compass feeds directional masking into the scanner: left/down directions hide MAIN, up/right hide COLOR, and a flip preserves that mask for `1s × G`. Full component lists and effect values are in `BOONS_AND_BLIGHTS_BEHAVIOR.md`; implementation paths are audited in `BOONS_AND_BLIGHTS_CODE_AUDIT.md`.
# Boss rulebook

Generated from `src/mechanics/BossBlueprint.ts`; edit the rules there. `CycleManager` advances cycle clocks and caps Azathoth at 6 / 8 / 8 live cycles. `ModalPauseGate` queues the two prompts.

### LoL

**Phase 1: Proliferation & Tithe.** Every target and copy carries a temporary Blight until it is gone.

| Cycle | Lasts | Then | Rule |
| --- | --- | --- | --- |
| Cohort Quota Check | 5-10s | `cross-cult-ledger` | Clear a whole wave in half its time and the next one grows by 1. |
| Cross-Cult Ledger | 10-20s | `cohort-quota` | Target clicks lend you a Blight. Misclicks lend you a Boon. |

| Intervention | Trigger | Effect |
| --- | --- | --- |
| Fecund Spike | `Random` | 2 extra copies for 5s |
| Hazy Loan | `clears-10` | A Boon and a Blight for 10s |
| Mirror Debt | `Random` | A target and an ambient trade places and faintness for 6s |
| Orphan Tax | `expire` | A lookalike appears for 6s |
| Severed Thread | `miss` | -0.8s, and the next trick comes at once |

**Phase 2: Severed Bargain.** Every spawn leaves a permanent Blight behind.

| Cycle | Lasts | Then | Rule |
| --- | --- | --- | --- |
| Ambient Spill | 5-10s | `tithe-conversion` | Every click spills 5 ambients. |
| Tithe Conversion | 10-15s | `ambient-spill` | Your Boons call in temporary Blights. Target clicks strip them, misclicks add a permanent one. |

| Intervention | Trigger | Effect |
| --- | --- | --- |
| Swarm Dividend | `clears-2-fast` | A temporary Blight becomes 15 Souls. The scanner lags for 4s |
| Bargain Audit | `Random` | No temporary Boons for 5s, then the next is doubled |
| Copy Cull | `misclick` | The oldest extra copy turns into a decoy for 6s |
| Ledger Tax | `Random` | -0.4s for every 3 Boons, up to -1.5s |
| Halia’s Overdraft | `corruption` | A temporary Blight until 5 full clears |

### CoC

**Phase 1: Rising Foam & Coral.** Tentacled emojis grab a Heart. Click the Heart to free it before a second one does.

| Cycle | Lasts | Then | Rule |
| --- | --- | --- | --- |
| Bubble Accretion | 5s | `spiral-undertow` | Targets gain a bubble layer every second. |
| Spiral Undertow | 10-15s | `bubble-accretion` | Everything circles the chamber, fastest at the rim. Targets out of view stop their clock. |

| Intervention | Trigger | Effect |
| --- | --- | --- |
| Current Shear | `Random` | Each emoji has a 50/50 chance to reverse |
| Raining Salty Octopus | `Random` | A blast throws everything out, then pulls it back |
| Pressure Check | `pops-4` | A false seal: one more bubble, -0.3s |
| Brackish Eddy | `click` | An emoji swirls around its neighbour for 3s |
| Shell Barnacle | `bubble-expire` | Smaller click areas for 5s |

**Phase 2: Abyssal Trench.** Coral chains link the tentacled emojis. Touching one grabs a Heart.

| Cycle | Lasts | Then | Rule |
| --- | --- | --- | --- |
| Tidal Sweep | 10s | `peppering-squids` | Coral lanes sweep across the chamber. |
| Held Pressure | 10s | `peppering-squids` | Ringed targets must be held for 1-2s. |
| Peppering Squids | 10s | `tidal-sweep` or `held-pressure` | Squids rain down as coral lines. Misclicks call more. |

| Intervention | Trigger | Effect |
| --- | --- | --- |
| Trench Crunch | `stall` | Too slow: the time left is cut by 35% |
| Kelp Curtain | `Random` | The outer lanes go dark for 5s |
| Brine Snag | `coral` | The line bursts and tentacles what is near it |
| Harpoon | `auto-5` | New bubbles, and your Harpoon and yarn are cut |
| Abyssal Backwash | `pop` | The bubble comes back, and burns for 0.3s |

### ToT

**Phase 1: Grid & Calibration.** The field is line art only.

| Cycle | Lasts | Then | Rule |
| --- | --- | --- | --- |
| Monochro-manic | 8s | `the-sun` | Ambients look like the target. |
| Scan Strobe | 8s | `the-sun` | The scanner blinks HELLO WORLD in Morse code. |
| The Sun | 12s | `scan-strobe` or `monochro-manic` | A laser turns around the centre, faster and faster. Keep the cursor out of it. |

| Intervention | Trigger | Effect |
| --- | --- | --- |
| Bus Lock | `misclick` | The scanner lags 0.4s for 5s |
| Laser Trace | `click` | A line sweeps the centre. Targets on it gain 0.4s |
| Baud Drop | `Random` | One scanner badge is scrambled for 4s |
| Parity Check | `clean-5` | The scanner and the field disagree for 3s |
| Clock Drift | `Random` | Target clocks run 15% off for 5s |

**Phase 2: Overclocked Kernel.** The scanner only gives a direction. Lookalikes cost 0.1s.

| Cycle | Lasts | Then | Rule |
| --- | --- | --- | --- |
| Clock Skew | 18s | `pin-cycle` | Target clocks speed up and slow down. |
| Pin Cycle | 12s | `clock-skew` | One sector is locked at a time, and the cursor is pinned every 4s. |

| Intervention | Trigger | Effect |
| --- | --- | --- |
| Puzzle Prison | `phase-transition` | Put the picture back together |
| Kernel Fault | `pinned-click` | Clicked while pinned: -0.6s |
| DMA Drift | `Random` | Targets slide toward the sector borders |
| Watchdog Trip | `sector-expire` | A target ran out in a locked sector: pinned for 1.5s |
| Swipe Interrupt | `sector-click` | That sector is locked: -0.4s |

### CoH

**Phase 1: Masquerade & Outliers.** The scanner shows an emoji from the group. Find the one that does not belong.

| Cycle | Lasts | Then | Rule |
| --- | --- | --- | --- |
| Inverted Spotlight | 10s | `category-ladder` or `decoy-inversion` | 3 outliers. Hover one and it flips: click that one first. |
| Category Ladder | 10s | `inverted-spotlight` or `decoy-inversion` | The target shares 1 category, decoys share 2, ambients all 3. |
| Decoy Inversion | 10s | `category-ladder` or `inverted-spotlight` | The decoy is the target now. |

| Intervention | Trigger | Effect |
| --- | --- | --- |
| SeekOut | `clears-3` | 3 faint arrows point at the wrong emojis |
| PickOut | `hover` | Click the 3 arrows before the target |
| All Illusion | `invert-fail` | The target fades and 3 illusions appear for 2s |
| Stage Slip | `decoy-click` | -0.4s, and the clue moves to another category |
| Curtain Call | `Random` | Two emojis swap places, and one more arrives |

**Phase 2: The Yellow Curtain.** The clue shows for 1s. The chamber can turn upside down.

| Cycle | Lasts | Then | Rule |
| --- | --- | --- | --- |
| Tethered Arrows | 20s | `collapse-bloom` or `ambush-targets` | Drag the arrow onto its target to free it. |
| Collapse & Bloom | 10s | `tethered-arrows` | Emojis shrink away and grow back. Click targets in the middle. |
| Ambush Targets | 10s | `tethered-arrows` | Green-ringed ambients are targets. Leave the ones with arrows alone. |

| Intervention | Trigger | Effect |
| --- | --- | --- |
| Drag Snap | `drag-miss` | Missed the target: -0.3s |
| Bloom Snare | `bloom-miss` | Smaller click areas for 4s |
| False Choir | `ambush-expire` | A flickering decoy for 4s |
| Mask Tear | `Random` | The clue is torn off the scanner for 4s |
| Encore Lock | `corruption` | The next target drifts |

### TB

**Phase 1: Foundry & Sockets.** Your Pinball score drains. At 0 it takes a Heart. Every excision adds 100.

| Cycle | Lasts | Then | Rule |
| --- | --- | --- | --- |
| Circle Hex-agon | 18s | `rule-flip` or `circle-hex-agon` | Every number flips: what paid now costs, and what cost now pays. |
| RuleFlip | 8s | `circle-hex-agon` | Rules flip: let targets expire, click ambients to heal, and lose your side games. |

| Intervention | Trigger | Effect |
| --- | --- | --- |
| Sign Surge | `flipped-hit` | A flipped part pays or takes 15 Souls |
| Drain Tax | `drain` | -0.5s |
| Forge Spark | `floors-2` | One part flips its sign. -0.25s on the next target |
| Charter Shift | `Random` | The drain moves faster on one board for 6s. -0.3s |
| Rivet Slip | `Random` | Pinball pays half for 4s |

**Phase 2: High-Voltage Assembly.** The drain doubles, or doubles twice in Homecoming.

| Cycle | Lasts | Then | Rule |
| --- | --- | --- | --- |
| Circle Hex-again | 8s | `rule-shift` | All Boons and Charms are switched off. |
| RuleShift | 18s | `circle-hex-again` or `rule-shift` | Side games change their rules: chess pieces swap moves, pockets move, parts change value. |

| Intervention | Trigger | Effect |
| --- | --- | --- |
| Socket Jam | `jam` | One more ambient for 5s |
| Pocket Shuffle | `drain` | A Pool pocket moves. -0.3s |
| Arc Weld | `Random` | The ball jitters for 4s. -0.3s |
| Quota Audit | `score-beat` | The drain runs 25% faster for 4s. -0.25s |
| Meltdown Trim | `expire` | The next wave has 0.4s less |

### NN

**Phase 1: Bazaar of Lies.** Your Blights are stripped. Pick one new one for each.

| Cycle | Lasts | Then | Rule |
| --- | --- | --- | --- |
| Weekend | 15s | `tuesday` | Gold auras give a Soul and a Boon. Sickly ones give a Blight. |
| Tuesday | 15s | `thursday` | Half your clicks pay nothing, and Blights grow or change every 4s. |
| Thursday | 15s | `weekend` | 1.5x damage and 1.75x Souls. A Boon and a Blight switch off for 3s at a time. |

| Intervention | Trigger | Effect |
| --- | --- | --- |
| Just a Little Off the Top | `Random` | Your Souls are draining. Click SOULS BANKED 3 times |
| Pawned Clue | `Random` | One scanner axis is hidden for 5s. -0.25s |
| Ledger Audit | `clean-3` | Your next Souls arrive 5s late. -0.25s |
| Static Bargain | `Random` | The scanner fades in and out for 4s. -0.3s |
| Debt Ripple | `corruption` | -0.35s |

**Phase 2: Crawling Chaos.** Your inventory is shuffled and the scanner is blank.

| Cycle | Lasts | Then | Rule |
| --- | --- | --- | --- |
| Monday | 15s | `wednesday` | Clicks pay nothing, clues take 2 misclicks, and a Blight grows every 2s. |
| Wednesday | 15s | `friday` | Your Boons and Blights are off. Random ones take their place. |
| Friday | 15s | `monday` | Double damage, triple Souls. A Boon switches off every 5s. |

| Intervention | Trigger | Effect |
| --- | --- | --- |
| Pay to Win | `last-second` | One way out, or go again |
| Down Payment | `Random` | 100 Souls, or a Heart |
| Wild Reroll | `disable` | -0.5s |
| Facet Veil | `Random` | The clues are shuffled for 5s. -0.35s |
| Covenant Break | `heart` | The next wave has 0.7s less |

### Azathoth

**Phase 1: Alternating Court.** Two bosses at a time, changing every 5s.

| Intervention | Trigger | Effect |
| --- | --- | --- |
| Pair Swap | `rotate` | A new pair of bosses |
| Cross-Pool Volley | `volley` | A trick from any boss |
| Cohort Bleed | `partial-clear` | -0.35s |
| Mirror Slip | `misclick` | The clue flickers for 4s |
| Court Debt | `corruption` | One more ambient for 5s |

**Phase 2: Tri-Patron Convergence.** Three bosses at a time, changing every 10s.

| Intervention | Trigger | Effect |
| --- | --- | --- |
| Trio Shift | `rotate` | A new trio of bosses |
| Twin Barrage | `volley` | Two tricks from any boss |
| Stack Overload | `cycle-end` | -0.3s |
| Ransom Echo | `closing` | The clue goes blank for a moment |
| Fracture Lock | `heart` | Pins and drifts last 3s longer |

**Phase 3: Blind Idiot Apogee.** All six bosses at once.

| Intervention | Trigger | Effect |
| --- | --- | --- |
| Apogee Mesh | `rotate` | More cycles join in |
| Hyper-Volley | `volley` | Two tricks from any boss |
| Viewport Whiplash | `flip` | The chamber turns over |
| Entropy Tax | `stacked` | New targets have 0.4s less |
| Final Tithe | `last-second` | One last toll |

When StD, OddOut, and EyeSpy overlap, the canonical composition resolver assigns spatial spawning to StD, outlier selection to OddOut, and scanner/click-damage behavior to EyeSpy. `modeCompositionHas` is the shared UI/runtime query for composed layers.

EyedSpiral is a directly offerable, globally scoped Rare Blight (cap x3, no Soul cost) that activates EyeSpy without requiring Nyarlathotep as the selected cult. Its ordinary misclick cadence is MAIN → SUB → COLOR, with per-target clue reset; each Heart loss clears corruption and clue progress. Its EyeSpy layer composes through the same resolver with StD and OddOut, retaining spatial/outlier ownership and multi-target scanner cards. DraftManager applies mechanic/minigame/boss/hazard prerequisite filters to standard, forced, and priced offers, with explicit scanner and autoclicker exemptions. Court Crier is available in native timed-clue cults, or when an existing scanner-disruption Blight (including Static Flicker) is held.

Please Hold renders a circular progress ring attached to the target's live position and visual size. Its per-target progress persists when the pointer is released or leaves the target. Each bubble layer starts a new hold interval, so a continuous press can pop consecutive layers; clearing the final layer ends the hold.

## Cult lock

A run's `cultId` is set when it starts and saved with it. Rounds, shops, boss phases, mid-round shops and loading a save all keep it. Only an explicit reset (`startAgain`, `To Cult Select`, Restart Run) clears it. TEST never writes one.
