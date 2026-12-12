# Status: legacy implementation reference

Modifier names, scopes, tiers, prices, stack caps, and behavior are governed by `eyespiraling_boons_and_blights_spec_v3.md` and the corresponding runtime catalogs. Earlier statements in this document that Boons or Hazards are stubs are superseded.

# **EyeSpiraling — Technical Implementation Spine (Codex / Claude Spec)**

**Decision precedence:** Definitive owner answers in `docs/OPEN_QUESTIONS.md` override earlier provisional or conflicting wording in this spine. The Technical Spec controls architecture; the Game Design Bible controls gameplay otherwise.

# **1\. Executive Engineering Directive**

## **1.1 Implementation Objective**

Build an engineering-ready, modular, production-grade core spine for **EyeSpiraling**: an overstimulating, Lovecraftian I-Spy Roguelite with strict round timers, real-time peripheral minigames, dynamic scanner clues, and cult-specific mutation mechanics. The resulting codebase must compile without missing type errors, executing complete game loops from Title screen through the Final Gauntlet and Azathoth boss encounter.

## **1.2 Art & Asset Rule: Emoji-Only Placeholder Architecture**

Custom sprite sheets, hand-drawn character illustrations, and painted CG backgrounds must **not** be required for this build. Every game entity must be rendered exclusively using bundled OpenMoji SVGs/PNGs:

* Cultist avatars, god bosses, protagonist portraits, full-screen Bad/Good End CGs, environmental backdrops, visual FX, and UI icons must be composed of layered OpenMoji primitives styled with CSS/Canvas transforms, filters, and blend modes.  
* An abstraction layer (`AssetRegistry`) must decouple logic from visual representation. When custom chibi sprites and CG illustrations are integrated later, swapping individual keys inside the registry must update the visuals without refactoring game state, timers, or hitbox loops.

## **1.3 Boons & Hazards Scope Rule**

Do **not** invent or hardcode specific Boon or Hazard definitions in this spine. Instead, implement typed stub registries and hook interfaces (`IBoonModifier`, `IHazardModifier`, `ShopDraftStub`):

* All campaign progression curves, hazard drafting loops, Lilith hazard-copying mechanics, Nyarlathotep shop resets, and Azathoth modifier mutations must interact strictly with these stub interfaces.  
* The system must compile with complete structural integrity while remaining entirely decoupled from the authored catalog.

---

# **2\. Tech Stack & Project Directory Architecture**

## **2.1 Technology Selection**

* **Runtime / Bundler:** TypeScript 5.x \+ Vite  
* **Rendering Engine:** HTML5 Canvas2D (Viewport / Target Field) \+ React 18 / Preact (HUD, Scanner, Overlays) or PixiJS 7.x  
* **State Management:** XState or custom deterministic hierarchical FSM

## **2.2 Directory Layout**

```
src/
├── assets/
│   ├── EmojiSceneManifest.ts       # OpenMoji scene graphs for CGs, bosses, and cultists
│   └── AssetRegistry.ts            # Keyed asset resolver (OpenMoji vs Custom Art fallback)
├── core/
│   ├── GameStateMachine.ts         # High-level state transitions and lifecycle control
│   ├── TimerManager.ts             # Decoupled game timers, freezes, and cadence ticks
│   ├── HitboxManager.ts            # Z-index raycasting, spawn-size hitboxes, grace buffers
│   └── AudioEngineStub.ts          # Synthesized audio triggers and channel handlers
├── data/
│   ├── openmoji_loader.ts          # JSON ingestion, SVG cleaning, and LAB Delta-E extraction
│   └── emoji_taxonomy.ts           # 9 Primary, 26 Sub, and 12 Color Category definitions
├── mechanics/
│   ├── CultMechanics.ts            # Implementations for Fecundity, Girly-Pop, OddOut, etc.
│   ├── BossEngine.ts               # Two-phase god boss state machines and transition rules
│   └── GauntletManager.ts          # 6-Round gauntlet stacking, Overdrive, Azathoth loops
├── minigames/
│   ├── IMinigameDrain.ts           # Unified drain interface for Pinball and peripheral tasks
│   └── PinballWidget.ts            # Brotherhood HUD minigame implementation
├── modifiers/
│   ├── ModifierHooks.ts            # Stub interfaces for Boons and Hazards
│   └── DraftManager.ts             # Curve drafting, slot refilling, and mutation hooks
└── ui/
    ├── BottomScanner.tsx           # Compact chip badge scanner component
    └── RitualCanvas.tsx            # High-density emoji rendering viewport
```

## **2.3 Core System Interfaces**

### **`src/core/TimerManager.ts`**

```
export interface ITimerChannel {
  id: string;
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
    for (const [id, channel] of this.channels.entries()) {
      if (!channel.isFrozen && channel.remainingMs > 0) {
        channel.remainingMs = Math.max(0, channel.remainingMs - deltaMs);
        if (channel.remainingMs === 0 && channel.onExpire) {
          channel.onExpire();
        }
      }
    }
  }

  public setGlobalFreeze(frozen: boolean): void {
    this.globalFrozen = frozen;
  }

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
}
```

### **`src/core/HitboxManager.ts`**

```
export interface ISpawnHitbox {
  entityId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
  isTarget: boolean;
  spawnTimestamp: number;
  graceBufferUntil: number;
}

export class HitboxManager {
  private entities: Map<string, ISpawnHitbox> = new Map();

  public register(hitbox: ISpawnHitbox): void {
    this.entities.set(hitbox.entityId, hitbox);
  }

  public unregister(entityId: string): void {
    this.entities.delete(entityId);
  }

  public raycast(x: number, y: number, currentTimestamp: number): string | null {
    const sorted = Array.from(this.entities.values()).sort((a, b) => {
      if (a.isTarget !== b.isTarget) return a.isTarget ? -1 : 1;
      return b.zIndex - a.zIndex;
    });

    for (const box of sorted) {
      if (currentTimestamp < box.graceBufferUntil) continue;
      const halfW = box.width / 2;
      const halfH = box.height / 2;
      if (x >= box.x - halfW && x <= box.x + halfW && y >= box.y - halfH && y <= box.y + halfH) {
        return box.entityId;
      }
    }
    return null;
  }
}
```

### **`src/minigames/IMinigameDrain.ts`**

```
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

### **`src/modifiers/ModifierHooks.ts`**

```

export type ModifierScope = 'GLOBAL' | 'CULT_SPECIFIC' | 'GOD_SPECIFIC' | 'SCANNER';
|---|---|

export interface IBoonModifier {
  id: string;
  scope: ModifierScope;
  tier: ModifierTier;
  onRoundStart?(context: any): void;
  onTargetExcised?(context: any): void;
  onTimerTick?(deltaMs: number, context: any): void;
}

export interface IHazardModifier {
  id: string;
  scope: ModifierScope;
  tier: ModifierTier;
  drainAmplifier?: number;
  scannerObfuscation?: boolean;
  onIntruderSpawn?(intruder: any): void;
  onMistakeMade?(context: any): void;
}

export interface IShopDraftStub {
  offeredBoons: IBoonModifier[];
  offeredHazards: IHazardModifier[];
  draftHazardSlot(index: number): IHazardModifier;
  draftBoonSlot(index: number): IBoonModifier;
}
```

---

# **3\. OpenMoji Data Pipeline & 9 × 26 × 12 Taxonomy Spec**

## **3.1 Data Loading & Color Filtering Rules**

The pipeline processes the raw `openmoji.json` metadata index, rejects copyrighted/branded entries, includes approved extra groups (`climate-environment`, `gardening`, `healthcare`, `technology`, `ui-element`), and computes perceptual color histograms using CIELAB Delta-E distance against 12 standardized reference palettes.

* Stroke outlines (`#000000` and `#1D1D1B`) must be excluded from fill-color histograms.  
* Retain discrete colors detected in artwork and explicit color words in source annotations/tags. Any entity with multiple color tags also receives `Multi-color` (owner answer O-01).

## **3.2 Taxonomy Interface Definitions**

```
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

Each emoji may have multiple tags in each dimension. The fixed taxonomy remains 9 primary, 26 sub, and 12 color categories; `Recent` is runtime-only.

## **3.3 Dynamic Category Allocation Rules**

* **Recent:** A dynamic runtime set containing any emoji spawned as an active target or cluster member in `currentRound` or `previousRound`. Drops out of the category after 2 consecutive rounds of absence.  
* **Food Category Overrides:** Non-predator animals, `nest with eggs` (`1F95A`), `cactus` (`1F335`), `mushroom` (`1F344`), and `sheaf of rice` (`1F33E`) are mapped into `Food` alongside standard edible items.  
* **Human Undead & Hybrids:** Human-derived mythological entities (zombies `1F9DF`, vampires `1F9DB`, werewolves `1F43A`\+`1F9CD`, mermaids `1F9DC`, centaurs) must be mapped to `Humanity` \-\> `Human`.


## **3.3 Codex-Owned OpenMoji Acquisition, Classification & Validation**

The OpenMoji data pipeline is an implementation task for Codex, not a manual asset-labeling task for the project owner. Codex should automate the process end-to-end wherever the repository environment permits.

### **Automated Acquisition**

* Detect whether the official OpenMoji repository/assets are already present in the project.
* If absent and network access is available, obtain the official OpenMoji release/repository and its matching `openmoji.json` metadata index. Prefer a pinned release or commit so asset paths and metadata remain reproducible.
* Import the required SVG/PNG variants and metadata into the project using a reproducible script. Do not manually copy assets one by one.
* Exclude `extras-openmoji/brand` and copyrighted/trademarked brand entries. Include only approved `extras-openmoji` groups that overlap the mapped categories specified in the Game Design Bible.
* Preserve the upstream license and attribution information in the repository. Include the required OpenMoji attribution and CC BY-SA 4.0 license notice in an appropriate `THIRD_PARTY_NOTICES` or `licenses` file. Do not remove upstream notices.
* If network access is unavailable, do not fabricate assets or metadata. Create the loader/import scripts and report exactly which official archive or files the project owner must supply.

### **Automated Taxonomy Mapping**

* Build a deterministic mapping pipeline from OpenMoji's `group`, `subgroups`, annotation, tags/keywords, and codepoint metadata into the game's exact taxonomy.
* Enforce the taxonomy types and the special allocation rules in Sections 3.2 and 3.3, including Food Category Overrides and Human Undead & Hybrids.
* Treat `Recent` as a runtime-derived category, not a permanent category written into the static source metadata.
* Do not assume OpenMoji's group/subgroup names map one-to-one to the game's primary and subcategories. Use explicit, reviewable mapping tables and rule-based overrides.
* Preserve source metadata (including original group/subgroup) alongside the game-specific classification so classifications can be audited and remapped later.
* Where one emoji plausibly belongs to multiple domains, assign all supported categories from the fixed taxonomy. Use the closest existing category based on source group, subgroup, annotation, and tags when a direct mapping is absent; retain truly unsupported cases in the review report.
* Keep primary, subcategory, and color classifications separate. Use actual artwork colors and explicit color words in metadata; do not infer color from an object's meaning alone.

### **Automated Color Analysis**

* Analyze actual SVG/PNG fill colors and explicit color words in source annotations/tags, not inferred object semantics.
* Exclude the specified black stroke/outline colors (`#000000` and `#1D1D1B`) from fill-color histograms.
* Convert eligible fill pixels/regions into CIELAB and compare them against the 12 standardized reference palettes using Delta-E.
* Any emoji with multiple discrete color tags also receives the `Multi-color` tag, while retaining its discrete tags (owner answer O-01).
* Handle SVG parsing, transparency, gradients, embedded raster content, and unsupported/ambiguous artwork deterministically. Log assets that cannot be analyzed reliably for review.
* Make color extraction reproducible and cache its results so the game does not need to reprocess every SVG at runtime.

### **Generated Data & Review Workflow**

* Generate a checked-in metadata artifact (for example, `src/data/generated/emoji_catalog.json`) containing each eligible emoji's codepoint/hexcode, character, annotation, asset path, source group/subgroup, primary category, subcategory, and one or more color categories.
* Generate a machine-readable review report for missing assets, duplicate IDs, unmapped source groups, ambiguous taxonomy assignments, missing classifications, and failed color analysis.
* Include a summary report with counts by primary category, subcategory, and color category, plus the total eligible/imported/rejected asset counts.
* Add validation tests that fail when a required field is missing, an invalid taxonomy value is emitted, a banned asset is included, or a special mapping rule is violated.
* Make the import/classification process idempotent: rerunning it with the same pinned OpenMoji source and configuration must produce the same catalog and reports.
* Provide a documented command to rerun the pipeline after updating the upstream OpenMoji version.
* Do not silently discard unresolved assets. Preserve them in a review report and clearly distinguish excluded, unsupported, and unclassified entries.

### **Human Approval Boundary**

Codex should complete all deterministic work automatically. The project owner only needs to review the generated exception report and make decisions where the source documents genuinely leave a classification ambiguous. Codex must not invent new categories, change the 9 × 26 × 12 taxonomy, or make undocumented design decisions to force every item into a category.

### **Expected Outputs**

At minimum, the pipeline should produce:

* A reproducible OpenMoji acquisition/import script.
* `openmoji_loader.ts` for loading and normalizing source metadata/assets.
* `emoji_taxonomy.ts` for the exact game taxonomy and mapping rules.
* A generated emoji catalog with resolved asset paths and classification metadata.
* A taxonomy/color exception report and category-count summary.
* Automated tests for filtering, taxonomy overrides, Recent runtime behavior, and color classification.
* A license/attribution notice for the bundled OpenMoji assets.
* Clear setup instructions and a fallback procedure for environments where Codex cannot access the network.


---

# **4\. Core Gameplay Loop, Combat & Scanner Rules**

## **4.1 Combat State Rules**

* **Hearts:** Maximum of 3\.  
* **Active Target Excised:** Yields `+1 Soul` (modified by cult perks/boons) and advances the target queue.  
* **Target Shrink Expiration:** Deals `-1 Heart` of direct damage.  
* **Decoy / Ambient Spirit Click:** Deals `-1 Heart` of direct damage.  
* **Empty Canvas Click (Whiff):** Deals `0 Damage` (safe miss).  
* **0 Hearts Reached:** Halts execution and triggers the current cult's specific Bad End CG sequence.

## **4.2 Scanner Clue System**

The bottom-right scanner displays compact, scannable badge chips for visual parsing under intense round pressure:

* `[MAIN]`: Texting-picker category badge (e.g., `FOOD`, `NATURE`).  
* `[SUB]`: Detailed domain tag (e.g., `Face / Emotion`, `Animal`).  
* `[COLOR]`: Color chips matching detected primary fill buckets.  
* `[TIMER]`: Numerical countdown alongside a shrinking visual ring.

## **4.3 Campaign Cadence & Hazard Draft Curves**

```
Campaign Flow:
Round 1-5: 48s Round Timer | 8.0s Individual Intruder Shrink Timer
Round 6 (Boss): 100s Round Timer | 5.0s Individual Intruder Shrink Timer

Hazard Draft Slot Allocations (Stub Hooks):
- Round 1: 0 Hazards
- Round 2: +1 Hazard Draft (1 total active)
- Round 3: +2 Hazard Drafts (3 total active)
- Round 4: +3 Hazard Drafts (6 total active)
- Round 5: +4 Hazard Drafts (10 total active)
- Round 6 (Boss): 0 Drafts (Shop / Re-buy access only)
```

*After each hazard selection, the draft pool immediately replenishes to permit duplicate picks and stacking multipliers.*

---

# **5\. Cults, Bosses, Final Gauntlet & Azathoth State Specs**

## **5.1 Cult Mechanics**

| Cult | Core Mechanism | Specific Runtime Rules |
| :---- | :---- | :---- |
| **The Lambs of Lilith** | Fecundity | Target duplication. Excision of Copy \#1 immediately creates Copy \#2 at an alternate coordinate with a `0.20s` hitbox grace absorption buffer. |
| **The Concubines of Cthulhu** | Girly-Pop | Target is enclosed in a floating, iridescent bubble (`1FAE7`) requiring an initial pop click before becoming vulnerable to excision. |
| **Theocracy of Technology** | Spot the Difference | Scanner flashes the target emoji for `0.25s`, then alters 1 Sub-Category attribute. Player must identify the mutated anomaly. |
| **The Court of Hastur** | OddOut | A cluster of 5 items appears. Player must find and excise the single item with a divergent Category or Color. |
| **The Brotherhood** | Pinball | Peripheral HUD widget active. Control paddles with `A`/`D` or `Left`/`Right`. Reaching 1,000 points yields `+1 Soul`. |
| **Nyarlethotep Nation** | e👁esp👁 | High-entropy anomaly. Corrupts 1/3 of a Heart per round transition; spawns random category-shifting decoys across the board. |

## **5.2 God Boss Mechanics (Rounds 6\)**

```
Boss Architecture:
Phase 1: Intruders 1 to 10. Boss manifests base hazard mechanic.
Phase 2: Intruders 11+. Boss activates secondary overdrive behavior.
```

* **Dagon:** Phase 1 drains Pinball/HUD scores at `-50/s`. Phase 2 escalates drain to `-100/s` (`2x` baseline for other widgets).  
* **Nyarlathotep:** Phase 1 triggers an automatic full shop reset/rebuy followed by a mandatory 10-hazard draft. Phase 2 continuously randomizes scanner clue text values.

## **5.3 Final Stage: 6-Round Stacked Gauntlet**

* **Timer Structure:** 6 sequential rounds of `100s` duration; `5.0s` shrink timer per intruder.  
* **Stacking Logic:** Cult mechanics stack cumulatively from R1 through R6:  
  * *Round 4 Split-Screen OddOut:* Screen divides into dual viewports. Fecundity clones the decoy cluster across both sides; the OddOut target spawns twice on one side only.  
  * *Round 6 OddOut \+ e👁esp👁:* Combined anomaly. Spawns an OddOut target alongside an Impostor sharing cluster attributes that was not eliminated by the primary scanner clue.  
* **Final 10-Second Boss Overdrive:**  
  * *God-Machine:* Sliding puzzle scrambles screen quadrants. Icons retain clickability with generous edge snap boundaries.  
  * *Hastur:* Scanner HUD short-circuits and shuts down entirely.  
  * *Dagon:* Drain accelerates to `-200/s` (`4x` standard rate).  
  * *Nyarlathotep:* Forces an instant inventory scramble. *Narrative Hook:* Trigger `[TODO — Dialogue to be written later]` on initial substantial emoji count reduction. All scrambled states normalize prior to the Azathoth encounter.

## **5.4 Final Boss: Azathoth**

* **Total Duration:** `180s` \| **Shrink Timer:** `6.0s` per intruder \| All 6 cult mechanics active concurrently.  
* **Phase 1 (`3:00` \- `2:00`):** Rapidly cycles through individual Phase 1 god mechanics. Any cycle into Nyarlathotep forces a full reset, 10-hazard draft, and health restoration.  
* **Phase 2 (`2:00` \- `1:00`):** Cycles through combinations of two concurrent Phase 2 god mechanics.  
* **Phase 3 (`1:00` \- `0:00`):** Executes three concurrent buffed Phase 2 god mechanics. Nyarlathotep may randomly downgrade an active Boon stub or upgrade a Hazard stub.

---

# **6\. Complete OpenMoji-Only Art, Sprite & CG Manifest**

| Asset ID | Visual Context | OpenMoji Composition / Layering | Styling, Shader & Background Directives |
| :---- | :---- | :---- | :---- |
| `SPRITE_CULT_LILITH` | Lilith Cultist Avatar | `1F469` (Woman) \+ `1F407` (Rabbit) \+ `1F33C` (Blossom) | Soft pastel pink rim glow, gentle floating bob animation |
| `SPRITE_CULT_CTHULHU` | Cthulhu Cultist Avatar | `1F9CD` (Person) \+ `1F419` (Octopus) \+ `1F484` (Lipstick) | Deep sea-green tint, tentacle wave transform |
| `SPRITE_CULT_TECH` | Tech Cultist Avatar | `1F9D1-200D-1F4BB` (Technologist) \+ `1F5A5` (Desktop) \+ `1F441` (Eye) | Monochromatic terminal amber, CRT scanline overlay |
| `SPRITE_CULT_HASTUR` | Hastur Cultist Avatar | `1F934` (Prince) \+ `1F451` (Crown) \+ `1F3AD` (Performing Arts) | Saturated cadmium yellow tint, subtle canvas jitter |
| `SPRITE_CULT_BROTHER` | Brotherhood Cultist Avatar | `1F9D1-200D-1F91D` (People Holding Hands) \+ `1F52E` (Crystal Ball) \+ `2696` (Scales) | Muted stone-grey tones, slow pulsing scale transform |
| `SPRITE_CULT_NYARLA` | Nyarlathotep Avatar | `1F978` (Disguised Face) \+ `1F574` (Hovering Suit) \+ `1FA84` (Magic Wand) | Rainbow chromatic aberration, high-frequency glitch flicker |
| `BG_RITUAL_CHAMBER` | Standard Ritual Chamber | `1F54E` (Menorah) \+ `1F6D0` (Place of Worship) \+ `1FAA6` (Tombstone) | Radial gradient: `#18181B` to `#09090B`, dark vignette |
| `BG_TECH_SANCTUM` | Tech Sanctum Backdrop | `1F3ED` (Factory) \+ `1F5A5` (Screen) \+ `1F4E1` (Satellite) | Linear gradient: `#052E16` to `#022C22`, green terminal glow |
| `BOSS_SPRITE_LILITH` | Mother of Abominations | `1F9EC` (DNA) \+ `1F407` (Rabbit) \+ `1F46A` (Family) \+ `1FAC0` (Heart) | Pulsing radial expansion, flesh-toned aura: `#F43F5E` |
| `BOSS_SPRITE_DAGON` | Dagon, Lord of the Deep | `1F41F` (Fish) \+ `1F30A` (Water Wave) \+ `1F991` (Squid) \+ `1F54C` (Mosque Dome) | Submerged aquatic wobble, deep cyan wash: `#0E7490` |
| `BOSS_SPRITE_HASTUR` | The King in Yellow | `1F3AD` (Drama Mask) \+ `1F451` (Crown) \+ `1FA73` (Kite) \+ `2728` (Sparkles) | Floating cloth sinewave animation, radiant yellow: `#EAB308` |
| `BOSS_SPRITE_MACHINE` | The Blind God-Machine | `2699` (Gear) \+ `1F916` (Robot) \+ `1F50B` (Battery) \+ `1F4A5` (Collision) | Rotational interlocking gears, stark white strobe |
| `BOSS_SPRITE_NYARLA` | The Crawling Chaos | `1F441` (Eye) \+ `1F577` (Spider Web) \+ `1F578` (Web) \+ `1F30C` (Milky Way) | Chaotic multidirectional warping, void black: `#000000` |
| `BOSS_SPRITE_AZATH` | Azathoth, Daemon Sultan | `2600` (Sun) \+ `1F300` (Cyclone) \+ `1F3B6` (Notes) \+ `1F573` (Hole) | Continuous 360-degree rotation, inversion filter sweep |
| `PROT_SPRITE_BASE` | Protagonist Neutral | `1F9D1` (Person) \+ `1F50D` (Magnifying Glass) \+ `1F9E4` (Gloves) | Crisp foreground rendering, zero color distortion |
| `PROT_SPRITE_PANIC` | Protagonist Low Sanity | `1F631` (Screaming Face) \+ `1F4A6` (Sweat) \+ `1F50D` (Glass Dropped) | High-speed shake animation, pulsing red rim highlight |
| `CG_BAD_END_LILITH` | Lilith Bad End Scene | `1F476` (Baby) × 8 \+ `1F37C` (Baby Bottle) × 4 \+ `1F338` (Blossom) | Radial cluster flood, claustrophobic pink wash: `#F472B6` |
| `CG_BAD_END_CTHULH` | Cthulhu Bad End Scene | `1F97A` (Pleading Face) \+ `1F9DF` (Zombie) \+ `1F419` (Tentacles) × 6 | Sinking vertical drift, ocean trench navy: `#0F172A` |
| `CG_BAD_END_TECH` | Tech Bad End Scene | `1F920` (Cowboy) \+ `1F4BB` (Laptop) × 4 \+ `26A1` (High Voltage) × 4 | High-density grid matrix, green digital rain backdrop |
| `CG_BAD_END_HASTUR` | Hastur Bad End Scene | `1F985` (Eagle) \+ `1F3AD` (Masks) × 8 \+ `1F9D1-200D-1F3A8` (Artist) | Swirling vortex formation, burning yellow-gold: `#CA8A04` |
| `CG_BAD_END_BROTH` | Brotherhood Bad End | `1F3B3` (Bowling) \+ `26AA` (White Circle) × 6 \+ `1F573` (Hole) × 3 | Pinball gutter collapse animation, dark charcoal backdrop |
| `CG_BAD_END_NYARLA` | Nyarlathotep Bad End | `1F608` (Smiling Horns) \+ `1F938` (Cartwheel) \+ `1F004` (Mahjong) × 8 | Shattered screen layout, discordant primary color flashing |
| `CG_GOOD_END_LILITH` | Lilith Good End Scene | `1F54A` (Dove) \+ `1F33F` (Herb) \+ `1F305` (Sunrise) \+ `1F367` (Shaved Ice) | Wide peaceful spread, warm morning sunrise gradient |
| `CG_GOOD_END_CTHULH` | Cthulhu Good End Scene | `1F3D6` (Beach) \+ `1F980` (Crab) \+ `1F96D` (Mango) \+ `1F388` (Balloon) | Open horizon perspective, bright turquoise waters |
| `CG_GOOD_END_TECH` | Tech Good End Scene | `1F50C` (Electric Plug) \+ `1F4A4` (Sleep) \+ `1F331` (Seedling) | Unplugged wire composition, natural neutral daylight tones |
| `CG_GOOD_END_HASTUR` | Hastur Good End Scene | `1F56F` (Candle) \+ `1F4D6` (Book) \+ `1F5BC` (Framed Picture) | Quiet library composition, warm sepia-amber illumination |
| `CG_GOOD_END_BROTH` | Brotherhood Good End | `1F3AF` (Direct Hit) \+ `1F3C6` (Trophy) \+ `1F389` (Popper) \+ `1FA99` (Coin) | High-score victory collage, sparkling gold particles |
| `CG_GOOD_END_NYARLA` | Nyarlathotep Good End | `1F9E9` (Puzzle Piece) \+ `1F511` (Key) \+ `1F6AA` (Door) \+ `1F30C` (Stars) | Closed dimensional door scene, deep midnight blue calm |
| `CG_TRUE_GOOD_END` | True Good Ending | `1F30D` (Earth) \+ `1F90D` (White Heart) \+ `2728` (Sparkles) \+ `1F54A` (Dove) | Centered orbital composition, pure white radiant backdrop |
| `CG_TRUE_BAD_END` | True Bad Ending | `1F573` (Hole) \+ `2620` (Skull Crossbones) \+ `1F300` (Cyclone) × 4 | Endless spiral descent animation, deep abyss black: `#020617` |
| `UI_SCANNER_CHIP` | Scanner Tag Badge | `1F3F7` (Label) \+ `1F441` (Eye) | Compact rounded capsule, slate border: `#475569` |
| `UI_HEART_FULL` | Active Life Indicator | `2764` (Red Heart) | Pulsing CSS heartbeat animation |
| `UI_HEART_EMPTY` | Lost Life Indicator | `1F5A4` (Black Heart) | Desaturated slate, subtle crack displacement |
| `UI_SOUL_ICON` | Currency / Score Unit | `1F47B` (Ghost) | Spectral cyan glow, vertical drift loop |

---

# **7\. Concrete Next Steps for Implementation**

1. **Scaffold Runtime:** Set up the Vite \+ TypeScript \+ Canvas2D harness.
2. **Acquire OpenMoji:** Codex should obtain a pinned official OpenMoji source/release and matching metadata automatically when network access is available. If it is not available, Codex must provide the exact manual download requirement and continue building the pipeline around the expected source layout.
3. **Implement Pipeline:** Write `src/data/openmoji_loader.ts` and reproducible import scripts to ingest `openmoji.json` and the SVG/PNG assets, apply the exclusion/approved-extras rules, and compute CIELAB Delta-E color classifications.
4. **Establish Taxonomy:** Build `src/data/emoji_taxonomy.ts` and explicit mapping/override tables enforcing the exact 9 × 26 × 12 taxonomy and all special allocation rules. Generate the catalog and exception report; do not silently guess ambiguous classifications.
5. **Validate Data:** Add automated tests and summary reports for asset coverage, taxonomy assignments, color results, exclusions, and unresolved cases. Preserve OpenMoji licensing and attribution.
6. **Implement State Engines:** Build `TimerManager.ts` (with selective intruder freezes), `HitboxManager.ts` (with grace absorption buffers), and `GameStateMachine.ts`.
7. **Mount Visuals:** Plug in `src/assets/EmojiSceneManifest.ts` using the OpenMoji table above to guarantee 100% visual completion.
8. **Hook Modifiers:** Connect campaign draft loops to the typed stub interfaces in `src/modifiers/ModifierHooks.ts`.
