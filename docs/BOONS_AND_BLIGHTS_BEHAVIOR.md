# Boons and Blights: Code-Driven Behavior Reference

## Additional Synergy Combos

These ten combos are catalogued with their member lists and G-scaled hook descriptions. G is bounded by the largest member stack cap; member stacks are floored and capped before use. The shared hotkey guard blocks shortcuts in text fields and while a modal is open, and ignores repeat and duplicate same-tick key dispatches.

### Boon Combos

- **Omniscient Sightline** — Calibration Flash, Crisp Telemetry, Sub-Tag Tether, and Attribute Lock. Temporarily grants non-promotable True Sight Matrix while every member remains active. True Visual Protection lasts 0.75s × G at expiry start and end; each second it rolls 1 / max(1, 8 − G) to show the visual scanner for 1s (OddOut always rolls and only reveals in the final G seconds).
- **Anchored Sanctuary** — Lucid Anchor, Soap Needle, The Unblinking Eye, Vessel Ward, and Nya-rcoleptic Shop. The rebound refreshes shop cooldowns and enables its listed healing/ward effects. Full-health healing can grant up to G Blue Hearts at 33% opacity; a shield absorbs one complete hit. A popped shield rolls G% to open Nya-rcoleptic Shop.
- **Fortune of Vault** — Soul Tithe, Transfusion Pact, Cosmic Dividend, Black Pharaoh Favor, and Soul Ledger. Soul flows combine through the Ledger and component triggers can pay Black Pharaoh Favor. On Vital Signs, **1** spends 1,000 Souls to heal one Heart up to G times per round (cooldown max(4, 12 − G)s); **2** spends 1,000 Souls to freeze the game (duration max(0.5, G × 0.85^(casts−1))s, cooldown max(8, 20 − 2G)s), with each use increasing the next cost by max(500, 1,000 − 100G). Both shortcuts obey the global input/modal guard.
- **Arcing Barrage** — Pop Helper, Yarnball, Harpoon, and Chain Lightning. It grants temporary x1 Thickened Membrane, Double Bubble, and Popit-Girl!; Sigil Sever or Proliferating Swarm cancels those grants. Under Inversion it adds 10 × G intruder targets per primary wave. Harpoon fires every second, Chain Lightning uses its standard chain path, Yarnball keeps its wall tethers, and Pop Helper prioritizes non-inverted intruders. Gain G Pop Helper instances; they act G × 0.1s faster, to a 0.5s floor.
- **Reticle Lock** — SpotOut, Early Warning Ring, Overpressure, and True Sight Matrix. Pulses anchor arrows, Overpressure scales indicators, and indicators remain visible through visual clutter. G targets freeze visually and grow under Inversion; every max(4, 10 − G)s the screen whites out and highlights emojis for min(0.4, 0.05G)s.

### Blight Combos

### StD / OddOut / EyeSpy composition

Whenever any pair or all three are active, `ModifierRuntime.resolveActiveModeComposition` assigns StD the ambient, chamber/split, and target-region layer; OddOut the outlier target and shared-category clue layer; and EyeSpy the scanner progression and click Heart-to-corruption layer. Each scanner card keeps both OddOut and EyeSpy clues when both modes are active, including rounds with multiple targets. Target expiry and other non-click damage retain the normal Heart-loss, Vessel Ward, fatal-save, and bad-end rules. `RoundEngine`, `RitualCanvas`, `BottomScanner`, and `App` consume the same snapshot resolution.

- **Static Spotter** — Static Flicker, Chromatic Blindness, Seal Breaker, and Sub-Tag Scramble. Temporarily grants non-promotable Complete Eclipse while components remain active; overlap with temporary True Sight Matrix alternates 50/50 each second. Rolls each second for 1s Monochrome (1 / max(1, 6 − G)) and for a clarity-piercing blackout (1 / max(5, 22 − 2G), lasting 0.25G s).
- **Proliferating Swarm** — Loki's 2 Cents, Wild Proliferation, Intruding Intruders, Addition, and Double Agent. Wild Proliferation adds the other spawn counts, Double Agent joins decoy clusters and ambient pools, and intruder misses cost a full Heart. Non-inverted misses revoke G² Souls; fewer than G manual target clicks in a round costs one Heart and 50G Souls.
- **Girly Pop Galvanic** — Coral Corralling, Mirror Jitter, Corner Tendril, Bubble Drift, and Double Bubble. Coral/tendril deflect Bubble Drift; Jitter affects any emoji; coral lanes drift cardinally; Tendril sweeps within bounds; Bubble Drift spirals with randomized direction and radius. Mirror Snare hops apply tentacle overlays at min(0.8, 0.2G), hopping G times; Jitter and Tendril/coral contact each roll 5G% for a bubble layer.
- **Mirage Flock** — Mirror Mirage, Added Ambience, and Expanded Flock. Added ambients and decoys receive a Mirage and the ambient cap is removed. Misses spawn G intruders and 7G ambients next round; ambient and decoy counts rise by ceil(10G%).
- **Chaotic Decay** — Ra-nya-omizer Run, The Lazing Chaos, Please Hold, and Fevered Whispers. Ra-nya-omizer rolls Boon and Blight simultaneously with 10%/5% conversion odds and individual stack rolls; Lazing Chaos disables generated Boons for its stack-count seconds. Fevered Whispers doubles effects, including round-start corruption, without tripling damage. Please Hold shares timers and keeps remaining timers accurate. Inflicts G temporary Blight synergies; at G=3, grants temporary x3 Volatile Deck.

`CLUE_WINDOW_FRACTION` (Fading Clue) is a scanner Blight: clues remain visible for the first `1 / (1 + effective stacks)` of each target expiry window. Effective stack counts include Volatile Deck numeric scaling; non-finite/negative stack inputs are bounded by ModifierRuntime.

Tent-So-Cruel x2 with Fecundity creates coral rope hazards at any phase. Cthulhu Boss Phase 2 creates them automatically, independently of Tent-So-Cruel. The two conditions share one rope scheduler so simultaneous activation does not duplicate hazards.

Mechanic dependencies are declared centrally by modifier ID in `MECHANIC_DEPENDENCIES`; the supported mechanics and their activators are listed in `MECHANIC_ACTIVATOR_BY_NAME`. Most same-polarity dependents can be offered with a matching activator grant. `W4Y` and `DOUBLE_BUBBLE` are exceptions: their activators are prerequisite checks only, and neither acquisition nor temporary activation grants `ADD_SPOT_DIFFERENCE_EXE` or `POPIT_GIRL`. They are offered only when Spot the Difference or Girly-Pop is already active through the selected cult or an owned/temporary modifier. Cross-polarity dependents use the same active-mechanic requirement. ShopEngine priced offers use the same DraftManager eligibility predicate as ordinary offers.

Every paid Boon copy costs its catalog base cost multiplied by one plus the number of copies already owned (`1×` for the first, `2×` for the second, `3×` for the third). A multi-copy offer adds those successive prices. Shop discounts apply to that calculated amount. Demand of Karen's free picks remain free, and Blights have no purchase cost.

This reference inventories every normalized catalog entry. Identity and numeric metadata come from `ModifierCatalogSpecData.ts` as normalized by `ModifierCatalog.ts`. Behavior summaries are checked against runtime consumers in `RoundEngine`, `ModifierRuntime`, `DraftManager`, `ShopEngine`, cult mechanics, and UI; catalog prose is not treated as proof that a parameter is active. The four current `docs/` references and the active Codex prompting tab are the authority for this audit; attached and legacy drafts are not used to override them.

Every regular Boon and Blight catalog entry is assigned one of the six valid tiers: Common, Uncommon, Rare, Mythic, Legendary, or Ancient. The catalog regression test checks all normalized modifier entries. Pinball board parts are separate editor/gameplay pieces from `src/data/pinballParts.ts` and are intentionally not assigned modifier tiers.

The new-save identity prompt shows only the bold Y/N (or N/Y) mark in its white circle, plus the identity question, Flip button, and confirmation checkmark. On confirmation, a rapidly expanding circle interpolates to pure white; ritual entry fires on the expansion animation's completion, when the fill has covered the screen. Prompt completion is persisted per save slot, so later opens go directly to the saved ritual destination.

Circuitwright (`PINBALL_PARTS_BOON`) is an Uncommon, x1 Boon (9 Souls). It does not gate ordinary access: when Pinball is active, its shop and board editor are available outside an actively running round without any Boon. Circuitwright adds shop access and board editing during a live round; without it, live-round board changes remain locked. Fleeting Omen caps scanner clue visibility at `baseTargetDuration / (stacks + 1)`, with a 500 ms floor, while leaving target expiry unchanged. Fading Clue applies its own `(stacks + 1)` divisor and shares the same floor.

## Summary

| | Boons | Blights | Total |
|---|---:|---:|---:|
| Catalog entries | 64 | 67 | 131 |
| Tiered within Common–Ancient | 64 | 67 | 131 |

Audit method: compare catalog fields and every roster entry to stack aggregation, modifier-specific event paths, draft/shop consumers, and renderer/snapshot consumers. “Fully wired” means every declared effect has an executable consumer; it does not certify every old long-form spec sentence. `LINE_NOISE` applies both its flat expiry/round-time bonuses and additive canvas blur. No entry was found wholly unwired. Cost is omitted on Blights by design; temporary=true denotes round-scoped inventory unless a behavior says otherwise. “Pool” is the canonical roster label, separate from scope and mechanic tags.

## Boons

Tier counts: Common: 7 · Uncommon: 16 · Rare: 22 · Mythic: 8 · Legendary: 9 · Ancient: 2 (total 64).

### Common (7)

#### Lilith pool (2)

- **🔁 (Un/Re)cundity** — `UN_RE_CUNDITY` · BOON · Other group · CULT_SPECIFIC scope · pool Lilith · Common; **parameters:** stack cap x5; 4 Souls each. **In-game behavior:** Triggers at 1 copy outside Lilith/Fecundity and at 2 copies while Lilith/Fecundity is active. It removes an added target copy when one remains, refunds the purchase costs for every consumed copy, and refreshes the shop. If no added copy remains, it still refunds and refreshes. Starting target minimums are protected, and TEST manual editing does not trigger it. **Wiring:** RoundEngine resolves the threshold; DraftManager removes consumed copies, refunds their recorded costs, and refreshes offers; App syncs inventory to the save. **Code path:** `src/core/RoundEngine.ts`, `src/modifiers/DraftManager.ts`, `src/ui/App.tsx`.

- **🌱 Brood Vitality** — `BROOD_VITALITY` · BOON · Other group · CULT_SPECIFIC scope · pool Lilith · Common; **parameters:** stack cap x5; 4 Souls; per-stack stat deltas: graceBufferMs +20. **In-game behavior:** Adds 20 milliseconds of click grace per copy for every active intruder, helping prevent rapid clicks from counting twice. **Wiring:** Data-driven: ModifierRuntime scales the declared deltas by owned stacks and the corresponding simulation/UI reads those stat keys. **Code path:** `src/config/GameConfig.ts`, `src/core/RoundEngine.ts`.

#### The God-Machine pool (1)

- **⚡ Calibration Flash** — `CALIBRATION_FLASH` · BOON · Other group · CULT_SPECIFIC scope · pool The God-Machine · Common; **parameters:** stack cap x5; 5 Souls; per-stack stat deltas: scannerFlashMs +150. **In-game behavior:** The scanner’s brief highlight lasts longer after a target appears. **Wiring:** Data-driven: ModifierRuntime scales the declared deltas by owned stacks and the corresponding simulation/UI reads those stat keys. **Code path:** `src/config/GameConfig.ts`, `src/core/RoundEngine.ts`, `src/mechanics/CultMechanics.ts`.

#### GLOBAL pool (1)

- **🛡️ Steady Hand** — `STEADY_HAND` · BOON · Other group · GLOBAL scope · pool GLOBAL · Common; **parameters:** stack cap x5; 4 Souls; per-stack stat deltas: graceBufferMs +80. **In-game behavior:** Gives you more time after a successful click before another click can count. **Wiring:** Data-driven: ModifierRuntime scales the declared deltas by owned stacks and the corresponding simulation/UI reads those stat keys. **Code path:** `src/config/GameConfig.ts`, `src/core/RoundEngine.ts`.

#### SCANNER pool (1)

- **🎨 Crisp Telemetry** — `CRISP_TELEMETRY` · BOON · Other group · SCANNER scope · pool SCANNER · Common; **parameters:** stack cap x5; 4 Souls. **In-game behavior:** Keeps one color clue visible per copy, even when the scanner is hidden or a Blight masks color clues. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared. **Code path:** `src/core/RoundEngine.ts`, `src/ui/App.tsx`.

### Uncommon (16)

#### GLOBAL pool (1)

- **🎲 Blight Bargain** — `BLIGHT_BARGAIN` · BOON · Other group · GLOBAL scope · pool GLOBAL · Uncommon; **parameters:** stack cap x3; 7 Souls. **In-game behavior:** Each Blight you acquire grants one free Boon shop reroll per copy. Each shop Boon also has a 5% chance per copy to get a 5% per-copy discount. Free rerolls are used before paid rerolls. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared. **Code path:** `src/modifiers/DraftManager.ts`.

#### Lilith pool (2)

- **⏳ Timecundity** — `TIMECUNDITY` · BOON · Main group · CULT_SPECIFIC scope · pool Lilith · Uncommon; **parameters:** stack cap x3; 7 Souls; per-stack stat deltas: duplicateExpirySeconds +0.2; mechanic tag Fecundity. **In-game behavior:** Targets added by Fecundity stay on the field 0.2 seconds longer per copy. **Wiring:** Data-driven: ModifierRuntime scales the declared deltas by owned stacks and the corresponding simulation/UI reads those stat keys.; mechanic/prerequisite tag Fecundity **Code path:** `src/core/RoundEngine.ts`.

- **💞 Twin Resonance** — `TWIN_RESONANCE` · BOON · Other group · CULT_SPECIFIC scope · pool Lilith · Uncommon; **parameters:** stack cap x3; 7 Souls; per-stack stat deltas: targetExpirySeconds +0.5, twinExpirySeconds +0.5; mechanic tag Fecundity. **In-game behavior:** Each copy gives active targets and their twins half a second longer. With three copies, one click clears two targets at once. **Wiring:** Data-driven: ModifierRuntime scales the declared deltas by owned stacks and the corresponding simulation/UI reads those stat keys.; mechanic/prerequisite tag Fecundity **Code path:** `src/core/RoundEngine.ts`, `src/modifiers/ModifierRuntime.ts`.

#### Cthulhu pool (3)

- **🫧 Helping Bubble** — `HELPING_BUBBLE` · BOON · Main group · CULT_SPECIFIC scope · pool Cthulhu · Uncommon; **parameters:** stack cap x3; 8 Souls; per-stack stat deltas: ringDurationSeconds +0.5. **In-game behavior:** After you hover over a target or pass over it several times, a ring highlights it briefly. **Wiring:** Data-driven: ModifierRuntime scales the declared deltas by owned stacks and the corresponding simulation/UI reads those stat keys. **Code path:** `src/core/RoundEngine.ts`.

- **🧼 Soap Needle** — `SOAP_NEEDLE` · BOON · Other group · CULT_SPECIFIC scope · pool Cthulhu · Uncommon; **parameters:** stack cap x3; 7 Souls; per-stack stat deltas: targetExpirySeconds +0.6; mechanic tag Girly-Pop. **In-game behavior:** Each copy pops one extra bubble layer per click. Popping a bubble has a 15% chance per copy to heal one third of a Heart; with three copies, it can also restore an empty Heart to one third. **Wiring:** Data-driven: ModifierRuntime scales the declared deltas by owned stacks and the corresponding simulation/UI reads those stat keys.; mechanic/prerequisite tag Girly-Pop **Code path:** `src/core/RoundEngine.ts`, `src/modifiers/ModifierRuntime.ts`.

- **🫧 Echo Pop** — `ECHO_POP` · BOON · Other group · CULT_SPECIFIC scope · pool Cthulhu · Uncommon; **parameters:** stack cap x3; 8 Souls; per-stack stat deltas: targetExpirySeconds +0.3. **In-game behavior:** Whenever you click a target, each copy also clicks one extra random target, choosing bubbled targets first. **Wiring:** Data-driven: ModifierRuntime scales the declared deltas by owned stacks and the corresponding simulation/UI reads those stat keys. **Code path:** `src/core/RoundEngine.ts`, `src/modifiers/ModifierRuntime.ts`.

#### The God-Machine pool (1)

- **🧩 ReCaptcha** — `RECAPTCHA` · BOON · Other group · CULT_SPECIFIC scope · pool The God-Machine · Uncommon; **parameters:** stack cap x3; 8 Souls. **In-game behavior:** Places emojis uniformly on a 20×10 grid. Spot the Difference uses 10×10 cells per half; W4Y uses 10×5 cells per quadrant. More copies pull positions closer to cell centers. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared. **Code path:** `src/core/RoundEngine.ts`.

#### Hastur pool (4)

- **🏹 SpotOut** — `SPOTOUT` · BOON · Other group · CULT_SPECIFIC scope · pool Hastur · Uncommon; **parameters:** stack cap x3; 8 Souls. **In-game behavior:** Shows arrows that point directly toward valid targets as their timer runs down. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared. **Code path:** `src/core/RoundEngine.ts`, `src/ui/RitualCanvas.tsx`.

- **➗ Division** — `DIVISION` · BOON · Other group · CULT_SPECIFIC scope · pool Hastur · Uncommon; **parameters:** stack cap x3; 8 Souls; mechanic tag OddOut. **In-game behavior:** Usually divides OddOut groups by one plus the number of copies. Each group also has a 25% chance per copy to grow by 15% per copy instead. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared.; mechanic/prerequisite tag OddOut **Code path:** `src/core/RoundEngine.ts`.

- **🎭 Thespian's Grace** — `THESPIAN_S_GRACE` · BOON · Other group · CULT_SPECIFIC scope · pool Hastur · Uncommon; **parameters:** stack cap x3; 8 Souls; per-stack stat deltas: targetExpirySeconds +0.5. **In-game behavior:** Each copy adds half a second to target time. Clearing a target has a 25% chance per copy to refresh the scanner and reshuffle scanner-obscuring Blights. **Wiring:** Data-driven: ModifierRuntime scales the declared deltas by owned stacks and the corresponding simulation/UI reads those stat keys. **Code path:** `src/core/RoundEngine.ts`, `src/modifiers/ModifierRuntime.ts`.

- **🕯️ Whispering Decoy** — `WHISPERING_DECOY` · BOON · Other group · CULT_SPECIFIC scope · pool Hastur · Uncommon; **parameters:** stack cap x3; 9 Souls; mechanic tag OddOut. **In-game behavior:** Each ambient emoji has a 20% chance per copy to appear at 10% lower opacity per copy. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared.; mechanic/prerequisite tag OddOut **Code path:** `src/core/RoundEngine.ts`.

#### Nyarlathotep pool (2)

- **👥 Group Mentality** — `GROUP_MENTALITY` · BOON · Other group · CULT_SPECIFIC scope · pool Nyarlathotep · Uncommon; **parameters:** stack cap x3; 8 Souls. **In-game behavior:** Makes target spawn positions cluster closer together; more copies pull targets into a tighter group. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared. **Code path:** `src/core/RoundEngine.ts`.

- **⚖️ Omen Variety** — `OMEN_VARIETY` · BOON · Other group · GOD_SPECIFIC scope · pool Nyarlathotep · Uncommon; **parameters:** stack cap x3; 8 Souls; per-stack stat deltas: blightOfferSlots +1. **In-game behavior:** Adds one Blight offer to each shop per copy without changing the required number of Blights you must take. **Wiring:** Data-driven: ModifierRuntime scales the declared deltas by owned stacks and the corresponding simulation/UI reads those stat keys. **Code path:** `src/modifiers/DraftManager.ts`.

#### SCANNER pool (1)

- **🔔 Early Warning Ring** — `EARLY_WARNING_RING` · BOON · Other group · SCANNER scope · pool SCANNER · Uncommon; **parameters:** stack cap x3; 8 Souls. **In-game behavior:** At round start, pulses every emoji once. After that, each copy pulses a random emoji at a time, yellow for targets and blue for others; the pulse changes every three seconds minus your copies, with a half-second minimum. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared. **Code path:** `src/core/RoundEngine.ts`.

### Rare (22)

#### Lilith pool (1)

- **🃏 Fool's Boon** — `FOOL_S_BOON` · BOON · Other group · CULT_SPECIFIC scope · pool Lilith · Rare; **parameters:** stack cap x3; 11 Souls. **In-game behavior:** Each active target grants one temporary Boon per copy when it appears. The Boons leave when that target is cleared or expires. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared. **Code path:** `src/core/RoundEngine.ts`.

#### Cthulhu pool (4)

- **🏳️‍🌈 Harpoon** — `HARPOON` · BOON · Other group · CULT_SPECIFIC scope · pool Cthulhu · Rare; **parameters:** stack cap x3; 12 Souls. **In-game behavior:** Every five, four, or three seconds, a pride flag flies across the chamber in a random line. It removes one, two, or three targets per copy, pops their bubbles, and awards normal Souls for each target it clears. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared. **Code path:** `src/core/RoundEngine.ts`.

- **🌊 From the Shallows** — `FROM_THE_SHALLOWS` · BOON · Other group · CULT_SPECIFIC scope · pool Cthulhu · Rare; **parameters:** stack cap x3; 10 Souls; mechanic tag Girly-Pop. **In-game behavior:** Up to one target per copy can appear with its bubble one hit from popping; those bubbles award the Souls for all their layers. Every target also has a 25% chance per copy to appear this way. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared.; mechanic/prerequisite tag Girly-Pop **Code path:** `src/core/RoundEngine.ts`.

- **🐙 R'lyeh Benediction** — `R_LYEH_BENEDICTION` · BOON · Other group · GOD_SPECIFIC scope · pool Cthulhu · Rare; **parameters:** stack cap x3; 11 Souls. **In-game behavior:** Slows down the movement of background targets. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared. **Code path:** `src/core/RoundEngine.ts`.

- **🫧 Overpressure** — `OVERPRESSURE` · BOON · Other group · CULT_SPECIFIC scope · pool Cthulhu · Rare; **parameters:** stack cap x3; 11 Souls; per-stack stat deltas: hitboxExpansionPercent +0.15. **In-game behavior:** Expands target hit areas by 15% per copy, making them easier to click. **Wiring:** Data-driven: ModifierRuntime scales the declared deltas by owned stacks and the corresponding simulation/UI reads those stat keys. **Code path:** `src/core/RoundEngine.ts`.

#### The God-Machine pool (3)

- **👁️ Test** — `TEST` · BOON · Main group · CULT_SPECIFIC scope · pool The God-Machine · Rare; **parameters:** stack cap x3; 11 Souls. **In-game behavior:** New emojis appear only in the active half of the playfield; existing emojis stay where they are. The active area changes every second per copy. With three copies, one quadrant is chosen at random; with four-way mirroring active, the halves split top and bottom. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared. **Code path:** `src/core/RoundEngine.ts`.

- **🌑 Monochrome Lens** — `MONOCHROME_LENS` · BOON · Other group · GOD_SPECIFIC scope · pool The God-Machine · Rare; **parameters:** stack cap x3; 12 Souls; per-stack stat deltas: lookalikePenaltySeconds -0.05. **In-game behavior:** Each copy reduces the monochrome lookalike penalty by 0.05 seconds. With three copies, similar-looking emojis are penalized in color rounds too, instead of using the usual ambient-miss penalty. **Wiring:** Data-driven: ModifierRuntime scales the declared deltas by owned stacks and the corresponding simulation/UI reads those stat keys. **Code path:** `src/core/RoundEngine.ts`.

- **🧭 Quadrant Lock** — `QUADRANT_LOCK` · BOON · Other group · CULT_SPECIFIC scope · pool The God-Machine · Rare; **parameters:** stack cap x2; 12 Souls. **In-game behavior:** While Spot the Difference is active, highlights each half or quadrant that contains a target. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared. **Code path:** `src/ui/App.tsx`.

#### Hastur pool (2)

- **🏠 Home Ward** — `HOME_WARD` · BOON · Main group · GOD_SPECIFIC scope · pool Hastur · Rare; **parameters:** stack cap x3; 12 Souls. When damage crosses Hearts from at/above half maximum to below half, it restores up to 1 Heart per stack. One charge is consumed per crossing (up to `stack` crossings per round); further damage while already below half does not retrigger it. The damage event is recorded before its same-event restore; restoration clamps at max Hearts and uses the normal corruption-clearing path. If Hearts never fall below half during the round, Home Ward awards `50 × stack` Souls at round end. **Code path:** `src/core/RoundEngine.ts`.

- **🔎 Outlier Intuition** — `OUTLIER_INTUITION` · BOON · Other group · CULT_SPECIFIC scope · pool Hastur · Rare; **parameters:** stack cap x3; 11 Souls; mechanic tag OddOut. **In-game behavior:** Briefly highlights a number of OddOut group emojis equal to your copies when a group appears; each highlight lasts half a second per copy. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared.; mechanic/prerequisite tag OddOut **Code path:** `src/core/RoundEngine.ts`.

#### Nyarlathotep pool (5)

- **🏷️ Demand of Karen's** — `DEMAND_OF_KAREN_S` · BOON · Main group · GOD_SPECIFIC scope · pool Nyarlathotep · Rare; **parameters:** stack cap x3; 12 Souls. **In-game behavior:** Each copy gives you one free Boon purchase in every newly generated shop. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared. **Code path:** `src/modifiers/DraftManager.ts`.

- **⚓ Lucid Anchor** — `LUCID_ANCHOR` · BOON · Other group · GLOBAL scope · pool Nyarlathotep · Rare; **parameters:** stack cap x3; 12 Souls. **In-game behavior:** At one or two copies, a misclick deals only two thirds or one third of a Heart. Three copies restore full misclick damage but heal one third of a Heart for each correct target click. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared. **Code path:** `src/core/RoundEngine.ts`.

- **👑 Black Pharaoh Favor** — `BLACK_PHARAOH_FAVOR` · BOON · Other group · GOD_SPECIFIC scope · pool Nyarlathotep · Rare; **parameters:** stack cap x3; 11 Souls. **In-game behavior:** Earns 10 Souls per copy when you finish a round. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared. **Code path:** `src/core/RoundEngine.ts`.

- **🛍️ Bazaar Expansion** — `BAZAAR_EXPANSION` · BOON · Other group · GOD_SPECIFIC scope · pool Nyarlathotep · Rare; **parameters:** stack cap x3; 12 Souls; per-stack stat deltas: boonOfferSlots +1. **In-game behavior:** Adds one Boon offer to each shop per copy. **Wiring:** Data-driven: ModifierRuntime scales the declared deltas by owned stacks and the corresponding simulation/UI reads those stat keys. **Code path:** `src/modifiers/DraftManager.ts`.

- **💤 Nya-rcoleptic Shop** — `NYA_RCOLEPTIC_SHOP` · BOON · Other group · GOD_SPECIFIC scope · pool Nyarlathotep · Rare; **parameters:** stack cap x3; 12 Souls. **In-game behavior:** Opens a fresh, paused Boon-only shop with no Blights at cumulative run milestones: halfway at x1, each third at x2, and each quarter at x3. Crossed milestones fire once; the regular end-of-run shop is not duplicated. Each stack adds one Heart Recovery slot: 10 Souls for +1 Heart, clearing corruption up to your current maximum. Each slot can be bought once per opening. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared. **Code path:** `src/modifiers/DraftManager.ts`, `src/ui/App.tsx`.

#### GLOBAL pool (2)

- **💰 Soul Tithe** — `SOUL_TITHE` · BOON · Other group · GLOBAL scope · pool GLOBAL · Rare; **parameters:** stack cap x3; 11 Souls; per-stack stat deltas: excisionCadence -1. **In-game behavior:** Earns one extra Soul every six target clears, with the interval shortened by one for each copy. **Wiring:** Data-driven: ModifierRuntime scales the declared deltas by owned stacks and the corresponding simulation/UI reads those stat keys. **Code path:** `src/core/RoundEngine.ts`.

- **⏳ Soul Ledger** — `SOUL_LEDGER` · BOON · Other group · GLOBAL scope · pool GLOBAL · Rare; **parameters:** stack cap x3; 13 Souls; per-stack stat deltas: reserveSouls +2. **In-game behavior:** For every five targets cleared, banks two extra Souls per copy for the end of the round. **Wiring:** Data-driven: ModifierRuntime scales the declared deltas by owned stacks and the corresponding simulation/UI reads those stat keys. **Code path:** `src/core/RoundEngine.ts`.

#### SCANNER pool (1)

- **🔒 Attribute Lock** — `ATTRIBUTE_LOCK` · BOON · Other group · SCANNER scope · pool SCANNER · Rare; **parameters:** stack cap x1; 11 Souls. **In-game behavior:** When category mode is already active, protects the main category clue from ordinary masking; it does not force category mode. Seal Breaker or a fully stacked Blindspot can override it. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared. **Code path:** `src/core/RoundEngine.ts`, `src/modifiers/DraftManager.ts`, `src/ui/App.tsx`, `src/ui/BottomScanner.tsx`.
- **🔖 Sub-Tag Tether** — `SUB_TAG_TETHER` · BOON · Other group · SCANNER scope · pool SCANNER · Rare; **parameters:** stack cap x3; 12 Souls; one restored subcategory clue per copy. **In-game behavior:** Each copy cancels one Sub-Tag Scramble stack; spare copies restore a masked SUB badge. Up to three copies can restore clues. **Wiring:** Event-driven scanner mask resolution. **Code path:** `src/ui/App.tsx`, `src/ui/BottomScanner.tsx`.

### Mythic (8)

#### Lilith pool (1)

- **🗡️ Sigil Severance** — `SIGIL_SEVERANCE` · BOON · Other group · CULT_SPECIFIC scope · pool Lilith · Mythic; **parameters:** stack cap x3; 15 Souls; per-stack stat deltas: temporaryBlightNegationChance +0.25. **In-game behavior:** Each copy has a 25% chance to cancel a new temporary Blight. With three copies, it also has a 25% chance to cancel a permanent Blight. **Wiring:** Data-driven: ModifierRuntime scales the declared deltas by owned stacks and the corresponding simulation/UI reads those stat keys. **Code path:** `src/modifiers/DraftManager.ts`.

#### Cthulhu pool (1)

- **🌊 Tidal Ward** — `TIDAL_WARD` · BOON · Other group · GOD_SPECIFIC scope · pool Cthulhu · Mythic; **parameters:** stack cap x3; 16 Souls; per-stack stat deltas: invulnerabilitySeconds +0.75. **In-game behavior:** Adds three quarters of a second of target safety per copy after a squid effect, and makes coral hazards easier to click. **Wiring:** Data-driven: ModifierRuntime scales the declared deltas by owned stacks and the corresponding simulation/UI reads those stat keys. **Code path:** `src/core/RoundEngine.ts`.

#### The God-Machine pool (1)

- **🧠 Human Machine Learning** — `HUMAN_MACHINE_LEARNING` · BOON · Other group · GOD_SPECIFIC scope · pool The God-Machine · Mythic; **parameters:** stack cap x3; 16 Souls. **In-game behavior:** Each click has a 50% chance to prevent Heart damage. After it triggers, it cannot help again for four seconds minus your copies, with a half-second minimum. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared. **Code path:** `src/core/RoundEngine.ts`.

#### Hastur pool (2)

- **⚡ Chain Lightning** — `CHAIN_LIGHTNING` · BOON · Other group · GOD_SPECIFIC scope · pool Hastur · Mythic; **parameters:** stack cap x3; 17 Souls. **In-game behavior:** Each connection independently has a 20% / 35% / 50% chance to extend the lightning chain, up to 3 / 5 / 7 active targets. Linked targets are excised in unison. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared. **Code path:** `src/core/RoundEngine.ts`.

- **📣 Court Crier** — `COURT_CRIER` · BOON · Other group · GOD_SPECIFIC scope · pool Hastur · Mythic; **parameters:** stack cap x3; 16 Souls; per-stack stat deltas: clueWindowSeconds +0.75. **In-game behavior:** Keeps the boss’s clue visible for longer before it changes. **Wiring:** Data-driven: ModifierRuntime scales the declared deltas by owned stacks and the corresponding simulation/UI reads those stat keys. **Code path:** `src/core/RoundEngine.ts`.

#### GLOBAL pool (1)

- **🩸 Transfusion Pact** — `TRANSFUSION_PACT` · BOON · Other group · GLOBAL scope · pool GLOBAL · Mythic; **parameters:** stack cap x3; 15 Souls. **In-game behavior:** Whenever you lose a Heart, gain two Souls per copy. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared. **Code path:** `src/core/RoundEngine.ts`.

#### SCANNER pool (1)

- **🔍 Omniscient Lens** — `OMNISCIENT_LENS` · BOON · Other group · SCANNER scope · pool SCANNER · Mythic; **parameters:** stack cap x3; 16 Souls. **In-game behavior:** Reveals centered, translucent category labels over each field emoji: one copy shows the main category, two show the main and subcategory, and three or more also reveal color. Labels stay within the canvas and are drawn on the canvas, so they do not alter click hitboxes. **Wiring:** Event-driven UI rendering. **Code path:** `src/ui/RitualCanvas.tsx`, `src/ui/App.tsx`.

### Legendary (9)

#### Lilith pool (1)

- **💰 Rumpel's Bargain** — `RUMPEL_S_BARGAIN` · BOON · Other group · GOD_SPECIFIC scope · pool Lilith · Legendary; **parameters:** stack cap x3; 20 Souls. **In-game behavior:** Target/emoji expiry and successful clear both queue temporary Boon grants based on active intruders and Rumpel stacks. A resolved entity can trigger only once, even if clear and expiry callbacks meet on the same resolution tick. **Wiring:** Event-driven through the target lifecycle and `ModifierRuntime` grant evaluator; queued Boons are handed to DraftManager on the next target spawn. **Code path:** `src/core/RoundEngine.ts`, `src/modifiers/ModifierRuntime.ts`, `src/modifiers/DraftManager.ts`.

#### Cthulhu pool (1)

- **👆 Pop Helper** — `POP_HELPER` · BOON · Other group · CULT_SPECIFIC scope · pool Cthulhu · Legendary; **parameters:** stack cap x1; 11 Souls; per-stack stat deltas: helperCount +1. **In-game behavior:** Automatically clicks a bubbled target when available, otherwise the current target. Clanker Think disables it. **Wiring:** Data-driven: ModifierRuntime scales the declared deltas by owned stacks and the corresponding simulation/UI reads those stat keys. **Code path:** `src/core/RoundEngine.ts`.

#### The God-Machine pool (1)

- **❄️ Kelvinsecond** — `KELVINSECOND` · BOON · Other group · GOD_SPECIFIC scope · pool The God-Machine · Legendary; **parameters:** stack cap x3; 20 Souls; per-stack stat deltas: freezeSeconds +1. **In-game behavior:** Just before a target disappears, freezes targets and their timers for a few seconds. **Wiring:** Data-driven: ModifierRuntime scales the declared deltas by owned stacks and the corresponding simulation/UI reads those stat keys. **Code path:** `src/core/RoundEngine.ts`.

#### Nyarlathotep pool (3)

- **🧶 Yarnball** — `NYA_RN_BALL` · BOON · Other group · CULT_SPECIFIC scope · pool Nyarlathotep · Legendary; **parameters:** stack cap x3; 22 Souls; per-stack stat deltas: concurrentTethers +1, bounceVelocityPercent +15. **In-game behavior:** A bouncing yarn ball clicks targets or walls and leaves moving tethers. Passing a tether through a target clears it; copies add one simultaneous tether and 15% ball speed each. **Wiring:** Data-driven: ModifierRuntime scales the declared deltas by owned stacks and the corresponding simulation/UI reads those stat keys. **Code path:** `src/core/RoundEngine.ts`, `src/modifiers/ModifierRuntime.ts`.

- **🔐 Vault Lock** — `VAULT_LOCK` · BOON · Other group · GOD_SPECIFIC scope · pool Nyarlathotep · Legendary; **parameters:** stack cap x3; 22 Souls. **In-game behavior:** At round start, pauses the game so you can protect up to one Boon per copy for that round. The first copy earns 25 Souls at round end; two copies earn 50 Souls on first entering Nyarlathotep’s shop; three copies earn 100 Souls during a Nyarlathotep boss reset. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared. **Code path:** `src/core/RoundEngine.ts`, `src/modifiers/DraftManager.ts`, `src/ui/App.tsx`.

- **👁️ The Unblinking Eye** — `UNBLINKING_EYE` · BOON · Other group · GOD_SPECIFIC scope · pool Nyarlathotep · Legendary; **parameters:** stack cap x3; 21 Souls; per-stack stat deltas: watchedTargets +1. **In-game behavior:** An eye watches one target near expiry per copy. Clicking its eye clears the target but adds one third of a Heart in corruption; clicking the watched target heals one third, spilling into other damaged Hearts. **Wiring:** Data-driven: ModifierRuntime scales the declared deltas by owned stacks and the corresponding simulation/UI reads those stat keys. **Code path:** `src/core/RoundEngine.ts`.

#### GLOBAL pool (1)

- **👑 Cosmic Dividend** — `COSMIC_DIVIDEND` · BOON · Other group · GLOBAL scope · pool GLOBAL · Legendary; **parameters:** stack cap x3; 20 Souls. **In-game behavior:** At round end, earns 10% of your current Souls per copy, rounded down. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared. **Code path:** `src/core/RoundEngine.ts`.

#### SCANNER pool (1)

- **🎯 Quantum Reticle** — `QUANTUM_RETICLE` · BOON · Other group · SCANNER scope · pool SCANNER · Legendary; **parameters:** stack cap x3; 21 Souls. **In-game behavior:** Reduces the number of background emojis by three per copy, down to none. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared. **Code path:** `src/core/RoundEngine.ts`.

### Ancient (2)

#### GLOBAL pool (1)

- **🏺 Vessel Ward** — `VESSEL_WARD` · BOON · Other group · GLOBAL scope · pool GLOBAL · Ancient; **parameters:** stack cap x1; 28 Souls. **In-game behavior:** Once per run, intercepts a fatal Heart loss that would end the ritual, restores the player to 1 Heart (within the active maximum, including Fragile Vessel), clears fatal corruption, and stabilizes the round for one second. Ordinary Heart losses do not consume the charge. The charge is stored with save progress and does not refill at round or shop transitions. **Code path:** `src/core/RoundEngine.ts`, `src/ui/App.tsx`, `src/ui/saveFiles.ts`.

#### SCANNER pool (1)

- **👁️ True Sight Matrix** — `TRUE_SIGHT_MATRIX` · BOON · Other group · SCANNER scope · pool SCANNER · Ancient; **parameters:** stack cap x1; 28 Souls; per-stack stat deltas: scannerOpacity +1. **In-game behavior:** Protects scanner clues from effects that hide them, except a fully stacked Blindspot. **Wiring:** Data-driven: ModifierRuntime scales the declared deltas by owned stacks and the corresponding simulation/UI reads those stat keys. **Code path:** `src/core/RoundEngine.ts`, `src/ui/App.tsx`.

## Blights

Tier counts: Common: 11 · Uncommon: 14 · Rare: 24 · Mythic: 10 · Legendary: 6 · Ancient: 2 (total 67).

`EYED_SPIRAL` (EyedSpiral) is a globally scoped Rare Blight with a three-stack cap and no purchase cost. It is directly offerable because it activates EyeSpy itself; it does not require Nyarlathotep to be selected. Each ordinary misclick advances the target clue through MAIN, SUB, and COLOR and adds one third of corruption. Heart loss resets corruption and clue progress, and a new target resets its clue to MAIN. It participates in the shared StD/OddOut/EyeSpy resolver, preserving StD layout, OddOut target/category selection, and scanner cards for every active target.

### Common (11)

#### Lilith pool (3)

- **😈 Loki's 2 Cents** — `LOKI_S_2_CENTS` · BLIGHT · Other group · CULT_SPECIFIC scope · pool Lilith · Common; **parameters:** stack cap x5; no catalog Soul cost; temporary=true; per-stack stat deltas: copies +2; expiry delta +0.3s/stack; round timer delta +0.3s/stack; activates Fecundity. **In-game behavior:** Adds two extra copies of targets to the board and activates the Fecundity effect. **Wiring:** Data-driven: ModifierRuntime scales the declared deltas by owned stacks and the corresponding simulation/UI reads those stat keys.; acquisition activates Fecundity **Code path:** `src/config/GameConfig.ts`, `src/core/RoundEngine.ts`, `src/modifiers/DraftManager.ts`.

- **✨ Added Ambience** — `ADDED_AMBIENCE` · BLIGHT · Other group · GLOBAL scope · pool Lilith · Common; **parameters:** stack cap x5; no catalog Soul cost; temporary=true; per-stack stat deltas: ambientEmojis +5; expiry delta +0.2s/stack; round timer delta +0.2s/stack. **In-game behavior:** Adds harmless background emojis and immediately replaces ordinary ambient emojis as they expire while active. The starting and replenished population target is 15 plus five per stack minus three per Quantum Reticle stack, floored at zero. At x5, the chamber cap rises from 30 to 55 before Quantum Reticle reductions. **Wiring:** Data-driven deltas and expiry-triggered refill in `src/core/RoundEngine.ts`.

- **🌿 Wild Proliferation** — `WILD_PROLIFERATION` · BLIGHT · Other group · CULT_SPECIFIC scope · pool Lilith · Common; **parameters:** stack cap x5; no catalog Soul cost; temporary=false; mechanic tag Fecundity. **In-game behavior:** When targets spawn, each copy has a 15% chance per stack to add that many extra targets to the active timer. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared.; mechanic/prerequisite tag Fecundity **Code path:** `src/core/RoundEngine.ts`.

#### Cthulhu pool (1)

- **🫧 Double Bubble** — `DOUBLE_BUBBLE` · BLIGHT · Other group · CULT_SPECIFIC scope · pool Cthulhu · Common; **parameters:** stack cap x5; no catalog Soul cost; temporary=true; expiry delta +0.3s/stack; round timer delta +0.3s/stack; mechanic tag Girly-Pop. **In-game behavior:** Requires Girly-Pop to be active and does not grant Pop It Girl. Targets need extra bubble hits, and the added timer effects scale with copies. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared.; mechanic/prerequisite tag Girly-Pop **Code path:** `src/core/RoundEngine.ts`, `src/modifiers/DraftManager.ts`.

#### The God-Machine pool (1)

- **➕ Add_Spot_Difference.exe** — `ADD_SPOT_DIFFERENCE_EXE` · BLIGHT · Other group · CULT_SPECIFIC scope · pool The God-Machine · Common; **parameters:** stack cap x1; no catalog Soul cost; temporary=true; expiry delta +0.5s/stack; round timer delta +0.5s/stack; mechanic tag Spot the Difference; activates Spot the Difference. **In-game behavior:** Adds a Spot the Difference challenge to the round. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared.; mechanic/prerequisite tag Spot the Difference; acquisition activates Spot the Difference **Code path:** `src/modifiers/DraftManager.ts`.

#### GLOBAL pool (1)

- **⏳ Brisk Decay** — `BRISK_DECAY` · BLIGHT · Other group · GLOBAL scope · pool GLOBAL · Common; **parameters:** stack cap x5; no catalog Soul cost; temporary=false; per-stack stat deltas: targetShrinkSeconds -0.4. **In-game behavior:** Gives targets less time before they disappear. **Wiring:** Data-driven: ModifierRuntime scales the declared deltas by owned stacks and the corresponding simulation/UI reads those stat keys. **Code path:** `src/modifiers/ModifierRuntime.ts`.

#### SCANNER pool (1)

- **📺 Static Flicker** — `STATIC_FLICKER` · BLIGHT · Other group · SCANNER scope · pool SCANNER · Common; **parameters:** stack cap x5; no catalog Soul cost; temporary=false; per-stack stat deltas: scannerDelaySeconds +0.2. **In-game behavior:** Switches the scanner to category mode and delays clue updates by 0.2 seconds per copy. **Wiring:** Data-driven: ModifierRuntime scales the declared deltas by owned stacks and the corresponding simulation/UI reads those stat keys. **Code path:** `src/core/RoundEngine.ts`, `src/modifiers/DraftManager.ts`, `src/ui/BottomScanner.tsx`.

### Uncommon (15)

#### Lilith pool (2)

- **🌫️ Halia's Hazy Blights** — `HALIA_S_HAZY_BLIGHTS` · BLIGHT · Other group · CULT_SPECIFIC scope · pool Lilith · Uncommon; **parameters:** stack cap x3; no catalog Soul cost; temporary=false. **In-game behavior:** Adds one temporary Blight per copy at the start of each round. These Blights are removed when the round ends. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared. **Code path:** `src/ui/App.tsx`.

- **🪞 Mirror Mirage** — `MIRROR_MIRAGE` · BLIGHT · Other group · CULT_SPECIFIC scope · pool Lilith · Uncommon; **parameters:** stack cap x3; no catalog Soul cost; temporary=true; per-stack stat deltas: phantomCount +1; expiry delta +0.4s/stack; round timer delta +0.4s/stack. **In-game behavior:** Adds fading mirror images near targets. Each mirror has a 50% chance to copy the emoji identity of an on-screen target, decoy, or ambient and spawn beside that source; otherwise it copies the target. A mirror is replaced on expiry while the Blight is active. Clicking one counts as a miss. **Wiring:** Data-driven stack deltas and event-driven spawn, positioning, expiry refill, and click handling in `src/core/RoundEngine.ts`.

#### Cthulhu pool (2)

- **🫧 Popit-Girl!** — `POPIT_GIRL` · BLIGHT · Main group · CULT_SPECIFIC scope · pool Cthulhu · Uncommon; **parameters:** stack cap x1; no catalog Soul cost; temporary=true; expiry delta +0.5s/stack; round timer delta +0.5s/stack; activates Girly-Pop. **In-game behavior:** Gives targets bubble shields that take clicks to pop before the target can be cleared. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared.; acquisition activates Girly-Pop **Code path:** `src/core/RoundEngine.ts`, `src/modifiers/DraftManager.ts`.

- **🌊 Bubble Drift** — `BUBBLE_DRIFT` · BLIGHT · Other group · CULT_SPECIFIC scope · pool Cthulhu · Uncommon; **parameters:** stack cap x3; no catalog Soul cost; temporary=true; expiry delta +0.4s/stack; round timer delta +0.4s/stack. **In-game behavior:** Field emojis drift in random directions and speeds. Each copy doubles the drift area and strength. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared. **Code path:** `src/core/RoundEngine.ts`.

#### The God-Machine pool (4)

- **🧭 w4y** — `W4Y` · BLIGHT · Other group · CULT_SPECIFIC scope · pool The God-Machine · Uncommon; **parameters:** stack cap x1; no catalog Soul cost; temporary=false; per-stack stat deltas: quadrantSplit +1; expiry delta +0.6s/stack; round timer delta +0.6s/stack; mechanic tag Spot the Difference. **In-game behavior:** Requires Spot the Difference to be active and does not grant Add Spot the Difference.exe. Ambient emojis mirror into all four quadrants; target copies appear in three segments, leaving out one segment that does not contain the main target. **Wiring:** Data-driven: ModifierRuntime scales the declared deltas by owned stacks and the corresponding simulation/UI reads those stat keys.; mechanic/prerequisite tag Spot the Difference **Code path:** `src/core/RoundEngine.ts`, `src/modifiers/DraftManager.ts`, `src/ui/App.tsx`, `src/ui/RitualCanvas.tsx`.

- **🧭 Directional Indication** — `DIRECTIONAL_INDICATION` · BLIGHT · Other group · SCANNER scope · pool The God-Machine · Uncommon; **parameters:** stack cap x2; no catalog Soul cost; temporary=false; expiry delta +0.5s/stack; round timer delta +0.5s/stack. **In-game behavior:** Switches the scanner to category mode and adds direction clues. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared. **Code path:** `src/core/RoundEngine.ts`, `src/modifiers/DraftManager.ts`, `src/ui/BottomScanner.tsx`.

- **🪞 Mirror Jitter** — `MIRROR_JITTER` · BLIGHT · Other group · SCANNER scope · pool The God-Machine · Uncommon; **parameters:** stack cap x3; no catalog Soul cost; temporary=false; expiry delta +0.3s/stack; round timer delta +0.3s/stack. **In-game behavior:** Each copy gives a clicked emoji a 20% chance per copy to teleport away instead of registering the click. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared. **Code path:** `src/core/RoundEngine.ts`.

- **📺 Line Noise** — `LINE_NOISE` · BLIGHT · Other group · CULT_SPECIFIC scope · pool The God-Machine · Uncommon; **parameters:** stack cap x3; no catalog Soul cost; temporary=false; per-stack stat deltas: canvasBlur +0.1; expiry delta +0.3s/stack; round timer delta +0.3s/stack. **In-game behavior:** Adds 0.3 seconds to target expiry and the round timer per stack, and increases canvas blur by 10% per stack (1 CSS px per stack against the 10 px reference scale). **Wiring:** `ModifierRuntime` publishes additive expiry, round-time, and canvas-blur deltas; `RitualCanvas` applies the blur while composing it with shop and boss-phase blur.

#### Hastur pool (1)

- **🎭 Inversion** — `INVERSION` · BLIGHT · Other group · CULT_SPECIFIC scope · pool Hastur · Uncommon; **parameters:** stack cap x3; no catalog Soul cost; temporary=true. **In-game behavior:** Targets start at their largest size and steadily shrink until they disappear. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared. **Code path:** `src/core/RoundEngine.ts`.

#### GLOBAL pool (1)

- **🥊 Heavy Hand** — `HEAVY_HAND` · BLIGHT · Other group · GLOBAL scope · pool GLOBAL · Uncommon; **parameters:** stack cap x3; no catalog Soul cost; temporary=false; per-stack stat deltas: graceBufferMs -50. **In-game behavior:** Shortens the grace period after a click, so another click can count sooner. **Wiring:** Data-driven: ModifierRuntime scales the declared deltas by owned stacks and the corresponding simulation/UI reads those stat keys. **Code path:** `src/config/GameConfig.ts`, `src/core/RoundEngine.ts`.

#### SCANNER pool (1)

- **🙈 Chromatic Blindness** — `CHROMATIC_BLINDNESS` · BLIGHT · Other group · SCANNER scope · pool SCANNER · Uncommon; **parameters:** stack cap x3; no catalog Soul cost; temporary=false. **In-game behavior:** Switches the scanner to category mode and excludes one color clue per copy for each target. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared. **Code path:** `src/core/RoundEngine.ts`, `src/modifiers/DraftManager.ts`, `src/ui/App.tsx`, `src/ui/BottomScanner.tsx`.

### Rare (24)

#### Lilith pool (1)

- **👥 Intruding Intruders** — `INTRUDING_INTRUDERS` · BLIGHT · Main group · CULT_SPECIFIC scope · pool Lilith · Rare; **parameters:** stack cap x3; no catalog Soul cost; temporary=true; expiry delta +1s/stack; round timer delta +1s/stack. **In-game behavior:** Adds distinct targets that share the active target expiry timer, and adds one further intruder per copy on an independent cadence matching the target expiry interval. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared. **Code path:** `src/core/RoundEngine.ts`.

#### Cthulhu pool (2)

- **🪸 Corralling** — `CORAL_CORRALLING` · BLIGHT · Other group · GOD_SPECIFIC scope · pool Cthulhu · Rare; **parameters:** stack cap x3; no catalog Soul cost; temporary=false; per-stack stat deltas: clickRadius -1; expiry delta +0.4s/stack; round timer delta +0.4s/stack. **In-game behavior:** A faint coral line warns for half a second before crossing the field horizontally or vertically; at three copies it can also cross diagonally. Touching an active line triggers a tentacle strike. Each copy reduces click radius by one pixel. **Wiring:** Data-driven: ModifierRuntime scales the declared deltas by owned stacks and the corresponding simulation/UI reads those stat keys. **Code path:** `src/core/RoundEngine.ts`.

- **🛡️ Thickened Membrane** — `THICKENED_MEMBRANE` · BLIGHT · Other group · CULT_SPECIFIC scope · pool Cthulhu · Rare; **parameters:** stack cap x3; no catalog Soul cost; temporary=false; expiry delta +0.4s/stack; round timer delta +0.4s/stack. **In-game behavior:** A bubble click has a 25% chance to grant one Soul without bringing the target closer to being cleared. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared. **Code path:** `src/core/RoundEngine.ts`.

#### The God-Machine pool (2)

- **🔓 Please Unlock Ritual** — `PLEASE_UNLOCK_RITUAL` · BLIGHT · Main group · GOD_SPECIFIC scope · pool The God-Machine · Rare; **parameters:** stack cap x2; no catalog Soul cost; temporary=true; expiry delta +1.5s/stack; round timer delta +1.5s/stack. **In-game behavior:** Every few seconds, an arrow handle on a directional swipe bar blocks player input and pauses the ritual main clock while target expiry and spawning continue. The player must press within the circular handle hitbox and drag it to the far end; a green bar fills behind the handle. The hit radius is 36 CSS px divided by the square root of stack count, with a 14 px minimum, and perpendicular drift beyond the lesser of that radius or 24 px cancels and resets the attempt. A successful swipe unlocks input and adds time to the target-expiry and round timers. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared. **Code path:** `src/core/RoundEngine.ts`, `src/ui/RitualCanvas.tsx`.

- **📌 Cursor Pin** — `CURSOR_PIN` · BLIGHT · Other group · CULT_SPECIFIC scope · pool The God-Machine · Rare; **parameters:** stack cap x3; no catalog Soul cost; temporary=false. **In-game behavior:** Every 5 seconds, a TECH system interrupt locks the cursor for 0.4, 0.6, or 0.8 seconds depending on its stack count. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared. **Code path:** `src/core/RoundEngine.ts`.

#### Hastur pool (8)

- **🙈 Blindspot** — `BLINDSPOT` · BLIGHT · Main group · SCANNER scope · pool Hastur · Rare; **parameters:** stack cap x3; no catalog Soul cost; temporary=true; per-stack stat deltas: maskedBadges +1; expiry delta +0.6s/stack; round timer delta +0.6s/stack. **In-game behavior:** Switches the scanner to category mode and masks random category clues. At three copies, it can obscure clues despite Attribute Lock, Crisp Telemetry, or scanner-protection effects. **Wiring:** Data-driven: ModifierRuntime scales the declared deltas by owned stacks and the corresponding simulation/UI reads those stat keys. **Code path:** `src/core/RoundEngine.ts`, `src/modifiers/DraftManager.ts`, `src/ui/App.tsx`, `src/ui/BottomScanner.tsx`.

- **🦑 Corner Tendril** — `CORNER_TENDRIL` · BLIGHT · Other group · CULT_SPECIFIC scope · pool Hastur · Rare; **parameters:** stack cap x3; no catalog Soul cost; temporary=false; per-stack stat deltas: cornerTendrilPushPx +24; expiry delta +0.3s/stack; round timer delta +0.3s/stack. **In-game behavior:** Periodically moves field emojis to new positions. At three copies, it also reshuffles all active targets and refreshes their scanner clues and directional arrows. **Wiring:** Data-driven: ModifierRuntime scales the declared deltas by owned stacks and the corresponding simulation/UI reads those stat keys. **Code path:** `src/core/RoundEngine.ts`.

- **🏹 PointOut** — `POINTOUT` · BLIGHT · Other group · CULT_SPECIFIC scope · pool Hastur · Rare; **parameters:** stack cap x3; no catalog Soul cost; temporary=true; per-stack stat deltas: pointOutArrowLifetimeSeconds -1. **In-game behavior:** Adds clickable arrows that point toward ambients and decoys; missed arrows corrupt a Heart. **Wiring:** Data-driven: ModifierRuntime scales the declared deltas by owned stacks and the corresponding simulation/UI reads those stat keys. **Code path:** `src/core/RoundEngine.ts`, `src/ui/RitualCanvas.tsx`.

- **🍝 Imposter Im🍝** — `IMPOSTER_IMPASTA` · BLIGHT · Other group · GOD_SPECIFIC scope · pool Hastur · Rare; **parameters:** stack cap x3; no catalog Soul cost; temporary=false; expiry delta +0.4s/stack; round timer delta +0.4s/stack. **In-game behavior:** Adds see-through copies of a random target. Each copy has a 50% chance to use an on-screen target, decoy, or ambient's emoji identity and spawn beside that source; otherwise it copies the target. More stacks make the copies more visible; clicking one damages a Heart. **Wiring:** Event-driven spawn, positioning, timer, and click handling in `src/core/RoundEngine.ts`.

- **🕵️‍♂️🕵️ Double Agent** — `DOUBLE_AGENT` · BLIGHT · Other group · CULT_SPECIFIC scope · pool Hastur · Rare; **parameters:** stack cap x3; no catalog Soul cost; temporary=true; expiry delta +0.3s/stack; round timer delta +0.3s/stack. **In-game behavior:** In OddOut clusters, turns one decoy per stack into an extra target. Outside OddOut, marks one ambient emoji per stack as a hidden target; its independent timer replenishes cleared marks. Missing one adds one third of a Heart in corruption per stack. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared. **Code path:** `src/core/RoundEngine.ts`.

- **➕ Addition** — `ADDITION` · BLIGHT · Other group · CULT_SPECIFIC scope · pool Hastur · Rare; **parameters:** stack cap x3; no catalog Soul cost; temporary=true; per-stack stat deltas: oddOutClusters +1; expiry delta +1s/stack; round timer delta +1s/stack; mechanic tag OddOut; activates OddOut. **In-game behavior:** Adds another OddOut target and category matched group on its own cadence, independent of primary target excision. **Wiring:** Data-driven: ModifierRuntime scales the declared deltas by owned stacks and the corresponding simulation/UI reads those stat keys.; mechanic/prerequisite tag OddOut; acquisition activates OddOut **Code path:** `src/core/RoundEngine.ts`.

- **🕊️ Expanded Flock** — `EXPANDED_FLOCK` · BLIGHT · Other group · CULT_SPECIFIC scope · pool Hastur · Rare; **parameters:** stack cap x3; no catalog Soul cost; temporary=false; expiry delta +0.3s/stack; round timer delta +0.3s/stack; mechanic tag OddOut. **In-game behavior:** Adds two decoy emojis and one odd target per copy to each OddOut group. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared.; mechanic/prerequisite tag OddOut **Code path:** `src/core/RoundEngine.ts`.

- **🔮 Fleeting Omen** — `FLEETING_OMEN` · BLIGHT · Other group · GOD_SPECIFIC scope · pool Hastur · Rare; **parameters:** stack cap x3; no catalog Soul cost; temporary=false; per-stack stat deltas: clueWindowSeconds -0.5. **In-game behavior:** Caps scanner clue visibility at the base target timer divided by one plus your copies, with a 500 ms minimum; target expiry is unchanged. **Wiring:** Data-driven: ModifierRuntime scales the declared deltas by owned stacks and the corresponding simulation/UI reads those stat keys. **Code path:** `src/core/RoundEngine.ts`.

#### Nyarlathotep pool (3)

- **🤖 Clanker Think** — `CLANKER_THINK` · BLIGHT · Main group · GLOBAL scope · pool Nyarlathotep · Rare; **parameters:** stack cap x1; no catalog Soul cost; temporary=true; per-stack stat deltas: autoclickersDisabled +1. **In-game behavior:** Turns off all automatic clickers, including helpful and harmful ones. **Wiring:** Data-driven: ModifierRuntime scales the declared deltas by owned stacks and the corresponding simulation/UI reads those stat keys. **Code path:** `src/core/RoundEngine.ts`.

- **🔒 Scarcity Clause** — `SCARCITY_CLAUSE` · BLIGHT · Other group · GOD_SPECIFIC scope · pool Nyarlathotep · Rare; **parameters:** stack cap x2; no catalog Soul cost; temporary=true; per-stack stat deltas: boonOfferSlots -1. **In-game behavior:** Removes one Boon offer per copy, down to one offer. **Wiring:** Data-driven: ModifierRuntime scales the declared deltas by owned stacks and the corresponding simulation/UI reads those stat keys. **Code path:** `src/modifiers/DraftManager.ts`.

- **🫣 Narrowed Fate** — `NARROWED_FATE` · BLIGHT · Other group · GOD_SPECIFIC scope · pool Nyarlathotep · Rare; **parameters:** stack cap x2; no catalog Soul cost; temporary=true; per-stack stat deltas: blightOfferSlots -1. **In-game behavior:** Removes one Blight offer per copy, down to one offer; required Blight picks stay the same. **Wiring:** Data-driven: ModifierRuntime scales the declared deltas by owned stacks and the corresponding simulation/UI reads those stat keys. **Code path:** `src/modifiers/DraftManager.ts`.

#### GLOBAL pool (1)

- **💸 Soul Tithe Debt** — `SOUL_TITHE_DEBT` · BLIGHT · Other group · GLOBAL scope · pool GLOBAL · Rare; **parameters:** stack cap x3; no catalog Soul cost; temporary=false; per-stack stat deltas: soulSuppressionCadence -1. **In-game behavior:** Some targets you clear earn no Souls. Extra copies make this happen more often. **Wiring:** Data-driven: ModifierRuntime scales the declared deltas by owned stacks and the corresponding simulation/UI reads those stat keys. **Code path:** `src/core/RoundEngine.ts`.

#### SCANNER pool (1)

- **🔀 Sub-Tag Scramble** — `SUB_TAG_SCRAMBLE` · BLIGHT · Other group · SCANNER scope · pool SCANNER · Rare; **parameters:** stack cap x3; no catalog Soul cost; temporary=false. **In-game behavior:** Switches the scanner to category mode and excludes one subcategory clue per copy for each target. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared. **Code path:** `src/core/RoundEngine.ts`, `src/modifiers/DraftManager.ts`, `src/ui/App.tsx`, `src/ui/BottomScanner.tsx`.
- **🔓 Seal Breaker** — `SEAL_BREAKER` · BLIGHT · Other group · SCANNER scope · pool SCANNER · Rare; **parameters:** stack cap x1; temporary=false. **In-game behavior:** Hides the MAIN clue across scanner panels and overrides Attribute Lock. True Sight Matrix still protects clues until Blindspot reaches x3. **Wiring:** Event-driven scanner rendering. **Code path:** `src/ui/App.tsx`, `src/ui/BottomScanner.tsx`.
- **🧵 Narrowed Decoy Tuning** — `NARROWED_DECOY_TUNING` · BLIGHT · Other group · CULT_SPECIFIC scope · pool Hastur · Rare; **parameters:** stack cap x1; temporary=false; requires OddOut. **In-game behavior:** OddOut ambient emojis match all three scanner categories; each decoy independently matches exactly one randomized scanner category instead of two. The OddOut target remains distinct from all three. **Wiring:** Event-driven cluster construction in `src/mechanics/CultMechanics.ts` and `src/core/RoundEngine.ts`.
- **🌀 EyedSpiral** — `EYED_SPIRAL` · BLIGHT · Other group · GLOBAL scope · pool GLOBAL · Rare; **parameters:** stack cap x3; no catalog Soul cost; activates EyeSpy. **In-game behavior:** Directly offerable without Nyarlathotep selected. Ordinary misclicks reveal MAIN, SUB, then COLOR and add one third of corruption; each new target resets to MAIN, and Heart loss clears clue progress and corruption. **Wiring:** `src/modifiers/ModifierCatalog.ts`, `src/modifiers/ModifierRuntime.ts`, `src/core/RoundEngine.ts`, `src/mechanics/CultMechanics.ts`.

### Mythic (10)

#### Lilith pool (2)

- **🃏 Fool's Blight** — `FOOL_S_BLIGHT` · BLIGHT · Other group · GOD_SPECIFIC scope · pool Lilith · Mythic; **parameters:** stack cap x3; no catalog Soul cost; temporary=false. **In-game behavior:** Each target expiry grants permanent Blights. More copies grant more Blights each time. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared. **Code path:** `src/core/RoundEngine.ts`, `src/modifiers/DraftManager.ts`.

- **🕯️ Lingering Curse** — `LINGERING_CURSE` · BLIGHT · Other group · GOD_SPECIFIC scope · pool Lilith · Mythic; **parameters:** stack cap x3; no catalog Soul cost; temporary=false. **In-game behavior:** When a target timer expires with targets still active, each copy gives a 25% chance per stack to make temporary Blights permanent, up to the number of expired targets. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared. **Code path:** `src/core/RoundEngine.ts`.

#### Cthulhu pool (2)

- **🐙 Tent-So-Cruel** — `TENT_SO_CRUEL` · BLIGHT · Other group · GOD_SPECIFIC scope · pool Cthulhu · Mythic; **parameters:** stack cap x2; no catalog Soul cost; temporary=false. **In-game behavior:** Activates five Squid/Octopus overlays; with Fecundity, the second stack adds two overlays and speeds their cadence. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared. **Code path:** `src/core/RoundEngine.ts`, `src/modifiers/DraftManager.ts`.

- **🦑 Abyssal Swarm** — `ABYSSAL_SWARM` · BLIGHT · Other group · GOD_SPECIFIC scope · pool Cthulhu · Mythic; **parameters:** stack cap x3; no catalog Soul cost; temporary=false. **In-game behavior:** Automatically activates Tent-So-Cruel, keeps squid and octopus overlays visible longer per copy, and shortens the post-tentacle safety period per copy. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared. **Code path:** `src/modifiers/DraftManager.ts`.

#### The God-Machine pool (1)

- **🔴 The Machine is a Deadly Laser** — `THE_MACHINE_IS_A_DEADLY_LASER` · BLIGHT · Other group · GOD_SPECIFIC scope · pool The God-Machine · Mythic; **parameters:** stack cap x3; no catalog Soul cost; temporary=false. **In-game behavior:** Every 2.0 / 1.8 / 1.6 seconds, a faint laser warning appears for half a second before it sweeps across the field. If the active laser crosses the mouse cursor, it adds one third of a Heart in corruption. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared. **Code path:** `src/core/RoundEngine.ts`.

#### Nyarlathotep pool (3)

- **🔀 Ra-nya-omizer Run** — `RA_NYA_OMIZER_RUN` · BLIGHT · Other group · GOD_SPECIFIC scope · pool Nyarlathotep · Mythic; **parameters:** stack cap x3; no catalog Soul cost; temporary=false. **In-game behavior:** Each click rerolls one active Boon or Blight per copy, choosing either type at random and keeping the same tier. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared. **Code path:** `src/core/RoundEngine.ts`, `src/ui/App.tsx`.

- **🗣️ Hate Speech** — `HATE_SPEECH` · BLIGHT · Other group · GLOBAL scope · pool Nyarlathotep · Mythic; **parameters:** stack cap x3; no catalog Soul cost; temporary=true; per-stack stat deltas: emptyClickCorruption +0.3333333333333333. **In-game behavior:** Clicking empty space damages a Heart. **Wiring:** Data-driven: ModifierRuntime scales the declared deltas by owned stacks and the corresponding simulation/UI reads those stat keys. **Code path:** `src/core/RoundEngine.ts`.

- **💬 Fevered Whispers** — `FEVERED_WHISPERS` · BLIGHT · Other group · GLOBAL scope · pool Nyarlathotep · Mythic; **parameters:** stack cap x3; no catalog Soul cost; temporary=false. **In-game behavior:** One or two copies start each round with one third or two thirds of a Heart corrupted. At three copies, Heart loss deals double damage across all boards instead of resetting leftover corruption. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared. **Code path:** `src/core/RoundEngine.ts`.

#### GLOBAL pool (1)

- **🩸 Leaking Life** — `LEAKING_LIFE` · BLIGHT · Other group · GLOBAL scope · pool GLOBAL · Mythic; **parameters:** stack cap x3; no catalog Soul cost; temporary=false. **In-game behavior:** Every five seconds minus your copies, with a one-second minimum, apparitions appear around a random Heart. The count is eight minus your copies, with a minimum of one. Clicking that Heart too early, clicking another Heart, or letting the count overflow costs one Heart. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared. **Code path:** `src/core/RoundEngine.ts`.

#### SCANNER pool (1)

- **⬛ Blind Horizon** — `BLIND_HORIZON` · BLIGHT · Other group · SCANNER scope · pool SCANNER · Mythic; **parameters:** stack cap x3; no catalog Soul cost; temporary=false. **In-game behavior:** Switches the scanner to category mode, then hides its clues whenever a target appears for half a second per copy. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared. **Code path:** `src/core/RoundEngine.ts`, `src/modifiers/DraftManager.ts`, `src/ui/BottomScanner.tsx`.

### Legendary (6)

#### The God-Machine pool (1)

- **🤖 Machine Learning** — `MACHINE_LEARNING` · BLIGHT · Other group · GOD_SPECIFIC scope · pool The God-Machine · Legendary; **parameters:** stack cap x3; no catalog Soul cost; temporary=true. **In-game behavior:** An automatic clicker learns from this round’s target and ambient hits, chamber-edge misses, and target escapes. Interior empty-space clicks and absorbed clicks do not affect its accuracy. Its learning resets each round; it may clear a target or hit an ambient emoji and cost you a Heart. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared. **Code path:** `src/core/RoundEngine.ts`.

#### Nyarlathotep pool (2)

- **⏳ The Lazing Chaos** — `THE_LAZING_CHAOS` · BLIGHT · Other group · GOD_SPECIFIC scope · pool Nyarlathotep · Legendary; **parameters:** stack cap x3; no catalog Soul cost; temporary=false. **In-game behavior:** Every 1.5 to 3.5 seconds, disables one random Boon per copy for five seconds. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared. **Code path:** `src/core/RoundEngine.ts`.

- **🃏 Volatile Deck** — `VOLATILE_DECK` · BLIGHT · Other group · GOD_SPECIFIC scope · pool Nyarlathotep · Legendary; **parameters:** stack cap x3; no catalog Soul cost; temporary=false. **In-game behavior:** Unlocks every shop tier and removes modifier inventory stack caps, while shop offer counts stay unchanged. Each copy adds one target emoji per target wave and multiplies ambient and decoy spawns; every target has its own expiry and replacement timer. Other numeric Boon and Blight effects multiply by copies, while special triggers use actual copy counts. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared. **Code path:** `src/core/RoundEngine.ts`, `src/modifiers/DraftManager.ts`, `src/modifiers/ModifierRuntime.ts`, `src/ui/App.tsx`.

#### GLOBAL pool (1)

- **⛓️ Soul Bankruptcy** — `SOUL_BANKRUPTCY` · BLIGHT · Other group · GLOBAL scope · pool GLOBAL · Legendary; **parameters:** stack cap x3; no catalog Soul cost; temporary=false. **In-game behavior:** Multiplies the shop reroll price by the number of copies. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared. **Code path:** `src/modifiers/DraftManager.ts`.

#### SCANNER pool (1)

- **🌀 Scrambled Frequencies** — `SCRAMBLED_FREQUENCIES` · BLIGHT · Other group · SCANNER scope · pool SCANNER · Legendary; **parameters:** stack cap x1; no catalog Soul cost; temporary=false. **In-game behavior:** Switches the scanner to category mode and continuously shuffles the positions of the main, subcategory, and color tags. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared. **Code path:** `src/core/RoundEngine.ts`, `src/modifiers/DraftManager.ts`, `src/ui/App.tsx`, `src/ui/BottomScanner.tsx`.

### Ancient (2)

#### GLOBAL pool (1)

- **💔 Fragile Vessel** — `FRAGILE_VESSEL` · BLIGHT · Other group · GLOBAL scope · pool GLOBAL · Ancient; **parameters:** stack cap x1; no catalog Soul cost; temporary=false; per-stack stat deltas: maxHearts -1. **In-game behavior:** Reduces your maximum Hearts from three to two. **Wiring:** Data-driven: ModifierRuntime scales the declared deltas by owned stacks and the corresponding simulation/UI reads those stat keys. **Code path:** `src/core/RoundEngine.ts`.

#### SCANNER pool (1)

- **🌑 Complete Eclipse** — `COMPLETE_ECLIPSE` · BLIGHT · Other group · SCANNER scope · pool SCANNER · Ancient; **parameters:** stack cap x1; no catalog Soul cost; temporary=false. **In-game behavior:** Switches the scanner to category mode, then blacks out its clues for the whole round. **Wiring:** Event-driven: modifier-specific round, mechanic, shop/draft, or UI handler; no scalar stat delta declared. **Code path:** `src/core/RoundEngine.ts`, `src/modifiers/DraftManager.ts`, `src/ui/App.tsx`, `src/ui/BottomScanner.tsx`.

## Runtime architecture and exceptions

- `ModifierCatalog.ts` supplies the normalized runtime IDs, player descriptions, explicit icons, aliases, delta maps, and roster metadata. `ModifierRuntime.ts` composes acquired stacks, temporary disable windows, positive-delta inversion, target expiry, and round timer values. `baseCount()` deliberately separates acquired stacks from Volatile Deck's numeric effect multiplier.
- `DraftManager.ts` and `ShopEngine.ts` own eligibility, offer generation, required Blight picks, temporary/permanent inventory, purchase/reroll/freeze state, discounts, and isolated Nya-rcoleptic vs. regular shops. A shop-only parameter does not itself change the active round.
- `RoundEngine.ts` owns round triggers, entities, click resolution, timers, scoring, Souls, Hearts, and snapshots. `CultMechanics.ts` owns cult-specific mechanics. `App.tsx`, `BottomScanner.tsx`, `RitualCanvas.tsx`, and Vital Signs consume snapshots for HUD and scanner behavior.
- Empty `statDeltas` does not mean unwired: many effects are event-triggered. Conversely, a populated delta only works because its stat key has a consumer. Runtime modifier checks and numeric-key consumers are covered by the code and test suites; inventory count alone is not evidence of an active effect.
- **Volatile Deck:** max 3 acquired stacks; numeric effects multiply while trigger thresholds use acquired stacks. It adds target count by stack, multiplies ambient and decoy spawns, caps population, and maintains one timer per target.
- **Chain Lightning:** fresh continuation roll on every connection; first failed hop ends the chain; max target counts are 3/5/7.
- **Blight Bargain:** per generated eligible Boon offer, both chance and discount are 5% per stack. Free rerolls are earned only on successful Blight acquisition; regular and Nya-rcoleptic pricing/offers remain separate.
- **Scanner flash:** TECH forced-category mode doubles the adjusted image flash window after flash bonuses. Static Flicker's delay is a separate offset, not part of the multiplier.
- **Shop separation:** Nya-rcoleptic Shop has independent Boon offers, prices, freezes, rerolls, and free-pick state; zero Blight slots/picks; and stack-scaled Heart recovery offers. The regular round-end shop keeps the standard mixed draft.
- **Machine Learning:** round learning counters reset at round start; only target/ambient hits, chamber-edge misses, and target escapes enter the learning sample. Interior blanks/absorbed clicks do not.
- **Spec parity:** The runtime catalogs, `GameConfig`, and regression tests govern live mechanics. This behavior index records modifier consumers; boss and phase behavior is described in `GAME_SYSTEMS_AND_MECHANICS.md`. Lore-only design material in `attached_assets/docs/Game_Design_Bible.md` does not override runtime rules.

## Verification references

Relevant regression files include `src/core/RoundEngine.test.ts`, `src/modifiers/DraftManager.test.ts`, `src/modifiers/ModifierRuntime.test.ts`, and scanner/HUD UI tests. Verify with `npm run typecheck`, `npm test`, and `npm run build`.

## Pinball Second Floor inventory

The editor's selected-floor snapshot drives its counters, inventory/socket trays, and placed-part controls. Its part inventory count includes all unplaced items, with Blights counted separately; only placed items appear in transform/Remove rows or on the canvas. Floor 2 Boon point labels consistently show their doubled value in the inventory, controls, and canvas.

Floor 2 opens with an empty canvas: Floor 1's sockets, default bumpers, and placed parts are not mounted there. Floor 1's four default bumpers and all acquired Boon and Blight parts appear as unplaced Floor 2 part copies; its active or removed sockets appear in Floor 2's socket inventory. Restore/place those copies onto Floor 2 to build its independent layout; newly acquired parts and newly added Floor 1 sockets are also added to the corresponding Floor 2 inventory. The `ceil(N / 2)` quota counts all part copies, including the four default bumpers, and excludes sockets.

## TEST cult and experimental rules

- **TEST cult:** appears after Nyarlathotep in the patron list, below the Homecoming entry. Its inventory editor can add any catalog Boon or Blight and remove any owned copy. These controls bypass offer slots, tier and prerequisite eligibility, stack caps, and Soul prices; every added copy costs zero Souls. The normal round shop remains available as usual.
- **Please Hold** — `PLEASE_HOLD` · BLIGHT · Other group · GLOBAL scope · Uncommon; **parameters:** stack cap x5. A circular ring attached to the emoji drains over `0.5s × stacks`; releasing or leaving preserves the remaining progress and re-entry resumes it. Each bubble layer receives a fresh hold interval, and one continuous press can complete successive layers; the press ends when the final layer clears. Echo Pop's selected extra targets accumulate the same hold progress as the held target.
- Pinball keyboard flippers use **A** for left and **D** for right; the on-screen flipper buttons remain available.
- `MinigameRules.ts` defines the requested cadence, timer, hold, and reward profiles: chess valid-clear cadence `max(2, 10 − stacks)`, pool shot timer `max(4, 10 − stacks)` seconds, Please Hold `0.5 × stacks` seconds, chess win reward `40 × stacks`, and pool clear reward `30 × stacks`.

**Chester's Favorite Game** — `CHESTER_S_FAVORITE_GAME` · BLIGHT · Other group · GLOBAL scope · Common; stack cap x5. The board starts with one King and Queen per side, and White always makes the opening move. By default the player is White and moves first. **White King's Gambit** (`OPPONENT_WHITE_BLIGHT`, Legendary, cap x1) assigns White to the opponent, who makes the opening move; side-specific pawn directions and opponent-only pieces follow actual colors and ranks. Legal King/Queen movement is enforced, and the opponent makes a legal response after `max(2, 10 − stacks)` valid target clears. Stalemate resets the board without a Heart penalty. Checkmate against the player routes one Heart loss through normal Heart-loss modifiers and restarts the round with remaining Hearts; player checkmate clears the ritual and awards `40 × stacks` Souls.

- **Bishop's Gambit** — `CHESTER_BACKLINE_BOON` · BOON · Other group · GLOBAL scope · Rare; stack cap x3; 17 Souls. Acquiring it also grants one **Backline Reinforcements** Blight if absent. Boon progression applies to both sides; the paired **Backline Reinforcements** — `CHESTER_BACKLINE_BLIGHT` · BLIGHT · Rare; stack cap x3 — applies only to the opponent. Progression is Bishop at x1, Knight at x2, and Rook at x3, with occupied-square fallback.
- **Pawn's Gambit** — `CHESTER_PAWN_BOON` · BOON · Other group · GLOBAL scope · Common; stack cap x4; 6 Souls. Acquiring it also grants one **Pawn Rush** Blight if absent. Boon pawns appear on both sides; the paired **Pawn Rush** — `CHESTER_PAWN_BLIGHT` · BLIGHT · Common; stack cap x4 — adds two random pawns per stack to open opponent frontline squares each round, up to eight. Adding a Blight alone does not grant a Boon.
- **Pawn's Wild Gambit** — `CHESTER_RANDOM_PROMOTION_BOON` · BOON · Other group · GLOBAL scope · Rare; stack cap x1; 14 Souls. At each Chess board setup it randomly selects one player-side pawn and promotes it to a Queen, Rook, Bishop, or Knight. No eligible pawn is a clean no-op.
- **Randall's Favorite Game** — `PINBALL_BLIGHT` · BLIGHT · Other group · GLOBAL scope · Uncommon; stack cap x1. Enables the Brotherhood Pinball game in any run. The historic ID remains unchanged for saved inventories. Brotherhood selection also enables the game; removing that cult tears the widget down unless this Blight or another supported Pinball source remains active.
- Second Floor (`PINBALL_SECOND_FLOOR_BOON`) is a Rare, x1 Boon (15 Souls). Circuitwright (`PINBALL_PARTS_BOON`) is an Uncommon, x1 Boon (9 Souls) that adds in-round Pinball shop access and board editing; neither requires a Boon outside a live round. Without Circuitwright, live-round board changes remain locked. Second Floor mirrors purchased and acquired parts and requires `ceil(N / 2)` second-floor placements. Floor 2 begins as a blank board: it does not copy Floor 1's eleven preset sockets, four default bumpers, or mounted layout. The second-floor part tier contains copies of the four default bumpers and all owned/acquired parts, starts unplaced, and new purchases/acquisitions are added to both floor tiers. Each floor owns its own socket positions; Floor 2 sockets can be added there with its escalating-price Mounting Socket Boon, and custom sockets/parts persist across rounds. The board-part catalog includes Drain Trap (`DRAIN`) and Two-Way Piston (`TWO_WAY_PISTON`) as tierless Pinball parts with `kind: BLIGHT`; they are not regular modifier Blights. It also defines a pass-through Drain Hole, negative-point Cursed Bumper, and pass-through Speed Damper (45% slowdown on Floor 1, 67.5% on Floor 2). Campaign and Homecoming automatically seed each round's required random Blight parts, and seeded or previously acquired Blights must be placed before Continue unlocks. The in-machine shop deals five random Boon parts per visit. Signed point values and movement/hazard tags are centered over every board part and shown in shop/editor rows. The shop includes small/large left squid flippers operated by A/left control and small/large right squid flippers operated by D/right control; all four render as curved squid bodies with fins, eyes, and tentacles, scaled for each size and oriented through transforms. Every part has an effect description shown in the shared scanner preview on hover/focus in the shop and editor inventory. Every solid placed part resolves collision even while its scoring/effect cooldown is active; the Pass-through Gate is non-blocking and uses swept overlap detection so a fast crossing still scores and triggers its movement/floor effect. Socket badges and part silhouettes remain distinct. Campaign and Homecoming Pinball rounds automatically seed the required random Blight parts, which must be placed before continuing; TEST has no seeding requirement. Each shop visit deals five random Boon parts. Continue remains locked while the required count is unmet or a purchased Blight part remains in inventory. The part shop spends Banked Souls; repeat purchases of non-socket parts cost 2 more Souls each time, while Mounting Socket doubles in price each time. The Mounting Socket Boon starts at 2 Souls and doubles in price with each purchase; saved acquired-part counts preserve its price across checkpoints and save slots. It adds a draggable attachment point. Parts must snap to an open socket within range; an invalid drop stays in inventory. Clicking a socketed part picks it up, and Remove returns it to inventory. Removing a socket also picks up any part mounted there, returning that part to the appropriate floor inventory and reducing its placed-part count. Board manipulation is enabled outside a live round without Circuitwright, and during a live round only when Circuitwright is owned. Point-bearing Boons double on Floor 2; movement-only parts gain a `1.5×` kick. Touching Floor 1's ceiling enters Floor 2 through its bottom hole at the same x and launches upward at a minimum speed of `0.9`; stronger upward velocity and acceleration are retained. Falling through Floor 2's drain returns to the top of Floor 1 while preserving x, velocity, and acceleration. At `99,999+` points, Pinball immediately clears a ritual or advances a boss phase, then resets score to `45,454`. Pinball, Pool, and Chess share first-trigger resolution.
- TEST inventory choices persist in each save slot's `progress.testSetup` across ritual re-initialization, run restarts, collapse, and immediate re-entry. Legacy shared TEST data migrates once into the first save that enters TEST. Collapse preserves that save's modifier snapshot, and starting TEST restores saved Boons and Blights into both shop and active RoundEngine state without replaying paired grants. The TEST editor remains free and permits adding/removing one stack at a time.
- Pinball ceiling routing: touching Floor 1's ceiling with Floor 2 unlocked enters through the Floor 2 bottom hole at the same x and launches upward at a minimum speed of `0.9`; stronger upward velocity and acceleration are retained. Falling through Floor 2's bottom still returns to the top of Floor 1.
- Each new Pinball ritual begins on Floor 1 without changing saved board layouts. Escaping either side wall or crossing beyond the yellow table guides recenters the ball's x coordinate while retaining y and velocity.

**Paul's Favorite Game** — `PAUL_S_FAVORITE_GAME` · BLIGHT · Other group · GLOBAL scope · Common; stack cap x5. The solo pool table accepts aim movement only inside the widget; pointer-down locks aim, drag sets pull-back power, and release shoots. Shot timer is `max(4, 10 − stacks)` seconds and a timeout costs a Heart. Ball motion uses table bounds, friction, ball collisions, and six pockets. Striker scratches cost a Heart; object balls award their face values. The next shot begins after every active ball stops. Pocketing all object balls clears the ritual and awards `30 × stacks` Souls. **Shrinking Pockets** (`POOL_POCKET_REMOVAL`, Uncommon Blight, cap x5) removes one random pocket per stack per round, leaving at least one. **Paul's Rival** (`POOL_OPPONENT`, Rare Blight, cap x1) tracks both sides' object-ball scores and alternates a player shot with the opponent's automatic pocket. A higher opponent score costs one Heart and restarts the ritual round; a higher player score clears the ritual and awards the player's object-ball score as Souls. Tied scores reset the pool board and scoreboard without a Heart loss or ritual restart. **Felt of the Abyss** (`POOL_DRAG_REDUCTION`, Common Boon, cap x5) reduces ball and table drag by 10% per copy to a 50% cap. **Elastic Communion** (`POOL_BALL_BOUNCE`, Uncommon Boon, cap x5) adds 5% ball-to-ball restitution per copy; **Cushion of the Deep** (`POOL_WALL_BOUNCE`, Mythic Boon, cap x5) adds 5% wall restitution per copy. Both bounce upgrades cap at 25% above baseline.

**Borrowed Seconds** (`MINIGAME_TIME_DILATION`) is a Legendary, x3 active Boon: activate it from its HUD button to slow Pool and Pinball timers and simulation movement by 20% per stack (up to 60%) for three seconds. It can be activated once per cooldown; cooldown duration is the encounter's initial target-expiry duration.

**8-Ball Blight** — `EIGHT_BALL_BLIGHT` · BLIGHT · Other group · GLOBAL scope · Common; stack cap x5. Without this companion Blight the 8-ball scores normally at any point. With it, pocketing the 8 before the other object balls costs one Heart and restarts the round with the remaining Hearts.

- Pinball Speed Kick is a swept, pass-through trigger that adds velocity along the ball’s current travel direction. Directional Boost Rail is also pass-through; its rotated and flipped orientation sets the ball’s direction while preserving speed and applying the Floor 2 1.5× movement kick. Both parts are available in the board editor and expose their behavior through the standard scanner hover preview.

- The title screen Play action opens three persistent save slots. Creating a file immediately prompts for its name; slots can be renamed or deleted. New files show a one-time Yahir/Nahia identity prompt, then save the selection and use a bright circle-fill transition into ritual setup. Reopening that file skips the prompt.

- The pause menu’s **To Cult Select** action resets the current encounter and opens cult selection directly. A failed ritual’s return action also opens Cult Select; the menu’s **Title** action returns to the title/save screen.
# Modifier Synergies

Synergies activate only while every listed modifier is owned. Their effective ceiling is the highest member stack cap. `G` is the greatest member contribution, clamped to that ceiling; a member at or above its own cap counts as maxed at the synergy ceiling. All per-stack values below use this shared `G`.

Scanner 1 lists all synergies in a collapsed **SYNERGY COMPONENTS** section. Until every member is owned, the entry masks its name and each unowned component as `???`; owned component names remain visible inside the parentheses. The Rebound and Primary text appears only after full unlock. Hovering or focusing a modifier shows every synergy containing that component below its description, each as its own stacked entry with the same reveal rules.

## Boon synergies

| Synergy (members) | Rebound | Primary Special |
|---|---|---|
| Tithe Ledger (`SOUL_TITHE_DEBT` + `SOUL_LEDGER`) | Skipped Tithe payouts enter Ledger reserve; Ledger banks advance Tithe cycle progress, with corruption resets clearing unbuffered progress. | Every max(1, 3 − G) skipped Souls grants 1 × G bonus Soul. |
| Bargain Rack (`BLIGHT_BARGAIN` + `DEMAND_OF_KAREN_S`) | Free shop picks roll discounts; Blight acquisition biases the next free-slot check. | First reroll after a Blight rolls discounts 1 + G times and adds 5% × G odds. |
| Faded Crowd (`WHISPERING_DECOY` + `QUANTUM_RETICLE`) | Decoy rebound lowers non-intruder decoy/ambient opacity by Reticle stacks while preserving base effects. | Near-expiry targets remove 10% × G opacity from decoy intruders. |
| Sector Beacon (`TEST` + `QUADRANT_LOCK`) | TEST region teal; target sectors yellow with blended overlap. | Every max(1, 4 − G) seconds pulse nearest target for 0.4s × G. |
| Spotlight Shift (`OUTLIER_INTUITION` + `THESPIAN_S_GRACE`) | Clear Grace refresh triggers and rotate highlighted OddOut emoji; expiry/click/trim rerolls it. | Each reroll trims 15% × G remaining visibility from a non-target decoy. |
| Proliferating Twin (`TIMECUNDITY` + `WILD_PROLIFERATION`) | Extra copies inherit Timecundity time; Timecundity triggers can reroll Proliferation. | Extra spawn grants 0.25s × G grace pausing target expiry and round clock. |
| Shallow Membrane Needle (`SOAP_NEEDLE` + `THICKENED_MEMBRANE` + `FROM_THE_SHALLOWS`) | Shallowed layers share Needle healing, roll Membrane Souls per would-be layer and strip an overlay; proc/layer rolls can retrigger each other with diminishing odds. | Shallows or failed Membrane pops add original layers to G for 5% × (G + layers) full-heal odds; 1% × (G + shallow layers + rerolls) may grant temporary white 4th/5th Hearts, removed on loss and never carried between rounds. |
| Flash Crier (`CALIBRATION_FLASH` + `COURT_CRIER`) | Flash extends clue handoffs into Crier; Crier stabilizes phase timing. | +0.35s × G boss clue persistence and −10% × G Azathoth pattern cadence. |
| Bubble Benedict (`HELPING_BUBBLE` + `R_LYEH_BENEDICTION`) | Hover channels Benediction into nearby emojis; Benediction widens radius. | Ambient visuals slow 50% + 15% × G (max 95%); targets/decoys slow by 60% − 15% × G (minimum 15%); timers unchanged. |
| Grid Anchor (`RECAPTCHA` + `GROUP_MENTALITY`) | Uniform 20×10 grid; 10×10 per Spot the Difference half, 10×5 per W4Y quadrant. Collision priority Target > Decoy > Ambient; displacement priority Ambient > Decoy > Target. | Targets spawn within max(1, 4 − G) grid squares. |
| Harpoon Ripple (`HARPOON` + `ECHO_POP`) | Harpoon impacts chain Echo Pop clicks; Echo Pop clears shorten Harpoon cooldown. | Every max(1, 4 − G) triggers fires a G-scaled angled sweep. |
| Sigil Sever (`SIGIL_SEVERANCE` + `FOOL_S_BOON`) | Temporary Boons feed Sigil mitigation; severed Blights nudge temporary-Boon refresh. | +10% × G temporary-Blight sever odds; cleared temporary Blights each have 5% × G chance to promote a temporary Boon permanently. |
| Counter-Pulse (`EARLY_WARNING_RING` + `THESPIAN_S_GRACE`) | Target clicks accelerate ring cadence; target-finding pulses reset Grace timer (not ambient or Primary pulses). | Every max(1, 5 − G) target clicks reveals nearest target primary tag for 0.5s × G. |
| Eye Lock (`UNBLINKING_EYE` + `MONOCHROME_LENS`) | Lookalike penalties activate early on watched targets; Eye Marks adapt contrast to field mode. | Resonance grants +5 × G clean-clear Souls and trims 10% × G from next penalty. |
| Ledger Lock (`VAULT_LOCK` + `HUMAN_MACHINE_LEARNING` + `MACHINE_LEARNING`) | Vault freely protects HML and itself; ML penalty becomes 1/3 Heart corruption; HML skips cooldown only for ML prevention and heals 1/3 corruption. | Vault effects complete HML cooldown; each ML miss protects one additional random Boon for the round and adds 5% × G mitigation consistency. |

## Blight synergies

| Synergy (members) | Rebound | Primary Special |
|---|---|---|
| Swarm Shift (`WILD_PROLIFERATION` + `MIRROR_JITTER`) | Extra spawns feed Jitter rolls; Jitter arrivals can reroll Proliferation. | Copies are distinct from base target; shift odds scale with G. |
| Shell Lock (`DOUBLE_BUBBLE` + `THICKENED_MEMBRANE`) | Extra layers feed Membrane rolls; Membrane delays bubble-break momentum. | Center hits are absorbed/deflected at 15% × G; edge hits pass. |
| Razor Clue (`BRISK_DECAY` + `FLEETING_OMEN`) | Brisk shortens shrink clocks; Fleeting caps clue at base duration / (stacks + 1). | Final 10% × G timer slice strobes; a miss awards/costs extra Souls instead of score. |
| Fracture Echo (`HALIA_S_HAZY_BLIGHTS` + `FOOL_S_BLIGHT` + `LINGERING_CURSE`) | Halia feeds Fool expiry rolls; Fool delays Halia cleanup one wave; Lingering joins remaining temporary Blights to conversion. | Successful clears add 5% × G hazard-lock chance and promote up to G eligible temporary Blights when others remain. |
| Hall of Mirrors (`MIRROR_MIRAGE` + `IMPOSTER_IMPASTA`) | Mirrors inherit Imposter timers, animate slower than baseline but faster than ordinary spirits; Imposter adds 20% mirror opacity. | Every max(2, 6 − G) seconds, mirrors/imposters swap with each other or target. |
| Blind Compass (`DIRECTIONAL_INDICATION` + `BLIND_HORIZON`) | Blackouts affect direction clues; pointers mask leftmost for left/down and rightmost for up/right. | Original category masks persist 1s × G after direction swaps. |
| Hair-Trigger (`HEAVY_HAND` + `DOUBLE_AGENT`) | Misses trim target timers by Heavy Hand delta and mirror trim onto agents. | Misses outside final 15% convert an ambient to an agent, retaining timer; +1 × G cap per wave. |
| Tide Snare (`CORAL_CORRALLING` + `BUBBLE_DRIFT`) | Coral crossing adds overlays; Drift can pull paths toward coral. | All emojis collide/bounce; coral crossing multiplies velocity by G. |
| Pinch Lock (`CURSOR_PIN` + `PLEASE_UNLOCK_RITUAL`) | Locks interrupt swipe recovery; swipe result immediately rearms pin. | Each G gives 15% × G chance to reopen swipe screen after lock. |
| Cinder Drift (`INVERSION` + `CORNER_TENDRIL`) | Tendril reverses target grow/shrink; Inversion changes tendril color and push bias. | Each sweep has 5% × G chance to pick another corner and repeat. |
| Frequency Point (`SCRAMBLED_FREQUENCIES` + `POINTOUT`) | Each scramble changes arrow target, position, and rotation. | Missed arrows, including clicks at ≤1s × G, carry to next round. |
| Ash Veil (`LINE_NOISE` + `BLIND_HORIZON`) | Blur/dimming feeds blackout fade lag; post-clear blackout has 20% mid-expiry reactivation chance. | Full blur for 1s × G at round start. |
| Mirror Snare (`MIRROR_JITTER` + `CORAL_CORRALLING`) | Teleports can land in coral lanes; coral hits cause a jitter hop. | Teleported emoji has 15% × G chance to ricochet at next coral line. |
| Rift Swarm (`ADDITION` + `MIRROR_MIRAGE`) | Decoy intruders carry extended-lived reflections; G fake outliers differ from real at 50% + 10% × G opacity. | Clicking decoy outlier clears target but removes one Heart instead of awarding Soul. |
| Ambience Intrusion (`ADDED_AMBIENCE` + `INTRUDING_INTRUDERS`) | Intruders have 50% chance tendency to copy an ambient; ambients 5% tendency to copy any active target. | Each missed intruder spawns G ambients and a same-timer intruder. |

Mirror Mirage and Imposter transformations draw visual identity from an emoji already on screen and place the copy beside that source with chamber bounds and overlap-aware positioning. Mirror instances refill on expiry during an active round. Ambient population replenishes after expiry toward the configured base count (15 by default), plus Added Ambience and minus Quantum Reticle, with a zero floor.

Runtime integration routes modifier-pair events through `ModifierRuntime.invokeSynergyHooks`; gameplay callers emit those events at shop actions, target/ambient lifecycle changes, timed pulses, field movement, and damage/corruption boundaries. Inactive pairs emit no hooks. Flash Crier drives Azathoth pattern cadence and clue extension; Grid Anchor snaps placements and resolves overlaps by priority; Proliferating Twin rerolls spawn chance and pauses timers during grace; Shallow Membrane Needle links bubble, membrane, healing, and overlay-clear events; Bubble Benedict widens hover-channel radius and slows visuals without changing timers; Sigil Sever uses temporary Boons for mitigation, refresh nudges, and promotion; Fracture Echo locks and promotes temporary Blights on target clears. `G` comes from owned member stacks and the catalog stack caps; temporary effects such as Shallow Membrane Needle's white Hearts are round-local and are discarded on loss or round reset.

Blind Compass masks the indicated scanner edge category through the normal badge-mask path: left/down hides MAIN, up/right hides COLOR, and a direction flip keeps the selected mask for `1s × G`. Blind Horizon also hides directional scanner readouts during blackout. The current compound synergy runtime audit found no remaining gaps in these registered gameplay hooks; see `BOONS_AND_BLIGHTS_CODE_AUDIT.md` for coverage and exclusions.
# Boss inventory marker rules

Boss-created temporary Blights continue to use the temporary inventory path and display `( )`; permanent Blights use the owned inventory path and display `[ ]`. Spawn grants must pass the current eligible hazard pool and modifier stack cap. Shared-timer cohorts count as complete only after every linked copy resolves; intervention counters should be attached to cohort identity and cleaned up when a cohort expires, is evicted, or is converted into a decoy.

The boss blueprint catalog records Homecoming and Nightmare/Insanity-sensitive mechanics separately from inventory mutations. Any randomized Blight grant should snapshot the pre-operation inventory and restore that snapshot if the required reselection flow is interrupted.
# Boss and composed-mode runtime notes

Boss interventions are consumed by the live round engine through the shared event bus. They use deterministic runtime baselines where a detailed effect formula was unspecified; Azathoth-only baseline hooks carry `specStatus: 'derived-baseline'` in telemetry. Boss cycle state is forwarded into the round simulation so active cycles can alter click and timer behavior. Cycle lockouts and evictions are applied by the cycle manager. The exported modal pause gate provides FIFO, deduplication, and TTL state for prompt integration.

When StD, OddOut, and EyeSpy overlap, the centralized composition resolver assigns spatial/spawn behavior to StD, target definition to OddOut, and scanner/damage behavior to EyeSpy. EyeSpy converts click Heart damage to corruption only when at least two composition layers are active; expiry and non-click damage keep their existing rules.
