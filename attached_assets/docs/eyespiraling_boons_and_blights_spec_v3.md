# EyeSpiraling — Boons & Blights Design Specification v3.0
This is the canonical Boon and Blight specification. Modifier catalog entries, runtime behavior, HUD lists, and tests must match this document. Older architecture and design references are historical where modifier details conflict.
## Canonical v3.0 — Complete 6-Tier Roster, Exact Stack Scaling, Expiry/Round-Timer Parity & Shop/Pruning Rules

---

## 1. Core System Rules, Tiers & Stacking Mechanics

- **Unified Currency (Banked Souls):** All Boon purchases, intermission rerolls/re-drafts, and Nyarlathotep start-of-fight refunds/re-drafts operate strictly on Banked Souls. Starting balance is `0`; standard target excisions award `+1` Soul; Pinball awards `+1` Soul per `1,000` points.
- **6-Tier Rarity Progression & Scaling Direction:** Modifiers advance through six discrete rarity tiers:
  - `Tier 1: Common` -> `Tier 2: Uncommon` -> `Tier 3: Rare` -> `Tier 4: Mythic` -> `Tier 5: Legendary` -> `Tier 6: Ancient`.
  - **Scaling Direction:** Boons scale progressively stronger and more beneficial at higher tiers; Blights scale progressively harsher, deadlier, and more restrictive against the player at higher tiers.
- **Standard Boon Cost Benchmarks by Tier:**
  - `Common (Tier 1)`: `4–5` Souls | `Uncommon (Tier 2)`: `7–9` Souls | `Rare (Tier 3)`: `10–13` Souls | `Mythic (Tier 4)`: `15–17` Souls | `Legendary (Tier 5)`: `20–22` Souls | `Ancient (Tier 6)`: `28` Souls. (Blights are drafted via mandatory round quotas rather than purchased, except during Nya-rcoleptic Shop / special exchanges).
- **Stack Limits by Rarity:**
  - **Common (Tier 1):** Stacks up to `x5` (`x1–x5`) across all standard gameplay encounters.
  - **Uncommon through Ancient (Tiers 2–6):** Standard stack limit of `x1–x3`. Unique run-altering capstones enforce a strict `x1` or `x2` cap as explicitly noted on each entry.
- **Codex Directive — Complete Dud Elimination:** Remove `BOON_DUD`, `BLIGHT_DUD`, and all Dud overflow/placeholder generation from the codebase (`DraftManager`, `ModifierCatalog`, shop offers, and tests), replacing them with the real 6-tier Boon and Blight catalogs.
- **Lifecycle & HUD Formatting (Vital Signs):**
  - **Temporary Blights `( ... )`:** Bound to a specific intruder ID (e.g., Lilith Phase 1 spawns, `[🌫️ Halia's Hazy Blights]`). Cleared immediately when that intruder is excised or expires, and purged at the end of Homecoming rounds. Displayed in parentheses in Vital Signs.
  - **Permanent Blights `[ ... ]`:** Persist across rounds within a standard campaign run or Homecoming gauntlet (including through Nyarlathotep's start-of-fight inventory reset). Cleared only upon run exit, Bad End, or Good/True Good End completion. Displayed in square brackets in Vital Signs.
- **Round-Based Tier Unlock Progression:**
  - **Standard Campaign (5 Rounds + Boss):** Unlocks `1` additional tier per round, beginning at Tier 2:
    - Round 1 Shop: Tiers 1–2 unlocked (`Common`, `Uncommon`).
    - Round 2 Shop: Tiers 1–3 unlocked (`Common` through `Rare`).
    - Round 3 Shop: Tiers 1–4 unlocked (`Common` through `Mythic`).
    - Round 4 Shop: Tiers 1–5 unlocked (`Common` through `Legendary`).
    - Round 5 Shop (Pre-Boss): Tiers 1–6 unlocked (`Common` through `Ancient`).
  - **Homecoming Gauntlet (6 Rounds + Azathoth):** Starts one tier lower across 6 rounds to increment evenly up to Ancient:
    - Round 1 Shop: Tier 1 only (`Common`).
    - Round 2 Shop: Tiers 1–2 (`Common`, `Uncommon`).
    - Round 3 Shop: Tiers 1–3 (`Common` through `Rare`).
    - Round 4 Shop: Tiers 1–4 (`Common` through `Mythic`).
    - Round 5 Shop: Tiers 1–5 (`Common` through `Legendary`).
    - Round 6 Shop (Pre-Azathoth): Tiers 1–6 (`Common` through `Ancient`).
- **Round 3 / Round 4 Hazard (Blight) Tier Pruning Rule:**
  - After Round 3 completes, prune the `1` lowest available Blight (hazard) tier from the hazard draft/shop pool.
  - After Round 4 completes, prune the next `1` lowest available Blight (hazard) tier from the hazard draft/shop pool.
  - After Round 4 (Round 5+ / Boss / Gauntlet continuation), stop pruning tiers so higher hazard tiers appear more commonly without removing additional tiers.
- **Draft Cadence & Required Quotas:**
  - Standard Campaign: Required Blight picks after Rounds 1–4 follow `[1, 2, 3, 4]` (`0` required after Round 5 before the Patron Boss).
  - Homecoming Gauntlet: Required Blight picks after Rounds 1–5 follow `[1, 2, 3, 4, 5]` (`0` after Round 6 before Azathoth).
- **Nyarlathotep Shop Pricing, Bundles & Encounter Reset:**
  - **Bracket Pricing Rule (`bracketFloor < offerPrice <= bankedSouls`):** Nyarlathotep inspects the player's current Banked Souls, determines the highest applicable bracket floor from `[1, 5, 10, 50, 100, ...]`, and prices/stocks Boon offers such that every item satisfies `bracketFloor < offerPrice <= bankedSouls`. (Example: At `14` Banked Souls, the active floor is `10`, so offers are priced between `11` and `14` Souls: `10 < offerPrice <= 14`).
  - **Stacked Boon Bundles (10% Discount Per Stacked Item):** To fit inside the `(bracketFloor, bankedSouls]` price window while respecting round tier caps, Nyarlathotep combines lower-tier Boons into pre-stacked bundles (`x2`, `x3`, or up to `x5` for Common) with a `10%` discount per stacked item applied to the bundle cost alongside higher-tier individual Boons.
  - **Boss Encounter Reset:** The Nyarlathotep boss encounter refunds non-permanent Boons into Banked Souls at `5` Souls each, clears ordinary inventory, preserves permanent `[ ... ]` Blights, enforces a `5`-Soul baseline balance, and triggers `10` mandatory Phase 1 Blight picks alongside Phase 2 inventory shuffles (on entry and every `10s` in Homecoming Phase 2).
  - **Shop & Active-Inventory Hover Preview, Pause/Blur Rule:** By default, the Nyarlathotep shop offers **3 Boons** and **3 Blights** simultaneously (modified additively by `(🛍️ Bazaar Expansion)`, `(⚖️ Omen Variety)`, `(🔒 Scarcity Clause)`, and `(🫣 Narrowed Fate)`, clamped to a `1`-slot minimum). Shop cards and every active Boon/Blight shown in Vital Signs preview its brief effect in the Bottom Scanner on hover/focus, replacing the purple dot ring with that modifier's emoji/icon for the preview duration. Opening the shop mid-round or during the Nyarlathotep boss encounter immediately pauses active gameplay timers and physics while applying a blur effect across the underlying game canvas until closed.
- **Expiry Timer Stacking & Flat Round-Time Rule:**
  - Any stackable Boon or Blight that adds time to an expiry timer stacks its expiry timer additions across stacks unless explicitly stated not to.
  - **Blight Expiry Timer -> Flat Round-Time Rule:** Every Blight that grants an expiry timer bonus also adds that **exact same amount of time flatly** to the overall round timer (or total phase/encounter timer), and when the Blight stacks, both its target expiry timer bonus and its flat round-timer addition stack equally across stacks (unless explicitly stated not to).
- **Additive Delta Rule (No Baseline Resets):** All modifier stat modifications must be evaluated and applied as pure additive or subtractive deltas against current running values. Stacking or combining multiple modifiers never resets an altered stat back to its hardcoded baseline value before applying subsequent adjustments.
- **"Main" and "Other" Structural Groupings:** Modifiers under each entity roster are structured into `"Main"` and `"Other"` (completely replacing prior `"Starting"` terminology) for tier weight balancing, ordered canonically: Lilith, Cthulhu, The God-Machine, Hastur, Dagon & Brotherhood, and Nyarlathotep.

---

## 2. The Four Modifier Scopes

- **`GLOBAL`:** Universal run rules—target shrink windows, click-absorber grace buffers, Heart/corruption tolerances, ambient spawn density, Soul generation, and peripheral Pinball mechanics. Available across all runs.
- **`CULT_SPECIFIC`:** Modifiers aligned with one of the six cults (Lilith / Fecundity, Cthulhu / Girly-Pop, TECH / Spot the Difference, Hastur / OddOut, Brotherhood / Pinball, Nyarlathotep / EyeSpy). Thematic modifiers are always eligible; mechanic-tied modifiers require the mechanic to be active/upcoming or granted by an inventory item.
- **`GOD_SPECIFIC`:** Modifiers aligned with a Patron Boss (Lilith, Cthulhu, The God-Machine, Hastur, Dagon, Nyarlathotep). Thematic modifiers are always eligible; boss mechanic-tied modifiers require the boss to be active/upcoming or granted by an inventory item.
- **`SCANNER`:** Modifiers altering how the Bottom Scanner displays `[MAIN]`, `[SUB]`, `[COLOR]` badges, target icons, directional indicators, or countdown rings/timers.
- **Homecoming Universal Pool Rule:** All modifiers across all four scopes (`GLOBAL`, `CULT_SPECIFIC`, `GOD_SPECIFIC`, `SCANNER`) are unconditionally eligible across all 6 rounds of Homecoming.

---

## 3. Complete Boons Roster (Main & Other)

### 3.1 Lilith Boons

- **Main — `⏳ Timecundity`** (`Scope: CULT_SPECIFIC` | `Tier: Uncommon` | `Cost: 7 Souls` | `Max Stack: x3` | `Expiry Bonus: +0.2s / +0.4s / +0.6s per active copy intruder`):
  - Grants `+0.2s` of expiry timer for every extra/copy intruder currently active on screen.
  - **What Stacks:** Adds `+0.2s` per stack (`+0.2s` at `x1`, `+0.4s` at `x2`, `+0.6s` at `x3` per copy intruder) and scales linearly with total on-screen duplicate count.
  - **What Does Not Stack:** Base trigger rule does not duplicate itself or double-count individual entities.
- **Other — `🃏 Fool's Boon`** (`Scope: CULT_SPECIFIC` | `Tier: Rare` | `Cost: 11 Souls` | `Max Stack: x3`):
  - Grants `1 / 2 / 3` temporary boons for each active intruder on spawn/wave (cleared immediately when that intruder is excised or expires).
  - **What Stacks:** Grants `+1` extra temporary boon per stack (`1` at `x1`, `2` at `x2`, `3` at `x3`) per active intruder.
  - **What Does Not Stack:** Base intruder trigger rule and entity-bound temporary lifecycle.
- **Other — `(🔁 (Un/Re)cundity)`** (`Scope: CULT_SPECIFIC` | `Tier: Common` | `Cost: 4 Souls` | `Max Stack: x5`):
  - Removes `1` target copy from the board. If removing a target copy would drop remaining target count below `1` (or `< 2` in Cult/Homecoming gauntlet play), immediately refunds this boon and its `4`-Soul purchase cost, and refreshes the Nyarlathotep shop with `+15%` Rare+ tier appearance chance and a `30%` chance for a `20%–30%` discount on a random shop item.
  - **What Stacks:** Each stack increases Rare+ tier appearance (`+15%` per stack: `15% / 30% / 45% / 60% / 75%`) and random item discount chances up to a hard `90%` cap.
  - **What Does Not Stack:** Statutory minimum target guardrails (`1` standard / `2` Cult & Homecoming) and refund cap (never refunds more than paid).
- **Other — `💰 Rumpel's Bargain`** (`Scope: GOD_SPECIFIC` | `Tier: Legendary` | `Cost: 20 Souls` | `Max Stack: x3`):
  - Grants `1` temporary boon for every active intruder on the board upon each target expiry timer completion, lasting `1 / 2 / 3` subsequent waves (or `+2.0s / +4.0s / +6.0s` duration scaling per stack).
  - **What Stacks:** Temporary boon wave duration (`1 / 2 / 3` waves) and active timer scaling (`+2.0s / +4.0s / +6.0s`).
  - **What Does Not Stack:** Base per-timer trigger behavior and `1`-boon-per-intruder baseline.
- **Other — `Twin Resonance`** (`Scope: CULT_SPECIFIC` | `Tier: Uncommon` | `Cost: 7 Souls` | `Max Stack: x3` | `Expiry Bonus: +0.5s / +1.0s / +1.5s`):
  - Excising the first Fecundity copy grants `+0.5s / +1.0s / +1.5s` back onto the shared shrink timer for the remaining copy.
  - **What Stacks:** Expiry timer additions (`+0.5s` per stack).
  - **What Does Not Stack:** Single trigger per target pair.
- **Other — `Brood Vitality`** (`Scope: CULT_SPECIFIC` | `Tier: Common` | `Cost: 4 Souls` | `Max Stack: x5`):
  - Increases starting round click-absorber grace buffer by `+50ms` per stack (`+50ms / +100ms / +150ms / +200ms / +250ms`).
  - **What Stacks:** Millisecond grace buffer (`+50ms` per stack).
  - **What Does Not Stack:** Base round start trigger.
- **Other — `Sigil Severance`** (`Scope: CULT_SPECIFIC` | `Tier: Mythic` | `Cost: 15 Souls` | `Max Stack: x3`):
  - Grants a `25% / 50% / 75%` chance to negate any newly generated temporary `( ... )` blight (whether from Lilith Phase 1 spawns, `[🌫️ Halia's Hazy Blights]`, or any other source). At max stack (`x3`), also grants a `25%` chance to negate a newly drafted or generated permanent `[ ... ]` blight.
  - **What Stacks:** Temporary blight negation chance (`+25%` per stack up to `75%`) and `x3` permanent blight negation (`25%`).
  - **What Does Not Stack:** Evaluated once per generated or drafted blight.

### 3.2 Cthulhu Boons

- **Main — `(🫧 Helping Bubble)`** (`Scope: CULT_SPECIFIC` | `Tier: Uncommon` | `Cost: 8 Souls` | `Max Stack: x3`):
  - Hovering over an intruder for `0.5s` or passing over it `3` times without clicking spawns a `10%` opacity purple ring around that intruder for `1.0s`.
  - **What Stacks:** Ring duration (`+0.5s` per stack: `1.0s / 1.5s / 2.0s`) and hover/pass sensitivity (`0.50s / 3` passes at `x1`, `0.42s / 2` passes at `x2`, `0.35s / 2` passes at `x3`).
  - **What Does Not Stack:** Hover-tracking rule itself (no duplicate rings on a single intruder).
- **Other — `🏳️‍🌈 Harpoon`** (`Scope: CULT_SPECIFIC` | `Tier: Rare` | `Cost: 12 Souls` | `Max Stack: x3`):
  - Every `5.0s / 4.0s / 3.0s`, a pride flag projectile flies across the chamber in a random line at the first target's size, piercing and destroying `1 / 2 / 3` targets through Girly-Pop bubbles before self-destructing; skips OddOut clusters.
  - **What Stacks:** Firing interval (`-1.0s` per stack: `5.0s / 4.0s / 3.0s`) and targets pierced before self-destruct (`+1` per stack: `1 / 2 / 3`).
  - **What Does Not Stack:** OddOut cluster immunity and linear flight path.
- **Other — `(👆 Pop Helper)`** (`Scope: CULT_SPECIFIC` | `Tier: Rare` | `Cost: 11 Souls` | `Max Stack: x3`):
  - Every `1.0s`, auto-clicks a bubbled target (popping `1` bubble layer) or clicks/destroys a target normally if bubbles are inactive or maxed; pierces tendrils and ignores OddOut clusters.
  - **What Stacks:** Spawns `1 / 2 / 3` staggered helpers offset by `+0.5s` per stack (`0.0s` at `x1`; `0.0s & +0.5s` at `x2`; `0.0s, +0.5s & +1.0s` at `x3`).
  - **What Does Not Stack:** Cluster avoidance and tendril piercing.
- **Other — `[🌊 From the Shallows]`** (`Scope: CULT_SPECIFIC` | `Tier: Rare` | `Cost: 10 Souls` | `Max Stack: x3`):
  - Requires Girly-Pop mechanic. `10% / 20% / 30%` chance a target spawns with `1` click left and its bubble rendered at `100%` opacity.
  - **What Stacks:** Pre-popped spawn probability (`+10%` per stack: `10% / 20% / 30%`).
  - **What Does Not Stack:** The `1`-click / `100%` opacity state rule.
- **Other — `Soap Needle`** (`Scope: CULT_SPECIFIC` | `Tier: Uncommon` | `Cost: 7 Souls` | `Max Stack: x3` | `Expiry Bonus: +0.6s / +1.2s / +1.8s`):
  - Popping a target's Girly-Pop bubble extends its remaining shrink timer by `+0.6s / +1.2s / +1.8s`.
  - **What Stacks:** Expiry timer additions (`+0.6s` per stack).
  - **What Does Not Stack:** Single extension per popped bubble.
- **Other — `Tidal Ward`** (`Scope: GOD_SPECIFIC` | `Tier: Mythic` | `Cost: 16 Souls` | `Max Stack: x3`):
  - Adds `+0.75s / +1.50s / +2.25s` to entity post-squid invulnerability duration and widens coral click tolerance.
  - **What Stacks:** Post-squid invulnerability duration (`+0.75s` per stack).
  - **What Does Not Stack:** Coral click tolerance baseline.
- **Other — `R'lyeh Benediction`** (`Scope: GOD_SPECIFIC` | `Tier: Rare` | `Cost: 11 Souls` | `Max Stack: x3`):
  - Reduces ambient target movement drift speed by `10% / 20% / 30%`.
  - **What Stacks:** Drift speed reduction (`+10%` per stack).
  - **What Does Not Stack:** Unconditional activation trigger.
- **Other — `🫧 Echo Pop`** (`Scope: CULT_SPECIFIC` | `Tier: Uncommon` | `Cost: 8 Souls` | `Max Stack: x3` | `Expiry Bonus (Unbubbled): +0.3s / +0.6s / +0.9s`):
  - Popping a target's bubble sends a faint ripple to the nearest non-decoy target, reducing its remaining bubble clicks by `1` (or adding `+0.3s / +0.6s / +0.9s` if unbubbled).
  - **What Stacks:** Ripple radius (`+20%` per stack) and unbubbled bonus expiry time (`+0.3s` per stack).
  - **What Does Not Stack:** Single ripple per popped bubble.
- **Other — `🫧 Overpressure`** (`Scope: CULT_SPECIFIC` | `Tier: Rare` | `Cost: 11 Souls` | `Max Stack: x3`):
  - Unpopped bubbles swell larger, expanding the target's clickable hitbox size by `+15% / +30% / +45%`.
  - **What Stacks:** Hitbox expansion scaling (`+15%` per stack).
  - **What Does Not Stack:** Swell threshold trigger logic.

### 3.3 The God-Machine Boons

- **Main — `(👁️ Test)`** (`Scope: CULT_SPECIFIC` | `Tier: Rare` | `Cost: 11 Souls` | `Max Stack: x3`):
  - Targets only spawn on one half-side of the screen; the active side switches randomly every `1.0s` (`1.00s / 1.25s / 1.50s` cadence leeway across stacks), and emojis left on the inactive side expire naturally without extra penalty.
  - **What Stacks:** Side-switch cadence breathing room (`+0.25s` per stack) and clearance leeway.
  - **What Does Not Stack:** Single-side spawn constraint.
- **Other — `🧩 ReCaptcha`** (`Scope: CULT_SPECIFIC` | `Tier: Uncommon` | `Cost: 8 Souls` | `Max Stack: x3`):
  - Places emojis into a `10x10` grid in the ritual chamber so each spawns in a tiled square for readability (`+15% / +30% / +45%` cell padding/margin snap polish).
  - **What Stacks:** Grid cell readability padding and snap polish (`+15%` per stack).
  - **What Does Not Stack:** `10x10` grid layout structure.
- **Other — `(🧠 Human Machine Learning)`** (`Scope: GOD_SPECIFIC` | `Tier: Mythic` | `Cost: 16 Souls` | `Max Stack: x3`):
  - Protects against a Heart-losing mistake and enters a `20s` cooldown (`20s / 16s / 12s` across stacks; grants `+1` additional protection charge per round at `x3`).
  - **What Stacks:** Cooldown reduction (`-4s` per stack) and extra charge at `x3`.
  - **What Does Not Stack:** One Heart protected per trigger.
- **Other — `[❄️ Kelvinsecond]`** (`Scope: GOD_SPECIFIC` | `Tier: Legendary` | `Cost: 20 Souls` | `Max Stack: x3` | `Freeze Duration: 2.0s / 3.0s / 4.0s`):
  - `0.1s` before any target would expire, freezes all targets and expiry timers (growth/shrinkage) for `2.0s / 3.0s / 4.0s` (or until active targets are cleared) with `❄️` overlays; `10s` base cooldown.
  - **What Stacks:** Freeze duration (`+1.0s` per stack: `2.0s / 3.0s / 4.0s`).
  - **What Does Not Stack:** `0.1s` pre-expiry trigger and `10s` cooldown.
- **Other — `Calibration Flash`** (`Scope: CULT_SPECIFIC` | `Tier: Common` | `Cost: 5 Souls` | `Max Stack: x5`):
  - Extends post-spawn scanner flash window by `+150ms` per stack (`+150ms / +300ms / +450ms / +600ms / +750ms`).
  - **What Stacks:** Millisecond flash window (`+150ms` per stack).
  - **What Does Not Stack:** Post-spawn flash trigger point.
- **Other — `Monochrome Lens`** (`Scope: GOD_SPECIFIC` | `Tier: Rare` | `Cost: 12 Souls` | `Max Stack: x3`):
  - Reduces Phase 2 monochrome lookalike leeway deduction from `0.10s` to `0.05s / 0.02s / 0.00s`.
  - **What Stacks:** Penalty deduction reduction (`-0.05s / -0.08s / -0.10s`).
  - **What Does Not Stack:** Lookalike matching scope.
- **Other — `🧭 Quadrant Lock`** (`Scope: CULT_SPECIFIC` | `Tier: Rare` | `Cost: 12 Souls` | `Max Stack: x2`):
  - When the screen is split into halves or 4-way quadrants, highlights the quadrant containing the highest concentration of valid targets for `1.2s / 1.8s` whenever spawns shift.
  - **What Stacks:** Highlight duration (`+0.6s` per stack: `1.2s` at `x1`, `1.8s` at `x2`).
  - **What Does Not Stack:** Quadrant concentration calculation.

### 3.4 Hastur Boons

- **Main — `[🏠 Home Ward]`** (`Scope: GOD_SPECIFIC` | `Tier: Rare` | `Cost: 12 Souls` | `Max Stack: x3`):
  - Ending/keeping `> 2` Hearts in a round grants `+50` Banked Souls for the shop; dropping below `1` Heart immediately grants an extra emergency Heart (`1 / 2 / 3` wards per run) and disables the `+50` Soul payout for that round.
  - **What Stacks:** Low-Heart emergency ward charges (`+1` per stack: `1 / 2 / 3` per run).
  - **What Does Not Stack:** `> 2` Hearts / `< 1` Heart threshold logic and `+50` Soul payout amount.
- **Other — `🏹 SpotOut`** (`Scope: CULT_SPECIFIC` | `Tier: Uncommon` | `Cost: 8 Souls` | `Max Stack: x3`):
  - Once half the expiry time remains, spawns arrows at `0%` opacity growing to `100%` by expiry, pointing directly toward every valid target and strictly ignoring decoys and ambients (`+25% / +50% / +75%` opacity ramp speed and `-10% / -20% / -30%` spawn distance per stack).
  - **What Stacks:** Opacity growth speed (`+25%` per stack) and closer spawn distance (`-10%` per stack).
  - **What Does Not Stack:** Valid-target-only aiming rule and `50%` remaining expiry trigger.
- **Other — `(➗ Division)`** (`Scope: CULT_SPECIFIC` | `Tier: Uncommon` | `Cost: 8 Souls` | `Max Stack: x3`):
  - Halves decoy cluster count, or has a `20%` initial chance to add `+25%` more cluster amount instead (`20% / 15% / 10%` bonus cluster odds across stacks).
  - **What Stacks:** Halving consistency increases and bonus cluster odds shrink by `-5%` per stack (`20% -> 15% -> 10%`).
  - **What Does Not Stack:** Binary split between halving and bonus roll.
- **Other — `[⚡ Chain Lightning]`** (`Scope: GOD_SPECIFIC` | `Tier: Mythic` | `Cost: 17 Souls` | `Max Stack: x3`):
  - Has a `20% / 35% / 50%` chance to link up to `3 / 5 / 7` active valid targets with a stretched lightning emoji. A link requires at least `2` targets, or `3` at `x3`. Clicking any linked target excises every target in that chain at once.
  - **What Stacks:** Trigger chance (`+15%` per stack) and maximum linked targets (`+2` per stack).
  - **What Does Not Stack:** Chain trigger requires enough active valid targets for its minimum chain size.
- **Other — `Outlier Intuition`** (`Scope: CULT_SPECIFIC` | `Tier: Rare` | `Cost: 11 Souls` | `Max Stack: x3`):
  - Reduces OddOut cluster size by `-1 / -2 / -3` decoys.
  - **What Stacks:** Decoy deduction (`-1` per stack).
  - **What Does Not Stack:** OddOut cluster layout logic.
- **Other — `Thespian's Grace`** (`Scope: CULT_SPECIFIC` | `Tier: Uncommon` | `Cost: 8 Souls` | `Max Stack: x3` | `Expiry Bonus: +0.5s / +1.0s / +1.5s`):
  - `10% / 20% / 30%` chance on excision to trigger an immediate Bottom Scanner clue refresh pulse and grant `+0.5s / +1.0s / +1.5s` to active target expiry timers.
  - **What Stacks:** Trigger probability (`+10%` per stack) and expiry timer additions (`+0.5s` per stack).
  - **What Does Not Stack:** Clue refresh flash animation.
- **Other — `Court Crier`** (`Scope: GOD_SPECIFIC` | `Tier: Mythic` | `Cost: 16 Souls` | `Max Stack: x3`):
  - Extends boss clue emoji display timer before expiry reset by `+0.75s / +1.50s / +2.25s`.
  - **What Stacks:** Display timer additions (`+0.75s` per stack).
  - **What Does Not Stack:** Clue reset trigger format.
- **Other — `🕯️ Whispering Decoy`** (`Scope: CULT_SPECIFIC` | `Tier: Uncommon` | `Cost: 9 Souls` | `Max Stack: x3`):
  - In OddOut clusters, one decoy faintly pulses with a soft tint for `0.6s / 0.9s / 1.2s` on spawn—never the target and never a Double Agent.
  - **What Stacks:** Pulse duration (`+0.3s` per stack: `0.6s / 0.9s / 1.2s`).
  - **What Does Not Stack:** Target and Double Agent exclusion.

### 3.5 Dagon & Brotherhood Boons

- **Main — `(TBD — Cult Boon) / [TBD — God Boon]`** (`Scope: CULT_SPECIFIC / GOD_SPECIFIC` | `Tier: Rare` | `Cost: 11 Souls` | `Max Stack: x3`): `[Reserved placeholder slot — do not generate Duds]`.
  - **What Stacks:** Listed effect scales exactly as specified above at each stack, up to `x3`.
  - **What Does Not Stack:** Trigger timing and interaction rules remain single-instance unless the listed effect explicitly says otherwise.
- **Other — `(TBD — Cult Boon) / [TBD — God Boon]`** (`Scope: CULT_SPECIFIC / GOD_SPECIFIC` | `Tier: Rare` | `Cost: 11 Souls` | `Max Stack: x3`): `[Reserved placeholder slot — do not generate Duds]`.
  - **What Stacks:** Listed effect scales exactly as specified above at each stack, up to `x3`.
  - **What Does Not Stack:** Trigger timing and interaction rules remain single-instance unless the listed effect explicitly says otherwise.

### 3.6 Nyarlathotep Boons

- **Main — `(🏷️ Demand of Karen's)`** (`Scope: GOD_SPECIFIC` | `Tier: Rare` | `Cost: 12 Souls` | `Max Stack: x3`):
  - Grants a `50%` discount on the first `1 / 2 / 3` items bought at the Nyarlathotep shop.
  - **What Stacks:** Discounted item purchase slots (`+1` slot per stack: `1 / 2 / 3` slots).
  - **What Does Not Stack:** `50%` discount rate (never `100%` free).
- **Other — `(👥 Group Mentality)`** (`Scope: CULT_SPECIFIC` | `Tier: Uncommon` | `Cost: 8 Souls` | `Max Stack: x3`):
  - Targets spawn closer together—within at most `50% / 25% / 12.5%` of the ritual chamber's length (clamped to minimum collision separation).
  - **What Stacks:** Halves max spawn dispersion distance per stack (`50% -> 25% -> 12.5%`).
  - **What Does Not Stack:** Chamber-length cap and minimum separation clamp.
- **Other — `🧶 Yarnball`** (`Scope: CULT_SPECIFIC` | `Tier: Legendary` | `Cost: 22 Souls` | `Max Stack: x3`):
  - A bouncing `🧶` yarnball clicks a target emoji or chamber wall on impact and attaches a tether (`1 / 2 / 3` simultaneous tethers; `+15% / +30% / +45%` movement speed); passing a moving tether through a target clicks it and snaps the tether.
  - **What Stacks:** Max simultaneous tethers (`+1` per stack: `1 / 2 / 3`) and projectile speed (`+15%` per stack).
  - **What Does Not Stack:** Single yarnball projectile.
- **Other — `Lucid Anchor`** (`Scope: GLOBAL` | `Tier: Rare` | `Cost: 12 Souls` | `Max Stack: x3`):
  - Reduces misclick corruption buildup by `-1/12` Heart per stack (down to a `1/6` Heart minimum: `1/4` Heart at `x1`, `1/6` Heart at `x2` and `x3`).
  - **What Stacks:** Corruption mitigation (`-1/12` Heart per stack).
  - **What Does Not Stack:** `1/6` Heart minimum clamp floor.
- **Other — `Black Pharaoh Favor`** (`Scope: GOD_SPECIFIC` | `Tier: Rare` | `Cost: 11 Souls` | `Max Stack: x3`):
  - Awards `+1 / +2 / +3` bonus Banked Souls at the end of each completed round.
  - **What Stacks:** End-of-round Soul payout (`+1` Soul per stack).
  - **What Does Not Stack:** Round completion trigger timing.
- **Other — `Vault Lock`** (`Scope: GOD_SPECIFIC` | `Tier: Legendary` | `Cost: 22 Souls` | `Max Stack: x1`):
  - **What Does Not Stack:** Trigger timing and interaction rules remain single-instance unless the listed effect explicitly says otherwise.
  - Preserves up to `10` Banked Souls and `1` chosen Boon through Nyarlathotep's start-of-fight reset.
  - **What Stacks:** Strict `x1` cap; does not stack.
- **Other — `[👁️ The Unblinking Eye]`** (`Scope: GOD_SPECIFIC` | `Tier: Legendary` | `Cost: 21 Souls` | `Max Stack: x3`):
  - When a target is near expiry, a staring eye icon watches `1 / 2 / 3` active targets at a time, rotated to look directly toward that target; clicking the staring eye clears the target while inflicting `1/3` Heart corruption, whereas clicking the target it looks at restores `1/3` Heart corruption (overflowing onto the next damaged/corrupted Heart until full health).
  - **What Stacks:** Concurrent watched targets (`+1` per stack: `1 / 2 / 3`).
  - **What Does Not Stack:** `1/3` Heart trade-off and cross-Heart restoration overflow rule.
- **Other — `(🛍️ Bazaar Expansion)`** (`Scope: GOD_SPECIFIC` | `Tier: Rare` | `Cost: 12 Souls` | `Max Stack: x3`):
  - Increases the number of Boon slots offered in the shop by `+1 / +2 / +3` (`4 / 5 / 6` Boon slots).
  - **What Stacks:** Extra Boon shop slots (`+1` per stack).
  - **What Does Not Stack:** Base `3`-Boon layout.
- **Other — `(⚖️ Omen Variety)`** (`Scope: GOD_SPECIFIC` | `Tier: Uncommon` | `Cost: 8 Souls` | `Max Stack: x3`):
  - Increases the number of Blight slots offered in the shop by `+1 / +2 / +3` (`4 / 5 / 6` Blight slots) without changing mandatory Blight pick quotas.
  - **What Stacks:** Extra Blight shop slots (`+1` per stack).
  - **What Does Not Stack:** Mandatory Blight pick count per round.
- **Other — `💤 Nya-rcoleptic Shop`** (`Scope: GOD_SPECIFIC` | `Tier: Rare` | `Cost: 12 Souls` | `Max Stack: x3`):
  - Pauses active gameplay and opens a freshly rolled Boon-only shop at scheduled run intervals: halfway through the run (`1/2`) at `x1`, every `1/3` of the way at `x2`, and every `1/4` of the way at `x3`. It has `0` Blight/Hazard slots and `0` required Blight picks, regardless of a prior intermission shop. It offers `1 / 2 / 3` Heart recovery items at `x1 / x2 / x3`; each costs `10` Banked Souls and restores `+1` full Heart, clearing active corruption and clamping restored Hearts to the current run maximum (normally `3`, or `2` with Fragile Vessel). Each offer slot can be bought once per shop opening. A slot is enabled only while the player has at least `10` Souls, has not bought that slot in this opening, and is below maximum Hearts. Active gameplay timers and physics remain paused until the overlay closes.
  - **What Stacks:** Trigger cadence (`1/2` at `x1` -> `1/3` at `x2` -> `1/4` at `x3`) and Heart recovery offer slots (`+1` per stack: `1 / 2 / 3`). Each slot has the same `10` Soul price and `+1` Heart effect.
  - **What Does Not Stack:** Shop widget overlay format and pause/blur behavior.

---

## 4. Complete Blights Roster (Main & Other)
*(Note: Every Blight below with an Expiry Bonus also adds that exact same scaled duration flatly to the overall round/phase timer.)*

### 4.1 Lilith Blights

- **Main — `(👥 Intruding Intruders)`** (`Scope: CULT_SPECIFIC` | `Tier: Rare` | `Max Stack: x3` | `Expiry & Flat Round-Timer Bonus: +1.0s / +2.0s / +3.0s`):
  - Adds `+1` extra distinct intruder per stack sharing the expiry timer like a copy, with its own emoji, name, and categories; Bottom Scanner displays both targets' images and categories separated by `'/'` and strictly suppresses inactive indicators.
  - **What Stacks:** Extra distinct intruders (`+1` per stack), `'/'` delimiters, target expiry timer (`+1.0s` per stack), and flat round timer (`+1.0s` per stack).
  - **What Does Not Stack:** Shared timer synchronization.
- **Other — `🃏 Fool's Blight`** (`Scope: GOD_SPECIFIC` | `Tier: Mythic` | `Max Stack: x3`):
  - Grants `1 / 2 / 3` permanent `[ ... ]` blights every target expiry timer completion.
  - **What Stacks:** Permanent `[ ... ]` blight grants per expiry (`+1` per stack: `1 / 2 / 3`).
  - **What Does Not Stack:** Core permanent blight rule and single evaluation per expiry event.
- **Other — `(😈 Loki's 2 Cents)`** (`Scope: CULT_SPECIFIC` | `Tier: Common` | `Max Stack: x5` | `Expiry & Flat Round-Timer Bonus: +0.3s / +0.6s / +0.9s / +1.2s / +1.5s`):
  - Adds `+2` copy emojis per stack (`+2 / +4 / +6 / +8 / +10`), activates Fecundity if inactive, and adds `+0.3s` per stack to target expiry and flat round timers.
  - **What Stacks:** Copy emojis (`+2` per stack), target expiry timer (`+0.3s` per stack), and flat round timer (`+0.3s` per stack).
  - **What Does Not Stack:** One-time Fecundity activation.
- **Other — `[🌫️ Halia's Hazy Blights]`** (`Scope: CULT_SPECIFIC` | `Tier: Uncommon` | `Max Stack: x3`):
  - Generates `1 / 2 / 3` temporary `( ... )` blights at the start of each round (purged at round end).
  - **What Stacks:** `+1` temporary blight per stack (`1 / 2 / 3`).
  - **What Does Not Stack:** Round-end cleanup of temporary blights.
- **Other — `(✨ Added Ambience)`** (`Scope: GLOBAL` | `Tier: Common` | `Max Stack: x5` | `Expiry & Flat Round-Timer Bonus: +0.2s / +0.4s / +0.6s / +0.8s / +1.0s`):
  - Adds `+5` ambience decoy emojis per stack (`+5 / +10 / +15 / +20 / +25`) and `+0.2s` per stack to target expiry and flat round timers.
  - **What Stacks:** Ambient emojis (`+5` per stack), target expiry timer (`+0.2s` per stack), and flat round timer (`+0.2s` per stack).
  - **What Does Not Stack:** Passive decoy behavior.
- **Other — `Wild Proliferation`** (`Scope: CULT_SPECIFIC` | `Tier: Common` | `Max Stack: x5`):
  - Increases Fecundity ambient duplicate chance by `+8%` per stack (`58% / 66% / 74% / 82% / 90%`).
  - **What Stacks:** Duplicate probability (`+8%` per stack).
  - **What Does Not Stack:** Ambient spawn cap.
- **Other — `Lingering Curse`** (`Scope: GOD_SPECIFIC` | `Tier: Mythic` | `Max Stack: x3`):
  - `25% / 50% / 75%` chance for a Phase 1 temporary `( ... )` blight to convert into a permanent `[ ... ]` blight if its intruder expires unexcised.
  - **What Stacks:** Conversion probability (`+25%` per stack).
  - **What Does Not Stack:** Permanent conversion status.
- **Other — `(🪞 Mirror Mirage)`** (`Scope: CULT_SPECIFIC` | `Tier: Uncommon` | `Max Stack: x3` | `Expiry & Flat Round-Timer Bonus: +0.4s / +0.8s / +1.2s`):
  - Spawns `1 / 2 / 3` translucent mirror-image phantoms near a duplicate or target that fade after `1.5s`, cannot be excised, and count as clicking empty space when clicked, adding `+0.4s` per stack to target expiry and flat round timers.
  - **What Stacks:** Phantom count (`+1` per stack), target expiry timer (`+0.4s` per stack), and flat round timer (`+0.4s` per stack).
  - **What Does Not Stack:** Non-excisable empty-space click penalty behavior.

### 4.2 Cthulhu Blights

- **Main — `(🫧 Popit-Girl!)`** (`Scope: CULT_SPECIFIC` | `Tier: Uncommon` | `Max Stack: x1` | `Expiry & Flat Round-Timer Bonus: +0.5s`):
  - **What Does Not Stack:** Trigger timing and interaction rules remain single-instance unless the listed effect explicitly says otherwise.
  - Activates the Girly-Pop bubble mechanic and adds `+0.5s` to target expiry and flat round timers.
  - **What Stacks:** Strict `x1` cap; does not stack.
- **Other — `🐙 Tent-So-Cruel`** (`Scope: GOD_SPECIFIC` | `Tier: Mythic` | `Max Stack: x2`):
  - Activates Squid/Octopus mechanic (`5` base overlays); stacks up to `x2` only if Fecundity is active (`+2` overlays and `+20%` spawn cadence), and in Boss Phase 2 with Fecundity active also activates coral rope hazards.
  - **What Stacks:** Stacks to `x2` only with Fecundity + Phase 2 coral rope escalation.
  - **What Does Not Stack:** Cannot stack past `x2` or without Fecundity.
- **Other — `(🫧 Double Bubble)`** (`Scope: CULT_SPECIFIC` | `Tier: Common` | `Max Stack: x5` | `Expiry & Flat Round-Timer Bonus: +0.3s / +0.6s / +0.9s / +1.2s / +1.5s`):
  - Adds `+1` extra click per stack before bubble completion (`10%` opacity on 1st click, `+10%` per click, `100%` on click before last) and adds `+0.3s` per stack to target expiry and flat round timers.
  - **What Stacks:** Extra clicks/opacity steps (`+1` per stack), target expiry timer (`+0.3s` per stack), and flat round timer (`+0.3s` per stack).
  - **What Does Not Stack:** Sequential opacity progression rule.
- **Other — `🪸 Corralling`** (`Scope: GOD_SPECIFIC` | `Tier: Rare` | `Max Stack: x3`):
  - Spawns a coral line across the chamber every `2.5s / 1.25s / 0.625s` (despawns after `1.0s`); clicking it triggers the Squid/Octopus Heart corruption effect.
  - **What Stacks:** Halves spawn interval per stack (`2.50s -> 1.25s -> 0.625s`).
  - **What Does Not Stack:** `1.0s` coral despawn lifetime and corruption effect.
- **Other — `(🌊 Bubble Drift)`** (`Scope: CULT_SPECIFIC` | `Tier: Uncommon` | `Max Stack: x3` | `Expiry & Flat Round-Timer Bonus: +0.4s / +0.8s / +1.2s`):
  - All emojis drift in a constantly shifting random direction (`+20% / +40% / +60%` drift speed/shift rate) and adds `+0.4s` per stack to target expiry and flat round timers.
  - **What Stacks:** Drift speed/shift rate (`+20%` per stack), target expiry timer (`+0.4s` per stack), and flat round timer (`+0.4s` per stack).
  - **What Does Not Stack:** Continuous directional shifting behavior.
- **Other — `Thickened Membrane`** (`Scope: CULT_SPECIFIC` | `Tier: Rare` | `Max Stack: x3` | `Expiry & Flat Round-Timer Bonus: +0.4s / +0.8s / +1.2s`):
  - Adds `+1` extra bubble-pop layer every `4th / 3rd / 2nd` spawned target and adds `+0.4s` per stack to target expiry and flat round timers.
  - **What Stacks:** Layer cadence (`4th -> 3rd -> 2nd`), target expiry timer (`+0.4s` per stack), and flat round timer (`+0.4s` per stack).
  - **What Does Not Stack:** Single extra layer per affected target.
- **Other — `Abyssal Swarm`** (`Scope: GOD_SPECIFIC` | `Tier: Mythic` | `Max Stack: x3`):
  - Raises minimum active squid/octopus overlays to `6 / 7 / 8` and sets post-removal immunity to `1.5s / 1.0s / 0.5s`.
  - **What Stacks:** Minimum overlays (`+1` per stack) and immunity reduction (`-0.5s` per stack).
  - **What Does Not Stack:** Overlay spawn types.

### 4.3 The God-Machine Blights

- **Main — `(🔓 Please Unlock Ritual)`** (`Scope: GOD_SPECIFIC` | `Tier: Rare` | `Max Stack: x2` | `Initial Expiry & Flat Round-Timer Bonus: +1.5s / +3.0s` | `Unlock Return Bonus: +1.0s / +2.0s`):
  - Every `3–6s`, a full-screen slider blocks all player input (without pausing timers) until dragged in its direction, adding `+1.5s` per stack to target expiry and flat round timers and granting `+1.0s` per stack back to both on successful unlock; defaults to left/right sliders, and at `x2` (with `🧭 w4y`) adds up/down sliders and tightens interval to `2–4s`.
  - **What Stacks:** Initial expiry & round timer additions (`+1.5s` per stack), unlock timer returns (`+1.0s` per stack), and `x2` 4-way + `2–4s` cadence.
  - **What Does Not Stack:** Non-overlapping single modal slider overlay.
- **Other — `🧭 w4y`** (`Scope: CULT_SPECIFIC` | `Tier: Uncommon` | `Max Stack: x1` | `Expiry & Flat Round-Timer Bonus: +0.6s`):
  - Available only while the TECH Cult's `Spot the Difference` mechanic is active (including when granted by an active effect).
  - **What Does Not Stack:** Trigger timing and interaction rules remain single-instance unless the listed effect explicitly says otherwise.
  - Splits the screen horizontally down the middle too so quadrants match except for one or more imposters/targets, adding `+0.6s` to target expiry and flat round timers.
  - **What Stacks:** Strict `x1` cap; does not stack.
- **Other — `[📌 Cursor Pin]`** (`Scope: CULT_SPECIFIC` | `Tier: Rare` | `Max Stack: x3`):
  - Every `5.0s`, launches a TECH system-interrupt pin/cursor-lock pulse that locks the cursor for `0.4s / 0.6s / 0.8s` (`+0.2s` per stack). Trigger cadence stays `5.0s`.
  - **What Stacks:** Cursor-lock duration (`+0.2s` per stack: `0.4s / 0.6s / 0.8s`).
  - **What Does Not Stack:** Trigger cadence (`5.0s`).
- **Other — `(➕ Add_Spot_Difference.exe)`** (`Scope: CULT_SPECIFIC` | `Tier: Common` | `Max Stack: x1` | `Expiry & Flat Round-Timer Bonus: +0.5s`):
  - **What Does Not Stack:** Trigger timing and interaction rules remain single-instance unless the listed effect explicitly says otherwise.
  - Adds the Spot the Difference mechanic and `+0.5s` to target expiry and flat round timers.
  - **What Stacks:** Strict `x1` cap; does not stack.
- **Other — `[🧭 Directional Indication]`** (`Scope: SCANNER` | `Tier: Uncommon` | `Max Stack: x2` | `Expiry & Flat Round-Timer Bonus: +0.5s / +1.0s`):
  - Adds Directional Indications to the scanner and switches to category mode instead of image mode (except in Hastur boss fight; at `x2`, single category even in Hastur boss) plus `+0.5s` per stack to target expiry and flat round timers.
  - **What Stacks:** `x2` single-category Hastur boss override, target expiry timer (`+0.5s` per stack), and flat round timer (`+0.5s` per stack).
  - **What Does Not Stack:** Directional indicator format.
- **Other — `[🔴 The Machine is a Deadly Laser]`** (`Scope: GOD_SPECIFIC` | `Tier: Mythic` | `Max Stack: x3`):
  - Every `1.5s / 1.2s / 0.9s`, sweeps a red laser line across the screen (`0.8s / 1.1s / 1.4s` persistence); mousing over it adds `1/3` Heart corruption (`0.35s` contact invulnerability per sweep).
  - **What Stacks:** Sweep frequency (`-0.3s` interval per stack) and persistence (`+0.3s` per stack).
  - **What Does Not Stack:** `1/3` Heart corruption penalty per cross.
- **Other — `(🤖 Machine Learning)`** (`Scope: GOD_SPECIFIC` | `Tier: Legendary` | `Max Stack: x3`):
  - Tracks missed target clicks (expires, squid/coral, ambients, empty space, qualifying blights—resetting per round and accounting for autoclicker boons) and every `9.0s / 7.5s / 6.0s` (`1 / 1 / 2` rolls) uses that error rate to either click the target once or hit an ambient for `1` full Heart corruption.
  - **What Stacks:** Evaluation frequency (`-1.5s` per stack) and secondary evaluation roll at `x3`.
  - **What Does Not Stack:** Error-tracking formula and `1` Heart corruption penalty.
- **Other — `Mirror Jitter`** (`Scope: SCANNER` | `Tier: Uncommon` | `Max Stack: x3` | `Expiry & Flat Round-Timer Bonus: +0.3s / +0.6s / +0.9s`):
  - Shortens scanner flash by `-100ms` per stack (`400ms / 300ms / 200ms`) and adds `+0.3s` per stack to target expiry and flat round timers.
  - **What Stacks:** Flash reduction (`-100ms` per stack), target expiry timer (`+0.3s` per stack), and flat round timer (`+0.3s` per stack).
  - **What Does Not Stack:** Post-spawn flash trigger.
- **Other — `Line Noise`** (`Scope: CULT_SPECIFIC` | `Tier: Uncommon` | `Max Stack: x3` | `Expiry & Flat Round-Timer Bonus: +0.3s / +0.6s / +0.9s`):
  - Increases canvas blur by `+10%` per stack (`+10% / +20% / +30%`) and adds `+0.3s` per stack to target expiry and flat round timers.
  - **What Stacks:** Canvas blur (`+10%` per stack), target expiry timer (`+0.3s` per stack), and flat round timer (`+0.3s` per stack).
  - **What Does Not Stack:** Full-canvas filter application.

### 4.4 Hastur Blights

- **Main — `(🙈 Blindspot)`** (`Scope: SCANNER` | `Tier: Rare` | `Max Stack: x3` | `Expiry & Flat Round-Timer Bonus: +0.6s / +1.2s / +1.8s`):
  - In category hint mode, removes/masks up to `1` random scanner category per stack while keeping at least one readable clue. In image hint mode, replaces the direct target image with three category slots (`[MAIN]`, `[SUB]`, `[COLOR]`), each showing a distinct non-target, non-active clue emoji with the matching trait (prefer a single-color emoji for `[COLOR]`). At `x1`, show all three converted clues; at `x2`, mask one; at `x3`, mask two and keep one readable. Attribute Lock protects `[MAIN]`. A full blackout such as Complete Eclipse can still hide all clues. Adds `+0.6s` per stack to target expiry and flat round timers.
  - **What Stacks:** Converted clue badges masked (`0 / 1 / 2` at `x1 / x2 / x3`), target expiry timer (`+0.6s` per stack), and flat round timer (`+0.6s` per stack).
  - **What Does Not Stack:** Trait-emoji conversion rule.
- **Other — `🦑 Corner Tendril`** (`Scope: CULT_SPECIFIC` | `Tier: Rare` | `Max Stack: x3` | `Expiry & Flat Round-Timer Bonus: +0.3s / +0.6s / +0.9s`):
  - Every `5.0s`, a tendril sweeps across the chamber and pushes each field emoji toward its nearest corner by `24px / 48px / 72px`, adding `+0.3s` per stack to target expiry and flat round timers.
  - **What Stacks:** Corner-push distance (`+24px` per stack), target expiry timer (`+0.3s` per stack), and flat round timer (`+0.3s` per stack).
  - **What Does Not Stack:** Sweep cadence (`5.0s`) and one-pulse-per-sweep behavior.
- **Other — `(🏹 PointOut)`** (`Scope: CULT_SPECIFIC` | `Tier: Rare` | `Max Stack: x3`):
  - Spawns `1 / 2 / 3` clickable arrows aimed only at decoys and ambient spirits, never valid targets. Each arrow expires after `4.0s / 3.0s / 2.0s`; an unclicked arrow adds `2/3` Heart corruption with remainder carrying across Hearts. Clicking an arrow clears it safely without a misclick penalty.
  - **What Stacks:** Concurrent arrows (`+1` per stack) and lifetime reduction (`-1.0s` per stack: `4.0s / 3.0s / 2.0s`).
  - **What Does Not Stack:** `2/3` Heart corruption per missed arrow, cross-Heart carryover, and safe-click behavior.
- **Other — `🍝 Imposter Im🍝`** (`Scope: GOD_SPECIFIC` | `Tier: Rare` | `Max Stack: x3` | `Expiry & Flat Round-Timer Bonus: +0.4s / +0.8s / +1.2s`):
  - Spawns `1 / 2 / 3` `50%`-transparent copies of a random target acting like ambients except clicking one inflicts `2/3` Heart corruption (spilling remainder to the next Heart when a Heart breaks), adding `+0.4s` per stack to target expiry and flat round timers.
  - **What Stacks:** Imposter count (`+1` per stack), target expiry timer (`+0.4s` per stack), and flat round timer (`+0.4s` per stack).
  - **What Does Not Stack:** `2/3` corruption + cross-Heart spillover rule.
- **Other — `(🕵️‍♂️🕵️ Double Agent)`** (`Scope: CULT_SPECIFIC` | `Tier: Rare` | `Max Stack: x3` | `Expiry & Flat Round-Timer Bonus: +0.3s / +0.6s / +0.9s`):
  - Chooses `1 / 2 / 3` separate OddOut cluster emojis to act as additional secret targets (adding `1` extra sub-category and `1` extra color if available per stack to the scanner's description, or `/` trait clue-emojis in image hint mode) and adds `+0.3s` per stack to target expiry and flat round timers.
  - **What Stacks:** Chosen double-agent secret targets (`+1` per stack: `1 / 2 / 3`), target expiry timer (`+0.3s` per stack), and flat round timer (`+0.3s` per stack).
  - **What Does Not Stack:** Dual target/cluster eligibility rule.
- **Other — `(🎭 Inversion)`** (`Scope: CULT_SPECIFIC` | `Tier: Uncommon` | `Max Stack: x3`):
  - Emojis start at max expiry size and shrink down inward to starting size as they expire (`+15% / +30% / +45%` shrink rate/size delta per stack).
  - **What Stacks:** Shrink rate and starting scale delta (`+15%` per stack).
  - **What Does Not Stack:** Inverted growth/shrink direction.
- **Other — `(➕ Addition)`** (`Scope: CULT_SPECIFIC` | `Tier: Rare` | `Max Stack: x3` | `Expiry & Flat Round-Timer Bonus: +1.0s / +2.0s / +3.0s`):
  - Adds `+1 / +2 / +3` extra clusters with their own target and imposters, `'/'` delimiter on category/image indicators, `+1.0s` per stack to target expiry and flat round timers, and activates OddOut if inactive.
  - **What Stacks:** Extra clusters/targets/imposters (`+1` per stack), `'/'` delimiter, target expiry timer (`+1.0s` per stack), and flat round timer (`+1.0s` per stack).
  - **What Does Not Stack:** One-time OddOut enablement.
- **Other — `Expanded Flock`** (`Scope: CULT_SPECIFIC` | `Tier: Rare` | `Max Stack: x3` | `Expiry & Flat Round-Timer Bonus: +0.3s / +0.6s / +0.9s`):
  - Increases OddOut shared-category cluster size by `+1 / +2 / +3` decoys and adds `+0.3s` per stack to target expiry and flat round timers.
  - **What Stacks:** Decoy count (`+1` per stack), target expiry timer (`+0.3s` per stack), and flat round timer (`+0.3s` per stack).
  - **What Does Not Stack:** Cluster cohesion rules.
- **Other — `Fleeting Omen`** (`Scope: GOD_SPECIFIC` | `Tier: Rare` | `Max Stack: x3`):
  - Reduces clue emoji display window by `-0.5s / -1.0s / -1.5s` (clamped above `0.5s` minimum).
  - **What Stacks:** Window reduction (`-0.5s` per stack).
  - **What Does Not Stack:** `0.5s` minimum floor.

### 4.5 Dagon & Brotherhood Blights

- **Main — `(TBD — Cult Blight) / [TBD — God Blight]`** (`Scope: CULT_SPECIFIC / GOD_SPECIFIC` | `Tier: Rare` | `Max Stack: x3`): `[Reserved placeholder slot — do not generate Duds]`.
  - **What Stacks:** Listed effect scales exactly as specified above at each stack, up to `x3`.
  - **What Does Not Stack:** Trigger timing and interaction rules remain single-instance unless the listed effect explicitly says otherwise.
- **Other — `(TBD — Cult Blight) / [TBD — God Blight]`** (`Scope: CULT_SPECIFIC / GOD_SPECIFIC` | `Tier: Rare` | `Max Stack: x3`): `[Reserved placeholder slot — do not generate Duds]`.
  - **What Stacks:** Listed effect scales exactly as specified above at each stack, up to `x3`.
  - **What Does Not Stack:** Trigger timing and interaction rules remain single-instance unless the listed effect explicitly says otherwise.

### 4.6 Nyarlathotep Blights

- **Main — `(🤖 Clanker Think)`** (`Scope: GLOBAL` | `Tier: Rare` | `Max Stack: x1`):
  - **What Does Not Stack:** Trigger timing and interaction rules remain single-instance unless the listed effect explicitly says otherwise.
  - Disables all autoclickers across the run (both player Boons and malicious Blight autoclickers).
  - **What Stacks:** Strict `x1` cap; does not stack.
- **Other — `🔀 Ra-nya-omizer Run`** (`Scope: GOD_SPECIFIC` | `Tier: Mythic` | `Max Stack: x3`):
  - Randomizes an active Boon or Blight (`50/50` split, matching tier) on every click (`1 / 2 / 3` randomization rolls per click across stacks).
  - **What Stacks:** Randomization rolls per click (`+1` per stack: `1 / 2 / 3`).
  - **What Does Not Stack:** `50/50` Boon-vs-Blight split and matching-tier constraint.
- **Other — `(🗣️ Hate Speech)`** (`Scope: GLOBAL` | `Tier: Mythic` | `Max Stack: x3`):
  - Clicking empty air inflicts `+1/3` Heart corruption (`1/3` at `x1`, `2/3` at `x2`, `1` full Heart at `x3`).
  - **What Stacks:** Corruption penalty per empty-air click (`+1/3` Heart per stack).
  - **What Does Not Stack:** Empty-air click boundary detection.
- **Other — `⏳ The Lazing Chaos`** (`Scope: GOD_SPECIFIC` | `Tier: Legendary` | `Max Stack: x3`):
  - Every `1.5–3.5s`, disables `1 / 2 / 3` random active Boons for `5.0s`.
  - **What Stacks:** Simultaneous disabled Boons (`+1` per stack: `1 / 2 / 3`).
  - **What Does Not Stack:** `5.0s` disable window per affected Boon.
- **Other — `Fevered Whispers`** (`Scope: GLOBAL` | `Tier: Mythic` | `Max Stack: x3`):
  - Starts each round with `+1/3` corruption (`x1`), `+2/3` corruption (`x2`), or resets corruption to `1/3` instead of `0` after a Heart loss (`x3`).
  - **What Stacks:** Starting/post-loss corruption thresholds per stack step.
  - **What Does Not Stack:** Heart loss recovery clamp.
- **Other — `Volatile Deck`** (`Scope: GOD_SPECIFIC` | `Tier: Legendary` | `Max Stack: x3`):
  - Accelerates Homecoming Phase 2 inventory randomization cadence from `10s` to `8s / 6s / 5s`.
  - **What Stacks:** Cadence acceleration (`8s -> 6s -> 5s`).
  - **What Does Not Stack:** Phase 2 activation trigger.
- **Other — `(🔒 Scarcity Clause)`** (`Scope: GOD_SPECIFIC` | `Tier: Rare` | `Max Stack: x2`):
  - Reduces the number of Boon slots offered in the shop by `-1 / -2` (`2` slots at `x1`, `1` slot at `x2`, clamped to `1`-slot minimum).
  - **What Stacks:** Boon offer slot reduction (`-1` per stack).
  - **What Does Not Stack:** `1`-slot minimum floor.
- **Other — `(🫣 Narrowed Fate)`** (`Scope: GOD_SPECIFIC` | `Tier: Rare` | `Max Stack: x2`):
  - Reduces the number of Blight slots offered in the shop by `-1 / -2` (`2` slots at `x1`, `1` slot at `x2`, clamped to `1`-slot minimum) without changing mandatory Blight pick quotas.
  - **What Stacks:** Blight offer slot reduction (`-1` per stack).
  - **What Does Not Stack:** `1`-slot minimum floor and mandatory Blight pick count.

## 5. `GLOBAL` & `SCANNER` Scope Boons & Blights

### 5.1 `GLOBAL` Scope
- **Boons:**
  - **`🛡️ Steady Hand`** (`Common` | `Cost: 4 Souls` | `Max Stack: x5`): Extends post-excision click-absorber grace buffer by `+80ms` per stack (`+80ms / +160ms / +240ms / +320ms / +400ms`).
  - **What Stacks:** Listed effect scales exactly as specified above at each stack, up to `x5`.
  - **What Does Not Stack:** Trigger timing and interaction rules remain single-instance unless the listed effect explicitly says otherwise.
  - **`💰 Soul Tithe`** (`Rare` | `Cost: 11 Souls` | `Max Stack: x3`): Awards `+1` bonus Banked Soul every `6th / 5th / 4th` target excision.
  - **What Stacks:** Listed effect scales exactly as specified above at each stack, up to `x3`.
  - **What Does Not Stack:** Trigger timing and interaction rules remain single-instance unless the listed effect explicitly says otherwise.
  - **`⏳ Soul Ledger`** (`Rare` | `Cost: 13 Souls` | `Max Stack: x3`): Every `5` excisions without taking Heart corruption banks `+2 / +4 / +6` Souls into a reserve paid out at round end (resets streak on taking corruption).
  - **What Stacks:** Listed effect scales exactly as specified above at each stack, up to `x3`.
  - **What Does Not Stack:** Trigger timing and interaction rules remain single-instance unless the listed effect explicitly says otherwise.
  - **`🩸 Transfusion Pact`** (`Mythic` | `Cost: 15 Souls` | `Max Stack: x3`): Sacrificing `1` Heart at round start awards `+35 / +50 / +65` Banked Souls immediately.
  - **What Stacks:** Listed effect scales exactly as specified above at each stack, up to `x3`.
  - **What Does Not Stack:** Trigger timing and interaction rules remain single-instance unless the listed effect explicitly says otherwise.
  - **`👑 Cosmic Dividend`** (`Legendary` | `Cost: 20 Souls` | `Max Stack: x3`): End-of-round Banked Soul balance earns `20% / 30% / 40%` compound interest.
  - **What Stacks:** Listed effect scales exactly as specified above at each stack, up to `x3`.
  - **What Does Not Stack:** Trigger timing and interaction rules remain single-instance unless the listed effect explicitly says otherwise.
  - **`🏺 Vessel Ward`** (`Ancient` | `Cost: 28 Souls` | `Max Stack: x1`): Prevents first Heart loss once per round (`x1`).
  - **What Stacks:** Listed effect scales exactly as specified above at each stack, up to `x1`.
  - **What Does Not Stack:** Trigger timing and interaction rules remain single-instance unless the listed effect explicitly says otherwise.
- **Blights:**
  - **`⏳ Brisk Decay`** (`Common` | `Max Stack: x5`): Reduces target shrink timer by `-0.4s` per stack (`-0.4s / -0.8s / -1.2s / -1.6s / -2.0s`), clamped above `0.8s` safe minimum floor.
  - **What Stacks:** Listed effect scales exactly as specified above at each stack, up to `x5`.
  - **What Does Not Stack:** Trigger timing and interaction rules remain single-instance unless the listed effect explicitly says otherwise.
  - **`🥊 Heavy Hand`** (`Uncommon` | `Max Stack: x3`): Reduces click-absorber grace buffer by `-50ms` per stack (`-50ms / -100ms / -150ms`), clamped `>= 0ms`.
  - **What Stacks:** Listed effect scales exactly as specified above at each stack, up to `x3`.
  - **What Does Not Stack:** Trigger timing and interaction rules remain single-instance unless the listed effect explicitly says otherwise.
  - **`💸 Soul Tithe Debt`** (`Rare` | `Max Stack: x3`): Every `5th / 4th / 3rd` target excision awards `0` Banked Souls.
  - **What Stacks:** Listed effect scales exactly as specified above at each stack, up to `x3`.
  - **What Does Not Stack:** Trigger timing and interaction rules remain single-instance unless the listed effect explicitly says otherwise.
  - **`🩸 Leaking Life`** (`Mythic` | `Max Stack: x3`): Inflicts `1/3` Heart corruption if no target is excised every `8s / 7s / 6s`.
  - **What Stacks:** Listed effect scales exactly as specified above at each stack, up to `x3`.
  - **What Does Not Stack:** Trigger timing and interaction rules remain single-instance unless the listed effect explicitly says otherwise.
  - **`⛓️ Soul Bankruptcy`** (`Legendary` | `Max Stack: x3`): Re-drafting/rerolling costs `2.0x / 2.5x / 3.0x` Banked Souls (`+50%` multiplier per stack).
  - **What Stacks:** Listed effect scales exactly as specified above at each stack, up to `x3`.
  - **What Does Not Stack:** Trigger timing and interaction rules remain single-instance unless the listed effect explicitly says otherwise.
  - **`💔 Fragile Vessel`** (`Ancient` | `Max Stack: x1`): Reduces max Hearts for the round from `3` to `2` (`x1`).
  - **What Stacks:** Listed effect scales exactly as specified above at each stack, up to `x1`.
  - **What Does Not Stack:** Trigger timing and interaction rules remain single-instance unless the listed effect explicitly says otherwise.

### 5.2 `SCANNER` Scope
- **Boons:**
  - **`🎨 Crisp Telemetry`** (`Common` | `Cost: 4 Souls` | `Max Stack: x5`): Accelerates `[COLOR]` badge rendering by `+15%` per stack (`+15% / +30% / +45% / +60% / +75%`).
  - **What Stacks:** Listed effect scales exactly as specified above at each stack, up to `x5`.
  - **What Does Not Stack:** Trigger timing and interaction rules remain single-instance unless the listed effect explicitly says otherwise.
  - **`🔔 Early Warning Ring`** (`Uncommon` | `Cost: 8 Souls` | `Max Stack: x3`): Visual pulse at `2.5s / 3.0s / 3.5s` remaining on target expiry.
  - **What Stacks:** Listed effect scales exactly as specified above at each stack, up to `x3`.
  - **What Does Not Stack:** Trigger timing and interaction rules remain single-instance unless the listed effect explicitly says otherwise.
  - **`🔒 Attribute Lock`** (`Rare` | `Cost: 11 Souls` | `Max Stack: x1`): Permanently pins `[MAIN]` category badge against obfuscation (`x1`).
  - **What Stacks:** Listed effect scales exactly as specified above at each stack, up to `x1`.
  - **What Does Not Stack:** Trigger timing and interaction rules remain single-instance unless the listed effect explicitly says otherwise.
  - **`🔍 Omniscient Lens`** (`Mythic` | `Cost: 16 Souls` | `Max Stack: x3`): Displays an exact arrow vector pointing toward active targets for `0.75s / 1.00s / 1.25s` post-spawn.
  - **What Stacks:** Listed effect scales exactly as specified above at each stack, up to `x3`.
  - **What Does Not Stack:** Trigger timing and interaction rules remain single-instance unless the listed effect explicitly says otherwise.
  - **`🎯 Quantum Reticle`** (`Legendary` | `Cost: 21 Souls` | `Max Stack: x3`): Highlights the exact target icon outline on the ritual canvas for `1.2s / 1.8s / 2.4s`.
  - **What Stacks:** Listed effect scales exactly as specified above at each stack, up to `x3`.
  - **What Does Not Stack:** Trigger timing and interaction rules remain single-instance unless the listed effect explicitly says otherwise.
  - **`👁️ True Sight Matrix`** (`Ancient` | `Cost: 28 Souls` | `Max Stack: x1`): Locks all scanner badges at `100%` opacity and grants immunity to visual distortion, blanking, or obfuscation (`x1`).
  - **What Stacks:** Listed effect scales exactly as specified above at each stack, up to `x1`.
  - **What Does Not Stack:** Trigger timing and interaction rules remain single-instance unless the listed effect explicitly says otherwise.
- **Blights:**
  - **`📺 Static Flicker`** (`Common` | `Max Stack: x5`): Delays Bottom Scanner updates by `+0.20s` per stack (`+0.20s / +0.40s / +0.60s / +0.80s / +1.00s`).
  - **What Stacks:** Listed effect scales exactly as specified above at each stack, up to `x5`.
  - **What Does Not Stack:** Trigger timing and interaction rules remain single-instance unless the listed effect explicitly says otherwise.
  - **`🙈 Chromatic Blindness`** (`Uncommon` | `Max Stack: x3`): Masks `[COLOR]` badges on `33% / 66% / 100%` of spawns.
  - **What Stacks:** Listed effect scales exactly as specified above at each stack, up to `x3`.
  - **What Does Not Stack:** Trigger timing and interaction rules remain single-instance unless the listed effect explicitly says otherwise.
  - **`🔀 Sub-Tag Scramble`** (`Rare` | `Max Stack: x3`): Masks `[SUB]` badges on `33% / 66% / 100%` of spawns.
  - **What Stacks:** Listed effect scales exactly as specified above at each stack, up to `x3`.
  - **What Does Not Stack:** Trigger timing and interaction rules remain single-instance unless the listed effect explicitly says otherwise.
  - **`⬛ Blind Horizon`** (`Mythic` | `Max Stack: x3`): Conceals all Bottom Scanner badges for `1.5s / 2.0s / 2.5s` post-spawn.
  - **What Stacks:** Listed effect scales exactly as specified above at each stack, up to `x3`.
  - **What Does Not Stack:** Trigger timing and interaction rules remain single-instance unless the listed effect explicitly says otherwise.
  - **`🌀 Scrambled Frequencies`** (`Legendary` | `Max Stack: x3`): Randomizes `[MAIN]`, `[SUB]`, and `[COLOR]` badge positions every `2.0s / 1.5s / 1.0s`.
  - **What Stacks:** Listed effect scales exactly as specified above at each stack, up to `x3`.
  - **What Does Not Stack:** Trigger timing and interaction rules remain single-instance unless the listed effect explicitly says otherwise.
  - **`🌑 Complete Eclipse`** (`Ancient` | `Max Stack: x1`): Shuts down Bottom Scanner completely for the entire round (`x1`).
  - **What Stacks:** Listed effect scales exactly as specified above at each stack, up to `x1`.
  - **What Does Not Stack:** Trigger timing and interaction rules remain single-instance unless the listed effect explicitly says otherwise.
