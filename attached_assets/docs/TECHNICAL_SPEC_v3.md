# Status: legacy architecture reference

Modifier names, scopes, tiers, prices, stack caps, and behavior are governed by `eyespiraling_boons_and_blights_spec_v3.md` and the corresponding runtime catalogs. Earlier statements in this document that the catalog is unauthored or stubbed are superseded.

# EyeSpiraling — Technical Implementation Spine (Codex / Claude Spec) v3

# 0. Document Control

## 0.1 Source-of-truth rules

* **Game Design Bible** (`docs/GAME_DESIGN_BIBLE.md`) is the source of truth for **what the game is**: premise, tone, cult lore, gameplay rules, rule values, boss behavior, endings, and the taxonomy definitions.
* **This spec** is the source of truth for **how it is built**: architecture, interfaces, data pipeline, timing semantics, composition order of stacked mechanics, test requirements, and milestones.
* The owner's **Definitive Answers** in `docs/OPEN_QUESTIONS.md` resolve and override older provisional or conflicting prose in either document. Otherwise, if the Bible and spec conflict on a gameplay rule, **the Bible wins**.
* If neither document nor a definitive owner answer settles a question, do **not** invent a design decision. Use the provisional default listed in Appendix A (if one exists), mark the code with `// OPEN-QUESTION O-xx`, and continue.

## 0.2 Where things live

| Content | Lives in | This spec contains |
| :---- | :---- | :---- |
| Premise, tone, cult aesthetics and lore | Bible | Nothing (ID references only) |
| Bad End / Good End / True Ending **narrative** | Bible | Ending IDs and the OpenMoji composition for each CG (Section 8) |
| Cult mechanic **rules** and boss behavior | Bible | Runtime model, state, events, composition order, edge cases (Sections 5–7) |
| Rule values (hearts, timers, drain rates, thresholds) | Bible | Mirrored as `GameConfig` defaults (Section 4.1); definitive owner answers override older conflicts |
| Category definitions and examples | Bible | Types, pipeline, mapping-table requirements (Section 3) |
| Boon and Hazard catalog | Bible roadmap (unwritten) | Stub interfaces only (Section 2.3.5) |
| Dialogue and narrative scripting | Bible roadmap (unwritten) | `TODO` stubs only |
| Balance tuning | Bible / playtest | Everything configurable via `GameConfig` |

## 0.3 Changes from v2

See Appendix B.

---

# 1. Executive Engineering Directive

## 1.1 Implementation Objective

Build an engineering-ready, modular, production-grade core spine for **EyeSpiraling**: an overstimulating, Lovecraftian I-Spy Roguelite with strict round timers, real-time peripheral minigames, dynamic scanner clues, and cult-specific mutation mechanics. The resulting codebase must compile without missing type errors, executing complete game loops from Title screen through the Final Gauntlet and Azathoth boss encounter, including both True Endings.

## 1.2 Art & Asset Rule: Emoji-Only Placeholder Architecture

Custom sprite sheets, hand-drawn character illustrations, and painted CG backgrounds must **not** be required for this build. Every game entity must be rendered exclusively using bundled OpenMoji SVGs/PNGs:

* Cultist avatars, god bosses, protagonist portraits, full-screen Bad/Good End CGs, environmental backdrops, visual FX, and UI icons must be composed of layered OpenMoji primitives styled with CSS/Canvas transforms, filters, and blend modes.
* An abstraction layer (`AssetRegistry`) must decouple logic from visual representation. When custom chibi sprites and CG illustrations are integrated later, swapping individual keys inside the registry must update the visuals without refactoring game state, timers, or hitbox loops.
* Gameplay code refers to assets only by registry key (for example `SPRITE_CULT_LILITH`), never by hexcode or file path.

## 1.3 Boons & Hazards Scope Rule

Do **not** invent or hardcode specific Boon or Hazard definitions in this spine. Instead, implement typed stub registries and hook interfaces (`IBoonModifier`, `IHazardModifier`, `IShopDraftStub`, `IModifierRegistry`):

* All campaign progression curves, hazard drafting loops, Lilith hazard-copying mechanics, Nyarlathotep shop resets and scrambles, and Azathoth modifier mutations must interact strictly with these stub interfaces.
* The system must compile with complete structural integrity while remaining entirely decoupled from the authored catalog.
* Test fixtures may define clearly named fake modifiers, but only inside test files.

## 1.4 Hard Constraints (also in `AGENTS.md`)

* Do not change the 9 × 26 × 12 taxonomy or add categories.
* Do not fabricate assets or metadata. If OpenMoji cannot be fetched, build the pipeline and report exactly what the owner must supply.
* Never silently classify an ambiguous emoji; put it in the review report.
* Dialogue marked `TODO` in the Bible stays a `TODO` stub.
* Preserve OpenMoji license and attribution (CC BY-SA 4.0).
* Every rule with a number (timings, drain rates, thresholds, stacking order) must have a unit test.
* Work one milestone at a time (Section 10). Do not start the next.

## 1.5 Naming

Code identifiers use the spelling `Nyarlathotep` everywhere. Display strings come from the Bible as written. (The v2 spec and the Bible both contain the variant "Nyarlethotep"; treat it as a typo in identifiers.)

---

# 2. Tech Stack & Project Directory Architecture

## 2.1 Technology Selection

* **Runtime / Bundler:** TypeScript 5.x + Vite
* **Rendering Engine:** HTML5 Canvas2D (Viewport / Target Field) + React 18 / Preact (HUD, Scanner, Overlays) or PixiJS 7.x
* **State Management:** XState or custom deterministic hierarchical FSM
* **Testing:** Vitest (unit and simulation tests), ESLint, `tsc --noEmit`
* **Determinism:** All randomness goes through a seeded RNG (`ISeededRng`, Section 2.3.6) so rounds, drafts, and scrambles can be replayed in tests.

Required npm scripts: `build`, `typecheck`, `lint`, `test`, and `catalog` (reruns the OpenMoji pipeline, Section 3.4).

## 2.2 Directory Layout

```
docs/
├── GAME_DESIGN_BIBLE.md
├── TECHNICAL_SPEC.md
└── OPEN_QUESTIONS.md               # Seeded from Appendix A
scripts/
└── import_openmoji.ts              # Reproducible OpenMoji acquisition/import (Section 3.4)
THIRD_PARTY_NOTICES.md              # OpenMoji attribution and CC BY-SA 4.0 notice
AGENTS.md
src/
├── assets/
│   ├── EmojiSceneManifest.ts       # OpenMoji scene graphs for CGs, bosses, and cultists
│   └── AssetRegistry.ts            # Keyed asset resolver (OpenMoji vs Custom Art fallback)
├── config/
│   └── GameConfig.ts               # All tunable values (Section 4.1)
├── core/
│   ├── GameStateMachine.ts         # High-level state transitions and lifecycle control
│   ├── TimerManager.ts             # Decoupled game timers, freezes, and cadence ticks
│   ├── HitboxManager.ts            # Z-index raycasting, spawn-size hitboxes, click absorbers
│   ├── Rng.ts                      # Seeded RNG
│   ├── EventBus.ts                 # Typed game events (Section 4.5)
│   └── AudioEngineStub.ts          # Synthesized audio triggers and channel handlers
├── data/
│   ├── openmoji_loader.ts          # JSON ingestion, SVG cleaning, and LAB Delta-E extraction
│   ├── emoji_taxonomy.ts           # 9 Primary, 26 Sub, and 12 Color Category definitions + mapping tables
│   └── generated/                  # emoji_catalog.json, review report, category-count summary
├── mechanics/
│   ├── IRoundEffect.ts             # Common lifecycle for cult mechanics, boss behaviors, overdrives
│   ├── EffectStack.ts              # Ordered composition of active effects (Section 7.1)
│   ├── CultMechanics.ts            # Fecundity, Girly-Pop, OddOut, Spot the Difference, e👁esp👁
│   ├── BossEngine.ts               # Two-phase god boss state machines and transition rules
│   └── GauntletManager.ts          # 6-Round gauntlet stacking, Overdrive, Azathoth loops
├── minigames/
│   ├── IMinigameDrain.ts           # Unified drain interface for Pinball and peripheral tasks
│   └── PinballWidget.ts            # Brotherhood HUD minigame implementation
├── modifiers/
│   ├── ModifierHooks.ts            # Stub interfaces for Boons and Hazards
│   └── DraftManager.ts             # Curve drafting, slot refilling, and mutation hooks
├── ui/
│   ├── BottomScanner.tsx           # Compact chip badge scanner component
│   ├── RitualCanvas.tsx            # High-density emoji rendering viewport
│   └── AssetGallery.tsx            # Debug page listing every registry key
└── tests/                          # Mirrors src/; simulation tests for full runs
```

## 2.3 Core System Interfaces

All interfaces below are required shapes. Extending them is allowed; removing or renaming fields is not.

### 2.3.1 `src/core/TimerManager.ts`

Timers are fully decoupled from rendering. Visual shrink interpolation reads timer state; it never owns it.

```ts
export type TimerKind = 'ROUND' | 'SHRINK' | 'COOLDOWN' | 'EFFECT';

export interface ITimerChannel {
  id: string;
  kind: TimerKind;
  remainingMs: number;
  totalDurationMs: number;
  isFrozen: boolean;
  onExpire?: () => void;
}

export class TimerManager {
  private channels: Map<string, ITimerChannel> = new Map();
  private globalFrozen: boolean = false;

  public tick(deltaMs: number): void {
    if (this.globalFrozen) return;
    for (const channel of Array.from(this.channels.values())) {
      if (!channel.isFrozen && channel.remainingMs > 0) {
        channel.remainingMs = Math.max(0, channel.remainingMs - deltaMs);
        if (channel.remainingMs === 0 && channel.onExpire) {
          channel.onExpire();
        }
      }
    }
  }

  /** Shop, draft, reset, and cutscene phases freeze everything. */
  public setGlobalFreeze(frozen: boolean): void {
    this.globalFrozen = frozen;
  }

  /** Per-channel freeze, used by the intruder-refresh rule (Section 4.4). */
  public setChannelFreeze(id: string, frozen: boolean): void {
    const channel = this.channels.get(id);
    if (channel) channel.isFrozen = frozen;
  }

  public registerChannel(channel: ITimerChannel): void {
    this.channels.set(channel.id, channel);
  }

  public unregisterChannel(id: string): void {
    this.channels.delete(id);
  }

  public getChannel(id: string): ITimerChannel | undefined {
    return this.channels.get(id);
  }
}
```

Requirements:

* `Array.from(...)` snapshot so `onExpire` may register or unregister channels safely.
* An expired channel fires `onExpire` exactly once.
* `onExpire` for a `SHRINK` channel is how a Target Shrink Expiry is detected (Section 4.2).

### 2.3.2 `src/core/HitboxManager.ts`

Two corrections from v2: (1) the grace buffer must **absorb** clicks, not make the box transparent to them; (2) the manager must distinguish empty canvas from ambient/decoy hits.

```ts
export type HitboxRole = 'TARGET' | 'AMBIENT' | 'DECOY';

export interface ISpawnHitbox {
  entityId: string;
  x: number;               // center
  y: number;               // center
  width: number;           // fixed at spawn; NEVER updated by visual shrink
  height: number;          // fixed at spawn; NEVER updated by visual shrink
  zIndex: number;
  role: HitboxRole;
  spawnTimestamp: number;
}

/** Swallows clicks in a region for a short time after a clear. */
export interface IClickAbsorber {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  untilMs: number;
}

export type RaycastResult =
  | { kind: 'TARGET'; entityId: string }
  | { kind: 'AMBIENT'; entityId: string }   // includes DECOY
  | { kind: 'ABSORBED'; absorberId: string }
  | { kind: 'MISS' };                       // empty canvas, 0 damage

export class HitboxManager {
  private entities: Map<string, ISpawnHitbox> = new Map();
  private absorbers: Map<string, IClickAbsorber> = new Map();

  public register(hitbox: ISpawnHitbox): void { this.entities.set(hitbox.entityId, hitbox); }
  public unregister(entityId: string): void { this.entities.delete(entityId); }
  public addAbsorber(a: IClickAbsorber): void { this.absorbers.set(a.id, a); }

  public raycast(x: number, y: number, nowMs: number): RaycastResult {
    // 1. Absorbers first: a click inside an active absorber is consumed.
    for (const a of this.absorbers.values()) {
      if (nowMs >= a.untilMs) { this.absorbers.delete(a.id); continue; }
      if (inside(x, y, a)) return { kind: 'ABSORBED', absorberId: a.id };
    }
    // 2. Targets beat non-targets; then higher zIndex wins.
    const sorted = Array.from(this.entities.values()).sort((a, b) => {
      const at = a.role === 'TARGET', bt = b.role === 'TARGET';
      if (at !== bt) return at ? -1 : 1;
      return b.zIndex - a.zIndex;
    });
    for (const box of sorted) {
      if (inside(x, y, box)) {
        return box.role === 'TARGET'
          ? { kind: 'TARGET', entityId: box.entityId }
          : { kind: 'AMBIENT', entityId: box.entityId };
      }
    }
    return { kind: 'MISS' };
  }
}

function inside(x: number, y: number, b: { x: number; y: number; width: number; height: number }): boolean {
  const hw = b.width / 2, hh = b.height / 2;
  return x >= b.x - hw && x <= b.x + hw && y >= b.y - hh && y <= b.y + hh;
}
```

Requirements:

* Visual shrink is a render-only scale factor derived from the `SHRINK` timer. Hitbox `width`/`height` stay at spawn size until the target's shrink timer lapses and the hitbox is unregistered.
* An absorber is created at the cleared target's position for `GameConfig.input.graceBufferMs` (default 200 ms) after Phase 1 of a Girly-Pop target or Copy #1 of a Fecundity pair.
* An `ABSORBED` click causes no damage, no Soul, and no state change.
* A `MISS` never costs a Heart.

### 2.3.3 `src/minigames/IMinigameDrain.ts`

```ts
export interface IMinigameDrain {
  id: string;
  score: number;
  baseDrainRatePerSecond: number;
  currentMultiplier: number;
  isActive: boolean;
  tick(deltaMs: number): void;
  applyDrainMultiplier(multiplier: number): void;
  addScore(points: number): void;
  consumeSoulMilestones(): number;
}
```

* Every HUD minigame (Pinball now, others later) must implement this interface so Dagon's drain debuffs scale uniformly across all active minigames.
* Minigame `tick` is driven by the shared `TimerManager`/game clock and obeys the same freeze rules as every other timer.
* `consumeSoulMilestones()` returns whole Souls earned since the last call and leaves the remainder.
* Whether score can go below zero under drain is open (O-08); default: clamp at 0.

### 2.3.4 `src/mechanics/IRoundEffect.ts`

Cult mechanics, god-boss behaviors, and overdrive behaviors all implement one lifecycle so they can be stacked (Section 7.1).

```ts
export type EffectOrigin = 'CULT' | 'BOSS' | 'OVERDRIVE';

export interface IRoundEffect {
  id: string;                       // e.g. 'cult.fecundity', 'boss.dagon.p1'
  origin: EffectOrigin;
  /** Lower runs earlier within each pipeline stage (Section 7.1). */
  order: number;

  activate(ctx: RoundContext): void;
  deactivate(ctx: RoundContext): void;

  /** Pipeline stage 1-3: transform what spawns and how it is laid out. */
  planSpawn?(plan: SpawnPlan, ctx: RoundContext): SpawnPlan;
  planLayout?(layout: LayoutPlan, ctx: RoundContext): LayoutPlan;
  planScanner?(clue: ScannerState, ctx: RoundContext): ScannerState;

  /** Pipeline stage 4: interpret clicks and timer events. */
  onClick?(hit: RaycastResult, ctx: RoundContext): ClickOutcome | void;
  onTargetExcised?(slot: IntruderSlot, ctx: RoundContext): void;
  onTargetExpired?(slot: IntruderSlot, ctx: RoundContext): void;
  onTick?(deltaMs: number, ctx: RoundContext): void;
}
```

`RoundContext`, `SpawnPlan`, `LayoutPlan`, `ScannerState`, `ClickOutcome`, and `IntruderSlot` are defined by Codex in `src/mechanics/` following Sections 4 and 7. They must be plain serializable data (no class instances in plans) so effect composition is testable.

### 2.3.5 `src/modifiers/ModifierHooks.ts`

```ts
export type ModifierScope = 'GLOBAL' | 'CULT_SPECIFIC' | 'GOD_SPECIFIC' | 'SCANNER';

/** Catalog is unauthored. Tiers are opaque integers; 0 is the base tier. */
export type ModifierTier = number;

export interface ModifierContext { /* defined alongside RoundContext; stub fields only */ }

export interface IBoonModifier {
  id: string;
  scope: ModifierScope;
  tier: ModifierTier;
  onRoundStart?(context: ModifierContext): void;
  onTargetExcised?(context: ModifierContext): void;
  onTimerTick?(deltaMs: number, context: ModifierContext): void;
}

export interface IHazardModifier {
  id: string;
  scope: ModifierScope;
  tier: ModifierTier;
  drainAmplifier?: number;
  scannerObfuscation?: boolean;
  onIntruderSpawn?(intruder: IntruderSlot): void;
  onMistakeMade?(context: ModifierContext): void;
}

export interface IShopDraftStub {
  offeredBoons: IBoonModifier[];
  offeredHazards: IHazardModifier[];
  draftHazardSlot(index: number): IHazardModifier;
  draftBoonSlot(index: number): IBoonModifier;
}

/**
 * Everything the Bible's bosses need from the (unwritten) catalog.
 * Implement only a stub registry; the real catalog plugs in later.
 */
export interface IModifierRegistry {
  listActiveBoons(): IBoonModifier[];
  listActiveHazards(): IHazardModifier[];
  addHazard(h: IHazardModifier, opts?: { persistent?: boolean }): void;     // Lilith Overdrive: persistent
  removeHazard(id: string): void;
  pickKnownHazard(rng: ISeededRng): IHazardModifier | undefined;            // Lilith P1 mirror-cast
  pickRandomHazard(rng: ISeededRng): IHazardModifier | undefined;           // Lilith P2, Overdrive
  scrambleAssignments(rng: ISeededRng): void;                               // Nyarlathotep P2 / Overdrive
  downgradeRandomBoon(rng: ISeededRng): void;                               // Azathoth Phase 3
  escalateRandomHazardTier(rng: ISeededRng): void;                          // Azathoth Phase 3 (incl. persistent)
  resetToBase(): void;                                                      // Nyarlathotep P1: strip Souls/Hazards
  snapshot(): ModifierSnapshot;                                             // Overdrive restore
  restore(s: ModifierSnapshot): void;
}
```

### 2.3.6 `src/core/Rng.ts`

```ts
export interface ISeededRng {
  next(): number;                 // [0, 1)
  int(minInclusive: number, maxExclusive: number): number;
  pick<T>(items: readonly T[]): T;
  shuffle<T>(items: readonly T[]): T[];
  fork(label: string): ISeededRng;   // independent stream per system
}
```

---

# 3. OpenMoji Data Pipeline & 9 × 26 × 12 Taxonomy Spec

The **definitions** of the 9 primary, 26 sub, and 12 color categories (and their examples) live in the Bible, Section 3. This section specifies the types, the allocation rules the code must enforce, and the pipeline that produces the catalog.

## 3.1 Data Loading & Color Filtering Rules

The pipeline processes the raw `openmoji.json` metadata index, rejects copyrighted/branded entries (including `extras-openmoji/brand`), includes approved extra groups (`climate-environment`, `gardening`, `healthcare`, `technology`, `ui-element`) whose group or subgroup overlaps the mapped OpenMoji categories, and computes perceptual color histograms using CIELAB Delta-E distance against 12 standardized reference palettes.

* Stroke outlines (`#000000` and `#1D1D1B`) must be excluded from fill-color histograms.
* Retain discrete color tags detected from the non-outline artwork and explicit color words in source annotations/tags. Any entity with more than one color tag also receives `Multi-color` (owner resolution O-01); the former three-bucket threshold is no longer the only way to earn that tag.

## 3.2 Taxonomy Interface Definitions

```ts
export type PrimaryCategory =
  | 'Recent'
  | 'Humanity'
  | 'Nature'
  | 'Food'
  | 'Society'
  | 'Activity'
  | 'Object'
  | 'Symbol'
  | 'Flag';

export type SubCategory =
  // People, Poses & Expressions (7)
  | 'Face / Emotion'
  | 'Parts'
  | 'Human'
  | 'Full-Figure'
  | 'Position'
  | 'Occupation'
  | 'Age / Era'
  // World, Setting & Lore (11)
  | 'Animal'
  | 'Plant'
  | 'Sea'
  | 'Land'
  | 'Sky'
  | 'Natural'
  | 'Artificial'
  | 'Myth'
  | 'Fable'
  | 'Space / Sci-fi'
  | 'Seasonal'
  // Signs, Actions & Gear (8)
  | 'Sign'
  | 'Double'
  | 'Sport'
  | 'Hazard'
  | 'Wearable'
  | 'Container'
  | 'Vehicle / Transport'
  | 'Sound / Music';

export type ColorCategory =
  | 'Yellow'
  | 'Red'
  | 'Green'
  | 'Orange'
  | 'Pink'
  | 'Blue'
  | 'Purple'
  | 'Black'
  | 'White'
  | 'Brown'
  | 'Grey'
  | 'Multi-color';

export interface EmojiEntity {
  hexcode: string;
  character: string;
  annotation: string;
  primaryCategories: Exclude<PrimaryCategory, 'Recent'>[];
  subCategories: SubCategory[];
  colorCategories: ColorCategory[];
  openmojiGroup: string;
  openmojiSubgroup: string;
}
```

Each entity may have one or more tags in each dimension. The taxonomy remains exactly 9 primary, 26 sub, and 12 color categories. `Recent` remains runtime-only and is not stored in the catalog.

Note: `'Recent'` is part of the type because the scanner and picker use it, but it is **runtime-derived** and must never be written to `emoji_catalog.json`.

## 3.3 Dynamic Category Allocation Rules

* **Recent:** A dynamic runtime set containing any emoji spawned as an active target or cluster member in `currentRound` or `previousRound`. Drops out of the category after 2 consecutive rounds of absence.
* **Food Category Overrides:** Non-predator animals, `nest with eggs` (`1F95A`), `cactus` (`1F335`), `mushroom` (`1F344`), and `sheaf of rice` (`1F33E`) are mapped into `Food` alongside standard edible items.
* **Human Undead & Hybrids:** Human-derived mythological entities (zombies `1F9DF`, vampires `1F9DB`, werewolves `1F43A`+`1F9CD`, mermaids `1F9DC`, centaurs) must be mapped to `Humanity` -> `Human`.
* **Source-group mapping:** The Bible gives the OpenMoji source groups behind each primary category (for example `people-body` minus `person-role` plus `smileys-emotion` for Humanity; `travel-places` plus `person-role` for Society). Encode these as explicit, reviewable mapping tables, not inline conditionals.

## 3.4 Codex-Owned OpenMoji Acquisition, Classification & Validation

The OpenMoji data pipeline is an implementation task for Codex, not a manual asset-labeling task for the project owner. Codex should automate the process end-to-end wherever the repository environment permits.

### Automated Acquisition

* Detect whether the official OpenMoji repository/assets are already present in the project.
* If absent and network access is available, obtain the official OpenMoji release/repository and its matching `openmoji.json` metadata index. Prefer a pinned release or commit so asset paths and metadata remain reproducible.
* Import the required SVG/PNG variants and metadata into the project using a reproducible script (`scripts/import_openmoji.ts`). Do not manually copy assets one by one.
* Exclude `extras-openmoji/brand` and copyrighted/trademarked brand entries. Include only approved `extras-openmoji` groups that overlap the mapped categories specified in the Game Design Bible.
* Preserve the upstream license and attribution information in the repository. Include the required OpenMoji attribution and CC BY-SA 4.0 license notice in `THIRD_PARTY_NOTICES.md`. Do not remove upstream notices.
* If network access is unavailable, do not fabricate assets or metadata. Create the loader/import scripts and report exactly which official archive or files the project owner must supply.

### Automated Taxonomy Mapping

* Build a deterministic mapping pipeline from OpenMoji's `group`, `subgroups`, annotation, tags/keywords, and codepoint metadata into the game's exact taxonomy.
* Enforce the taxonomy types and the special allocation rules in Sections 3.2 and 3.3, including Food Category Overrides and Human Undead & Hybrids.
* Treat `Recent` as a runtime-derived category, not a permanent category written into the static source metadata.
* Do not assume OpenMoji's group/subgroup names map one-to-one to the game's primary and subcategories. Use explicit, reviewable mapping tables and rule-based overrides.
* Preserve source metadata (including original group/subgroup) alongside the game-specific classification so classifications can be audited and remapped later.
* Where one emoji plausibly belongs to multiple domains, follow the Game Design Bible's explicit rules. If the documents do not settle the classification, mark it for review rather than silently guessing.
* Keep the primary category, subcategory, and color classifications separate. Do not infer a color category from an emoji's semantic category.

### Automated Color Analysis

* Analyze actual SVG/PNG fill colors and recognize explicit color words in source annotations/tags. Do not infer colors solely from the emoji's object or semantic meaning.
* Exclude the specified black stroke/outline colors (`#000000` and `#1D1D1B`) from fill-color histograms.
* Convert eligible fill pixels/regions into CIELAB and compare them against the 12 standardized reference palettes using Delta-E.
* Apply the Multi-color rule exactly (Section 3.1).
* Handle SVG parsing, transparency, gradients, embedded raster content, and unsupported/ambiguous artwork deterministically. Log assets that cannot be analyzed reliably for review.
* Make color extraction reproducible and cache its results so the game does not need to reprocess every SVG at runtime.

### Generated Data & Review Workflow

* Generate a checked-in metadata artifact (`src/data/generated/emoji_catalog.json`) containing each eligible emoji's codepoint/hexcode, character, annotation, asset path, source group/subgroup, primary category, subcategory, and one or more color categories.
* Generate a machine-readable review report for missing assets, duplicate IDs, unmapped source groups, ambiguous taxonomy assignments, missing classifications, and failed color analysis.
* Include a summary report with counts by primary category, subcategory, and color category, plus the total eligible/imported/rejected asset counts.
* Add validation tests that fail when a required field is missing, an invalid taxonomy value is emitted, a banned asset is included, or a special mapping rule is violated.
* Make the import/classification process idempotent: rerunning it with the same pinned OpenMoji source and configuration must produce the same catalog and reports.
* Provide a documented command (`npm run catalog`) to rerun the pipeline after updating the upstream OpenMoji version.
* Do not silently discard unresolved assets. Preserve them in a review report and clearly distinguish excluded, unsupported, and unclassified entries.

### Human Approval Boundary

Codex should complete all deterministic work automatically. The project owner only needs to review the generated exception report and make decisions where the source documents genuinely leave a classification ambiguous. Codex must not invent new categories, change the 9 × 26 × 12 taxonomy, or make undocumented design decisions to force every item into a category.

### Expected Outputs

* A reproducible OpenMoji acquisition/import script.
* `openmoji_loader.ts` for loading and normalizing source metadata/assets.
* `emoji_taxonomy.ts` for the exact game taxonomy and mapping rules.
* A generated emoji catalog with resolved asset paths and classification metadata.
* A taxonomy/color exception report and category-count summary.
* Automated tests for filtering, taxonomy overrides, Recent runtime behavior, and color classification.
* A license/attribution notice for the bundled OpenMoji assets.
* Clear setup instructions and a fallback procedure for environments where Codex cannot access the network.

### Runtime consumers of the catalog

The scanner, OddOut clusters, e👁esp👁 clues, and God-Machine color mode all read taxonomy and color tags from the generated catalog. No gameplay code may hard-code category membership for any emoji.

---

# 4. Core Gameplay Runtime

Rule values below mirror the Bible. They are defaults in `GameConfig` and must never be hard-coded elsewhere.

## 4.1 `GameConfig` Defaults

| Key | Default | Bible reference |
| :---- | :---- | :---- |
| `hearts.max` | 3 | Hearts & Failure Rules |
| `standardRound.count` | 5 | Campaign Progression |
| `standardRound.durationMs` | 48,000 | Campaign Progression |
| `standardRound.intruderShrinkMs` | 10,000 | Campaign Progression |
| `bossRound.durationMs` | 100,000 | Campaign Progression |
| `bossRound.intruderShrinkMs` | 5,000 | Campaign Progression |
| `bossRound.phase2AfterIntruders` | 10 | God Boss table |
| `hazardCurve.totalActiveAfterRound` | `[0, 1, 3, 6, 10]` (R1–R5); boss: no new drafts | Hazard Scaling Table |
| `hazardCurve.draftsPerVisit` | `[0, 1, 2, 3, 4]` (R1–R5) | Hazard Scaling Table |
| `gauntlet.roundCount` | 6 | Final Stage |
| `gauntlet.durationMs` | 100,000 | Final Stage |
| `gauntlet.intruderShrinkMs` | 5,000 | Final Stage |
| `gauntlet.overdriveMs` | 10,000 (final seconds of each round) | Boss Overdrive Buffs |
| `azathoth.durationMs` | 180,000 | Azathoth |
| `azathoth.intruderShrinkMs` | 6,000 | Azathoth |
| `azathoth.phaseBoundariesRemainingMs` | `[120000, 60000]` | Phase Progression |
| `input.graceBufferMs` | 200 | Input Grace Buffers |
| `spotDifference.scannerFlashMs` | 250 | Theocracy of Technology |
| `pinball.pointsPerSoul` | 1,000 | The Brotherhood |
| `pinball.drainCooldownMs` | 3,000 | The Brotherhood |
| `pinball.drainHeartPenalty` | 1 | The Brotherhood |
| `dagon.p1ExciseBonusPoints` | +100 | Dagon |
| `dagon.p1DrainPerSec` / `p2` / `overdrive` | 50 / 100 / 200 | Dagon |
| `hastur.p1ScannerWindowMs` / `p2ScannerWindowMs` | 5,000 / 1,000 | Hastur boss scanner |
| `hastur.homecomingP1ScannerWindowMs` | 3,000 | Homecoming Hastur scanner; resets on target expiry |
| `eyeEsp.corruptionPerFailure` | 1/3 Heart (3 steps = 1 Heart) | Nyarlathotep Nation |
| `nyarlathotep.forcedHazardPicks` | 10 | Nyarlathotep |
| `oddOut.clusterSize` | 7 (owner answer O-05) | Open Questions |

Drain "doubles" and "quadruples" for non-pinball minigames are expressed as `IMinigameDrain.applyDrainMultiplier` values.

## 4.2 Combat State Rules

* **Hearts:** Maximum of 3.
* **Active Target Excised:** Yields `+1 Soul` (modified by cult perks/boons) and advances the target queue immediately.
* **Target Shrink Expiration:** Deals `-1 Heart` unless mitigated by a defensive Boon (hook: `IBoonModifier`).
* **Decoy / Ambient Spirit Click** (`RaycastResult.kind === 'AMBIENT'`): Deals `-1 Heart`.
* **Empty Canvas Click** (`MISS`): `0 Damage`.
* **Absorbed Click** (`ABSORBED`): no effect.
* **0 Hearts Reached:** Halts execution and triggers the current cult's Bad End sequence (`CG_BAD_END_*`, Section 8).
* **Soul ledger:** Souls awarded to a target are recorded with an `awardGroupId` (for example a Fecundity pair) so a group's Souls can be revoked as one unit (Section 5.1).

## 4.3 Scanner Clue System

The bottom-right scanner (`BottomScanner.tsx`) displays compact, color-coded, scannable badge chips (`UI_SCANNER_CHIP`) for visual parsing under intense round pressure:

* `[MAIN]`: Texting-picker category badge (e.g., `FOOD`, `NATURE`).
* `[SUB]`: Detailed domain tag (e.g., `Face / Emotion`, `Animal`).
* `[COLOR]`: Color chips matching detected primary fill buckets.
* `[TIMER]`: Numerical countdown alongside a shrinking visual ring.

Scanner output is a pure function of `ScannerState`, which effects may transform in `planScanner` (Spot the Difference flash, e👁esp👁 reveal level, God-Machine color mode, Hastur windows, Hastur Overdrive shutdown). Chips shown are derived from the target's catalog entry, never hard-coded.

## 4.4 Timing & Pause Semantics

* **Intermission decoupling:** All visual shrinkage interpolation, physics updates (including HUD minigames such as Pinball), and round timers halt during Nyarlathotep shop interactions, draft phases, and reset intervals (`setGlobalFreeze(true)`).
* **Refresh pause:** For however long it takes a new intruder to refresh or transition in, the **round timer** and **only the shrink timer of the specific slot being refreshed** freeze. All other active intruders' shrink timers and HUD minigame physics keep running.
* **Visual vs hitbox:** Targets shrink visually over their lifespan; hitboxes stay at spawn size until expiry (Section 2.3.2).
* **Fixed timestep:** The simulation runs on a fixed timestep driven by `TimerManager.tick`; rendering interpolates. This keeps tests deterministic.

## 4.5 Typed Events (`EventBus`)

At minimum: `TARGET_SPAWNED`, `TARGET_EXCISED`, `TARGET_EXPIRED`, `AMBIENT_CLICKED`, `SOUL_AWARDED`, `SOUL_REVOKED`, `HEART_LOST`, `HEART_RESTORED`, `CORRUPTION_ADDED`, `ROUND_STARTED`, `ROUND_ENDED`, `PHASE_CHANGED`, `OVERDRIVE_STARTED`, `OVERDRIVE_ENDED`, `DRAFT_OPENED`, `DRAFT_PICKED`, `SHOP_RESET`, `ENDING_TRIGGERED`, and `SFX` (for example the Girly-Pop bubble pop). Systems communicate through events and `IRoundEffect` hooks, not direct calls.

## 4.6 Campaign Cadence & Hazard Draft

```
Campaign Flow (per cult):
Rounds 1-5: 48s round | 8.0s intruder shrink
Round 6 (God Boss): 100s round | 5.0s intruder shrink

Hazard Draft Slot Allocations (stub hooks):
- Round 1: 0 Hazards (launches immediately)
- Round 2: +1 Hazard Draft (1 total active)
- Round 3: +2 Hazard Drafts (3 total active)
- Round 4: +3 Hazard Drafts (6 total active)
- Round 5: +4 Hazard Drafts (10 total active)
- Round 6 (Boss): 0 Drafts (shop access permitted)
```

* The first round begins immediately after cult selection; the first shop opens after that round. Souls persist and Hearts refill to max at each round start. Shop inventory uses typed dud stubs until authored offers exist; each dud costs 1 Soul and modifiers stack to 3 by default. Show the player's Boon and Hazard inventory beneath the HUD Hearts (owner answers O-10/O-13/O-17).
* The shop follows a longer roguelite-style visit and remains stub-only. Gauntlet shop access requires a future enabling Boon; Azathoth shop access is permitted (owner answer O-13).
* Dud Hazards stack to 3, then the next copy becomes a numbered variant with its own stack of up to 3 (owner answer O-17).
* **Pool Refill Rule:** After every individual hazard selection the available card pool replenishes immediately, so duplicate hazards can be stacked. `DraftManager` must be tested for this.
* All shop and draft logic runs against `IShopDraftStub` and `IModifierRegistry`.
* **Nya-rcoleptic Shop:** Each trigger generates fresh Boon offers, sets Blight offer slots and required Blight picks to `0`, and remains globally frozen until closed. It presents one Heart Recovery offer per Boon stack (maximum three); each costs `10` Souls, restores one Heart up to the run's current maximum, clears corruption, and can be purchased once per slot per opening. Disable a slot after purchase, below `10` Souls, or at maximum Hearts.
* Good Endings: subduing an elder deity triggers the cult's `CG_GOOD_END_*` (and the protagonist portrait reveal, see O-18).

## 4.7 Game State Machine

States (minimum): `TITLE`, `CULT_SELECT`, `ROUND_ACTIVE`, `ROUND_ENDING`, `SHOP`, `DRAFT`, `RESET`, `BOSS_ACTIVE`, `GAUNTLET_ROUND`, `GAUNTLET_TRANSITION`, `AZATHOTH`, `BAD_END`, `GOOD_END`, `TRUE_GOOD_END`, `TRUE_BAD_END`. `SHOP`, `DRAFT`, `RESET`, `GAUNTLET_TRANSITION`, and ending states imply a global timer freeze. All cults and the Final Stage are unlocked for now (owner answer O-21).

---

# 5. Cult Mechanics (Runtime Specs)

Every cult mechanic is an `IRoundEffect` with `origin: 'CULT'`. Lore, aesthetics, and Bad End narrative stay in the Bible. Mechanics must be composable because the Final Gauntlet and Azathoth stack all of them (Section 7).

| Cult | Mechanic | Effect ID |
| :---- | :---- | :---- |
| The Lambs of Lilith | Fecundity | `cult.fecundity` |
| The Concubines of Cthulhu | Girly-Pop | `cult.girlyPop` |
| Theocracy of Technology | Spot the Difference | `cult.spotDifference` |
| The Court of Hastur | OddOut | `cult.oddOut` |
| The Brotherhood | Pinball | `cult.pinball` |
| Nyarlathotep Nation | e👁esp👁 | `cult.eyeEsp` |

## 5.1 Fecundity (Lilith)

* `planSpawn`: duplicates each target into a **pair** with a shared `awardGroupId`. Both copies exist on the field and must both be cleared within the window.
* Clearing either copy awards its Souls into the pair's ledger group.
* If either copy's shrink timer expires: revoke all Souls earned by that pair (`SOUL_REVOKED`) and `-1 Heart` (single Heart loss for the pair).
* Clearing Copy #1 creates a `0.20s` click absorber at its position (Section 2.3.2).
* Both copies use one shared shrink timer. Expiry of that timer fails the pair (owner answer O-02).

## 5.2 Girly-Pop (Cthulhu)

* Each target requires two hits.
* **Hit 1:** emit `SFX('bubblePop')`, enclose the icon in a bubble sphere (`1FAE7`), award `+1 Soul`, create a `0.20s` absorber at the target position, and keep the target alive and targetable.
* **Hit 2:** burst the bubble, purge the target, award `+1 Soul`.
* Each copy in a Fecundity pair must independently receive both hits. The pair shares its shrink timer and award group, so expiry fails the pair and revokes pair Souls (owner answers O-02/O-03).

## 5.3 Spot the Difference (Theocracy of Technology)

* The screen bisects into two crowded fields.
* The scanner is illuminated for only `0.25s` (`planScanner` returns a `visible: false` state after the flash).
* The player must locate the anomaly between the two fields from memory.
* One anomaly is the base case. Hazards or Fecundity may add anomalies on either side; additional copies stay on the same side as their original (owner answer O-04).

## 5.4 OddOut (Hastur)

* Intruders spawn in clusters sharing traits except for one anomaly.
* The cult scanner displays the three shared tags (main category, subcategory, and color); it does not display a matching-category emoji or run an emoji timer.
* Cluster size: `oddOut.clusterSize` (7; owner answer O-05). Effects that increase intruders also add clusters; Nyarlathotep's final battle reduction changes the cluster size to 3.
* Outlier and cluster members are chosen from the catalog via taxonomy and color tags, so the "shared trait" is always verifiable from catalog data.

## 5.5 Pinball (Brotherhood)

* `PinballWidget` implements `IMinigameDrain` and appears in the HUD.
* The ball launches at round start. Controls: Left/Right arrows or A/D.
* Draining the ball costs `-1 Heart`, then a `3s` cooldown before relaunch.
* Every `1,000` points yields `+1 Soul` via `consumeSoulMilestones()`.
* Pinball physics freeze with the global freeze but **not** during a single-slot intruder refresh (Section 4.4).
* Use simple bumpers for now. If drain reduces the score to zero, remove one Heart and set the score buffer to 400 points (owner answer O-08).

## 5.6 e👁esp👁 (Nyarlathotep Nation)

* The scanner reveals only the target's Main Category at first.
* Each failure adds `1/3` Heart Corruption and reveals the next clue tier: first failure adds Sub-Category, second adds Color.
* At `3/3` Corruption the player loses `1 Heart` and Corruption resets to 0 (reset behavior assumed; O-07).
* Both shrink expiry and decoy/ambient clicks count as failures. Expiry reveals the next target's first clue if it has not already been revealed; it does not reveal a later clue for the expired target (owner answer O-07).
* Corruption state lives in the effect, emits `CORRUPTION_ADDED`, and is shown in the HUD.

---

# 6. God Boss Engine

Each cult campaign ends in a God boss round (100s, 5s shrink). `BossEngine` runs one boss as an `IRoundEffect` with `origin: 'BOSS'` and two phases:

```
Phase 1: intruders cleared 0 to 10  -> base mechanic
Phase 2: intruders cleared 11+      -> escalated mechanic (Phase 2 replaces Phase 1 unless noted)
```

The phase switch emits `PHASE_CHANGED`. Boss lore and Good Ending narrative stay in the Bible.

| Boss (cult) | Phase 1 | Phase 2 | Ending ID |
| :---- | :---- | :---- | :---- |
| Lilith (Lambs of Lilith) | Mirror-casts 1 known Hazard per active intruder against the player (`pickKnownHazard`). | Concurrently casts 2 random Hazards per target intruder (`pickRandomHazard`). | `CG_GOOD_END_LILITH` |
| Cthulhu (Concubines) | Intruders are ensnared in tentacles. Clicking one transfers the tentacle to a health Heart container; tentacle markers appear around one of the HUD Hearts. | Clicking any tentacle-bound intruder immediately consumes one full Heart. | `CG_GOOD_END_CTHULH` |
| God-Machine (Theocracy) | Drains all color from the display; all identification tags switch strictly to Color-based requirements. | Applies 50% blur to the desaturated board (owner answer O-11). | `CG_GOOD_END_TECH` |
| Hastur (Court) | Boss scanner displays an emoji matching the cluster's main category, prioritizing icons absent from the active cluster, for 5 seconds per target cycle. | Boss scanner window is 1 second per target cycle. Homecoming Phase 2 is blank; Homecoming Phase 1 uses the configured 3-second window. Scanner emoji timers reset on target expiry. Cult-only OddOut continues to show three shared tags with no emoji timer. | `CG_GOOD_END_HASTUR` |
| Dagon (Brotherhood) | `+100` pinball points per excise, plus passive `-50 pts/s` drain on all active minigames. | Passive drain `-100 pts/s`; drain penalties double across all HUD minigames. | `CG_GOOD_END_BROTH` |
| Nyarlathotep (Nation) | Strips banked Souls and active Hazards to base (`resetToBase`), grants bonus budget, forces 10 hazard picks (pool refills per pick), and heals to full. | After 10 intruders are cleared, continuously scrambles all active Boons and drafted Hazards (`scrambleAssignments`). | `CG_GOOD_END_NYARLA` |

Notes:

* The v2 spec's "Nyarlathotep Phase 2 randomizes scanner clue text" is superseded by the table above (Bible wins).
* Amounts and frequencies the Bible leaves open (bonus budget, scramble cadence, blur strength, tentacle click rules) are listed in Appendix A (O-09 to O-12). Make them `GameConfig` values with clearly named placeholder defaults.
* Boss effects reach Boons and Hazards only through `IModifierRegistry`.
* Ending narrative text (what each cult does in the Good Ending) lives in the Bible; the engine only triggers the ending ID.

---

# 7. Final Stage & Azathoth

## 7.1 Effect Composition Pipeline

Many effects run concurrently in the Final Stage. `EffectStack` runs them through four ordered stages so results are deterministic and testable:

1. **Spawn plan** (`planSpawn`): decide what spawns (base target, then OddOut cluster, then Fecundity duplication).
2. **Layout plan** (`planLayout`): decide where it goes (Spot the Difference split-screen, God-Machine sliding-puzzle overdrive, Fecundity/OddOut placement across halves).
3. **Scanner plan** (`planScanner`): decide what the scanner shows (e👁esp👁 reveal tier, Hastur flash/mask/shutdown, God-Machine color mode, Spot the Difference flash).
4. **Event handling** (`onClick`, `onTargetExcised`, `onTargetExpired`, `onTick`): Girly-Pop two-hit state, Fecundity pair ledger, Cthulhu tentacles, drains, Corruption.

Within each stage effects run in ascending `order`. Default order follows the cult sequence: Lilith, Cthulhu, Technology, Hastur, Brotherhood, Nyarlathotep, with bosses and overdrives after cults. This ordering is an **implementation proposal**; if two effects produce incompatible plans, log it and add it to `OPEN_QUESTIONS.md`.

## 7.2 Final Stage: 6-Round Stacked Gauntlet

* **Timer Structure:** 6 consecutive rounds of `100s`; `5.0s` shrink timer per intruder.
* **Permanent stacking:** each round permanently adds that cult's base mechanic for the rest of the gauntlet and simultaneously runs that cult's God boss rules.

| Round | Adds cult mechanic | Boss running | Composition notes |
| :---- | :---- | :---- | :---- |
| R1 | Fecundity | Lilith | Dual target copies |
| R2 | Girly-Pop | Cthulhu | Two-click requirement on top of Fecundity |
| R3 | Spot the Difference | God-Machine | Bisected layout atop Fecundity and Girly-Pop |
| R4 | OddOut | Hastur | Cluster members scatter across both halves (unmirrored). Fecundity duplicates the OddOut cluster on both halves; the single outlier spawns twice on **one** side only. |
| R5 | Pinball | Dagon | Pinball module runs concurrently with all split-screen tasks |
| R6 | e👁esp👁 | Nyarlathotep | OddOut + e👁esp👁: one cluster entity is a secondary **Impostor** matching the primary cluster. The initial clue deliberately excludes the Impostor; later clues follow Main, then Sub, then Color, skipping types already revealed. |

R6 semantics are ambiguous in places (O-14).

## 7.3 Final 10 Seconds: Boss Overdrive Buffs

Each gauntlet round's final `gauntlet.overdriveMs` triggers that boss's overdrive (`origin: 'OVERDRIVE'`, emits `OVERDRIVE_STARTED/ENDED`).

| Boss | Overdrive |
| :---- | :---- |
| Lilith | Rolls 2 random hazards per target; rolled hazards become **permanent** for the rest of the gauntlet (`addHazard(h, {persistent: true})`). |
| Cthulhu | Spawns interconnected webs of tentacles linking ambient spirits. Clicking any connected spirit snares a Heart; clicking a bound intruder claims a full Heart instantly. |
| God-Machine | Cuts and jumbles the viewport into a sliding puzzle. Target icons stay clickable; dragging tiles near their anchors auto-snaps generously. |
| Hastur | Shuts down the scanner HUD completely; the player deduces both the shared category and the odd target visually. |
| Dagon | Pinball point drain `-200 pts/s`; score loss quadruples across any secondary HUD units. |
| Nyarlathotep | Forces an immediate re-draft of all inherited Lilith hazards and boons, scrambles boons/hazards on every target spawn during the final 10s, and **restores** player Souls/Hazards afterward, before the Azathoth encounter (`snapshot`/`restore`). |

Narrative hook: the first time in the Final Stage that Nyarlathotep drastically reduces the visible emoji entity count, fire the dialogue event `NYARLATHOTEP_ENTITY_WIPE`. The dialogue itself is `[TODO — Dialogue to be written later]`; implement the trigger and an empty stub handler only.

## 7.4 Final Boss: Azathoth

* **Total Duration:** `180s` | **Shrink Timer:** `6.0s` per intruder | **Baseline:** all 6 cult mechanics operate concurrently from start to finish.
* **Phase 1 (`3:00`–`2:00` remaining):** rotates randomly through Phase 1 versions of the six God boss encounters. Rotating into Nyarlathotep immediately fires the complete reset/rebuy shop loop: reset spent Souls and Hazards, grant Souls to rebuy/restock Boons, force the 10-hazard pick loop (pool refills per pick), and heal to full Hearts.
* **Phase 2 (`2:00`–`1:00`):** pairs and runs two God boss Phase 2 profiles concurrently, cycling throughout the minute.
* **Phase 3 (`1:00`–`0:00`):** runs three concurrent God boss encounters with enhanced Phase 2 parameters. Buffed Nyarlathotep events can selectively downgrade active Boons (`downgradeRandomBoon`) or escalate Hazard tiers (`escalateRandomHazardTier`, including persistent Lilith hazards).
* Phase 3 uses the previously defined Boss Overdrive buffs as the enhanced Phase 2 parameters (owner answer O-15).

### True Endings

* **Surviving the timer:** `TRUE_GOOD_END` (`CG_TRUE_GOOD_END`).
* **Failure / Bad branch:** `TRUE_BAD_END` (`CG_TRUE_BAD_END`).
* The Bible describes the two True Endings narratively but does not state the trigger condition for the True Bad Ending (O-16). Provisional default: 0 Hearts during the Azathoth encounter triggers `TRUE_BAD_END`; surviving to 0:00 triggers `TRUE_GOOD_END`. Narrative text stays in the Bible.

---

# 8. Complete OpenMoji-Only Art, Sprite & CG Manifest

Each row is a registry key (`AssetRegistry`) composed from layered OpenMoji primitives. Ending scenes may also use positioned text, ASCII, and SVG composition around OpenMoji assets; do not add hand-drawn or generated illustrations (owner answer O-18). What each scene **means** (the narrative of each Bad/Good End) lives in the Bible. Gameplay code may reference only the Asset ID.

| Asset ID | Visual Context | OpenMoji Composition / Layering | Styling, Shader & Background Directives |
| :---- | :---- | :---- | :---- |
| `SPRITE_CULT_LILITH` | Lilith Cultist Avatar | `1F469` (Woman) + `1F407` (Rabbit) + `1F33C` (Blossom) | Soft pastel pink rim glow, gentle floating bob animation |
| `SPRITE_CULT_CTHULHU` | Cthulhu Cultist Avatar | `1F9CD` (Person) + `1F419` (Octopus) + `1F484` (Lipstick) | Deep sea-green tint, tentacle wave transform |
| `SPRITE_CULT_TECH` | Tech Cultist Avatar | `1F9D1-200D-1F4BB` (Technologist) + `1F5A5` (Desktop) + `1F441` (Eye) | Monochromatic terminal amber, CRT scanline overlay |
| `SPRITE_CULT_HASTUR` | Hastur Cultist Avatar | `1F934` (Prince) + `1F451` (Crown) + `1F3AD` (Performing Arts) | Saturated cadmium yellow tint, subtle canvas jitter |
| `SPRITE_CULT_BROTHER` | Brotherhood Cultist Avatar | `1F9D1-200D-1F91D` (People Holding Hands) + `1F52E` (Crystal Ball) + `2696` (Scales) | Muted stone-grey tones, slow pulsing scale transform |
| `SPRITE_CULT_NYARLA` | Nyarlathotep Avatar | `1F978` (Disguised Face) + `1F574` (Hovering Suit) + `1FA84` (Magic Wand) | Rainbow chromatic aberration, high-frequency glitch flicker |
| `BG_RITUAL_CHAMBER` | Standard Ritual Chamber | `1F54E` (Menorah) + `1F6D0` (Place of Worship) + `1FAA6` (Tombstone) | Radial gradient: `#18181B` to `#09090B`, dark vignette |
| `BG_TECH_SANCTUM` | Tech Sanctum Backdrop | `1F3ED` (Factory) + `1F5A5` (Screen) + `1F4E1` (Satellite) | Linear gradient: `#052E16` to `#022C22`, green terminal glow |
| `BOSS_SPRITE_LILITH` | Mother of Abominations | `1F9EC` (DNA) + `1F407` (Rabbit) + `1F46A` (Family) + `1FAC0` (Heart) | Pulsing radial expansion, flesh-toned aura: `#F43F5E` |
| `BOSS_SPRITE_DAGON` | Dagon, Lord of the Deep | `1F41F` (Fish) + `1F30A` (Water Wave) + `1F991` (Squid) + `1F54C` (Mosque Dome) | Submerged aquatic wobble, deep cyan wash: `#0E7490` |
| `BOSS_SPRITE_HASTUR` | The King in Yellow | `1F3AD` (Drama Mask) + `1F451` (Crown) + `1FA81` (Kite) + `2728` (Sparkles) | Floating cloth sinewave animation, radiant yellow: `#EAB308` |
| `BOSS_SPRITE_MACHINE` | The Blind God-Machine | `2699` (Gear) + `1F916` (Robot) + `1F50B` (Battery) + `1F4A5` (Collision) | Rotational interlocking gears, stark white strobe |
| `BOSS_SPRITE_NYARLA` | The Crawling Chaos | `1F441` (Eye) + `1F577` (Spider Web) + `1F578` (Web) + `1F30C` (Milky Way) | Chaotic multidirectional warping, void black: `#000000` |
| `BOSS_SPRITE_AZATH` | Azathoth, Daemon Sultan | `2600` (Sun) + `1F300` (Cyclone) + `1F3B6` (Notes) + `1F573` (Hole) | Continuous 360-degree rotation, inversion filter sweep |
| `PROT_SPRITE_BASE` | Protagonist Neutral | `1F9D1` (Person) + `1F50D` (Magnifying Glass) + `1F9E4` (Gloves) | Crisp foreground rendering, zero color distortion |
| `PROT_SPRITE_PANIC` | Protagonist Low Sanity | `1F631` (Screaming Face) + `1F4A6` (Sweat) + `1F50D` (Glass Dropped) | High-speed shake animation, pulsing red rim highlight |
| `CG_BAD_END_LILITH` | Lilith Bad End Scene | `1F476` (Baby) × 8 + `1F37C` (Baby Bottle) × 4 + `1F338` (Blossom) | Radial cluster flood, claustrophobic pink wash: `#F472B6` |
| `CG_BAD_END_CTHULH` | Cthulhu Bad End Scene | `1F97A` (Pleading Face) + `1F9DF` (Zombie) + `1F419` (Tentacles) × 6 | Sinking vertical drift, ocean trench navy: `#0F172A` |
| `CG_BAD_END_TECH` | Tech Bad End Scene | `1F920` (Cowboy) + `1F4BB` (Laptop) × 4 + `26A1` (High Voltage) × 4 | High-density grid matrix, green digital rain backdrop |
| `CG_BAD_END_HASTUR` | Hastur Bad End Scene | `1F985` (Eagle) + `1F3AD` (Masks) × 8 + `1F9D1-200D-1F3A8` (Artist) | Swirling vortex formation, burning yellow-gold: `#CA8A04` |
| `CG_BAD_END_BROTH` | Brotherhood Bad End | `1F3B3` (Bowling) + `26AA` (White Circle) × 6 + `1F573` (Hole) × 3 | Pinball gutter collapse animation, dark charcoal backdrop |
| `CG_BAD_END_NYARLA` | Nyarlathotep Bad End | `1F608` (Smiling Horns) + `1F938` (Cartwheel) + `1F004` (Mahjong) × 8 | Shattered screen layout, discordant primary color flashing |
| `CG_GOOD_END_LILITH` | Lilith Good End Scene | `1F54A` (Dove) + `1F33F` (Herb) + `1F305` (Sunrise) + `1F367` (Shaved Ice) | Wide peaceful spread, warm morning sunrise gradient |
| `CG_GOOD_END_CTHULH` | Cthulhu Good End Scene | `1F3D6` (Beach) + `1F980` (Crab) + `1F96D` (Mango) + `1F388` (Balloon) | Open horizon perspective, bright turquoise waters |
| `CG_GOOD_END_TECH` | Tech Good End Scene | `1F50C` (Electric Plug) + `1F4A4` (Sleep) + `1F331` (Seedling) | Unplugged wire composition, natural neutral daylight tones |
| `CG_GOOD_END_HASTUR` | Hastur Good End Scene | `1F56F` (Candle) + `1F4D6` (Book) + `1F5BC` (Framed Picture) | Quiet library composition, warm sepia-amber illumination |
| `CG_GOOD_END_BROTH` | Brotherhood Good End | `1F3AF` (Direct Hit) + `1F3C6` (Trophy) + `1F389` (Popper) + `1FA99` (Coin) | High-score victory collage, sparkling gold particles |
| `CG_GOOD_END_NYARLA` | Nyarlathotep Good End | `1F9E9` (Puzzle Piece) + `1F511` (Key) + `1F6AA` (Door) + `1F30C` (Stars) | Closed dimensional door scene, deep midnight blue calm |
| `CG_TRUE_GOOD_END` | True Good Ending | `1F30D` (Earth) + `1F90D` (White Heart) + `2728` (Sparkles) + `1F54A` (Dove) | Centered orbital composition, pure white radiant backdrop |
| `CG_TRUE_BAD_END` | True Bad Ending | `1F573` (Hole) + `2620` (Skull Crossbones) + `1F300` (Cyclone) × 4 | Endless spiral descent animation, deep abyss black: `#020617` |
| `UI_SCANNER_CHIP` | Scanner Tag Badge | `1F3F7` (Label) + `1F441` (Eye) | Compact rounded capsule, slate border: `#475569` |
| `UI_HEART_FULL` | Active Life Indicator | `2764` (Red Heart) | Pulsing CSS heartbeat animation |
| `UI_HEART_EMPTY` | Lost Life Indicator | `1F5A4` (Black Heart) | Desaturated slate, subtle crack displacement |
| `UI_SOUL_ICON` | Currency / Score Unit | `1F47B` (Ghost) | Spectral cyan glow, vertical drift loop |

Manifest requirements:

* Fix applied in v3: the Hastur boss "Kite" is `1FA81` (v2 listed `1FA73`, which is the shorts emoji).
* Verify every hexcode against the pinned OpenMoji release during the pipeline run; report any missing or mislabeled code point instead of substituting silently.
* Add manifest entries (even as placeholders) for effects the Bible requires but this table lacks: bubble sphere (Girly-Pop, `1FAE7`), tentacle overlays, pinball HUD parts, cult/boss emblem icons. Mark them `PLACEHOLDER` in the manifest.
* Open items: protagonist portrait per Good Ending, and the Hastur Bad End being the only one that shows the character sprite (O-18).
* A test fails if any Asset ID referenced by game code is missing from the manifest, and a swap test proves replacing one registry key changes only the visual layer.

---

# 9. Testing & Acceptance Requirements

Every numbered rule gets a unit or simulation test. Minimum coverage:

| Area | Tests that must exist |
| :---- | :---- |
| Timers | Round timer and all shrink timers freeze during shop, draft, and reset; single-slot refresh freezes only the round timer and that slot; `onExpire` fires once |
| Hitboxes | Hitbox stays at spawn size while visual shrinks; target beats ambient; zIndex order; absorber swallows clicks for `graceBufferMs` and then expires; MISS costs 0 |
| Combat | +1 Soul on excise; -1 Heart on expiry, on ambient/decoy click; 0 Hearts triggers the cult's Bad End; max Hearts 3 |
| Data | Banned/brand assets excluded; only approved extras included; Food overrides; Human Undead & Hybrids; `Recent` runtime behavior (enters, persists, leaves after 2 rounds absent); Multi-color rule; pipeline idempotence; invalid taxonomy value fails |
| Draft | Curve 0/1/3/6/10; pool refills after each pick; duplicates stack; no drafts before boss |
| Cults | One test file per cult covering the rules in Section 5 |
| Bosses | Phase switch after 10 intruders for all six bosses; Dagon drain scales through `IMinigameDrain`; Nyarlathotep reset heals to full |
| Gauntlet | Stacking order per round; R4 and R6 composition; overdrive starts at exactly 10s remaining and ends cleanly; Souls/Hazards restored before Azathoth |
| Azathoth | Phase boundaries at 2:00 and 1:00; Nyarlathotep rotation fires reset; scripted runs reach both True Endings |
| Assets | Every referenced Asset ID resolves; registry swap test |
| Determinism | Same seed gives same spawns, drafts, and scrambles |

---

# 10. Implementation Milestones

Work one milestone at a time. After each, run `build`, `typecheck`, `lint`, and `test`, then report what changed, what is untested, and open questions. Do not start the next milestone until the report is reviewed.

**Prompt opening for every milestone:** *"Read `AGENTS.md`, `docs/GAME_DESIGN_BIBLE.md` and `docs/TECHNICAL_SPEC.md`. Where the docs conflict on gameplay, follow the Bible. List ambiguities in `docs/OPEN_QUESTIONS.md` instead of resolving them. Implement only the milestone below."*

| # | Milestone | Scope | Done when |
| :---- | :---- | :---- | :---- |
| 1 | Scaffold | Vite + TypeScript + Canvas2D, layout from Section 2.2 with typed stubs, UI layer, Vitest, ESLint, npm scripts, `AssetRegistry` skeleton, `THIRD_PARTY_NOTICES.md` placeholder, seed `OPEN_QUESTIONS.md` from Appendix A | All scripts pass on the empty project; canvas and placeholder HUD render |
| 2 | Data pipeline | Section 3.4 end to end, plus offline fallback | Idempotent; tests fail on missing field, bad taxonomy value, banned asset, violated special rule; ambiguous items in review report; `npm run catalog` documented; attribution in repo |
| 3 | Core engines | `TimerManager`, `HitboxManager`, `GameStateMachine`, `Rng`, `EventBus`, `GameConfig` | All Timer, Hitbox, and state-transition tests in Section 9 pass |
| 4 | Base round loop | Hearts, Souls, target queue, shrink expiry, ambient/decoys, scanner, `RitualCanvas`, Bad End trigger | One standard round playable with no cult mechanic; scanner derived from catalog |
| 5 | Cult mechanics | Section 5, one cult at a time in the order Fecundity, Girly-Pop, OddOut, Spot the Difference, Pinball, e👁esp👁; commit and test after each | Per-cult tests pass; two or more mechanics run concurrently without double-counting Souls |
| 6 | Campaign, shop, bosses | `DraftManager`, 5 rounds + boss per cult, `BossEngine` for all six, shop against stubs | Draft curve and refill tested; phase switching tested for all bosses; no concrete Boon/Hazard definitions in source |
| 7 | Gauntlet & Azathoth | `GauntletManager`, stacking, overdrives, Azathoth phases, True Endings | Stacking tested per round; overdrive timing tested; scripted runs reach both True Endings |
| 8 | Art manifest & endings | `EmojiSceneManifest`, all CGs, protagonist/cult/boss sprites, debug gallery | Every Asset ID resolves; gallery shows all; registry swap test passes |
| 9 | Triage (owner) | Resolve `OPEN_QUESTIONS.md`; author Boon/Hazard catalog and Nyarlathotep dialogue; playtest balance | Open questions closed or consciously deferred |

---

# Appendix A: Open Questions & Provisional Defaults

Seed `docs/OPEN_QUESTIONS.md` with this list. "Default" is what Codex should implement until the owner decides; it must be a config value or a clearly marked branch.

| ID | Question | Where it arises | Provisional default |
| :---- | :---- | :---- | :---- |
| O-01 | Bible sub-category definitions overlap (for example Animal, Land, Sky, Sea). Can one emoji have multiple sub-categories? | 3.2 | Single `subCategory`; ambiguous cases go to the review report |
| O-02 | Do Fecundity copies share a shrink timer or have independent timers? | 5.1 | Independent; pair fails on first expiry |
| O-03 | If a Fecundity pair is also Girly-Pop, how are the 2 Souls per copy and the pair revocation counted? | 5.2 | Revocation removes every Soul tied to the pair's `awardGroupId` |
| O-04 | Spot the Difference: what exactly is the "target" vs "anomaly", and how many per round? | 5.3 | One anomaly: one emoji differing by one taxonomy attribute between fields |
| O-05 | OddOut cluster size (Bible silent; v2 spec said 5) | 5.4 | 5 |
| O-06 | Spawn model: simultaneous active intruders, queue length, ambient spirit density, spawn cadence | 4.2 | One active target at a time plus ambient filler; density a config value |
| O-07 | e👁esp👁: what counts as a "failure", and does Corruption reset after costing a Heart or at round end? | 5.6 | Shrink expiry and ambient/decoy clicks both count; Corruption resets to 0 after a Heart is lost and at round end |
| O-08 | Pinball: how are points scored, can drain take score below zero? | 2.3.3, 5.5 | Simple bumper scoring; clamp at 0 |
| O-09 | Cthulhu boss and Overdrive tentacle rules (what a "Heart container" is, what binds/unbinds) | 6, 7.3 | Implement literally from the Bible table; flag unclear transitions |
| O-10 | Nyarlathotep boss: bonus budget size; scramble cadence; Azathoth shuffle interval | 6, 7.4 | Named placeholder config values |
| O-11 | God-Machine: blur strength, sliding-puzzle grid size, auto-snap tolerance | 6, 7.3 | 3×3 grid, generous snap radius as config |
| O-12 | Hastur boss Phase 1: what exactly does "prioritizing icons absent from the active cluster" mean? | 6 | Scanner shows an emoji from the same primary category that is not in the cluster |
| O-13 | Do Hearts and Souls persist between rounds, and is the shop available between gauntlet rounds? | 4.7, 7.2 | Hearts reset to max at round start; shop between standard rounds only; Souls persist |
| O-14 | R6 Impostor: how it is chosen, and how the clue progression "bypasses previously revealed types" | 7.2 | Impostor shares the cluster's shared tags; clue order Main, Sub, Color with already-revealed types skipped |
| O-15 | Azathoth: Phase 1 rotation interval; Phase 2 cycling cadence; what "enhanced" means in Phase 3 | 7.4 | Fixed config intervals; enhanced = 1.5× boss parameter multipliers |
| O-16 | True Bad Ending trigger condition | 7.4 | 0 Hearts during Azathoth |
| O-17 | Economy: starting Souls, shop prices, Boon/Blight catalog | Resolved | Canonical definitions live in `eyespiraling_boons_and_blights_spec_v3.md`; typed runtime catalogs are implemented. |
| O-18 | Good Endings "reveal the protagonist portrait" and Hastur's Bad End shows the character sprite: how are these composed from OpenMoji? | 8 | Placeholder composition using `PROT_SPRITE_BASE` |
| O-19 | SFX inventory beyond the Girly-Pop bubble pop | 4.5 | `AudioEngineStub` events only |
| O-20 | Which Boon mitigates Shrink Expiration, and how mitigation is modeled | 4.2 | Hook only (`IBoonModifier`); no concrete Boon |
| O-21 | Run structure across cults: selection, order, unlocks, whether the Final Stage requires all six good endings | 4.7 | `CULT_SELECT` picks any cult; Final Stage reachable from a debug flag until decided |

---

# Appendix B: Changelog from v2

* **New Section 0:** precedence rules (Bible wins on gameplay), and a table of what lives in the Bible vs this spec.
* **Mechanics reconciled with the Bible** (v2 Section 5 was a simplified version): Fecundity (both copies at once, revocation and Heart loss), Girly-Pop (two hits, +1 Soul each), Spot the Difference (bisected screen, 0.25s scanner), e👁esp👁 (clue escalation, 3/3 Corruption costs a Heart), Nyarlathotep boss Phase 2 (scramble Boons/Hazards, not scanner text).
* **Added from the Bible:** all six boss phase tables, the per-round gauntlet stacking table, the full Overdrive table, Azathoth phase detail, the two-hit and refresh-pause rules, drain-multiplier rules, Hazard curve and pool-refill rule.
* **`HitboxManager` bug fixed:** v2 skipped boxes during the grace buffer (clicks fell through to ambient spirits). It now uses click absorbers and returns a `RaycastResult` that distinguishes `TARGET`, `AMBIENT`, `ABSORBED`, `MISS`.
* **`ModifierHooks.ts`:** removed the stray `|---|---|` line, defined `ModifierTier`, replaced `any` with typed contexts, and added `IModifierRegistry` covering every Boon/Hazard interaction the Bible's bosses need, without authoring any catalog.
* **New interfaces:** `IRoundEffect` and `EffectStack` (composition), `ISeededRng` (determinism), `GameConfig`, `EventBus`.
* **Pipeline:** the duplicate Section 3.3 was renumbered (the Codex-owned pipeline is now 3.4); `scripts/import_openmoji.ts`, `npm run catalog`, and `THIRD_PARTY_NOTICES.md` made explicit.
* **Manifest:** Hastur boss Kite corrected to `1FA81`; placeholder entries required for effect visuals.
* **Naming:** code uses `Nyarlathotep`.
* **Added:** Section 9 (test requirements), Section 10 (milestones; replaces v2's Section 7), Appendix A (open questions with provisional defaults).
* **Kept in the Bible only:** premise, cult aesthetics and lore, Bad/Good/True Ending narratives, category definitions and examples, dialogue.
