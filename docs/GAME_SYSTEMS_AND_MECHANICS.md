# EyeSpiraling: Current Game Systems and Mechanics

This reference describes the behavior implemented in the repository's runtime code and configuration. It is based on `src/`, `public/`, `scripts/`, package/build configuration, and the checked-in tests; older design documents are not treated as specifications. Numbers below refer to the current defaults in `src/config/GameConfig.ts` unless stated otherwise.

## Runtime architecture

The application mounts Preact's `App` from `src/main.tsx`. `App` owns the user-facing run flow and connects the independent campaign, round, boss, Homecoming, modifier, and Pinball models. `RoundEngine` owns field entities, heart and Soul changes, the two round timers, scanner state, click resolution, and callbacks to the outer run systems. `BossEngine`, `CampaignManager`, `GauntletManager`, `DraftManager`, and `PinballWidget` each own their respective state. React-style UI state is a rendered snapshot of those models; the game rules live in the models.

`GameStateMachine` defines allowed transitions among `TITLE`, `CULT_SELECT`, `ROUND_ACTIVE`, `ROUND_ENDING`, `SHOP`, `DRAFT`, `RESET`, boss and Gauntlet states, and endings. `App` calls it through `transitionTo`; illegal transitions throw. Its optional timer-freeze integration is not connected to the app's `RoundEngine` timer manager: the app's animation loop advances the engine while it exists and the menu is not paused. A completed or failed engine stops its own round updates by status. The menu pause is a separate `paused`/`pausedRef` gate that suppresses simulation ticks and gameplay clicks.

### Simulation and timers

The app uses `requestAnimationFrame` and advances gameplay in fixed 16 ms steps. Each frame contributes at most 100 ms to the accumulator, limiting catch-up after a stalled frame. A step ticks the round, boss, Gauntlet, and Pinball models. The game can therefore update the same real-time interval in fixed increments rather than using variable-step gameplay updates.

`TimerManager` stores channels with a kind, remaining and total duration, freeze state, and optional expiry callback. `RoundEngine` uses a `round` channel and a `target-shrink` channel. The round channel ends the round; the target channel expires the current target/pair, removes it, costs a Heart, and spawns a replacement if play continues. Ambient entities have individual elapsed/lifetime fields updated by the round tick rather than timer channels. Boss and Gauntlet clocks are separate counters ticked by `App`.

Target and ambient entities grow from scale 1 to the configured maximum scale 2 as their respective lifetime elapses. `RoundEngine` updates their hitbox dimensions to their current visual scale. Targets have z-index 100 and ambient hitboxes z-index 0; raycasting checks targets before other entities. After a target is excised, a click absorber covers its former hitbox for the 200 ms input grace period so an immediate second click is absorbed instead of hitting an overlapping entity.

### Field, rendering, and input

`RitualCanvas` draws the arena grid, OpenMoji assets, target bubbles, squid/octopus markers, split-field divider, and (when enabled) coral chains. Canvas dimensions follow the element's `ResizeObserver` size and device pixel ratio. `fieldBackground.ts` selects a theme color (Lilith `#09090b`, Cthulhu `#237040`, TECH `#f5f5f0`, Hastur `#e9c632`, Brotherhood `#234d9a`, Nyarlathotep `#a92935`, Homecoming `#693493`) and can invert it based on catalog color tags or sampled asset pixels to improve contrast. The catalog and assets are loaded from `/data/emoji_catalog.json` and `/assets/openmoji/...`; assets are registered by uppercase hexcode in `AssetRegistry`.

Field clicks are converted from canvas screen coordinates to local canvas coordinates and passed to `RoundEngine.clickAt`. The raycaster returns target, ambient, absorbed, or miss. Misses and absorbed clicks have no gameplay effect. Clicking a target resolves the active target (or its Fecundity copy); clicking a non-tentacled ambient entity normally costs a Heart, subject to the active OddOut and God-Machine rules below. Cthulhu Phase 2 canvas clicks within 12 px of a drawn coral segment are sent to the coral/Heart handler instead of hit-testing an icon.

Sudden hazards use a faint 30%-opacity field preview for 500 ms before activation. Tentacle overlays, PointOut arrows, Imposter copies, and Mirror Mirage phantoms ignore clicks during the preview; Corralling line hits, Corner Tendril repositioning, and Machine laser cursor corruption also remain inactive until the warning has ended. Corralling selects horizontal or vertical paths, adding diagonal paths at maximum stack.

Ambient entities spawn at round start and on a random 350–1,600 ms cadence while space remains; their lifetime is 6–8 seconds. Each new target also has a 35% chance to cause an additional untied ambient spawn. These general spawns are not owned by a target and are not removed when it is excised or expires. Lilith may add a Fecundity ambient duplicate with `ambientCopyOfEntityId` metadata; the runtime does not bind it to a target. TECH ambient icons are mirrored into the other half and the two visible mirror hitboxes are removed together on click. At most 14 ambient entities are stored; in the split TECH field, capacity checks reserve two entity slots for each mirrored spawn.

With W4Y active alongside Spot the Difference, the chamber is divided on both the horizontal and vertical center axes. Three target segments occupy three quadrants; each is positioned as a reflection of the source target across those axes, leaving the fourth quadrant as the target-free segment. Ambient emojis mirror into corresponding positions in all four quadrants, with grouped hitboxes removed together. Mirror Mirage phantoms and Imposter Im🍝 copies independently roll a 50% chance to use an emoji different from the active target; the other half retain the target emoji.

## Standard round loop, Hearts, and Souls

A standard round lasts 48 seconds and gives each target a 10-second shrink window. A round starts with one target and invokes four initial ambient spawns. In a TECH split field, each ambient spawn is mirrored across the center, so the snapshot contains both instances. Every target expiry costs one Heart and starts another target. Reaching zero Hearts ends the encounter immediately with a Bad End. Reaching the round timer with the encounter still active completes the round.

There are three Hearts per new `RoundEngine`. The campaign and Gauntlet launch a new engine for every round, so the engine resets Hearts to the configured maximum at each round start. Hearts do not carry over between rounds. A normal target excision awards one Soul. The shared `SoulWallet` is passed from `App` to each successive engine, so Banked Souls persist through campaign rounds, shops, bosses, and Homecoming transitions unless a specific flow spends or refunds them. The ready field prompt currently says “FIRST ROUND · NO CULT EFFECTS,” but `startRound` activates the selected patron's mechanic immediately; the prompt is not a rule.

Ambient clicks ordinarily cost one Heart. A blank miss has no effect. Nyarlathotep's active EyeSpy mechanic changes an ordinary misclick into one-third corruption; every third such failure removes one Heart and resets corruption. An expired target still costs a full Heart directly. Corruption is also shown on the currently endangered Heart in Vital Signs.

Two special ambient rules are active:

- **OddOut:** While the active Hastur mechanic has a cluster, ambient entities from the currently shared category set cost a Heart when clicked. A lingering ambient from an earlier cluster that no longer matches the current set is removed and deducts 100 ms from the target timer instead.
- **God-Machine Phase 2:** In a TECH boss encounter during Phase 2, clicking an ambient emoji whose normalized hexcode identity matches the current target (skin-tone and presentation codepoints removed) removes that ambient and deducts 100 ms from the target timer. Other ambient clicks cost a Heart.

The scanner's target window is the current `target-shrink` remainder. Target expiry advances the target and its timer; a leeway deduction changes only that target timer, not the overall round clock.

## Campaign progression and economy

The campaign manager runs five standard rounds for the selected patron. Round completion opens a shop/intermission. Continuing from the fifth shop launches that patron's boss encounter. Boss victory enters `GOOD_END`; boss failure enters `BAD_END`. The good-end UI offers a return to selection and Homecoming.

`GameConfig` declares total-active-after-round values `[0, 1, 3, 6, 10]` and a per-shop draft curve `[0, 1, 2, 3, 4]`. The current `CampaignManager` reads the latter: shops after rounds 1–4 require 1, 2, 3, and 4 Hazard picks respectively; the round-5 shop has no required picks before the boss. The total-active-after-round array is not consumed by current runtime code. The app blocks campaign continuation until required picks are taken.

Souls are fungible integer balances in `SoulWallet`. The starting balance is zero. `RoundEngine` adds Souls on target hits/excisions and Pinball milestones; modifier prices and the canonical Boon and Blight definitions are maintained in `attached_assets/docs/eyespiraling_boons_and_blights_spec_v3.md`. Souls persist through normal campaign progression.

### Shop, drafts, inventory, and modifier scope

`ModifierHooks.ts` defines the extension interfaces for `GLOBAL`, `CULT_SPECIFIC`, `GOD_SPECIFIC`, and `SCANNER` scopes and the six canonical tiers (`Common` through `Ancient`). `ModifierCatalog.ts` exposes separate canonical Boon and Blight catalogs; `DraftManager` and `ShopEngine` filter those typed pools separately. The current catalogs contain no Dud or placeholder modifiers.

Boons are held in a Boon inventory and Blights in a separate inventory; each modifier carries its own canonical stack cap. A `DraftManager` also tracks temporary Blights attached to a specific intruder id; resolving that intruder removes its temporary Blights. Permanent and temporary Blights are exposed together by `inventory()`, but the Vital Signs display formats permanent entries in square brackets and temporary entries in parentheses.

During Nyarlathotep Phase 1, the app enables 15 required Dud Hazard picks and makes the required Dud Boon reselection controls available. The shared `GameConfig` threshold drives the shop counter and progress labels. In Phase 2, BossEngine emits inventory-randomization events and the app randomizes inventory on entry and every 10 seconds. Because the current offer pool contains only Duds, these randomizations do not change item identity.

Nyarlcoleptic's within-round shops use current-round elapsed progress, independently of campaign progress. For `n` stacks, milestones occur at `i / (n + 1)` for each `i` from 1 through `n` (one stack at 1/2, two at 1/3 and 2/3, three at 1/4, 2/4, and 3/4). Crossed milestones are queued and fired once even when a simulation tick advances across more than one. They are suppressed at round completion, where the ordinary end-of-round shop runs without a second Nyarlcoleptic shop layered over it. The regular Nyarlcoleptic shop generation and modifier effects are preserved.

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

Some configuration fields are not wired into current behavior. In particular, `nyarlathotepReducedClusterSize` is not used when building an OddOut cluster; the runtime uses the configured cluster size of 7. The `tentacledAmbientChance` setting likewise does not gate overlays: `ensureTentacledOverlays` fills a minimum count deterministically.

## Patron boss encounters

Every campaign boss encounter uses a 100-second round and 7-second base target expiry. Boss phase 1 begins with 100 seconds remaining; Phase 2 starts at 50 seconds remaining. BossEngine's general `overdrive` flag also begins at 50 seconds remaining. Phase progression is timer-based, not based on intruder count. The round timer determines encounter success/failure; all encounters end in Bad End when Hearts reach zero. BossEngine phase and overdrive events are emitted, but the UI does not subscribe to those events as a general phase banner or animation system. The visual effects below are the runtime/UI changes actually wired.

| Boss | Runtime and Phase 2 behavior | Visible/current UI effect |
| --- | --- | --- |
| **Lilith** | Phase 1 intruder spawns receive one temporary Blight selected from the eligible pool per spawned target/copy. Phase 2 can produce two permanent Blights per new spawn. Eligibility excludes Blights at their current stack cap. | Blight inventory marks temporary entries with parentheses; permanent entries use brackets. |
| **Cthulhu** | During Cthulhu boss and Homecoming Cthulhu rounds, tentacle overlays are active from Phase 1. A minimum of five active entity overlays is maintained; each overlay lasts 1 second and the entity is immune to another for 2 seconds. Tentacled target clicks or ambient clicks send squid/octopus markers to the Heart instead of normal resolution. If a marker lands while the Heart already has one, one Heart is removed and the marker state clears. | Squid/octopus sprites appear on affected field icons and Heart. In Phase 2, coral chains connect tentacled icons; clicking within the chain tolerance invokes the Heart overlay rule. Directly clicking the Heart clears its marker without costing a Heart. |
| **The God-Machine (TECH)** | Phase 2 provides directional target information only; a matching monochrome ambient lookalike gets the 100 ms target-window deduction. | The ritual field uses black OpenMoji line-art rendering for TECH boss phases. In Phase 2 the scanner is directional only. Homecoming TECH Phase 2 also applies a CSS `blur(1px)` to the canvas and shows the `POINTS` Soul counter. The configured puzzle rows/columns are not used by the current UI. |
| **Hastur** | The OddOut cluster remains the cult mechanic. Boss scanner emoji is selected from the cluster's shared main category and prioritizes an emoji absent from the active cluster. Phase 1 scanner window is 5 seconds; Phase 2 is 1 second. In Homecoming Phase 1 the window is 3 seconds; Homecoming Phase 2 is blank. | Boss scanner shows the clue emoji rather than taxonomy tags. Homecoming Phase 2 scanner is blank. |
| **Dagon (Brotherhood boss)** | Starts with 200 Pinball points. Phase 1 adds 100 points per target excision and drains at 50 points/sec. Phase 2 drains at 100 points/sec in a normal boss encounter and 200 points/sec when BossEngine is in Homecoming mode. | Brotherhood Pinball is shown; score and active/cooldown state update while the encounter runs. |
| **Nyarlathotep** | Phase 1 enables the 15-pick Hazard requirement. Phase 2 randomizes inventory on entry and every 10 seconds in App. | Scanner is blank in Phase 2. The inventory/reselection controls appear during the encounter as needed. |

The live UI does not currently implement the configured God-Machine 3×3 puzzle, the configured `blurStrength` value (the Homecoming style uses a fixed 1 px CSS blur), the Dagon “other minigame” multipliers, or generalized visual reactions to BossEngine overdrive events. These values should not be read as active gameplay merely because they exist in configuration.

## Homecoming, Final Gauntlet, and endings

Homecoming can be opened from the ready patron selector or after the standard campaign's `GOOD_END`. Its setup offers a starting round from 1 through 6 and a “start in the last 50 seconds” option. Launch is blocked while the catalog is empty or the ritual field has no width. Souls carry forward from the current wallet. A fresh `GauntletManager` starts the selected round and activates the matching prefix of cult mechanics.

Each Homecoming round normally lasts 100 seconds with a 5-second target shrink window. The optional last-50-seconds start initializes the round and BossEngine with 50 seconds remaining, so Phase 2/overdrive timing is already active on entry. Homecoming round 6 completion advances to the separate Azathoth waiting state. Rounds 1–5 advance through transition/shop controls; shop Hazard pick quotas are read from `[0, 1, 2, 3, 4, 5, 0]` by completed round number. The six cults are ordered as Lilith, Cthulhu, TECH, Hastur, Brotherhood, Nyarlathotep.

Cult mechanics stack by prefix, but boss encounter behavior is tied to the round's chosen cult. For example, the Cthulhu overlay callback is supplied only on a Cthulhu boss/Homecoming round; the Cthulhu target-hit mechanic remains in later Homecoming prefixes, but its boss tentacle encounter callback is not supplied there. Similarly, Hastur boss scanner mode is enabled only when Hastur is the chosen encounter, while its OddOut cult mechanic continues through later prefixes.

Azathoth is an 180-second encounter with an 8-second base target expiry: the 7-second boss base plus a configured 1-second Azathoth bonus. All six cult mechanics are active, and modifier deltas and expiry caps are applied after that bonus. BossEngine phases transition at 120 seconds remaining (Phase 2) and 60 seconds remaining (Phase 3). Its overdrive flag is limited to Phase 3 and the final 50 seconds. When the timer completes with at least one Heart, the Gauntlet manager enters `TRUE_GOOD_END`. A zero-Heart failure or unsuccessful Azathoth completion enters `TRUE_BAD_END`. A Heart loss during an earlier Homecoming round ends the Gauntlet with its Bad End path. Ending screens offer return to patron selection; `startAgain` resets campaign, shop, boss, Gauntlet, and Pinball model references.

## Peripheral minigames and HUD

### Pinball

The Pinball model starts with the configured score supplied by App (normally 0; Dagon/Brotherhood encounter starts with 200). Left/right arrow keys or A/D, and the two UI flipper buttons, control the squid flippers. The 🤔 ball rises through a dedicated launcher channel outside the right edge of the main playfield, then releases into the field. Its compact bumpers supply the strong rebounds; walls and sloping guides have no extra bounce, while smooth flipper swings transfer velocity according to their instantaneous angular speed. Every 1,000 points produces one Soul. A ball that drains loses one Heart and starts a 3-second cooldown before automatically relaunching. Passive score drain accrues fractional points precisely; if it drains a positive score to zero, one Heart is lost, score resets to 400, and the cooldown starts.

### Bottom Scanner

`BottomScanner` can display the target emoji, taxonomy chips, OddOut shared categories, an encounter clue emoji, direction, or a blank state. Standard scanner metadata comes from the target's catalog categories; the scanner timer displays the target shrink timer. TECH hides its target icon after its 500 ms flash. Hastur and Nyarlathotep stack precedence is derived in `RoundEngine.snapshot`: Nyarlathotep's active clue takes scanner clue priority, and taxonomy display is active when Nyarlathotep or non-boss Hastur is in the stack. Attribute Lock, Blindspot, Chromatic Blindness, Sub-Tag Scramble, Blind Horizon, Scrambled Frequencies, Complete Eclipse, Directional Indication, and Static Flicker also force category mode while active. Boss Hastur switches to the timed clue-emoji display; Phase 2 blanking is handled by App. Omniscient Lens labels field emojis separately from scanner clues and reveals taxonomy in order: main at stack 1, main and sub at stack 2, and main, sub, and color at stack 3 or higher.

### Vital Signs and draggable panels

Vital Signs shows the three Heart icons, current Heart corruption, the squid/octopus Heart marker, Banked Souls, and grouped Boon/Blight inventory. Clicking a Heart slot clears the marker only. When the pause menu is open, Vital Signs stays visible and unblurred above the backdrop while other HUD pieces and scanner cards remain blurred beneath it. The top bar, Ritual Chamber, Vital Signs, contract, patron, Pinball, and footer use independent drag grips and absolute document-space anchors. A hidden placeholder preserves each panel's layout slot while its own `left`/`top` anchor moves directly in document coordinates and follows page scrolling. Page anchors persist through removal/re-add, reload, and phase updates. Scanner cards use fixed viewport coordinates, stable target-ID storage keys, and remain above page HUDs while scrolling. HUD geometry uses CSS pixels; the canvas alone uses device-pixel ratio for its backing bitmap. Scanner cards have a 260px maximum width and 420px maximum height, sharing available vertical space when multiple rows are needed. Releasing within 12 pixels of an edge snaps to it; interior drops remain at their placed coordinates. The menu's persisted HUD Collision checkbox controls peer pushing separately for document HUDs and viewport panels. Escape toggles the pause menu while leaving text entry and required Vault Lock selection alone. See `docs/HUD_LAYOUT_AND_INTERACTION.md` for the coordinate and collision model.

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

End-of-round shops rebuild their Boon and Blight offers from the active slot count on configuration; slot expansion is capped at six per category and frozen offers restore only to valid indices. This prevents phantom open slots or multi-reroll recovery. The `BLIGHT_BARGAIN` Boon grants one free shop reroll for each accepted Blight per owned stack; baseline Blight picks do not grant rerolls. Scanner 1 is a menu inspection panel shown only while hovering or focusing a Boon/Blight in Vital Signs. Other target scanners remain available during gameplay.

`RoundEngine` tracks independent cadence countdowns for Intruding Intruders, Addition's extra OddOut target groups, and Double Agent target replenishment. Each uses the active target expiry duration as its interval but advances independently of early target excision and the primary target's next-spawn event. Timed targets join the current target group and retain its existing shared shrink/expiry rules; the round status and global freeze gate their timers with the rest of active gameplay.
