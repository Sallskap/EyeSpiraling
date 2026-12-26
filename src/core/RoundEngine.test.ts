import { describe, expect, it, vi } from 'vitest';
import { GAME_CONFIG, targetExpiryMs, type GameConfig } from '../config/GameConfig';
import type { EmojiEntity } from '../data/emoji_taxonomy';
import { ambientPopulationCap, isChamberEdgeClick, machineLearningClickKind, RoundEngine, scannerClueDisplayDurationMs, unlockSliderHitboxRadius, unlockSliderPositions } from './RoundEngine';
import { GameStateMachine } from './GameStateMachine';
import { BossEngine } from '../mechanics/BossEngine';
import { DraftManager } from '../modifiers/DraftManager';
import { MODIFIER_REGISTRY } from '../modifiers/ModifierCatalog';
import { chainLightningCandidates, chainLightningProfile, volatileSpawnMultiplier, volatileTargetSpawnCount } from '../modifiers/ModifierCatalog';
import type { ISeededRng } from './Rng';
import { SoulWallet } from './SoulWallet';
import type { ModifierLoadoutEntry } from '../modifiers/ModifierRuntime';
import { EventBus } from './EventBus';
import { oddOutCategoryOverlapCount } from '../mechanics/CultMechanics';

const catalog: EmojiEntity[] = Array.from({ length: 20 }, (_, index) => ({
  hexcode: (0x1f600 + index).toString(16).toUpperCase(), character: String.fromCodePoint(0x1f600 + index),
  annotation: `emoji ${index}`, assetPath: `/assets/openmoji/${index}.svg`,
  primaryCategories: ['Humanity'], subCategories: ['Face / Emotion'], colorCategories: ['Yellow'],
  openmojiGroup: 'smileys-emotion', openmojiSubgroup: 'face-smiling', tags: [],
}));
const oddOutCatalog: EmojiEntity[] = Array.from({ length: 28 }, (_, index) => ({
  hexcode: (0x1f600 + index).toString(16).toUpperCase(), character: String.fromCodePoint(0x1f600 + index),
  annotation: `emoji ${index}`, assetPath: `/assets/openmoji/${index}.svg`,
  primaryCategories: [index < 12 || index === 24 || index === 25 ? 'Humanity' : 'Food'], subCategories: [index < 12 || index === 24 || index === 26 ? 'Face / Emotion' : 'Plant'],
  colorCategories: [index < 12 || index === 27 ? 'Yellow' : index === 24 || index === 26 ? 'Green' : 'Blue'],
  openmojiGroup: 'smileys-emotion', openmojiSubgroup: 'face-smiling', tags: [],
}));
const distinctIntruderCatalog: EmojiEntity[] = catalog.map((emoji, index) => ({
  ...emoji,
  primaryCategories: [['Humanity'], ['Nature'], ['Food'], ['Society'], ['Activity']][index % 5] as EmojiEntity['primaryCategories'],
  subCategories: [['Face / Emotion'], ['Animal'], ['Plant'], ['Sea'], ['Vehicle / Transport']][index % 5] as EmojiEntity['subCategories'],
  colorCategories: [['Yellow'], ['Green'], ['Red'], ['Blue'], ['Purple']][index % 5] as EmojiEntity['colorCategories'],
}));

function controlledRng(streams: Readonly<Record<string, readonly number[]>>): ISeededRng {
  const root: ISeededRng = {
    next: () => .99,
    int: minimum => Math.ceil(minimum),
    pick: items => items[0]!,
    shuffle: items => [...items],
    fork: label => {
      const values = streams[label];
      if (!values) return root;
      let index = 0;
      return { next: () => values[index++] ?? .99, int: minimum => Math.ceil(minimum), pick: items => items[0]!, shuffle: items => [...items], fork: () => root };
    },
  };
  return root;
}

function constantRng(value: number): ISeededRng {
  const rng: ISeededRng = {
    next: () => value,
    int: minimum => Math.ceil(minimum),
    pick: items => items[0]!,
    shuffle: items => [...items],
    fork: () => rng,
  };
  return rng;
}

describe('RoundEngine', () => {
  it('spends Vessel Ward only to prevent a fatal loss, then stabilizes and stays spent for the run', () => {
    const ward = MODIFIER_REGISTRY.getBoon('VESSEL_WARD')!;
    const state = { spent: false };
    const endings: string[] = [];
    const engine = new RoundEngine(catalog, 'vessel-ward-fatal-save', { initialHearts: 3, vesselWardState: state, modifiers: [{ modifier: ward }], onEnding: ending => endings.push(ending) });
    engine.startRound(800, 600, 'TECH');
    engine.loseExternalHearts(1);
    expect(engine.snapshot().hearts).toBe(2);
    expect(state.spent).toBe(false);
    engine.loseExternalHearts(1);
    expect(engine.snapshot().hearts).toBe(1);
    expect(state.spent).toBe(false);
    engine.loseExternalHearts(1);
    expect(engine.snapshot().status).toBe('ACTIVE');
    expect(engine.snapshot().hearts).toBe(1);
    expect(state.spent).toBe(true);
    expect(endings).not.toContain('BAD_END');
    engine.loseExternalHearts(1);
    expect(engine.snapshot().hearts).toBe(1);
    engine.tick(1_001);
    engine.loseExternalHearts(1);
    expect(engine.snapshot().status).toBe('BAD_END');
    expect(endings).toContain('BAD_END');
  });

  it('keeps Vessel Ward fatal recovery within the Fragile Vessel heart cap', () => {
    const ward = MODIFIER_REGISTRY.getBoon('VESSEL_WARD')!;
    const fragile = MODIFIER_REGISTRY.getHazard('FRAGILE_VESSEL')!;
    const engine = new RoundEngine(catalog, 'vessel-ward-fragile-cap', { modifiers: [{ modifier: ward }, { modifier: fragile }] });
    engine.startRound(800, 600, 'TECH');
    expect(engine.maximumHearts).toBe(2);
    engine.loseExternalHearts(2);
    expect(engine.snapshot().hearts).toBe(1);
    expect(engine.snapshot().status).toBe('ACTIVE');
  });

  it('runs Faded Crowd and Razor Clue near-expiry hooks on live entities', () => {
    const decoy = MODIFIER_REGISTRY.getBoon('WHISPERING_DECOY')!;
    const reticle = MODIFIER_REGISTRY.getBoon('QUANTUM_RETICLE')!;
    const brisk = MODIFIER_REGISTRY.getHazard('BRISK_DECAY')!;
    const fleeting = MODIFIER_REGISTRY.getHazard('FLEETING_OMEN')!;
    const bus = new EventBus();
    const fired: string[] = [];
    bus.on('SYNERGY_HOOK', event => fired.push(`${event.synergyId}:${event.hook}`));
    const engine = new RoundEngine(catalog, 'synergy-near-expiry-hooks', { eventBus: bus, shrinkDurationMs: 5_000, modifiers: [{ modifier: decoy }, { modifier: reticle }, { modifier: brisk }, { modifier: fleeting }] });
    engine.startRound(800, 600, 'TECH');
    engine.tick(4_100);
    expect(fired).toContain('FADED_CROWD:target-near-expiry');
    expect(fired).toContain('RAZOR_CLUE:target-near-expiry');
    expect(engine.snapshot().target?.opacity).toBeDefined();
  });

  it('applies Ash Veil start blur and Eye Lock clean-clear resonance during play', () => {
    const lineNoise = MODIFIER_REGISTRY.getHazard('LINE_NOISE')!;
    const horizon = MODIFIER_REGISTRY.getHazard('BLIND_HORIZON')!;
    const eye = MODIFIER_REGISTRY.getBoon('UNBLINKING_EYE')!;
    const lens = MODIFIER_REGISTRY.getBoon('MONOCHROME_LENS')!;
    const variants: EmojiEntity[] = [
      { ...catalog[0]!, hexcode: '1F44B', character: '👍' },
      { ...catalog[1]!, hexcode: '1F44B-1F3FD', character: '👍🏽' },
    ];
    const engine = new RoundEngine(variants, 'synergy-ash-eye-lock', { bossPhase: () => 2, isGodMachineBoss: () => true, modifiers: [{ modifier: lineNoise }, { modifier: horizon }, { modifier: eye }, { modifier: lens }] });
    engine.startRound(800, 600, 'TECH');
    expect(engine.snapshot().canvasBlur).toBe(1);
    const beforePenalty = engine.snapshot();
    const lookalike = beforePenalty.ambient.find(item => item.emoji.hexcode !== beforePenalty.target!.emoji.hexcode)!;
    engine.clickAt(lookalike.x, lookalike.y);
    expect(engine.snapshot().targetRemainingMs).toBe(beforePenalty.targetRemainingMs - 45);
    engine.tick(1_001);
    expect(engine.snapshot().canvasBlur).toBeLessThan(1);
  });

  it('emits Sector Beacon pulses and Counter-Pulse target reveal from real target events', () => {
    const test = MODIFIER_REGISTRY.getBoon('TEST')!;
    const quadrant = MODIFIER_REGISTRY.getBoon('QUADRANT_LOCK')!;
    const ring = MODIFIER_REGISTRY.getBoon('EARLY_WARNING_RING')!;
    const grace = MODIFIER_REGISTRY.getBoon('THESPIAN_S_GRACE')!;
    const bus = new EventBus();
    const fired: string[] = [];
    bus.on('SYNERGY_HOOK', event => fired.push(`${event.synergyId}:${event.hook}`));
    const engine = new RoundEngine(catalog, 'synergy-sector-counter-pulse', { eventBus: bus, modifiers: [{ modifier: test }, { modifier: quadrant }, { modifier: ring }, { modifier: grace }] });
    engine.startRound(800, 600, 'TECH');
    engine.tick(16);
    expect(fired).toContain('SECTOR_BEACON:tick');
    for (let count = 0; count < 4; count += 1) {
      const target = engine.snapshot().target!;
      engine.clickAt(target.x, target.y);
      if (count < 3) engine.tick(201);
    }
    expect(fired).toContain('COUNTER_PULSE:target-click');
  });

  it('applies Blind Compass masks to directional target scanners and keeps them through the G-scaled flip window', () => {
    const direction = MODIFIER_REGISTRY.getHazard('DIRECTIONAL_INDICATION')!;
    const blackout = MODIFIER_REGISTRY.getHazard('BLIND_HORIZON')!;
    const engine = new RoundEngine(catalog, 'blind-compass-scanner-mask', { modifiers: [{ modifier: direction, stacks: 2 }, { modifier: blackout }] });
    engine.startRound(800, 600, 'TECH');
    const initial = engine.snapshot();
    expect(initial.activeSynergies.map(item => item.id)).toContain('BLIND_COMPASS');
    expect(initial.target?.side).toBeDefined();
    expect(initial.directionalClueMasked).toBe(true);
    expect(initial.synergyMaskedBadges).toEqual([initial.target?.side === 'LEFT' ? 'MAIN' : 'COLOR']);
    engine.tick(999);
    expect(engine.snapshot().synergyMaskedBadges).toEqual(initial.synergyMaskedBadges);
    expect(engine.snapshot().directionalClueMasked).toBe(false);
    engine.tick(2_001);
    expect(engine.snapshot().synergyMaskedBadges).toEqual([]);
  });

  it('executes active synergy event hooks during real target and copy spawns', () => {
    const mirror = MODIFIER_REGISTRY.getHazard('MIRROR_MIRAGE')!;
    const impasta = MODIFIER_REGISTRY.getHazard('IMPOSTER_IMPASTA')!;
    const bus = new EventBus();
    const seen: { synergyId: string; hook: string; groupStack: number }[] = [];
    bus.on('SYNERGY_HOOK', event => seen.push(event));
    const active = new RoundEngine(catalog, 'synergy-hook-gameplay', { eventBus: bus, modifiers: [{ modifier: mirror }, { modifier: impasta }] });
    active.startRound(800, 600, 'TECH');
    expect(seen).toEqual(expect.arrayContaining([
      expect.objectContaining({ synergyId: 'HALL_OF_MIRRORS', hook: 'mirror-spawn', groupStack: 1 }),
      expect.objectContaining({ synergyId: 'HALL_OF_MIRRORS', hook: 'imposter-spawn', groupStack: 1 }),
    ]));
    seen.splice(0);
    active.tick(16);
    expect(seen).toContainEqual(expect.objectContaining({ synergyId: 'HALL_OF_MIRRORS', hook: 'tick', groupStack: 1 }));

    const inactiveBus = new EventBus();
    const inactive: unknown[] = [];
    inactiveBus.on('SYNERGY_HOOK', event => inactive.push(event));
    const single = new RoundEngine(catalog, 'synergy-hook-inactive', { eventBus: inactiveBus, modifiers: [{ modifier: mirror }] });
    single.startRound(800, 600, 'TECH');
    expect(inactive).toHaveLength(0);
  });
  it('slows Azathoth pattern cadence through the active Flash Crier synergy caller', () => {
    const calibration = MODIFIER_REGISTRY.getBoon('CALIBRATION_FLASH')!;
    const crier = MODIFIER_REGISTRY.getBoon('COURT_CRIER')!;
    const engine = new RoundEngine(catalog, 'flash-crier-cadence-caller', { modifiers: [{ modifier: calibration }, { modifier: crier }] });
    expect(engine.bossPatternCadenceScale()).toBeCloseTo(.9);
    engine.setModifiers([{ modifier: calibration }]);
    expect(engine.bossPatternCadenceScale()).toBe(1);
  });
  it('uses 20×10 Grid Anchor cells in standard, 10×10 cells per Spot the Difference half, and 10×5 per W4Y quadrant', () => {
    const recaptcha = MODIFIER_REGISTRY.getBoon('RECAPTCHA')!;
    const group = MODIFIER_REGISTRY.getBoon('GROUP_MENTALITY')!;
    const verifyGrid = (engine: RoundEngine, cult: 'LILITH' | 'TECH', quadrant = false) => {
      engine.startRound(800, 600, cult);
      const snapshot = engine.snapshot();
      const entities = [...snapshot.targets, ...snapshot.ambient];
      for (const entity of entities) {
        const column = entity.x / 40 - .5;
        const row = entity.y / 60 - .5;
        expect(column).toBeCloseTo(Math.round(column));
        expect(row).toBeCloseTo(Math.round(row));
      }
      if (!quadrant) for (const target of snapshot.targets) {
        expect(Math.max(Math.abs(target.x - snapshot.target!.x) / 40, Math.abs(target.y - snapshot.target!.y) / 60)).toBeLessThanOrEqual(3);
      }
      for (let index = 0; index < entities.length; index += 1) for (const other of entities.slice(index + 1)) {
        expect(Math.hypot(entities[index]!.x - other.x, entities[index]!.y - other.y)).toBeGreaterThanOrEqual((entities[index]!.size + other.size) / 2);
      }
      if (cult === 'TECH') expect(snapshot.ambient.every(entity => entity.x < 400 || entity.x >= 400)).toBe(true);
      if (quadrant) expect(snapshot.targets.map(target => (target.x < 400 ? 0 : 1) + (target.y < 300 ? 0 : 2))).toHaveLength(3);
      return snapshot;
    };
    const standard = new RoundEngine(catalog, 'grid-anchor-20x10', { modifiers: [{ modifier: recaptcha }, { modifier: group }] });
    verifyGrid(standard, 'LILITH');
    const split = new RoundEngine(catalog, 'grid-anchor-std-10x10', { modifiers: [{ modifier: recaptcha }, { modifier: group }] });
    verifyGrid(split, 'TECH');
    const w4y = MODIFIER_REGISTRY.getHazard('W4Y')!;
    const quadrants = new RoundEngine(catalog, 'grid-anchor-w4y-10x5', { modifiers: [{ modifier: recaptcha }, { modifier: group }, { modifier: w4y }] });
    verifyGrid(quadrants, 'LILITH', true);
  });
  it('runs Proliferating Twin rerolls and freezes expiry and round clocks during its grace cushion', () => {
    const time = MODIFIER_REGISTRY.getBoon('TIMECUNDITY')!;
    const wild = MODIFIER_REGISTRY.getHazard('WILD_PROLIFERATION')!;
    const engine = new RoundEngine(catalog, 'proliferating-twin-runtime', { rng: constantRng(0), shrinkDurationMs: 60_000, modifiers: [{ modifier: time }, { modifier: wild }] });
    engine.startRound(800, 600, 'TECH');
    const before = engine.snapshot();
    engine.tick(100);
    expect(engine.snapshot().roundRemainingMs).toBe(before.roundRemainingMs);
    expect(engine.snapshot().targetRemainingMs).toBe(before.targetRemainingMs);
  });
  it('emits shallow membrane reciprocal hooks and strips one overlay on a shallowed clear', () => {
    const soap = MODIFIER_REGISTRY.getBoon('SOAP_NEEDLE')!;
    const membrane = MODIFIER_REGISTRY.getHazard('THICKENED_MEMBRANE')!;
    const shallows = MODIFIER_REGISTRY.getBoon('FROM_THE_SHALLOWS')!;
    const bus = new EventBus();
    const hooks: string[] = [];
    bus.on('SYNERGY_HOOK', event => hooks.push(event.hook));
    const engine = new RoundEngine(catalog, 'shallow-membrane-hooks', { rng: constantRng(0), eventBus: bus, modifiers: [{ modifier: soap }, { modifier: membrane }, { modifier: shallows }] });
    engine.startRound(800, 600, 'CTHULHU');
    expect(engine.snapshot().maximumHearts).toBe(5);
    const nextRound = new RoundEngine(catalog, 'shallow-hearts-reset', { modifiers: [{ modifier: soap }, { modifier: membrane }, { modifier: shallows }] });
    expect(nextRound.snapshot().maximumHearts).toBe(3);
    for (let attempt = 0; attempt < 5 && !hooks.includes('shallow-cleared'); attempt += 1) {
      const target = engine.snapshot().target!;
      if (!target) break;
      engine.clickAt(target.x, target.y);
      engine.tick(1);
    }
    expect(hooks).toContain('bubble-shallowed');
    expect(hooks).toContain('shallow-cleared');
    expect(hooks).toContain('membrane-proc');
  });
  it('channels Bubble Benedict hover from the Benediction-expanded radius', () => {
    const help = MODIFIER_REGISTRY.getBoon('HELPING_BUBBLE')!;
    const benediction = MODIFIER_REGISTRY.getBoon('R_LYEH_BENEDICTION')!;
    const shallows = MODIFIER_REGISTRY.getBoon('FROM_THE_SHALLOWS')!;
    const drift = MODIFIER_REGISTRY.getHazard('BUBBLE_DRIFT')!;
    const bus = new EventBus();
    const hooks: string[] = [];
    bus.on('SYNERGY_HOOK', event => hooks.push(event.hook));
    const engine = new RoundEngine(catalog, 'bubble-benedict-hover-radius', { rng: constantRng(.01), eventBus: bus, modifiers: [{ modifier: help }, { modifier: benediction }, { modifier: shallows }, { modifier: drift }] });
    engine.startRound(800, 600, 'CTHULHU');
    const target = engine.snapshot().target!;
    engine.pointerMove(target.x + target.size / 2 + 45, target.y);
    engine.tick(500);
    expect(engine.snapshot().target?.helpingRing).toBe(true);
    expect(hooks).toContain('visual-motion');
  });
  it('locks and promotes temporary Blights from Fracture Echo target-clear events', () => {
    const halia = MODIFIER_REGISTRY.getHazard('HALIA_S_HAZY_BLIGHTS')!;
    const fool = MODIFIER_REGISTRY.getHazard('FOOL_S_BLIGHT')!;
    const lingering = MODIFIER_REGISTRY.getHazard('LINGERING_CURSE')!;
    const locked = vi.fn();
    const converted = vi.fn();
    const engine = new RoundEngine(catalog, 'fracture-echo-target-clear', { rng: constantRng(0), onTemporaryBlightsLocked: locked, onTemporaryBlightsConverted: converted, modifiers: [{ modifier: halia }, { modifier: fool }, { modifier: lingering }] });
    engine.startRound(800, 600, 'TECH');
    const target = engine.snapshot().target!;
    const internals = engine as unknown as { intrudingTargets: { push: (entity: NonNullable<typeof engine['currentTarget']>) => void }; currentTarget: NonNullable<typeof engine['currentTarget']> | null };
    internals.intrudingTargets.push({ ...internals.currentTarget!, id: 'fracture-echo-survivor' });
    engine.clickAt(target.x, target.y);
    expect(locked).toHaveBeenCalledWith(1);
    expect(converted).toHaveBeenCalledWith(1);
  });
  it('absorbs centered target hits with Shell Lock while allowing off-center hits', () => {
    const bubble = MODIFIER_REGISTRY.getHazard('DOUBLE_BUBBLE')!;
    const membrane = MODIFIER_REGISTRY.getHazard('THICKENED_MEMBRANE')!;
    let rng!: ISeededRng;
    rng = { next: () => 0, int: minimum => Math.ceil(minimum), pick: items => items[0]!, shuffle: items => [...items], fork: () => rng };
    const engine = new RoundEngine(catalog, 'shell-lock-center-band', { rng, modifiers: [{ modifier: bubble }, { modifier: membrane }] });
    engine.startRound(800, 600, 'TECH');
    const target = engine.snapshot().target!;
    engine.clickAt(target.x, target.y);
    expect(engine.snapshot().target?.id).toBe(target.id);
    engine.clickAt(target.x + target.size * .35, target.y);
    expect(engine.snapshot().target?.id).not.toBe(target.id);
  });
  it('converts one ambient per Hair-Trigger wave while retaining its timer', () => {
    const heavy = MODIFIER_REGISTRY.getHazard('HEAVY_HAND')!;
    const agent = MODIFIER_REGISTRY.getHazard('DOUBLE_AGENT')!;
    const bus = new EventBus();
    const hooks: { synergyId: string; hook: string }[] = [];
    bus.on('SYNERGY_HOOK', event => hooks.push(event));
    const engine = new RoundEngine(catalog, 'hair-trigger-live-miss', { eventBus: bus, shrinkDurationMs: 60_000, modifiers: [{ modifier: heavy }, { modifier: agent }] });
    engine.startRound(800, 600, 'TECH');
    expect(engine.snapshot().activeSynergies).toContainEqual(expect.objectContaining({ id: 'HAIR_TRIGGER', groupStack: 1 }));
    expect(engine.snapshot().targetRemainingMs).toBeGreaterThan(0);
    const before = engine.snapshot().ambient.find(entity => entity.role === 'AMBIENT' && !entity.modifierMarker)!;
    engine.clickAt(-100, -100);
    expect(hooks).toContainEqual(expect.objectContaining({ synergyId: 'HAIR_TRIGGER', hook: 'miss' }));
    const converted = engine.snapshot().ambient.filter(entity => entity.modifierMarker === 'DOUBLE_AGENT_TARGET');
    expect(converted).toHaveLength(1);
    expect(converted[0]).toMatchObject({ id: before.id, visualScale: before.visualScale });
    engine.clickAt(-100, -100);
    expect(engine.snapshot().ambient.filter(entity => entity.modifierMarker === 'DOUBLE_AGENT_TARGET')).toHaveLength(1);
  });
  it('caps Fleeting Omen clue visibility using stack plus one without shortening target expiry', () => {
    expect(scannerClueDisplayDurationMs(6_000, 6_000, 1)).toBe(3_000);
    expect(scannerClueDisplayDurationMs(6_000, 6_000, 3)).toBe(1_500);
    expect(scannerClueDisplayDurationMs(6_000, 6_000, 0)).toBe(6_000);
    expect(scannerClueDisplayDurationMs(Number.NaN, Number.NaN, Number.NaN)).toBe(500);
    expect(scannerClueDisplayDurationMs(500, 6_000, 3)).toBe(500);

    const fleeting = MODIFIER_REGISTRY.getHazard('FLEETING_OMEN')!;
    const engine = new RoundEngine(catalog, 'fleeting-is-clue-only', { shrinkDurationMs: 6_000, modifiers: [{ modifier: fleeting, stacks: 1 }] });
    engine.startRound(800, 600, 'LILITH');
    expect(engine.snapshot().targetRemainingMs).toBe(6_000);
    expect(engine.snapshot().scannerVisible).toBe(true);
    engine.tick(3_001);
    expect(engine.snapshot().targetRemainingMs).toBeLessThan(3_000);
    expect(engine.snapshot().scannerVisible).toBe(false);
  });

  it('publishes Line Noise as additive canvas blur and keeps its Blight expiry and round bonuses equal', () => {
    const lineNoise = MODIFIER_REGISTRY.getHazard('LINE_NOISE')!;
    const engine = new RoundEngine(catalog, 'line-noise-canvas-blur', { modifiers: [{ modifier: lineNoise, stacks: 2 }] });
    engine.startRound(800, 600, 'TECH');
    expect(engine.snapshot().canvasBlur).toBeCloseTo(.2);
    expect(engine.snapshot().roundRemainingMs).toBe(engine.snapshot().roundDurationMs);
    const initialRound = engine.snapshot().roundRemainingMs;
    engine.tick(100);
    expect(engine.snapshot().roundRemainingMs).toBe(initialRound - 100);
    engine.setModifiers([]);
    expect(engine.snapshot().canvasBlur).toBe(0);
    expect(engine.snapshot().roundRemainingMs).toBe(initialRound - 100 - 600);
  });

  it('heals up to one Heart per Home Ward stack on separate half-health crossings, up to the per-round trigger cap', () => {
    const events = new EventBus();
    const restored: number[] = [];
    const damageHearts: number[] = [];
    events.on('HEART_RESTORED', event => restored.push(event.remaining));
    events.on('HEART_LOST', event => damageHearts.push(event.remaining));
    const homeWard = MODIFIER_REGISTRY.getBoon('HOME_WARD')!;
    const feveredWhispers = MODIFIER_REGISTRY.getHazard('FEVERED_WHISPERS')!;
    const engine = new RoundEngine(catalog, 'home-ward-per-damage', {
      eventBus: events,
      modifiers: [{ modifier: homeWard, stacks: 3 }, { modifier: feveredWhispers, stacks: 1 }],
    });
    engine.startRound(800, 600, 'HASTUR');
    expect(engine.snapshot().corruption).toBeCloseTo(1 / 3);

    engine.loseExternalHearts(1);
    expect(engine.snapshot().hearts).toBe(2); // exactly half is not below half
    expect(restored).toHaveLength(0);
    engine.loseExternalHearts(1);
    expect(engine.snapshot().hearts).toBe(3); // clamps at maximum; one damage event heals at most two missing Hearts
    expect(restored).toEqual([2, 3]);
    expect(damageHearts.slice(0, 2)).toEqual([2, 1]); // damage is emitted before its same-event Home Ward restores
    expect(engine.snapshot().corruption).toBe(0);

    engine.loseExternalHearts(1);
    expect(engine.snapshot().hearts).toBe(2);
    engine.loseExternalHearts(1);
    expect(engine.snapshot().hearts).toBe(3); // one threshold crossing consumes one trigger and heals up to stack Hearts
    expect(restored).toEqual([2, 3, 2, 3]);
    engine.loseExternalHearts(1);
    expect(engine.snapshot().hearts).toBe(2);
    engine.loseExternalHearts(1);
    expect(engine.snapshot().hearts).toBe(3);
    expect(restored).toEqual([2, 3, 2, 3, 2, 3]);
    engine.loseExternalHearts(1);
    expect(engine.snapshot().hearts).toBe(2);
    engine.loseExternalHearts(1);
    expect(engine.snapshot().hearts).toBe(1); // the round's three qualifying-trigger budget is exhausted
    engine.completeMinigame(0);
    expect(engine.snapshot().souls).toBe(GAME_CONFIG.shop.initialSouls);
  });

  it('keeps Home Ward x20 charges across distinct threshold crossings instead of spending them on one hit', () => {
    const config = { ...GAME_CONFIG, hearts: { max: 40 } } as unknown as GameConfig;
    const events = new EventBus();
    const restored: number[] = [];
    events.on('HEART_RESTORED', event => restored.push(event.remaining));
    const homeWard = MODIFIER_REGISTRY.getBoon('HOME_WARD')!;
    const volatileDeck = MODIFIER_REGISTRY.getHazard('VOLATILE_DECK')!;
    const engine = new RoundEngine(catalog, 'home-ward-high-stack-pacing', {
      config,
      initialHearts: 40,
      eventBus: events,
      modifiers: [{ modifier: homeWard, stacks: 20 }, { modifier: volatileDeck, stacks: 1 }],
    });
    engine.startRound(800, 600, 'LILITH');

    engine.loseExternalHearts(20);
    expect(engine.snapshot().hearts).toBe(20); // half health is not below half
    engine.loseExternalHearts(1);
    expect(engine.snapshot().hearts).toBe(39);
    expect(restored).toHaveLength(20);

    for (let trigger = 1; trigger < 20; trigger += 1) {
      engine.loseExternalHearts(20); // one new down-crossing per batch
      expect(engine.snapshot().hearts).toBe(39);
      expect(restored).toHaveLength((trigger + 1) * 20);
    }

    engine.loseExternalHearts(20);
    expect(engine.snapshot().hearts).toBe(19); // all twenty event uses have now been consumed
    expect(restored).toHaveLength(400);
    engine.loseExternalHearts(1);
    expect(engine.snapshot().hearts).toBe(18); // remaining below half does not re-trigger or consume more uses
    expect(restored).toHaveLength(400);
  });

  it('awards 50 Souls per Home Ward stack when the round never drops below half health', () => {
    const events = new EventBus();
    const awards: { amount: number; awardGroupId?: string }[] = [];
    events.on('SOUL_AWARDED', event => awards.push(event));
    const homeWard = MODIFIER_REGISTRY.getBoon('HOME_WARD')!;
    const engine = new RoundEngine(catalog, 'home-ward-soul-payout', {
      eventBus: events,
      initialSouls: 7,
      modifiers: [{ modifier: homeWard, stacks: 2 }],
    });
    engine.startRound(800, 600, 'LILITH');
    engine.loseExternalHearts(1);
    expect(engine.snapshot().hearts).toBe(2);
    engine.completeMinigame(0);
    expect(engine.snapshot().souls).toBe(107);
    expect(awards).toContainEqual({ amount: 100, awardGroupId: 'HOME_WARD' });
  });

  it('requires Please Hold time on the final layer and retains progress after leaving', () => {
    const pleaseHold = MODIFIER_REGISTRY.getHazard('PLEASE_HOLD')!;
    const engine = new RoundEngine(catalog, 'please-hold-interaction', { modifiers: [{ modifier: pleaseHold, stacks: 1 }] });
    engine.startRound(800, 600, 'LILITH');
    const target = engine.snapshot().target!;
    engine.pointerDown(target.x, target.y);
    engine.tick(250);
    engine.pointerLeave();
    expect(engine.getHoldProgress(target.id).elapsedMs).toBe(250);
    expect(engine.snapshot().target?.holdProgress).toMatchObject({ elapsedMs: 250, requiredMs: 500, active: false });
    engine.clickAt(target.x, target.y);
    expect(engine.snapshot().target?.id).toBe(target.id);
    engine.pointerDown(target.x, target.y);
    engine.tick(250);
    expect(engine.snapshot().target?.id).not.toBe(target.id);
  });

  it('refills Please Hold for each bubble layer and clears on one continuous press', () => {
    const pleaseHold = MODIFIER_REGISTRY.getHazard('PLEASE_HOLD')!;
    const doubleBubble = MODIFIER_REGISTRY.getHazard('DOUBLE_BUBBLE')!;
    const engine = new RoundEngine(catalog, 'please-hold-bubble-layers', { modifiers: [{ modifier: pleaseHold }, { modifier: doubleBubble }] });
    engine.startRound(800, 600, 'CTHULHU');
    const target = engine.snapshot().target!;
    engine.pointerDown(target.x, target.y);
    engine.tick(500);
    expect(engine.snapshot().target).toMatchObject({ id: target.id, bubble: true, holdProgress: { elapsedMs: 0, requiredMs: 500, active: true } });
    engine.tick(500);
    expect(engine.snapshot().target).toMatchObject({ id: target.id, bubble: true, holdProgress: { elapsedMs: 0, requiredMs: 500, active: true } });
    engine.tick(500);
    expect(engine.snapshot().target?.id).not.toBe(target.id);
    expect(engine.snapshot().hearts).toBe(GAME_CONFIG.hearts.max);
  });

  it('pauses only the ritual chamber clock and routes mini-game rewards and Heart loss through round effects', () => {
    const pact = MODIFIER_REGISTRY.getBoon('TRANSFUSION_PACT')!;
    const ward = MODIFIER_REGISTRY.getBoon('VESSEL_WARD')!;
    const engine = new RoundEngine(catalog, 'chess-clock-and-heart-effects', { modifiers: [{ modifier: ward }] });
    engine.startRound(800, 600, 'LILITH');
    const beforeRound = engine.snapshot().roundRemainingMs;
    const beforeTarget = engine.snapshot().targetRemainingMs;
    engine.setChamberClockPaused(true);
    engine.tick(500);
    expect(engine.snapshot().roundRemainingMs).toBe(beforeRound);
    expect(engine.snapshot().targetRemainingMs).toBeLessThan(beforeTarget);
    engine.loseExternalHearts(1);
    expect(engine.snapshot().hearts).toBe(2);
    engine.completeMinigame(80);
    expect(engine.snapshot().status).toBe('COMPLETE');
    expect(engine.snapshot().souls).toBeGreaterThanOrEqual(GAME_CONFIG.shop.initialSouls + 80);
    const pactEngine = new RoundEngine(catalog, 'chess-transfusion', { modifiers: [{ modifier: pact }] });
    pactEngine.startRound(800, 600, 'LILITH'); pactEngine.loseExternalHearts(1);
    expect(pactEngine.snapshot().hearts).toBe(2);
    expect(pactEngine.snapshot().souls).toBe(GAME_CONFIG.shop.initialSouls + 2);
  });

  it('advances a boss instant-clear to its next phase, then clears normally on the final phase', () => {
    const boss = new BossEngine('minigame-phase-clear');
    boss.start('LILITH');
    const engine = new RoundEngine(catalog, 'boss-minigame-phase-clear', {
      roundDurationMs: GAME_CONFIG.bossRound.durationMs,
      bossPhase: () => boss.snapshot().phase,
      advanceBossPhase: () => boss.advancePhaseForInstantClear(),
    });
    engine.startRound(800, 600, 'LILITH');
    engine.completeMinigame(40);
    expect(boss.snapshot().phase).toBe(2);
    expect(engine.snapshot().status).toBe('ACTIVE');
    expect(engine.snapshot().roundRemainingMs).toBe(GAME_CONFIG.bossRound.phase2RemainingMs);
    expect(engine.snapshot().souls).toBe(GAME_CONFIG.shop.initialSouls + 40);
    engine.completeMinigame(0);
    expect(engine.snapshot().status).toBe('COMPLETE');
  });

  it('initializes a deferred TEST ritual with round, Hearts and Souls but no target until Start Ritual', () => {
    const phase = new GameStateMachine('CULT_SELECT');
    const engine = new RoundEngine(catalog, 'test-ritual-shop-first', { cultStack: [], deferInitialSpawns: true, initialSouls: 17 });
    engine.startRound(800, 600, 'TEST');
    phase.transition('SHOP');
    expect(phase.state).toBe('SHOP');
    const setup = engine.snapshot();
    expect(setup.status).toBe('ACTIVE');
    expect(setup.cult).toBe('TEST');
    expect(setup.roundNumber).toBe(1);
    expect(setup.hearts).toBe(GAME_CONFIG.hearts.max);
    expect(setup.souls).toBe(17);
    expect(setup.roundRemainingMs).toBeGreaterThan(0);
    expect(setup.target).toBeNull();
    expect(engine.activeCultStack).toEqual([]);
    engine.tick(5_000);
    expect(engine.snapshot().roundRemainingMs).toBe(setup.roundRemainingMs);
    expect(engine.beginDeferredRound()).toBe(true);
    phase.transition('ROUND_ACTIVE');
    expect(phase.state).toBe('ROUND_ACTIVE');
    expect(engine.snapshot().target).not.toBeNull();
    expect(engine.activeCultStack).toEqual([]);
    engine.setActiveCultStack(['LILITH', 'TECH']);
    expect(engine.activeCultStack).toEqual(['LILITH', 'TECH']);
  });

  it('counts learning clicks only on targets, ambient emojis, or chamber edges', () => {
    expect(machineLearningClickKind('TARGET', false)).toBe('CLICK');
    expect(machineLearningClickKind('AMBIENT', false)).toBe('MISS');
    expect(machineLearningClickKind('MISS', true)).toBe('MISS');
    expect(machineLearningClickKind('MISS', false)).toBeNull();
    expect(machineLearningClickKind('ABSORBED', true)).toBeNull();
    expect(isChamberEdgeClick(0, 300, 800, 600)).toBe(true);
    expect(isChamberEdgeClick(-100, -100, 800, 600)).toBe(false);
    expect(isChamberEdgeClick(Number.NaN, 0, 800, 600)).toBe(false);
  });
  it('rerolls Chain Lightning continuation chance for every connection', () => {
    const rolls = [0.1, 0.9, 0.1];
    let attempts = 0;
    const profile = chainLightningProfile(2);
    const chain = chainLightningCandidates(['a', 'b', 'c', 'd'], profile, () => rolls[attempts++]!);
    expect(chain).toEqual(['a', 'b']);
    expect(attempts).toBe(2);
  });
  it('scales Volatile Deck target counts additively and ambient counts multiplicatively with safe bounds', () => {
    expect([0, 1, 2, 3].map(stacks => volatileTargetSpawnCount(1, stacks))).toEqual([1, 2, 3, 4]);
    expect(volatileTargetSpawnCount(2, 2)).toBe(4);
    expect([0, 1, 2, 3].map(volatileSpawnMultiplier)).toEqual([1, 1, 2, 3]);
    expect(volatileTargetSpawnCount(1, Number.NaN)).toBe(1);
    expect(volatileSpawnMultiplier(-4)).toBe(1);
  });
  it('gives Volatile Deck target emojis independent expiry and replacement timers', () => {
    const volatile = MODIFIER_REGISTRY.getHazard('VOLATILE_DECK')!;
    const engine = new RoundEngine(catalog, 'volatile-target-independent-timers', { shrinkDurationMs: 1_000, modifiers: [{ modifier: volatile }] });
    engine.startRound(800, 600, 'TECH');
    const initial = engine.snapshot().targets;
    expect(initial).toHaveLength(2);
    engine.tick(300);
    engine.clickAt(initial[0]!.x, initial[0]!.y);
    const afterClick = engine.snapshot().targets;
    expect(afterClick).toHaveLength(2);
    expect(afterClick.some(target => target.id === initial[1]!.id)).toBe(true);
    engine.tick(701);
    const afterIndependentExpiry = engine.snapshot().targets;
    expect(afterIndependentExpiry).toHaveLength(2);
    expect(afterIndependentExpiry.some(target => target.id === initial[1]!.id)).toBe(false);
    expect(engine.snapshot().hearts).toBe(GAME_CONFIG.hearts.max - 1);
  });
  it('multiplies ambient and decoy spawns by Volatile Deck stacks within the chamber cap', () => {
    const config = { ...GAME_CONFIG, spawn: { ...GAME_CONFIG.spawn, initialAmbientCount: 4, ambientCount: 50, untiedAmbientPerTargetChance: 0, ambientSpawnMinMs: 100_000, ambientSpawnMaxMs: 100_000 } } as unknown as GameConfig;
    const volatile = MODIFIER_REGISTRY.getHazard('VOLATILE_DECK')!;
    const mirage = MODIFIER_REGISTRY.getHazard('MIRROR_MIRAGE')!;
    const ambientOnly = new RoundEngine(catalog, 'volatile-ambient-count', { config, modifiers: [{ modifier: volatile, stacks: 2 }] });
    ambientOnly.startRound(800, 600, 'TECH');
    expect(ambientOnly.snapshot().ambient).toHaveLength(16);
    expect(ambientOnly.snapshot().targets).toHaveLength(3);
    expect(ambientOnly.snapshot().targets.every(target => target.x >= 0 && target.x <= 800 && target.y >= 0 && target.y <= 600)).toBe(true);
    const withDecoys = new RoundEngine(catalog, 'volatile-decoy-count', { config, modifiers: [{ modifier: volatile, stacks: 2 }, { modifier: mirage }] });
    withDecoys.startRound(800, 600, 'TECH');
    expect(withDecoys.snapshot().ambient.filter(entity => entity.role === 'DECOY')).toHaveLength(2);
    const cappedConfig = { ...config, spawn: { ...config.spawn, ambientCount: 5 } } as unknown as GameConfig;
    const capped = new RoundEngine(catalog, 'volatile-chamber-cap', { config: cappedConfig, modifiers: [{ modifier: volatile, stacks: 2 }] });
    capped.startRound(800, 600, 'TECH');
    expect(capped.snapshot().ambient.length).toBeLessThanOrEqual(5);
  });
  it('replaces Mirror Mirage instances during an active expiry cycle', () => {
    const mirage = MODIFIER_REGISTRY.getHazard('MIRROR_MIRAGE')!;
    const engine = new RoundEngine(catalog, 'mirror-expiry-replacement', { shrinkDurationMs: 10_000, modifiers: [{ modifier: mirage }] });
    engine.startRound(800, 600, 'LILITH');
    const first = engine.snapshot().ambient.find(entity => entity.modifierMarker === 'MIRROR_MIRAGE');
    expect(first).toBeDefined();
    engine.tick(1_501);
    const replacement = engine.snapshot().ambient.find(entity => entity.modifierMarker === 'MIRROR_MIRAGE');
    expect(replacement).toBeDefined();
    expect(replacement?.id).not.toBe(first?.id);
  });
  it('applies the Mirror Mirage transform roll to expiry replacements and anchors transforms on-screen', () => {
    const mirage = MODIFIER_REGISTRY.getHazard('MIRROR_MIRAGE')!;
    const engine = new RoundEngine(catalog, 'mirror-replacement-transform', {
      shrinkDurationMs: 10_000,
      modifiers: [{ modifier: mirage }],
      rng: controlledRng({ 'mirror-mirage-copy-emoji': [.5, .49] }),
    });
    engine.startRound(800, 600, 'LILITH');
    const initial = engine.snapshot();
    const first = initial.ambient.find(entity => entity.modifierMarker === 'MIRROR_MIRAGE')!;
    expect(first.emoji.hexcode).toBe(initial.target!.emoji.hexcode);
    engine.tick(1_501);
    const next = engine.snapshot();
    const replacement = next.ambient.find(entity => entity.modifierMarker === 'MIRROR_MIRAGE')!;
    expect(replacement.id).not.toBe(first.id);
    expect(replacement.emoji.hexcode).not.toBe(next.target!.emoji.hexcode);
    const anchor = [...next.targets, ...next.ambient.filter(entity => entity.id !== replacement.id)]
      .find(entity => entity.emoji.hexcode === replacement.emoji.hexcode);
    expect(anchor).toBeDefined();
    expect(Math.hypot(replacement.x - anchor!.x, replacement.y - anchor!.y))
      .toBeLessThanOrEqual((replacement.size + anchor!.size) / 2 + 9);
  });
  it('keeps the ambient base population replenished after expiry', () => {
    const config = { ...GAME_CONFIG, spawn: { ...GAME_CONFIG.spawn, initialAmbientCount: 4, ambientCount: 20, untiedAmbientPerTargetChance: 0, ambientLifetimeMinMs: 500, ambientLifetimeMaxMs: 500, ambientSpawnMinMs: 100_000, ambientSpawnMaxMs: 100_000 } } as unknown as GameConfig;
    const added = MODIFIER_REGISTRY.getHazard('ADDED_AMBIENCE')!;
    const reticle = MODIFIER_REGISTRY.getBoon('QUANTUM_RETICLE')!;
    const engine = new RoundEngine(catalog, 'ambient-expiry-replacement', { config, shrinkDurationMs: 10_000, modifiers: [{ modifier: added }, { modifier: reticle }] });
    engine.startRound(800, 600, 'HASTUR');
    expect(engine.snapshot().ambient.filter(entity => entity.role === 'AMBIENT' && !entity.modifierMarker)).toHaveLength(6);
    engine.tick(501);
    expect(engine.snapshot().ambient.filter(entity => entity.role === 'AMBIENT' && !entity.modifierMarker)).toHaveLength(6);
  });
  it('keeps Volatile Deck timers safe for invalid ticks and clears them at round end', () => {
    const volatile = MODIFIER_REGISTRY.getHazard('VOLATILE_DECK')!;
    const engine = new RoundEngine(catalog, 'volatile-timer-guards', { roundDurationMs: 500, shrinkDurationMs: 1_000, modifiers: [{ modifier: volatile }] });
    engine.startRound(800, 600, 'TECH');
    const before = engine.snapshot().targets.map(target => target.id);
    engine.tick(Number.NaN);
    engine.tick(-1);
    expect(engine.snapshot().targets.map(target => target.id)).toEqual(before);
    engine.tick(500);
    expect(engine.snapshot().status).toBe('COMPLETE');
    expect(engine.snapshot().targets).toHaveLength(0);
    engine.tick(2_000);
    expect(engine.snapshot().targets).toHaveLength(0);
  });
  it('uses 10-second normal, 7-second boss, and 8-second Azathoth base expiry before modifier effects', () => {
    const ordinary = new RoundEngine(catalog, 'normal-target-window');
    ordinary.startRound(800, 600, 'LILITH');
    expect(ordinary.snapshot().targetRemainingMs).toBe(10_000);

    const boss = new RoundEngine(catalog, 'boss-target-window', { shrinkDurationMs: targetExpiryMs('BOSS') });
    boss.startRound(800, 600, 'LILITH');
    expect(boss.snapshot().targetRemainingMs).toBe(7_000);

    const grace = MODIFIER_REGISTRY.getBoon('THESPIAN_S_GRACE')!;
    const azathoth = new RoundEngine(catalog, 'azathoth-target-window', {
      shrinkDurationMs: targetExpiryMs('AZATHOTH'), modifiers: [{ modifier: grace }],
    });
    azathoth.startRound(800, 600, 'LILITH');
    expect(azathoth.snapshot().targetRemainingMs).toBe(8_500);
  });
  it.each([1, 2, 3])('links and excises the active target chain at x%d', (stacks) => {
    const chainLightning = MODIFIER_REGISTRY.getBoon('CHAIN_LIGHTNING')!;
    const intruders = MODIFIER_REGISTRY.getHazard('INTRUDING_INTRUDERS')!;
    const loki = MODIFIER_REGISTRY.getHazard('LOKI_S_2_CENTS')!;
    const deterministicRng: ISeededRng = {
      next: () => 0, int: minimum => Math.ceil(minimum), pick: items => items[0]!, shuffle: items => [...items],
      fork: () => deterministicRng,
    };
    const modifiers = [
      { modifier: chainLightning, stacks },
      ...(stacks >= 2 ? [{ modifier: intruders, stacks: 3 }] : []),
      ...(stacks >= 3 ? [{ modifier: loki, stacks: 1 }] : []),
    ];
    const excised: string[] = [];
    const engine = new RoundEngine(catalog, `chain-lightning-x${stacks}`, { modifiers, rng: deterministicRng, onTargetExcised: id => excised.push(id) });
    engine.startRound(800, 600, 'LILITH');
    const profile = chainLightningProfile(stacks);
    const linked = engine.snapshot().targets.filter(target => !!target.chainLightningGroup);
    const expectedCount = Math.min(profile.maximumTargets, engine.snapshot().targets.length);
    expect(linked).toHaveLength(expectedCount);
    expect(linked.length).toBeGreaterThanOrEqual(profile.minimumTargets);
    engine.clickAt(linked[0]!.x, linked[0]!.y);
    expect(new Set(excised)).toEqual(new Set(linked.map(target => target.id)));
  });
  it('restores one Heart, clears corruption, and respects Fragile Vessel maximum Hearts', () => {
    const vessel = MODIFIER_REGISTRY.getHazard('FRAGILE_VESSEL')!;
    const hateSpeech = MODIFIER_REGISTRY.getHazard('HATE_SPEECH')!;
    const engine = new RoundEngine(catalog, 'heart-recovery-fragile-vessel', { modifiers: [{ modifier: vessel }, { modifier: hateSpeech }] });
    engine.startRound(800, 600, 'LILITH');
    expect(engine.maximumHearts).toBe(2);
    engine.clickAt(-100, -100);
    expect(engine.snapshot().corruption).toBeCloseTo(1 / 3);
    engine.loseExternalHearts(1);
    expect(engine.snapshot().hearts).toBe(1);
    expect(engine.restoreHeart()).toBe(true);
    expect(engine.snapshot()).toMatchObject({ hearts: 2, corruption: 0 });
    expect(engine.restoreHeart()).toBe(false);
    expect(engine.snapshot().hearts).toBe(2);
  });
  it('awards Transfusion Pact Souls on Heart loss and settles round end Boon payouts', () => {
    const transfusion = MODIFIER_REGISTRY.getBoon('TRANSFUSION_PACT')!;
    const blackPharaoh = MODIFIER_REGISTRY.getBoon('BLACK_PHARAOH_FAVOR')!;
    const dividend = MODIFIER_REGISTRY.getBoon('COSMIC_DIVIDEND')!;
    const engine = new RoundEngine(catalog, 'round-end-payouts', {
      initialSouls: 100,
      modifiers: [{ modifier: transfusion }, { modifier: blackPharaoh }, { modifier: dividend }],
    });
    engine.startRound(800, 600, 'LILITH');
    engine.loseExternalHearts(1);
    expect(engine.snapshot().souls).toBe(102);
    engine.tick(GAME_CONFIG.standardRound.durationMs);
    expect(engine.snapshot().status).toBe('COMPLETE');
    // Black Pharaoh pays 10; the dividend is 10% of the 102 Souls held at settlement.
    expect(engine.snapshot().souls).toBe(122);
  });
  it('pulses every field emoji at round start and then limits warning pulses by stack', () => {
    const ring = MODIFIER_REGISTRY.getBoon('EARLY_WARNING_RING')!;
    const engine = new RoundEngine(catalog, 'early-warning-ring', { modifiers: [{ modifier: ring, stacks: 2 }] });
    engine.startRound(800, 600, 'LILITH');
    const initial = engine.snapshot();
    expect(initial.targets.every(target => target.warningPulse === 'yellow')).toBe(true);
    expect(initial.ambient.every(entity => entity.warningPulse === 'blue')).toBe(true);
    engine.tick(1_100);
    expect(engine.snapshot().targets.filter(target => target.warningPulse).length).toBeLessThanOrEqual(2);
  });
  it('shallows a Girly-Pop target to one hit remaining and pays the full bubble Soul value', () => {
    const shallows = MODIFIER_REGISTRY.getBoon('FROM_THE_SHALLOWS')!;
    const deterministicRng: ISeededRng = { next: () => 0, int: minimum => Math.ceil(minimum), pick: items => items[0]!, shuffle: items => [...items], fork: () => deterministicRng };
    const engine = new RoundEngine(catalog, 'from-the-shallows', { rng: deterministicRng, modifiers: [{ modifier: shallows }] });
    engine.startRound(800, 600, 'CTHULHU');
    const before = engine.snapshot();
    expect(before.target?.bubble).toBe(true);
    engine.clickAt(before.target!.x, before.target!.y);
    expect(engine.snapshot().souls).toBe(13);
  });
  it('places W4Y targets in three distinct quadrants', () => {
    const fourWay = MODIFIER_REGISTRY.getHazard('W4Y')!;
    const engine = new RoundEngine(catalog, 'w4y-quadrants', { modifiers: [{ modifier: fourWay }] });
    engine.startRound(800, 800, 'TECH');
    const quadrants = engine.snapshot().targets.map(target => `${target.x < 400 ? 'L' : 'R'}${target.y < 400 ? 'T' : 'B'}`);
    expect(engine.snapshot().targets).toHaveLength(3);
    expect(new Set(quadrants).size).toBe(3);
    expect(engine.snapshot().quadrantSplit).toBe(true);
    const targets = engine.snapshot().targets;
    const source = targets[0]!;
    for (const mirror of targets.slice(1)) {
      const flipX = (mirror.x >= 400) !== (source.x >= 400);
      const flipY = (mirror.y >= 400) !== (source.y >= 400);
      expect(mirror.x).toBeCloseTo(flipX ? 800 - source.x : source.x);
      expect(mirror.y).toBeCloseTo(flipY ? 800 - source.y : source.y);
    }
  });
  it('switches TEST spawn regions without moving entities already on the field', () => {
    const testBoon = MODIFIER_REGISTRY.getBoon('TEST')!;
    const deterministicRng: ISeededRng = { next: () => .75, int: minimum => Math.ceil(minimum), pick: items => items[0]!, shuffle: items => [...items], fork: () => deterministicRng };
    const engine = new RoundEngine(catalog, 'test-region-switch', { rng: deterministicRng, modifiers: [{ modifier: testBoon }] });
    engine.startRound(800, 600, 'LILITH');
    const before = engine.snapshot();
    expect(before.testActiveRegion).toEqual({ axis: 'vertical', index: 0 });
    expect(before.targets.every(target => target.x < 400)).toBe(true);
    engine.tick(1_000);
    expect(engine.snapshot().testActiveRegion).toEqual({ axis: 'vertical', index: 1 });
    expect(engine.snapshot().ambient.filter(entity => before.ambient.some(old => old.id === entity.id)).map(entity => [entity.x, entity.y]))
      .toEqual(before.ambient.map(entity => [entity.x, entity.y]));
    const newAmbient = engine.snapshot().ambient.filter(entity => !before.ambient.some(old => old.id === entity.id));
    expect(newAmbient.length).toBeGreaterThan(0);
    expect(newAmbient.every(entity => entity.x >= 400)).toBe(true);
  });
  it('uses a top/bottom TEST split with W4Y and selects one quadrant at three stacks', () => {
    const testBoon = MODIFIER_REGISTRY.getBoon('TEST')!;
    const fourWay = MODIFIER_REGISTRY.getHazard('W4Y')!;
    const deterministicRng: ISeededRng = { next: () => 0, int: minimum => Math.ceil(minimum), pick: items => items[0]!, shuffle: items => [...items], fork: () => deterministicRng };
    const halves = new RoundEngine(catalog, 'test-top-bottom', { rng: deterministicRng, modifiers: [{ modifier: testBoon }, { modifier: fourWay }] });
    halves.startRound(800, 800, 'TECH');
    expect(halves.snapshot().testActiveRegion).toEqual({ axis: 'horizontal', index: 0 });
    const quadrants = new RoundEngine(catalog, 'test-quadrant', { rng: deterministicRng, modifiers: [{ modifier: testBoon, stacks: 3 }, { modifier: fourWay }] });
    quadrants.startRound(800, 800, 'TECH');
    expect(quadrants.snapshot().testActiveRegion).toEqual({ axis: 'quadrant', index: 0 });
  });
  it('mirrors W4Y ambient emojis into all four quadrants', () => {
    const fourWay = MODIFIER_REGISTRY.getHazard('W4Y')!;
    const deterministicRng: ISeededRng = { next: () => 0, int: minimum => Math.ceil(minimum), pick: items => items[0]!, shuffle: items => [...items], fork: () => deterministicRng };
    const engine = new RoundEngine(catalog, 'w4y-mirror-ambient', { rng: deterministicRng, modifiers: [{ modifier: fourWay }] });
    engine.startRound(800, 800, 'TECH');
    const quadrants = new Set(engine.snapshot().ambient.filter(entity => entity.role === 'AMBIENT').map(entity => `${entity.x >= 400 ? 1 : 0}:${entity.y >= 400 ? 1 : 0}`));
    expect(quadrants).toEqual(new Set(['0:0', '1:0', '0:1', '1:1']));
    const ambient = engine.snapshot().ambient.filter(entity => entity.role === 'AMBIENT');
    for (const entity of ambient) {
      for (const [x, y] of [[entity.x, entity.y], [800 - entity.x, entity.y], [entity.x, 800 - entity.y], [800 - entity.x, 800 - entity.y]]) {
        expect(ambient.some(copy => copy.emoji.hexcode === entity.emoji.hexcode && copy.size === entity.size
          && Math.abs(copy.x - x) < 1 && Math.abs(copy.y - y) < 1)).toBe(true);
      }
    }
  });
  it('Vault Lock pays its first stack at round settlement and Leaking Life can resolve its marked Heart', () => {
    const vault = MODIFIER_REGISTRY.getBoon('VAULT_LOCK')!;
    const leaking = MODIFIER_REGISTRY.getHazard('LEAKING_LIFE')!;
    const engine = new RoundEngine(catalog, 'vault-and-leaking-life', { initialSouls: 10, modifiers: [{ modifier: vault }, { modifier: leaking, stacks: 3 }] });
    engine.startRound(800, 600, 'LILITH');
    expect(engine.snapshot().leakingLife?.maximum).toBe(5);
    const markedHeart = engine.snapshot().leakingLife!.heartIndex;
    engine.clickHeart(markedHeart);
    expect(engine.snapshot().hearts).toBe(GAME_CONFIG.hearts.max - 1);
    expect(engine.snapshot().leakingLife?.count).toBe(0);
    engine.tick(GAME_CONFIG.standardRound.durationMs);
    expect(engine.snapshot().souls).toBeGreaterThanOrEqual(35);
  });
  it('keeps the three cult composition layers and converts click Heart damage into corruption', () => {
    const leaking = MODIFIER_REGISTRY.getHazard('LEAKING_LIFE')!;
    const engine = new RoundEngine(oddOutCatalog, 'composed-cult-click-corruption', {
      cultStack: ['TECH', 'HASTUR', 'NYARLATHOTEP'], modifiers: [{ modifier: leaking, stacks: 3 }],
    });
    engine.startRound(800, 600, 'TECH');
    const before = engine.snapshot();
    expect(before.modeComposition).toMatchObject({ composed: true, spatialLayer: 'StD', targetLayer: 'OddOut', scannerLayer: 'EyeSpy', clickDamageToCorruption: true });
    expect(before.splitField).toBe(true);
    expect(before.scannerUsesTaxonomy).toBe(true);
    expect(before.scannerOddOutClues).not.toBeNull();
    engine.clickHeart((before.leakingLife!.heartIndex + 1) % before.hearts);
    expect(engine.snapshot().hearts).toBe(before.hearts);
    expect(engine.snapshot().corruption).toBeCloseTo(1 / 3);
  });
  it('spawns Leaking Life apparitions at the stack-scaled cadence', () => {
    const leaking = MODIFIER_REGISTRY.getHazard('LEAKING_LIFE')!;
    const engine = new RoundEngine(catalog, 'leaking-life-cadence', { modifiers: [{ modifier: leaking, stacks: 2 }] });
    engine.startRound(800, 600, 'LILITH');
    expect(engine.snapshot().leakingLife).toMatchObject({ cadenceMs: 3_000, count: 0 });
    engine.tick(2_999);
    expect(engine.snapshot().leakingLife?.count).toBe(0);
    engine.tick(1);
    expect(engine.snapshot().leakingLife?.count).toBe(1);
  });
  it('ignores non-positive and non-finite frame deltas without poisoning timers', () => {
    const engine = new RoundEngine(catalog, 'invalid-frame-delta');
    engine.startRound(800, 600, 'LILITH');
    const before = engine.snapshot();
    engine.tick(0);
    engine.tick(-1);
    engine.tick(Number.NaN);
    engine.tick(Number.POSITIVE_INFINITY);
    expect(engine.snapshot().roundRemainingMs).toBe(before.roundRemainingMs);
    expect(engine.snapshot().targetRemainingMs).toBe(before.targetRemainingMs);
  });
  it('normalizes tiny and fractional viewport bounds before random field placement', () => {
    const engine = new RoundEngine(catalog, 'fractional-tiny-viewport');
    expect(() => engine.startRound(0.5, 0.5, 'HASTUR')).not.toThrow();
    expect(() => engine.resizeField(0.25, 0.75)).not.toThrow();
    expect(() => engine.tick(16)).not.toThrow();
    expect(engine.snapshot().target).toMatchObject({ x: expect.any(Number), y: expect.any(Number) });
  });
  it('adds Blight expiry duration equally to target and round timers and removes only the added delta', () => {
    const mirror = MODIFIER_REGISTRY.getHazard('MIRROR_MIRAGE')!;
    const engine = new RoundEngine(catalog, 'modifier-timer-delta', { modifiers: [{ modifier: mirror, stacks: 2 }] });
    engine.startRound(800, 600, 'LILITH');
    expect(engine.snapshot().roundRemainingMs).toBe(GAME_CONFIG.standardRound.durationMs + 800);
    expect(engine.snapshot().targetRemainingMs).toBe(GAME_CONFIG.standardRound.intruderShrinkMs + 800);
    engine.tick(100);
    engine.setModifiers([]);
    expect(engine.snapshot().roundRemainingMs).toBe(GAME_CONFIG.standardRound.durationMs - 100);
    expect(engine.snapshot().targetRemainingMs).toBe(GAME_CONFIG.standardRound.intruderShrinkMs - 100);
  });
  it('drifts field emojis with Bubble Drift and reduces that speed with R’lyeh Benediction', () => {
    const drift = MODIFIER_REGISTRY.getHazard('BUBBLE_DRIFT')!;
    const slow = MODIFIER_REGISTRY.getBoon('R_LYEH_BENEDICTION')!;
    const deterministicRng: ISeededRng = {
      next: () => .75, int: (minimum, maximum) => Math.floor((minimum + maximum) / 2), pick: items => items[0]!, shuffle: items => [...items],
      fork: () => deterministicRng,
    };
    const moving = new RoundEngine(catalog, 'bubble-drift-moving', { rng: deterministicRng, modifiers: [{ modifier: drift, stacks: 2 }] });
    const slower = new RoundEngine(catalog, 'bubble-drift-slowed', { rng: deterministicRng, modifiers: [{ modifier: drift, stacks: 2 }, { modifier: slow, stacks: 2 }] });
    moving.startRound(800, 600, 'CTHULHU');
    slower.startRound(800, 600, 'CTHULHU');
    const movingBefore = moving.snapshot().target!;
    const slowerBefore = slower.snapshot().target!;
    moving.tick(500);
    slower.tick(500);
    const movingAfter = moving.snapshot().target!;
    const slowerAfter = slower.snapshot().target!;
    const movingDistance = Math.hypot(movingAfter.x - movingBefore.x, movingAfter.y - movingBefore.y);
    const slowerDistance = Math.hypot(slowerAfter.x - slowerBefore.x, slowerAfter.y - slowerBefore.y);
    expect(movingDistance).toBeGreaterThan(0);
    expect(slowerDistance).toBeLessThan(movingDistance);
  });
  it('reduces ambient population by three per Quantum Reticle stack and adds Wild Proliferation targets on its roll', () => {
    const reticle = MODIFIER_REGISTRY.getBoon('QUANTUM_RETICLE')!;
    const wild = MODIFIER_REGISTRY.getHazard('WILD_PROLIFERATION')!;
    const deterministicRng: ISeededRng = {
      next: () => 0, int: minimum => Math.ceil(minimum), pick: items => items[0]!, shuffle: items => [...items],
      fork: () => deterministicRng,
    };
    const quiet = new RoundEngine(catalog, 'quantum-reticle-count', { modifiers: [{ modifier: reticle, stacks: 2 }] });
    quiet.startRound(800, 600, 'CTHULHU');
    expect(quiet.snapshot().ambient.length).toBeLessThanOrEqual(Math.max(0, GAME_CONFIG.spawn.initialAmbientCount - 6) + 1);
    quiet.tick(30_000);
    expect(quiet.snapshot().ambient.length).toBeLessThanOrEqual(Math.max(0, GAME_CONFIG.spawn.ambientCount - 6));
    const proliferating = new RoundEngine(catalog, 'wild-proliferation-count', { rng: deterministicRng, modifiers: [{ modifier: wild, stacks: 2 }] });
    proliferating.startRound(800, 600, 'CTHULHU');
    expect(proliferating.snapshot().targets).toHaveLength(3);
  });
  it('starts from 15 base ambients before Added Ambience and Quantum Reticle deltas', () => {
    const addedAmbience = MODIFIER_REGISTRY.getHazard('ADDED_AMBIENCE')!;
    const reticle = MODIFIER_REGISTRY.getBoon('QUANTUM_RETICLE')!;
    const base = new RoundEngine(catalog, 'base-ambient-count');
    const added = new RoundEngine(catalog, 'added-ambient-count', { modifiers: [{ modifier: addedAmbience }] });
    const reduced = new RoundEngine(catalog, 'reticle-ambient-count', { modifiers: [{ modifier: reticle }] });
    base.startRound(800, 600, 'CTHULHU');
    added.startRound(800, 600, 'CTHULHU');
    reduced.startRound(800, 600, 'CTHULHU');
    expect(base.snapshot().ambient).toHaveLength(15);
    expect(added.snapshot().ambient).toHaveLength(20);
    expect(reduced.snapshot().ambient).toHaveLength(12);
  });
  it('teleports clicked emojis through Mirror Jitter without registering the click', () => {
    const jitter = MODIFIER_REGISTRY.getHazard('MIRROR_JITTER')!;
    const deterministicRng: ISeededRng = {
      next: () => 0, int: minimum => Math.ceil(minimum), pick: items => items[0]!, shuffle: items => [...items],
      fork: () => deterministicRng,
    };
    const engine = new RoundEngine(catalog, 'mirror-jitter-click', { rng: deterministicRng, modifiers: [{ modifier: jitter, stacks: 1 }] });
    engine.startRound(800, 600, 'CTHULHU');
    const before = engine.snapshot().target!;
    engine.clickAt(before.x, before.y);
    const after = engine.snapshot().target!;
    expect(after.id).toBe(before.id);
    expect(after.x !== before.x || after.y !== before.y).toBe(true);
    expect(engine.snapshot().hearts).toBe(GAME_CONFIG.hearts.max);
  });
  it('pops Soap Needle bubble layers with a single click at one stack', () => {
    const soap = MODIFIER_REGISTRY.getBoon('SOAP_NEEDLE')!;
    const engine = new RoundEngine(catalog, 'soap-needle-pop-power', { modifiers: [{ modifier: soap }] });
    engine.startRound(800, 600, 'CTHULHU');
    const target = engine.snapshot().target!;
    engine.clickAt(target.x, target.y);
    expect(engine.snapshot().target?.id).not.toBe(target.id);
  });
  it('lets Echo Pop click an additional target and Twin Resonance x3 click two at once', () => {
    const echo = MODIFIER_REGISTRY.getBoon('ECHO_POP')!;
    const intruders = MODIFIER_REGISTRY.getHazard('INTRUDING_INTRUDERS')!;
    const echoEngine = new RoundEngine(catalog, 'echo-pop-extra-click', {
      modifiers: [{ modifier: echo }, { modifier: intruders }],
    });
    echoEngine.startRound(800, 600, 'CTHULHU');
    const primary = echoEngine.snapshot().target!;
    echoEngine.clickAt(primary.x, primary.y);
    expect(echoEngine.snapshot().targets).toHaveLength(2);
    expect(echoEngine.snapshot().targets.every(target => target.bubble)).toBe(true);

    const twin = MODIFIER_REGISTRY.getBoon('TWIN_RESONANCE')!;
    const twinExcisions: string[] = [];
    const twinEngine = new RoundEngine(catalog, 'twin-resonance-double-click', {
      modifiers: [{ modifier: twin, stacks: 3 }], onTargetExcised: id => twinExcisions.push(id),
    });
    twinEngine.startRound(800, 600, 'LILITH');
    const pairTarget = twinEngine.snapshot().target!;
    twinEngine.clickAt(pairTarget.x, pairTarget.y);
    expect(twinExcisions).toHaveLength(2);
  });
  it('highlights the requested number of OddOut cluster emojis on spawn', () => {
    const intuition = MODIFIER_REGISTRY.getBoon('OUTLIER_INTUITION')!;
    const engine = new RoundEngine(oddOutCatalog, 'outlier-intuition-highlight', { modifiers: [{ modifier: intuition, stacks: 2 }] });
    engine.startRound(800, 600, 'HASTUR');
    const highlighted = engine.snapshot().ambient.filter(entity => !!entity.highlightUntilMs);
    expect(highlighted).toHaveLength(2);
    highlighted.forEach(entity => expect(entity.highlightUntilMs).toEqual(expect.any(Number)));
  });
  it('randomizes all Corner Tendril emoji positions and strikes faster with stacks', () => {
    const tendril = MODIFIER_REGISTRY.getHazard('CORNER_TENDRIL')!;
    const engine = new RoundEngine(catalog, 'corner-tendril-sweep', { modifiers: [{ modifier: tendril, stacks: 2 }] });
    engine.startRound(800, 600, 'HASTUR');
    const initial = engine.snapshot();
    expect(initial.targetRemainingMs).toBe(GAME_CONFIG.standardRound.intruderShrinkMs + 600);
    expect(initial.roundRemainingMs).toBe(GAME_CONFIG.standardRound.durationMs + 600);
    engine.tick(4_999);
    expect(engine.snapshot().cornerTendrilProgress).toBeNull();
    engine.tick(1);
    expect(engine.snapshot().cornerTendrilTelegraph).toBe(true);
    expect(engine.snapshot().target).toMatchObject({ x: initial.target!.x, y: initial.target!.y });
    engine.tick(500);
    const swept = engine.snapshot();
    expect(swept.cornerTendrilProgress).toBe(0);
    const target = swept.target!;
    const oldTarget = initial.target!;
    expect(target.x !== oldTarget.x || target.y !== oldTarget.y).toBe(true);
    engine.tick(600);
    expect(engine.snapshot().cornerTendrilProgress).toBeNull();
    engine.tick(1_900);
    expect(engine.snapshot().cornerTendrilProgress).toBe(0);
  });
  it('activates Tent-So-Cruel overlays and only escalates overlays and coral ropes with Fecundity', () => {
    const tent = MODIFIER_REGISTRY.getHazard('TENT_SO_CRUEL')!;
    const base = new RoundEngine(catalog, 'tent-so-cruel-base', { modifiers: [{ modifier: tent, stacks: 2 }] });
    base.startRound(800, 600, 'HASTUR');
    expect(base.snapshot().targets.concat(base.snapshot().ambient).filter(entity => entity.tentacleTelegraphing)).toHaveLength(5);
    base.tick(500);
    expect(base.snapshot().targets.concat(base.snapshot().ambient).filter(entity => entity.tentacled)).toHaveLength(5);
    const noFecundityP2 = new RoundEngine(catalog, 'tent-so-cruel-no-fecundity-p2', {
      modifiers: [{ modifier: tent, stacks: 2 }], bossPhase: () => 2,
    });
    noFecundityP2.startRound(800, 600, 'HASTUR');
    noFecundityP2.tick(16);
    expect(noFecundityP2.snapshot().coralLineY).toBeNull();

    const fecundity = new RoundEngine(catalog, 'tent-so-cruel-fecundity', {
      modifiers: [{ modifier: tent, stacks: 2 }], cultStack: ['LILITH'], bossPhase: () => 2,
    });
    fecundity.startRound(800, 600, 'CTHULHU');
    fecundity.tick(500);
    expect(fecundity.snapshot().targets.concat(fecundity.snapshot().ambient).filter(entity => entity.tentacled)).toHaveLength(7);
    fecundity.tick(16);
    expect(fecundity.snapshot().coralLineY).not.toBeNull();
  });
  it('scales Timecundity expiry by active extra-copy count without applying a baseline reset', () => {
    const intruders = MODIFIER_REGISTRY.getHazard('INTRUDING_INTRUDERS')!;
    const timecundity = MODIFIER_REGISTRY.getBoon('TIMECUNDITY')!;
    const base = new RoundEngine(catalog, 'timecundity-copy-base', { modifiers: [{ modifier: intruders, stacks: 2 }] });
    const stacked = new RoundEngine(catalog, 'timecundity-copy-stacked', { modifiers: [{ modifier: intruders, stacks: 2 }, { modifier: timecundity, stacks: 2 }] });
    base.startRound(800, 600, 'LILITH');
    stacked.startRound(800, 600, 'LILITH');
    expect(stacked.snapshot().targetRemainingMs - base.snapshot().targetRemainingMs).toBe(1_200);
  });
  it('activates Mirror Mirage phantoms and additive Boon grace duration from inventory', () => {
    const mirror = MODIFIER_REGISTRY.getHazard('MIRROR_MIRAGE')!;
    const steady = MODIFIER_REGISTRY.getBoon('STEADY_HAND')!;
    const engine = new RoundEngine(catalog, 'modifier-custom-effects', { modifiers: [{ modifier: mirror, stacks: 2 }, { modifier: steady, stacks: 2 }] });
    engine.startRound(800, 600, 'LILITH');
    expect(engine.snapshot().ambient.filter(entity => entity.role === 'DECOY')).toHaveLength(2);
    const before = engine.snapshot();
    engine.clickAt(before.target!.x, before.target!.y);
    const spentTarget = before.target!;
    engine.tick(201);
    engine.clickAt(spentTarget.x, spentTarget.y);
    expect(engine.snapshot().hearts).toBe(3);
  });
  it('rolls Mirror Mirage and Imposter Im🍝 emoji independently per spawned copy at 50%', () => {
    const mirror = MODIFIER_REGISTRY.getHazard('MIRROR_MIRAGE')!;
    const impasta = MODIFIER_REGISTRY.getHazard('IMPOSTER_IMPASTA')!;
    const engine = new RoundEngine(catalog, 'independent-copy-emoji-rolls', {
      modifiers: [{ modifier: mirror, stacks: 2 }, { modifier: impasta, stacks: 2 }],
      rng: controlledRng({
        'mirror-mirage-copy-emoji': [.49, .5],
        'imposter-impasta-copy-emoji': [.49, .5],
      }),
    });
    engine.startRound(800, 600, 'LILITH');
    const state = engine.snapshot();
    const phantoms = state.ambient.filter(entity => entity.role === 'DECOY');
    const imposters = state.ambient.filter(entity => entity.modifierMarker === 'IMPOSTER_IMPASTA');
    const visibleAtSpawn = [...state.targets, ...state.ambient.filter(entity => entity.role !== 'DECOY' && entity.modifierMarker !== 'IMPOSTER_IMPASTA')];
    for (const copies of [phantoms, imposters]) {
      expect(copies).toHaveLength(2);
      expect(visibleAtSpawn.some(entity => entity.emoji.hexcode === copies[0]!.emoji.hexcode)).toBe(true);
      expect(copies[1]!.emoji.hexcode).toBe(state.target!.emoji.hexcode);
      if (copies[0]!.emoji.hexcode !== state.target!.emoji.hexcode) {
        const source = visibleAtSpawn.find(entity => entity.emoji.hexcode === copies[0]!.emoji.hexcode)!;
        expect(Math.hypot(copies[0]!.x - source.x, copies[0]!.y - source.y)).toBeLessThanOrEqual((copies[0]!.size + source.size) / 2 + 9);
      }
    }
  });
  it('respawns Imposter Im🍝 and Mirror Mirage on later Spot the Difference targets', () => {
    const mirror = MODIFIER_REGISTRY.getHazard('MIRROR_MIRAGE')!;
    const impasta = MODIFIER_REGISTRY.getHazard('IMPOSTER_IMPASTA')!;
    const engine = new RoundEngine(catalog, 'spot-difference-copy-persistence', {
      modifiers: [{ modifier: mirror }, { modifier: impasta }], cultStack: ['TECH'],
    });
    engine.startRound(1_200, 800, 'TECH');
    const first = engine.snapshot();
    expect(first.ambient.some(entity => entity.role === 'DECOY')).toBe(true);
    expect(first.ambient.some(entity => entity.modifierMarker === 'IMPOSTER_IMPASTA')).toBe(true);
    engine.tick(first.targetRemainingMs);
    const second = engine.snapshot();
    expect(second.target?.id).not.toBe(first.target?.id);
    expect(second.ambient.some(entity => entity.role === 'DECOY')).toBe(true);
    expect(second.ambient.some(entity => entity.modifierMarker === 'IMPOSTER_IMPASTA')).toBe(true);
  });
  it('places Imposter Im🍝 opposite the target and Mirror Mirage on both Spot the Difference halves', () => {
    const mirror = MODIFIER_REGISTRY.getHazard('MIRROR_MIRAGE')!;
    const impasta = MODIFIER_REGISTRY.getHazard('IMPOSTER_IMPASTA')!;
    const engine = new RoundEngine(catalog, 'spot-difference-half-copy-placement', {
      modifiers: [{ modifier: mirror, stacks: 2 }, { modifier: impasta, stacks: 2 }], cultStack: ['TECH'],
    });
    engine.startRound(1_200, 800, 'TECH');
    const state = engine.snapshot();
    const targetSide = state.target!.side;
    const imposters = state.ambient.filter(entity => entity.modifierMarker === 'IMPOSTER_IMPASTA');
    const phantoms = state.ambient.filter(entity => entity.role === 'DECOY');
    expect(imposters).toHaveLength(2);
    expect(imposters.every(entity => entity.side !== targetSide)).toBe(true);
    expect(phantoms).toHaveLength(2);
    expect(new Set(phantoms.map(entity => entity.side)).size).toBe(1);
    expect(phantoms[0]?.side).not.toBe(targetSide);
  });
  it('places Imposters outside the target quadrant and Mirror Mirage in every other W4Y quadrant', () => {
    const mirror = MODIFIER_REGISTRY.getHazard('MIRROR_MIRAGE')!;
    const impasta = MODIFIER_REGISTRY.getHazard('IMPOSTER_IMPASTA')!;
    const w4y = MODIFIER_REGISTRY.getHazard('W4Y')!;
    const engine = new RoundEngine(catalog, 'spot-difference-w4y-copy-placement', {
      modifiers: [{ modifier: mirror }, { modifier: impasta, stacks: 2 }, { modifier: w4y }], cultStack: ['TECH'],
    });
    engine.startRound(1_200, 800, 'TECH');
    const state = engine.snapshot();
    const quadrant = (entity: { x: number; y: number }) => (entity.x >= 600 ? 1 : 0) + (entity.y >= 400 ? 2 : 0);
    const targetQuadrant = quadrant(state.target!);
    const imposters = state.ambient.filter(entity => entity.modifierMarker === 'IMPOSTER_IMPASTA');
    const phantoms = state.ambient.filter(entity => entity.role === 'DECOY');
    expect(imposters).toHaveLength(2);
    expect(imposters.every(entity => quadrant(entity) !== targetQuadrant)).toBe(true);
    expect(new Set(phantoms.map(quadrant)).size).toBeGreaterThan(0);
    for (const entity of [...imposters, ...phantoms]) {
      expect(entity.x - entity.size / 2).toBeGreaterThanOrEqual(0);
      expect(entity.x + entity.size / 2).toBeLessThanOrEqual(1_200);
      expect(entity.y - entity.size / 2).toBeGreaterThanOrEqual(0);
      expect(entity.y + entity.size / 2).toBeLessThanOrEqual(800);
    }
  });
  it('spawns Unblinking Eye markers near expiry and applies its corruption tradeoff', () => {
    const eye = MODIFIER_REGISTRY.getBoon('UNBLINKING_EYE')!;
    const engine = new RoundEngine(catalog, 'unblinking-eye-hook', { modifiers: [{ modifier: eye, stacks: 1 }] });
    engine.startRound(800, 600, 'CTHULHU');
    engine.tick(GAME_CONFIG.standardRound.intruderShrinkMs - 1_000);
    const marker = engine.snapshot().ambient.find(entity => entity.modifierMarker === 'UNBLINKING_EYE');
    expect(marker).toBeDefined();
    engine.clickAt(marker!.x, marker!.y);
    expect(engine.snapshot().corruption).toBeCloseTo(1 / 3);
  });
  it('spawns translucent Imposter Impasta copies that add two-thirds corruption with Heart spillover', () => {
    const impasta = MODIFIER_REGISTRY.getHazard('IMPOSTER_IMPASTA')!;
    const engine = new RoundEngine(catalog, 'imposter-impasta-corruption', { modifiers: [{ modifier: impasta, stacks: 2 }] });
    engine.startRound(800, 600, 'LILITH');
    let state = engine.snapshot();
    let imposters = state.ambient.filter(entity => entity.modifierMarker === 'IMPOSTER_IMPASTA');
    expect(imposters).toHaveLength(2);
    imposters.forEach(entity => {
      expect(entity.telegraphing).toBe(true);
      expect(entity.opacity).toBeCloseTo(.3);
    });
    engine.tick(500);
    state = engine.snapshot();
    imposters = state.ambient.filter(entity => entity.modifierMarker === 'IMPOSTER_IMPASTA');
    imposters.forEach(entity => expect(entity.opacity).toBeCloseTo(0.65));
    const distinctFrom = (entity: typeof imposters[number], others: readonly typeof imposters[number][]) => others.every(other => other.id === entity.id
      || Math.abs(entity.x - other.x) >= (entity.size + other.size) / 2
      || Math.abs(entity.y - other.y) >= (entity.size + other.size) / 2);
    const first = imposters.find(entity => distinctFrom(entity, [state.target as typeof entity, ...imposters]));
    expect(first).toBeDefined();
    engine.clickAt(first!.x, first!.y);
    state = engine.snapshot();
    expect(state.hearts).toBe(GAME_CONFIG.hearts.max);
    expect(state.corruption).toBeCloseTo(2 / 3);
    imposters = state.ambient.filter(entity => entity.modifierMarker === 'IMPOSTER_IMPASTA');
    const second = imposters.find(entity => distinctFrom(entity, [state.target as typeof entity, ...imposters]));
    expect(second).toBeDefined();
    engine.clickAt(second!.x, second!.y);
    state = engine.snapshot();
    expect(state.hearts).toBe(GAME_CONFIG.hearts.max - 1);
    expect(state.corruption).toBeCloseTo(1 / 3);
  });
  it('keeps Double Agent cluster decoys as ordinary targets while OddOut is active', () => {
    const doubleAgent = MODIFIER_REGISTRY.getHazard('DOUBLE_AGENT')!;
    const engine = new RoundEngine(oddOutCatalog, 'double-agent-oddout', { modifiers: [{ modifier: doubleAgent, stacks: 2 }] });
    engine.startRound(800, 600, 'HASTUR');
    const state = engine.snapshot();
    expect(state.scannerOddOutClues).not.toBeNull();
    expect(state.targets).toHaveLength(3);
    expect(state.targets.slice(1).every(target => target.role === 'TARGET')).toBe(true);
    expect(state.ambient.some(entity => entity.modifierMarker === 'DOUBLE_AGENT_TARGET')).toBe(false);
    expect(state.scannerAdditionalTargets).toHaveLength(0);
    expect(state.additionalTargets.filter(target => target.modifierMarker === 'DOUBLE_AGENT_TARGET')).toHaveLength(2);
    const agent = state.targets[1]!;
    engine.clickAt(agent.x, agent.y);
    expect(engine.snapshot().targets.some(target => target.id === agent.id)).toBe(false);
  });
  it('marks random ambient emojis as timed Double Agent targets outside OddOut and scales missed corruption by stacks', () => {
    const doubleAgent = MODIFIER_REGISTRY.getHazard('DOUBLE_AGENT')!;
    const config = { ...GAME_CONFIG, spawn: { ...GAME_CONFIG.spawn, ambientSpawnMinMs: 60_000, ambientSpawnMaxMs: 60_000 } } as unknown as GameConfig;
    const engine = new RoundEngine(catalog, 'double-agent-ambient-missed', { config, shrinkDurationMs: 20_000, modifiers: [{ modifier: doubleAgent, stacks: 2 }] });
    engine.startRound(800, 600, 'LILITH');
    const marked = engine.snapshot().ambient.filter(entity => entity.modifierMarker === 'DOUBLE_AGENT_TARGET');
    expect(marked).toHaveLength(2);
    engine.clickAt(marked[0]!.x, marked[0]!.y);
    engine.tick(8_001);
    expect(engine.snapshot().corruption).toBeCloseTo(2 / 3);
  });
  it('shows non-OddOut Double Agents on the scanner without promoting them to gameplay targets', () => {
    const doubleAgent = MODIFIER_REGISTRY.getHazard('DOUBLE_AGENT')!;
    const engine = new RoundEngine(catalog, 'double-agent-scanner', { modifiers: [{ modifier: doubleAgent, stacks: 2 }] });
    engine.startRound(800, 600, 'LILITH');
    const state = engine.snapshot();
    const markedAmbient = state.ambient.filter(entity => entity.modifierMarker === 'DOUBLE_AGENT_TARGET');
    expect(markedAmbient).toHaveLength(2);
    expect(state.scannerAdditionalTargets.map(entity => entity.id).sort()).toEqual(markedAmbient.map(entity => entity.id).sort());
    expect(state.scannerAdditionalTargets.every(entity => entity.role === 'AMBIENT')).toBe(true);
    expect(state.additionalTargets.some(entity => entity.modifierMarker === 'DOUBLE_AGENT_TARGET')).toBe(false);
    expect(state.targets.some(entity => entity.modifierMarker === 'DOUBLE_AGENT_TARGET')).toBe(false);
  });
  it('clears a clicked ambient Double Agent target without corruption', () => {
    const doubleAgent = MODIFIER_REGISTRY.getHazard('DOUBLE_AGENT')!;
    const engine = new RoundEngine(catalog, 'double-agent-ambient-clicked', { modifiers: [{ modifier: doubleAgent }] });
    engine.startRound(800, 600, 'LILITH');
    const target = engine.snapshot().ambient.find(entity => entity.modifierMarker === 'DOUBLE_AGENT_TARGET')!;
    expect(engine.snapshot().scannerAdditionalTargets.some(entity => entity.id === target.id)).toBe(true);
    engine.clickAt(target.x, target.y);
    expect(engine.snapshot().ambient.some(entity => entity.id === target.id)).toBe(false);
    expect(engine.snapshot().scannerAdditionalTargets.some(entity => entity.id === target.id)).toBe(false);
    expect(engine.snapshot().corruption).toBe(0);
  });
  it('applies stacked Double Bubble hits and opacity progression through the Cthulhu mechanic', () => {
    const bubble = MODIFIER_REGISTRY.getHazard('DOUBLE_BUBBLE')!;
    const activator = MODIFIER_REGISTRY.getHazard('POPIT_GIRL')!;
    const engine = new RoundEngine(catalog, 'double-bubble-modifier', { modifiers: [{ modifier: bubble, stacks: 2 }, { modifier: activator }] });
    engine.startRound(800, 600, 'LILITH');
    let target = engine.snapshot().target!;
    for (let hit = 0; hit < 3; hit++) {
      engine.clickAt(target.x, target.y);
      expect(engine.snapshot().target?.id).toBe(target.id);
      target = engine.snapshot().target!;
    }
    expect(engine.snapshot().target?.bubbleOpacity).toBeCloseTo(0.3);
    engine.clickAt(target.x, target.y);
    expect(engine.snapshot().target?.id).not.toBe(target.id);
  });
  it('expands bubbled target hitboxes by the stacked Overpressure delta', () => {
    const overpressure = MODIFIER_REGISTRY.getBoon('OVERPRESSURE')!;
    const engine = new RoundEngine(catalog, 'overpressure-hitbox', { modifiers: [{ modifier: overpressure, stacks: 3 }] });
    engine.startRound(800, 600, 'CTHULHU');
    const target = engine.snapshot().target!;
    engine.clickAt(target.x, target.y);
    expect(engine.snapshot().target?.bubble).toBe(true);
    const expandedEdgeX = target.x + (target.x < 400 ? 1 : -1) * target.size * 0.65;
    engine.clickAt(expandedEdgeX, target.y);
    expect(engine.snapshot().target?.id).not.toBe(target.id);
  });
  it('temporarily suppresses random Boons under The Lazing Chaos without changing expiry penalties', () => {
    const chaos = MODIFIER_REGISTRY.getHazard('THE_LAZING_CHAOS')!;
    const boon = MODIFIER_REGISTRY.getBoon('TWIN_RESONANCE')!;
    const engine = new RoundEngine(catalog, 'nya-lazing-chaos', { modifiers: [{ modifier: chaos }, { modifier: boon }] });
    engine.startRound(800, 600, 'CTHULHU');
    expect(engine.snapshot().roundRemainingMs).toBe(GAME_CONFIG.standardRound.durationMs);
    engine.tick(4_000);
    expect(engine.snapshot().status).toBe('ACTIVE');
    engine.tick(engine.snapshot().targetRemainingMs + 1);
    expect(engine.snapshot().status).toBe('ACTIVE');
    expect(engine.snapshot().hearts).toBe(GAME_CONFIG.hearts.max - 1);
  });
  it('freezes target and round timers for Kelvinsecond and resumes them after its stacked duration', () => {
    const kelvin = MODIFIER_REGISTRY.getBoon('KELVINSECOND')!;
    const engine = new RoundEngine(catalog, 'kelvinsecond-live-hook', { modifiers: [{ modifier: kelvin, stacks: 2 }] });
    engine.startRound(800, 600, 'TECH');
    const duration = engine.snapshot().targetRemainingMs;
    engine.tick(duration - 100);
    engine.tick(100);
    expect(engine.snapshot().targetRemainingMs).toBe(100);
    expect(engine.snapshot().target?.frozen).toBe(true);
    engine.tick(2_900);
    expect(engine.snapshot().target?.frozen).toBe(false);
    expect(engine.snapshot().targetRemainingMs).toBe(100);
  });
  it('uses Harpoon exclusively as a Cthulhu Boon and launches its pride flag at the stacked interval', () => {
    const harpoon = MODIFIER_REGISTRY.getBoon('HARPOON')!;
    expect(MODIFIER_REGISTRY.getHazard('HARPOON')).toBeUndefined();
    expect(MODIFIER_REGISTRY.getBoon('CURSOR_PIN')).toBeUndefined();
    expect(MODIFIER_REGISTRY.getHazard('CURSOR_PIN')).toMatchObject({ tier: 'Rare', stackLimit: 3, kind: 'BLIGHT' });
    const engine = new RoundEngine(catalog, 'harpoon-boon-hook', { modifiers: [{ modifier: harpoon, stacks: 2 }] });
    engine.startRound(800, 600, 'CTHULHU');
    for (let elapsed = 0; elapsed < 3_980; elapsed += 20) engine.tick(20);
    expect(engine.snapshot().prideFlag).toBeUndefined();
    engine.tick(20);
    expect(engine.snapshot().prideFlag).toBeDefined();
  });
  it('skips Harpoon launches while an OddOut cluster is active', () => {
    const harpoon = MODIFIER_REGISTRY.getBoon('HARPOON')!;
    const engine = new RoundEngine(catalog, 'harpoon-oddout-immunity', { modifiers: [{ modifier: harpoon, stacks: 1 }] });
    engine.startRound(800, 600, 'HASTUR');
    for (let elapsed = 0; elapsed < 5_000; elapsed += 20) engine.tick(20);
    expect(engine.snapshot().prideFlag).toBeUndefined();
  });
  it('ramps SpotOut arrows toward valid targets only after half of their expiry window', () => {
    const boon = MODIFIER_REGISTRY.getBoon('SPOTOUT')!;
    const engine = new RoundEngine(catalog, 'spotout-valid-target-arrows', { modifiers: [{ modifier: boon, stacks: 3 }] });
    engine.startRound(800, 600, 'HASTUR');
    engine.tick(GAME_CONFIG.standardRound.intruderShrinkMs / 2);
    let snapshot = engine.snapshot();
    let arrows = snapshot.ambient.filter(entity => entity.modifierMarker === 'SPOTOUT_ARROW');
    expect(arrows).toHaveLength(snapshot.targets.length);
    expect(arrows.every(arrow => snapshot.targets.some(target => target.id === arrow.arrowTargetId))).toBe(true);
    expect(arrows.every(arrow => arrow.opacity === 0)).toBe(true);
    engine.tick(1_750);
    snapshot = engine.snapshot();
    arrows = snapshot.ambient.filter(entity => entity.modifierMarker === 'SPOTOUT_ARROW');
    expect(arrows.every(arrow => (arrow.opacity ?? 0) > 0 && (arrow.opacity ?? 0) <= 1)).toBe(true);
  });
  it('spawns PointOut only toward non-target field entities, with stacked countdowns and safe clicks', () => {
    for (const [stacks, lifetime] of [[1, 4_000], [2, 3_000], [3, 2_000]] as const) {
      const blight = MODIFIER_REGISTRY.getHazard('POINTOUT')!;
      const engine = new RoundEngine(catalog, `pointout-${stacks}`, { modifiers: [{ modifier: blight, stacks }] });
      engine.startRound(800, 600, 'HASTUR');
      const state = engine.snapshot();
      const arrows = state.ambient.filter(entity => entity.modifierMarker === 'POINTOUT_ARROW');
      expect(arrows).toHaveLength(stacks);
      expect(arrows.every(arrow => arrow.telegraphing && arrow.opacity === .3)).toBe(true);
      expect(arrows.every(arrow => arrow.arrowRemainingMs === lifetime)).toBe(true);
      expect(arrows.every(arrow => !state.targets.some(target => target.id === arrow.arrowTargetId))).toBe(true);
      if (stacks === 1) {
        engine.clickAt(arrows[0]!.x, arrows[0]!.y);
        expect(engine.snapshot().lastOutcome).not.toBe('PointOut arrow cleared safely');
        engine.tick(500);
        engine.clickAt(arrows[0]!.x, arrows[0]!.y);
        expect(engine.snapshot().hearts).toBe(state.hearts);
        expect(engine.snapshot().corruption).toBe(0);
        expect(engine.snapshot().lastOutcome).toBe('PointOut arrow cleared safely');
      } else {
        engine.tick(lifetime);
        expect(engine.snapshot().hearts).toBe(state.hearts - Math.floor(stacks * 2 / 3));
        expect(engine.snapshot().corruption).toBeCloseTo((stacks * 2 % 3) / 3);
      }
    }
  });
  it('locks player cursor input every five seconds for the stack-scaled Cursor Pin Blight window', () => {
    const blight = MODIFIER_REGISTRY.getHazard('CURSOR_PIN')!;
    const engine = new RoundEngine(catalog, 'cursor-pin-lock', { modifiers: [{ modifier: blight, stacks: 2 }] });
    engine.startRound(800, 600, 'TECH');
    const targetId = engine.snapshot().target!.id;
    engine.tick(5_000);
    expect(engine.snapshot().cursorLocked).toBe(true);
    const target = engine.snapshot().target!;
    engine.clickAt(target.x, target.y);
    expect(engine.snapshot().target?.id).toBe(targetId);
    engine.tick(599);
    expect(engine.snapshot().cursorLocked).toBe(true);
    engine.tick(1);
    expect(engine.snapshot().cursorLocked).toBe(false);
  });
  it('keeps the Machine laser on a slower stacked cadence and only corrupts on mouse contact', () => {
    const laser = MODIFIER_REGISTRY.getHazard('THE_MACHINE_IS_A_DEADLY_LASER')!;
    const engine = new RoundEngine(catalog, 'machine-laser-sweep', { modifiers: [{ modifier: laser, stacks: 2 }] });
    engine.startRound(800, 600, 'TECH');
    expect(engine.snapshot().laserX).toBeNull();
    engine.tick(2_599);
    expect(engine.snapshot().laserX).toBeNull();
    engine.tick(1);
    expect(engine.snapshot().laserX).toBe(0);
    expect(engine.snapshot().laserHalf).toBe('UPPER');
    expect(engine.snapshot().laserTelegraphing).toBe(true);
    engine.pointerMove(0, 300, 'touch');
    engine.pointerMove(0, 300, 'pen');
    expect(engine.snapshot().corruption).toBe(0);
    engine.pointerMove(0, 300, 'mouse');
    expect(engine.snapshot().corruption).toBe(0);
    engine.tick(500);
    engine.pointerMove(0, 300, 'mouse');
    expect(engine.snapshot().corruption).toBeCloseTo(1 / 3);
  });
  it('lets a moving laser hit a stationary mouse cursor but not empty space', () => {
    const laser = MODIFIER_REGISTRY.getHazard('THE_MACHINE_IS_A_DEADLY_LASER')!;
    const stationaryMouse = new RoundEngine(catalog, 'machine-laser-stationary-mouse', { modifiers: [{ modifier: laser }] });
    stationaryMouse.startRound(800, 600, 'TECH');
    stationaryMouse.pointerMove(10, 300, 'mouse');
    stationaryMouse.tick(3_000);
    expect(stationaryMouse.snapshot().laserX).toBe(0);
    expect(stationaryMouse.snapshot().corruption).toBe(0);
    for (let tick = 0; tick < 40; tick += 1) stationaryMouse.tick(20);
    expect(stationaryMouse.snapshot().corruption).toBeCloseTo(1 / 3);

    const noMouse = new RoundEngine(catalog, 'machine-laser-empty-field', { modifiers: [{ modifier: laser }] });
    noMouse.startRound(800, 600, 'TECH');
    noMouse.tick(3_200);
    noMouse.clickAt(-100, -100);
    expect(noMouse.snapshot().corruption).toBe(0);
  });
  it('always leaves one half of the field clear of the Machine laser, and swaps halves', () => {
    const laser = MODIFIER_REGISTRY.getHazard('THE_MACHINE_IS_A_DEADLY_LASER')!;
    const engine = new RoundEngine(catalog, 'machine-laser-halves', { modifiers: [{ modifier: laser }] });
    engine.startRound(800, 600, 'TECH');
    for (let step = 0; step < 750; step += 1) {
      const live = engine.snapshot();
      engine.pointerMove(400, live.laserX === null ? 300 : live.laserHalf === 'UPPER' ? 450 : 150, 'mouse');
      engine.tick(16);
    }
    expect(engine.snapshot().corruption).toBe(0);
  });
  it('blanks the scanner on Static Flicker\'s beat, faster per copy, and lets True Sight hold it steady', () => {
    const id = (name: string) => MODIFIER_REGISTRY.getBoon(name) ?? MODIFIER_REGISTRY.getHazard(name)!;
    const blanks = (...entries: { modifier: ReturnType<typeof id>; stacks?: number }[]) => {
      const engine = new RoundEngine(catalog, 'static-flicker', { modifiers: entries });
      engine.startRound(800, 600, 'BROTHERHOOD');
      const at: number[] = []; let was = false;
      for (let ms = 10; ms <= 6_000; ms += 10) { engine.tick(10); const now = !!engine.snapshot().scannerFlicker?.blank; if (now) expect(engine.snapshot().scannerVisible).toBe(false); if (now && !was) at.push(ms); was = now; }
      return at;
    };
    expect(blanks({ modifier: id('STATIC_FLICKER') })).toEqual([2_150, 4_650]);
    expect(blanks({ modifier: id('STATIC_FLICKER'), stacks: 2 })).toEqual([1_650, 3_650, 5_650]);
    expect(blanks({ modifier: id('STATIC_FLICKER') }, { modifier: id('TRUE_SIGHT_MATRIX') })).toEqual([]);
    expect(blanks({ modifier: id('STATIC_FLICKER') }, { modifier: id('TRUE_SIGHT_MATRIX') }, { modifier: id('BLINDSPOT'), stacks: 3 })).toHaveLength(2);
    expect(blanks({ modifier: id('STATIC_FLICKER') }, { modifier: id('SEAL_BREAKER') }, { modifier: id('BLIND_HORIZON') })).toHaveLength(2);
  });
  it('fires Ra-nya-omizer randomization once for each player click and not for automatic clicks', () => {
    const randomizer = MODIFIER_REGISTRY.getHazard('RA_NYA_OMIZER_RUN')!;
    let randomizations = 0;
    const engine = new RoundEngine(catalog, 'ra-nya-omizer-clicks', {
      modifiers: [{ modifier: randomizer, stacks: 2 }], onPlayerClick: () => { randomizations += 2; },
    });
    engine.startRound(800, 600, 'NYARLATHOTEP');
    engine.clickAt(-100, -100);
    engine.clickAt(-100, -100, true);
    const state = engine.snapshot();
    const emptyPoint = Array.from({ length: 60 }, (_, index) => ({ x: 20 + index % 10 * 75, y: 20 + Math.floor(index / 10) * 90 }))
      .find(point => [...state.targets, ...state.ambient].every(entity => Math.abs(entity.x - point.x) > entity.size && Math.abs(entity.y - point.y) > entity.size));
    if (emptyPoint) engine.clickAt(emptyPoint.x, emptyPoint.y);
    expect(randomizations).toBe(0);
    const target = engine.snapshot().target!;
    engine.clickAt(target.x, target.y);
    expect(randomizations).toBe(2);
  });
  it('blocks clicks behind Please Unlock Ritual until a correct slider drag returns time to both timers', () => {
    const unlock = MODIFIER_REGISTRY.getHazard('PLEASE_UNLOCK_RITUAL')!;
    const w4y = MODIFIER_REGISTRY.getHazard('W4Y')!;
    const engine = new RoundEngine(catalog, 'unlock-ritual-slider', { modifiers: [{ modifier: unlock, stacks: 2 }, { modifier: w4y }] });
    engine.startRound(800, 600, 'TECH');
    engine.tick(4_000);
    const direction = engine.snapshot().unlockDirection;
    expect(direction).not.toBeNull();
    const targetId = engine.snapshot().target!.id;
    const beforeRound = engine.snapshot().roundRemainingMs;
    const beforeTarget = engine.snapshot().targetRemainingMs;
    engine.clickAt(400, 300);
    expect(engine.snapshot().target?.id).toBe(targetId);
    const { handle, target: end } = unlockSliderPositions(direction!, 800, 600);
    engine.pointerDown(handle.x, handle.y);
    engine.pointerMove(end.x, end.y);
    expect(engine.pointerUp(end.x, end.y)).toBe(true);
    expect(engine.snapshot().unlockDirection).toBeNull();
    expect(engine.snapshot().roundRemainingMs).toBe(beforeRound + 2_000);
    expect(engine.snapshot().targetRemainingMs).toBe(beforeTarget + 2_000);
  });
  it('requires grabbing the arrow handle and swiping the complete horizontal bar', () => {
    const unlock = MODIFIER_REGISTRY.getHazard('PLEASE_UNLOCK_RITUAL')!;
    const engine = new RoundEngine(catalog, 'unlock-handle-and-full-swipe', { modifiers: [{ modifier: unlock }] });
    engine.startRound(800, 600, 'TECH');
    for (let attempt = 0; attempt < 7 && !engine.snapshot().unlockDirection; attempt += 1) engine.tick(1_000);
    const direction = engine.snapshot().unlockDirection!;
    const { handle, target } = unlockSliderPositions(direction, 800, 600);
    expect(['LEFT', 'RIGHT']).toContain(direction);
    engine.pointerDown(400, 300);
    expect(engine.pointerUp(target.x, target.y)).toBe(false);
    engine.pointerDown(handle.x, handle.y);
    const shortSwipe = { x: (handle.x + target.x) / 2, y: handle.y };
    engine.pointerMove(shortSwipe.x, shortSwipe.y);
    expect(engine.pointerUp(shortSwipe.x, shortSwipe.y)).toBe(false);
    engine.pointerDown(handle.x, handle.y);
    engine.pointerMove(target.x, target.y);
    expect(engine.snapshot().unlockProgress).toBe(1);
    expect(engine.pointerUp(target.x, target.y)).toBe(true);
  });
  it('fills unlock swipe progress while dragging and scales the circular handle hitbox down with stacks', () => {
    expect(unlockSliderHitboxRadius(2)).toBeLessThan(unlockSliderHitboxRadius(1));
    expect(unlockSliderHitboxRadius(100)).toBe(14);
    const unlock = MODIFIER_REGISTRY.getHazard('PLEASE_UNLOCK_RITUAL')!;
    const engine = new RoundEngine(catalog, 'unlock-stack-scaled-handle', { modifiers: [{ modifier: unlock, stacks: 2 }] });
    engine.startRound(800, 600, 'TECH');
    for (let attempt = 0; attempt < 7 && !engine.snapshot().unlockDirection; attempt += 1) engine.tick(1_000);
    const direction = engine.snapshot().unlockDirection!;
    const { start, target } = unlockSliderPositions(direction, 800, 600);
    engine.pointerDown(start.x + unlockSliderHitboxRadius(2) + 1, start.y);
    expect(engine.snapshot().unlockProgress).toBe(0);
    engine.pointerDown(start.x, start.y);
    const midpoint = { x: (start.x + target.x) / 2, y: (start.y + target.y) / 2 };
    engine.pointerMove(midpoint.x, midpoint.y);
    expect(engine.snapshot().unlockProgress).toBeCloseTo(.5);
    expect(engine.snapshot().unlockHandleRadiusPx).toBe(unlockSliderHitboxRadius(2));
    engine.pointerMove(midpoint.x, midpoint.y + unlockSliderHitboxRadius(2) + 1);
    expect(engine.snapshot().unlockProgress).toBe(0);
    expect(engine.pointerUp(target.x, target.y)).toBe(false);
  });
  it('cancels an unlock swipe that drifts outside the strict vertical band, then allows a clean retry', () => {
    const unlock = MODIFIER_REGISTRY.getHazard('PLEASE_UNLOCK_RITUAL')!;
    const engine = new RoundEngine(catalog, 'unlock-vertical-stray', { modifiers: [{ modifier: unlock }] });
    engine.startRound(800, 600, 'TECH');
    for (let attempt = 0; attempt < 7 && !engine.snapshot().unlockDirection; attempt += 1) engine.tick(1_000);
    const direction = engine.snapshot().unlockDirection!;
    const { handle, target } = unlockSliderPositions(direction, 800, 600);
    expect(['LEFT', 'RIGHT']).toContain(direction);
    engine.pointerDown(handle.x, handle.y);
    const stray = { x: (handle.x + target.x) / 2, y: handle.y + 25 };
    engine.pointerMove(stray.x, stray.y);
    engine.pointerMove(target.x, target.y);
    expect(engine.pointerUp(target.x, target.y)).toBe(false);
    engine.pointerDown(handle.x, handle.y);
    engine.pointerMove(target.x, target.y);
    expect(engine.pointerUp(target.x, target.y)).toBe(true);
  });
  it('pauses the round clock during an Unlock Ritual prompt while target and spawn timers keep running', () => {
    const unlock = MODIFIER_REGISTRY.getHazard('PLEASE_UNLOCK_RITUAL')!;
    const intruders = MODIFIER_REGISTRY.getHazard('INTRUDING_INTRUDERS')!;
    const engine = new RoundEngine(catalog, 'unlock-ritual-clock-split', { modifiers: [{ modifier: unlock, stacks: 1 }, { modifier: intruders, stacks: 1 }] });
    engine.startRound(800, 600, 'TECH');
    engine.tick(4_000);
    expect(engine.snapshot().unlockDirection).not.toBeNull();
    const before = engine.snapshot();
    engine.tick(1_000);
    const during = engine.snapshot();
    expect(during.roundRemainingMs).toBe(before.roundRemainingMs);
    expect(during.targetRemainingMs).toBeLessThan(before.targetRemainingMs);
    expect(during.intrudingSpawnRemainingMs).toBeLessThan(before.intrudingSpawnRemainingMs);
    const direction = during.unlockDirection;
    const { handle, target: end } = unlockSliderPositions(direction!, 800, 600);
    engine.pointerDown(handle.x, handle.y);
    engine.pointerMove(end.x, end.y);
    expect(engine.pointerUp(end.x, end.y)).toBe(true);
    const unlocked = engine.snapshot();
    engine.tick(100);
    expect(engine.snapshot().roundRemainingMs).toBe(unlocked.roundRemainingMs - 100);
  });
  it('keeps the chamber clock paused by Chess when the Unlock Ritual prompt is cleared or removed', () => {
    const unlock = MODIFIER_REGISTRY.getHazard('PLEASE_UNLOCK_RITUAL')!;
    const engine = new RoundEngine(catalog, 'unlock-chess-pause-composition', { modifiers: [{ modifier: unlock, stacks: 1 }] });
    engine.startRound(800, 600, 'TECH');
    engine.setChamberClockPaused(true);
    engine.tick(4_000);
    expect(engine.snapshot().unlockDirection).not.toBeNull();
    engine.setModifiers([]);
    expect(engine.snapshot().unlockDirection).toBeNull();
    const held = engine.snapshot().roundRemainingMs;
    engine.tick(100);
    expect(engine.snapshot().roundRemainingMs).toBe(held);
    engine.setChamberClockPaused(false);
    engine.tick(100);
    expect(engine.snapshot().roundRemainingMs).toBe(held - 100);
  });
  it('warns with faint non-damaging Corralling lines before activation, then removes them after one second', () => {
    const coral = MODIFIER_REGISTRY.getHazard('CORAL_CORRALLING')!;
    const engine = new RoundEngine(catalog, 'coral-corralling-cadence', { modifiers: [{ modifier: coral, stacks: 1 }] });
    engine.startRound(800, 600, 'TECH');
    expect(engine.snapshot().coralLineY).toBeNull();
    engine.tick(2_490);
    expect(engine.snapshot().coralLineY).toBeNull();
    engine.tick(10);
    const warningLine = engine.snapshot().coralLine!;
    expect(warningLine.telegraphing).toBe(true);
    expect(warningLine.opacity).toBe(.3);
    const middle = { x: (warningLine.x1 + warningLine.x2) / 2, y: (warningLine.y1 + warningLine.y2) / 2 };
    expect(engine.isOnCoralLine(middle.x, middle.y)).toBe(false);
    engine.tick(500);
    expect(engine.snapshot().coralLine?.active).toBe(true);
    expect(engine.isOnCoralLine(middle.x, middle.y)).toBe(true);
    engine.tick(1_000);
    expect(engine.snapshot().coralLine).toBeNull();
  });
  it('allows horizontal and vertical Corralling lines, and unlocks diagonal lines at maximum stack', () => {
    const coral = MODIFIER_REGISTRY.getHazard('CORAL_CORRALLING')!;
    const seen = (stacks: number, prefix: string) => new Set(Array.from({ length: 40 }, (_, index) => {
      const engine = new RoundEngine(catalog, `${prefix}-${index}`, { modifiers: [{ modifier: coral, stacks }] });
      engine.startRound(800, 600, 'TECH');
      engine.tick(2_500);
      return engine.snapshot().coralLine?.orientation;
    }));
    const belowMax = seen(2, 'coral-orientation-two');
    expect(belowMax.has('HORIZONTAL')).toBe(true);
    expect(belowMax.has('VERTICAL')).toBe(true);
    expect(belowMax.has('DIAGONAL')).toBe(false);
    expect(seen(3, 'coral-orientation-three').has('DIAGONAL')).toBe(true);
  });
  it('uses tracked click accuracy for Machine Learning autoclicks and corruption', () => {
    const machine = MODIFIER_REGISTRY.getHazard('MACHINE_LEARNING')!;
    const accurate = new RoundEngine(catalog, 'machine-learning-accurate', {
      roundDurationMs: 60_000, shrinkDurationMs: 20_000, modifiers: [{ modifier: machine }],
    });
    accurate.startRound(800, 600, 'TECH');
    const firstTarget = accurate.snapshot().target!.id;
    accurate.tick(9_000);
    expect(accurate.snapshot().target?.id).not.toBe(firstTarget);

    const error = new RoundEngine(catalog, 'machine-learning-error', {
      roundDurationMs: 60_000, shrinkDurationMs: 20_000, modifiers: [{ modifier: machine }],
    });
    error.startRound(800, 600, 'TECH');
    error.clickAt(0, 0);
    const hearts = error.snapshot().hearts;
    error.tick(9_000);
    expect(error.snapshot().hearts).toBe(hearts - 1);
  });
  it('starts Machine Learning with a fresh stack-scaled evaluation interval each round', () => {
    const machine = MODIFIER_REGISTRY.getHazard('MACHINE_LEARNING')!;
    const engine = new RoundEngine(catalog, 'machine-learning-round-interval', { modifiers: [{ modifier: machine, stacks: 2 }] });
    engine.startRound(800, 600, 'TECH');
    const firstTarget = engine.snapshot().target!.id;
    engine.tick(7_499);
    expect(engine.snapshot().target?.id).toBe(firstTarget);
    engine.tick(1);
    expect(engine.snapshot().target?.id).not.toBe(firstTarget);
  });
  it('shows the Helping Bubble ring after its hover threshold and clears it on target excision', () => {
    const helping = MODIFIER_REGISTRY.getBoon('HELPING_BUBBLE')!;
    const engine = new RoundEngine(catalog, 'helping-bubble-hover', { modifiers: [{ modifier: helping, stacks: 2 }] });
    engine.startRound(800, 600, 'CTHULHU');
    let target = engine.snapshot().target!;
    engine.pointerMove(target.x, target.y);
    engine.tick(425);
    expect(engine.snapshot().target?.helpingRing).toBe(true);
    engine.clickAt(target.x, target.y);
    target = engine.snapshot().target!;
    expect(target.helpingRing).toBe(false);
  });
  it('runs Pop Helper at its one-second cadence and respects Clanker Think', () => {
    const helper = MODIFIER_REGISTRY.getBoon('POP_HELPER')!;
    const disabled = MODIFIER_REGISTRY.getHazard('CLANKER_THINK')!;
    const active = new RoundEngine(catalog, 'pop-helper-cadence', { modifiers: [{ modifier: helper }] });
    active.startRound(800, 600, 'CTHULHU');
    active.tick(1_000);
    expect(active.snapshot().target?.bubble).toBe(true);

    const blocked = new RoundEngine(catalog, 'pop-helper-disabled', { modifiers: [{ modifier: helper }, { modifier: disabled }] });
    blocked.startRound(800, 600, 'CTHULHU');
    const blockedTarget = blocked.snapshot().target!;
    blocked.tick(1_000);
    expect(blocked.snapshot().target?.id).toBe(blockedTarget.id);
    expect(blocked.snapshot().target?.bubble).toBeFalsy();
  });
  it('applies the ambient emoji delta as additional live entities', () => {
    const ambience = MODIFIER_REGISTRY.getHazard('ADDED_AMBIENCE')!;
    const baseline = new RoundEngine(catalog, 'added-ambience-count');
    baseline.startRound(800, 600, 'CTHULHU');
    const engine = new RoundEngine(catalog, 'added-ambience-count', { modifiers: [{ modifier: ambience }] });
    engine.startRound(800, 600, 'CTHULHU');
    expect(engine.snapshot().ambient.length).toBeGreaterThanOrEqual(baseline.snapshot().ambient.length + 5);
  });
  it('refills Added Ambience entities immediately across expiry cycles and permits 30+ active ambients', () => {
    const ambience = MODIFIER_REGISTRY.getHazard('ADDED_AMBIENCE')!;
    const config = { ...GAME_CONFIG, spawn: { ...GAME_CONFIG.spawn, ambientCount: 30, initialAmbientCount: 15, ambientLifetimeMinMs: 100, ambientLifetimeMaxMs: 101, ambientSpawnMinMs: 100_000, ambientSpawnMaxMs: 100_000, untiedAmbientPerTargetChance: 0 } } as unknown as GameConfig;
    const engine = new RoundEngine(catalog, 'added-ambience-continuous', { config, shrinkDurationMs: 10_000, modifiers: [{ modifier: ambience, stacks: 5 }] });
    engine.startRound(1_600, 1_000, 'HASTUR');
    const initial = engine.snapshot().ambient.length;
    expect(initial).toBeGreaterThanOrEqual(30);
    expect(initial).toBeLessThanOrEqual(55);
    engine.tick(101);
    const firstCycle = engine.snapshot().ambient.length;
    expect(firstCycle).toBeGreaterThanOrEqual(30);
    engine.tick(101);
    expect(engine.snapshot().ambient.length).toBeGreaterThanOrEqual(30);
    expect(ambientPopulationCap(30, 25, 0)).toBe(55);
    expect(ambientPopulationCap(30, 25, 3)).toBe(46);
    expect(ambientPopulationCap(Number.NaN, Number.NaN, -1)).toBe(0);
  });
  it('grants temporary Boons per intruder from Fool’s Boon and at each Rumpel expiry', () => {
    const grants: number[] = [];
    const fool = MODIFIER_REGISTRY.getBoon('FOOL_S_BOON')!;
    const engine = new RoundEngine(catalog, 'fools-boon-grants', {
      modifiers: [{ modifier: fool, stacks: 2 }],
      onTemporaryBoonGranted: (_id, count) => grants.push(count),
    });
    engine.startRound(800, 600, 'LILITH');
    expect(grants).toEqual([2, 2]);

    const expiryGrants: number[] = [];
    const rumpel = MODIFIER_REGISTRY.getBoon('RUMPEL_S_BARGAIN')!;
    const expiring = new RoundEngine(catalog, 'rumpel-expiry-grants', {
      shrinkDurationMs: 500, modifiers: [{ modifier: rumpel, stacks: 2 }],
      onTemporaryBoonGranted: (_id, count) => expiryGrants.push(count),
    });
    expiring.startRound(800, 600, 'LILITH');
    expiring.tick(500);
    expect(expiryGrants).toEqual([4]);
  });
  it('triggers Rumpel on clear once per entity even if the same resolution is observed again', () => {
    const grants: number[] = [];
    const rumpel = MODIFIER_REGISTRY.getBoon('RUMPEL_S_BARGAIN')!;
    const engine = new RoundEngine(catalog, 'rumpel-clear-once', {
      shrinkDurationMs: 50_000, modifiers: [{ modifier: rumpel, stacks: 2 }],
      onTemporaryBoonGranted: (_id, count) => grants.push(count),
    });
    engine.startRound(800, 600, 'TECH');
    const entityId = engine.snapshot().target!.id;
    const target = engine.snapshot().target!;
    engine.clickAt(target.x, target.y);
    expect(grants).toEqual([2]);
    const internals = engine as unknown as { triggerRumpelBargain: (id: string, activeIntruders: number) => void; pendingRumpelBoonGrants: number };
    internals.triggerRumpelBargain(entityId, 10);
    expect(internals.pendingRumpelBoonGrants).toBe(0);
    expect(grants).toEqual([2]);
  });
  it('applies Soul Tithe, Soul Tithe Debt, and Soul Ledger on real excisions', () => {
    const tithe = MODIFIER_REGISTRY.getBoon('SOUL_TITHE')!;
    const titheEngine = new RoundEngine(catalog, 'soul-tithe-cadence', { modifiers: [{ modifier: tithe }] });
    titheEngine.startRound(800, 600, 'TECH');
    const titheStart = titheEngine.snapshot().souls;
    for (let i = 0; i < 6; i += 1) { const target = titheEngine.snapshot().target!; titheEngine.clickAt(target.x, target.y); }
    expect(titheEngine.snapshot().souls - titheStart).toBe(7);

    const debt = MODIFIER_REGISTRY.getHazard('SOUL_TITHE_DEBT')!;
    const debtEngine = new RoundEngine(catalog, 'soul-tithe-debt-cadence', { modifiers: [{ modifier: debt }] });
    debtEngine.startRound(800, 600, 'TECH');
    const debtStart = debtEngine.snapshot().souls;
    for (let i = 0; i < 5; i += 1) { const target = debtEngine.snapshot().target!; debtEngine.clickAt(target.x, target.y); }
    expect(debtEngine.snapshot().souls - debtStart).toBe(4);

    const ledger = MODIFIER_REGISTRY.getBoon('SOUL_LEDGER')!;
    const ledgerEngine = new RoundEngine(catalog, 'soul-ledger-payout', { initialRemainingMs: 10, modifiers: [{ modifier: ledger, stacks: 2 }] });
    ledgerEngine.startRound(800, 600, 'TECH');
    const ledgerStart = ledgerEngine.snapshot().souls;
    for (let i = 0; i < 5; i += 1) { const target = ledgerEngine.snapshot().target!; ledgerEngine.clickAt(target.x, target.y); }
    ledgerEngine.tick(10);
    expect(ledgerEngine.snapshot().souls - ledgerStart).toBe(9);
  });
  it('routes Tithe Ledger skips into reserve and pays its G-scaled skip bonus', () => {
    const debt = MODIFIER_REGISTRY.getHazard('SOUL_TITHE_DEBT')!;
    const ledger = MODIFIER_REGISTRY.getBoon('SOUL_LEDGER')!;
    const bus = new EventBus();
    const awards: { amount: number; awardGroupId?: string }[] = [];
    const hooks: { synergyId: string; hook: string; groupStack: number }[] = [];
    bus.on('SOUL_AWARDED', event => awards.push(event));
    bus.on('SYNERGY_HOOK', event => hooks.push(event));
    const engine = new RoundEngine(catalog, 'tithe-ledger-live-hook', {
      initialRemainingMs: 5_000,
      eventBus: bus,
      modifiers: [{ modifier: debt }, { modifier: ledger }],
    });
    engine.startRound(800, 600, 'TECH');
    expect(engine.snapshot().activeSynergies).toContainEqual(expect.objectContaining({ id: 'TITHE_LEDGER', groupStack: 1 }));
    const start = engine.snapshot().souls;
    for (let index = 0; index < 12; index += 1) {
      const target = engine.snapshot().target!;
      engine.clickAt(target.x, target.y);
      engine.tick(201);
    }
    engine.tick(3_000);
    expect(engine.snapshot().souls - start).toBeGreaterThan(0);
    expect(hooks).toEqual(expect.arrayContaining([expect.objectContaining({ synergyId: 'TITHE_LEDGER', hook: 'soul-skip', groupStack: 1 })]));
    expect(awards).toContainEqual({ amount: 1, awardGroupId: 'TITHE_LEDGER' });
    expect(awards).toContainEqual({ amount: 6, awardGroupId: 'SOUL_LEDGER' });
  });
  it('generates permanent Blights on target expiry from Fool’s Blight stacks', () => {
    const generated: number[] = [];
    const fool = MODIFIER_REGISTRY.getHazard('FOOL_S_BLIGHT')!;
    const engine = new RoundEngine(catalog, 'fools-blight-generation', {
      shrinkDurationMs: 500, modifiers: [{ modifier: fool, stacks: 2 }],
      onPermanentBlightGenerated: count => generated.push(count),
    });
    engine.startRound(800, 600, 'TECH');
    engine.tick(500);
    expect(generated).toEqual([2]);
  });
  it('moves the single Nya-rnball projectile during an active round', () => {
    const yarnball = MODIFIER_REGISTRY.getBoon('NYA_RN_BALL')!;
    const engine = new RoundEngine(catalog, 'nya-rnball-motion', { modifiers: [{ modifier: yarnball, stacks: 2 }] });
    engine.startRound(800, 600, 'CTHULHU');
    const before = engine.snapshot().yarnball!;
    engine.tick(1_000);
    const after = engine.snapshot().yarnball!;
    expect(after.x !== before.x || after.y !== before.y).toBe(true);
  });
  it('applies scanner flash and update-delay deltas from modifier stacks', () => {
    const flash = MODIFIER_REGISTRY.getBoon('CALIBRATION_FLASH')!;
    const delay = MODIFIER_REGISTRY.getHazard('STATIC_FLICKER')!;
    const engine = new RoundEngine(catalog, 'scanner-modifier-deltas', {
      modifiers: [{ modifier: flash, stacks: 2 }, { modifier: delay, stacks: 1 }],
    });
    engine.startRound(800, 600, 'TECH');
    expect(engine.snapshot().scannerVisible).toBe(false);
    engine.tick(250);
    expect(engine.snapshot().scannerVisible).toBe(true);
    engine.tick(GAME_CONFIG.spotDifference.scannerFlashMs + 150);
    expect(engine.snapshot().scannerVisible).toBe(true);
    engine.tick(GAME_CONFIG.spotDifference.scannerFlashMs + 150 + 951);
    expect(engine.snapshot().scannerVisible).toBe(false);
  });
  it('doubles the active scanner flash window in category mode while image mode keeps the base window', () => {
    const staticFlicker = MODIFIER_REGISTRY.getHazard('STATIC_FLICKER')!;
    const calibration = MODIFIER_REGISTRY.getBoon('CALIBRATION_FLASH')!;
    const category = new RoundEngine(catalog, 'category-flash-double', { modifiers: [{ modifier: staticFlicker }, { modifier: calibration, stacks: 2 }] });
    const image = new RoundEngine(catalog, 'image-flash-base', { modifiers: [{ modifier: calibration, stacks: 2 }] });
    category.startRound(800, 600, 'TECH');
    image.startRound(800, 600, 'TECH');
    const imageWindowMs = GAME_CONFIG.spotDifference.scannerFlashMs + 300;
    category.tick(imageWindowMs + 1);
    image.tick(imageWindowMs + 1);
    expect(category.snapshot().scannerVisible).toBe(true);
    expect(image.snapshot().scannerVisible).toBe(false);
    category.tick(imageWindowMs + 201);
    expect(category.snapshot().scannerVisible).toBe(false);
  });
  it('can initialize a Homecoming round with only 50 seconds remaining', () => {
    const engine = new RoundEngine(catalog, 'homecoming-last-fifty', { roundDurationMs: GAME_CONFIG.gauntlet.durationMs, initialRemainingMs: GAME_CONFIG.bossRound.phase2RemainingMs, roundNumber: 4 });
    engine.startRound(800, 600, 'HASTUR');
    expect(engine.snapshot().roundNumber).toBe(4);
    expect(engine.snapshot().roundRemainingMs).toBe(GAME_CONFIG.bossRound.phase2RemainingMs);
  });
  it('starts with one target and ambient field entities, awards Souls, and advances the target', () => {
    const engine = new RoundEngine(catalog, 'round-seed');
    engine.startRound(800, 600, 'LILITH');
    const before = engine.snapshot();
    expect(before.status).toBe('ACTIVE');
    expect(before.target).not.toBeNull();
    expect(before.ambient.length).toBeGreaterThanOrEqual(GAME_CONFIG.spawn.initialAmbientCount);
    expect(before.additionalTargets).toHaveLength(1);
    expect(before.ambient.some((entity) => entity.ambientCopyOfEntityId)).toBe(true);
    engine.clickAt(before.target!.x, before.target!.y);
    const after = engine.snapshot();
    expect(after.souls).toBe(11);
    expect(after.target?.id).not.toBe(before.target?.id);
  });

  it('keeps Fecundity ambient copies untied to their source and to target-pair resolution', () => {
    const engine = new RoundEngine(catalog, 'ambient-copy-lifecycle');
    engine.startRound(800, 600, 'LILITH');
    const before = engine.snapshot();
    const ambientCopy = before.ambient.find((entity) => entity.ambientCopyOfEntityId)!;
    const sourceId = ambientCopy.ambientCopyOfEntityId!;
    const targetIds = [before.target!.id, ...before.additionalTargets.map((target) => target.id)];

    engine.clickAt(before.target!.x, before.target!.y);
    const survivingTarget = engine.snapshot().target!;
    engine.clickAt(survivingTarget.x, survivingTarget.y);

    const after = engine.snapshot();
    expect(after.ambient.some((entity) => entity.id === ambientCopy.id)).toBe(true);
    expect(after.ambient.some((entity) => entity.id === sourceId)).toBe(true);
    expect(after.target?.id).not.toBe(targetIds[0]);
  });

  it('spawns independent untied ambient entities alongside advancing targets', () => {
    let independentSpawnObserved = false;
    for (let seed = 0; seed < 40 && !independentSpawnObserved; seed += 1) {
      const engine = new RoundEngine(catalog, `untied-ambient-${seed}`);
      engine.startRound(800, 600, 'HASTUR');
      const before = engine.snapshot();
      const ambientIds = before.ambient.map((entity) => entity.id);
      engine.clickAt(before.target!.x, before.target!.y);
      const after = engine.snapshot();
      if (after.ambient.length > before.ambient.length) {
        expect(after.ambient.some((entity) => ambientIds.includes(entity.id))).toBe(true);
        expect(after.target?.id).not.toBe(before.target?.id);
        independentSpawnObserved = true;
      }
    }
    expect(independentSpawnObserved).toBe(true);
  });

  it.each([
    ['a boss encounter', { roundDurationMs: GAME_CONFIG.bossRound.durationMs, shrinkDurationMs: GAME_CONFIG.bossRound.intruderShrinkMs, bossPhase: (): number => 1 }],
    ['Homecoming', { roundDurationMs: GAME_CONFIG.gauntlet.durationMs, shrinkDurationMs: GAME_CONFIG.gauntlet.intruderShrinkMs, bossPhase: (): number => 1, homecoming: true }],
  ])('continues spawning untied ambient emojis with targets in %s outside Lilith', (_label, options) => {
    const engine = new RoundEngine(catalog, `ambient-outside-lilith-${_label}`, options);
    engine.startRound(800, 600, 'HASTUR');
    const before = engine.snapshot();
    engine.tick(GAME_CONFIG.spawn.ambientSpawnMaxMs);
    const after = engine.snapshot();
    expect(after.target?.id).toBe(before.target?.id);
    expect(after.ambient.length).toBeGreaterThan(before.ambient.length);
    expect(after.ambient.every((entity) => entity.role === 'AMBIENT' && !entity.ambientCopyOfEntityId)).toBe(true);
  });

  it('grows ambient emojis and removes them after 6–8 seconds without a heart penalty', () => {
    const engine = new RoundEngine(catalog, 'ambient-growth-seed', { shrinkDurationMs: 10_000 });
    engine.startRound(800, 600, 'HASTUR');
    const start = engine.snapshot();
    const originalIds = start.ambient.map((entity) => entity.id);
    expect(start.ambient.every((entity) => entity.visualScale === 1)).toBe(true);

    engine.tick(5_999);
    const originalAmbient = engine.snapshot().ambient.filter((entity) => originalIds.includes(entity.id));
    expect(originalAmbient).toHaveLength(originalIds.length);
    expect(originalAmbient.every((entity) => entity.visualScale > 1 && entity.visualScale < 2)).toBe(true);

    engine.tick(2_001);
    expect(engine.snapshot().ambient.some((entity) => originalIds.includes(entity.id))).toBe(false);
    expect(engine.snapshot().hearts).toBe(start.hearts);
    expect(engine.snapshot().target?.id).toBe(start.target?.id);
  });

  it('grows intruders and their hitboxes for the configured expiry window', () => {
    const engine = new RoundEngine(catalog, 'intruder-growth-seed', { shrinkDurationMs: 4_000 });
    engine.startRound(8_000, 6_000, 'HASTUR');
    const target = engine.snapshot().target!;
    const grownX = target.x + target.size * 0.7;
    expect(target.visualScale).toBe(1);
    engine.clickAt(grownX, target.y);
    expect(engine.snapshot().target?.id).toBe(target.id);

    engine.tick(2_000);
    expect(engine.snapshot().target?.visualScale).toBe(1.5);
    engine.clickAt(grownX, target.y);
    const next = engine.snapshot();
    expect(next.target?.id).not.toBe(target.id);
    expect(next.target?.visualScale).toBe(1);

    engine.tick(3_999);
    expect(engine.snapshot().target?.id).toBe(next.target?.id);
    expect(engine.snapshot().target?.visualScale).toBeCloseTo(2);
    engine.tick(1);
    expect(engine.snapshot().target?.id).not.toBe(next.target?.id);
    expect(engine.snapshot().hearts).toBe(next.hearts - 1);
  });

  it('shows both halves of the field for the Technology cult', () => {
    const engine = new RoundEngine(catalog, 'tech-split-seed');
    engine.startRound(800, 600, 'TECH');
    expect(engine.snapshot().splitField).toBe(true);
    expect(engine.snapshot().scannerClue).toBe('COLOR');
  });

  it('grants monochrome leeway only for a lookalike matching the active God-Machine target', () => {
    const variants: EmojiEntity[] = [
      { ...catalog[0]!, hexcode: '1F44B', character: '👍' },
      { ...catalog[1]!, hexcode: '1F44B-1F3FD', character: '👍🏽' },
    ];
    const engine = new RoundEngine(variants, 'god-machine-target-lookalike', { bossPhase: () => 2, isGodMachineBoss: () => true });
    engine.startRound(800, 600, 'TECH');
    const before = engine.snapshot();
    const lookalike = before.ambient.find((entity) => entity.emoji.hexcode !== before.target!.emoji.hexcode)!;
    engine.clickAt(lookalike.x, lookalike.y);
    const after = engine.snapshot();
    expect(after.hearts).toBe(before.hearts);
    expect(after.targetRemainingMs).toBe(before.targetRemainingMs - 100);
  });

  it('applies Monochrome Lens to the God-Machine boss effect even when TECH is not in the active cult stack', () => {
    const variants: EmojiEntity[] = [
      { ...catalog[0]!, hexcode: '1F44B', character: '👍' },
      { ...catalog[1]!, hexcode: '1F44B-1F3FD', character: '👍🏽' },
    ];
    const lens = MODIFIER_REGISTRY.getBoon('MONOCHROME_LENS')!;
    const engine = new RoundEngine(variants, 'monochrome-lens-god-machine-boss', {
      bossPhase: () => 2, isGodMachineBoss: () => true, modifiers: [{ modifier: lens, stacks: 1 }],
    });
    engine.startRound(800, 600, 'CTHULHU');
    const before = engine.snapshot();
    const lookalike = before.ambient.find(entity => entity.emoji.hexcode !== before.target!.emoji.hexcode)!;
    engine.clickAt(lookalike.x, lookalike.y);
    expect(engine.snapshot().hearts).toBe(before.hearts);
    expect(engine.snapshot().targetRemainingMs).toBe(before.targetRemainingMs - 50);
  });

  it('charges a Heart for a monochrome lookalike that does not match the active target', () => {
    const variants: EmojiEntity[] = [
      { ...catalog[0]!, hexcode: '1F44B', character: '👍' },
      { ...catalog[1]!, hexcode: '1F44B-1F3FD', character: '👍🏽' },
      { ...catalog[2]!, hexcode: '1F44B-1F3FE', character: '👍🏾' },
      { ...catalog[3]!, hexcode: '1F44B-1F3FF', character: '👍🏿' },
      { ...catalog[4]!, hexcode: '1F44D', character: '👎' },
      { ...catalog[5]!, hexcode: '1F44D-1F3FD', character: '👎🏽' },
      { ...catalog[6]!, hexcode: '1F44D-1F3FE', character: '👎🏾' },
      { ...catalog[7]!, hexcode: '1F44D-1F3FF', character: '👎🏿' },
    ];
    let selected: { engine: RoundEngine; before: ReturnType<RoundEngine['snapshot']>; lookalike: NonNullable<ReturnType<RoundEngine['snapshot']>['ambient'][number]> } | undefined;
    for (let seed = 0; seed < 50 && !selected; seed += 1) {
      const engine = new RoundEngine(variants, `god-machine-nontarget-${seed}`, { bossPhase: () => 2, isGodMachineBoss: () => true });
      engine.startRound(800, 600, 'TECH');
      const before = engine.snapshot();
      const targetBase = before.target!.emoji.hexcode.split('-')[0];
      const lookalike = before.ambient.find((entity) => entity.emoji.hexcode !== before.target!.emoji.hexcode
        && entity.emoji.hexcode.split('-')[0] !== targetBase);
      if (lookalike) selected = { engine, before, lookalike };
    }
    expect(selected).toBeDefined();
    selected!.engine.clickAt(selected!.lookalike.x, selected!.lookalike.y);
    expect(selected!.engine.snapshot().hearts).toBe(selected!.before.hearts - 1);
    expect(selected!.engine.snapshot().targetRemainingMs).toBe(selected!.before.targetRemainingMs);
  });

  it('keeps taxonomy clues for EyeSpy and OddOut while standard rounds use the icon scanner', () => {
    for (const cult of ['NYARLATHOTEP', 'HASTUR'] as const) {
      const engine = new RoundEngine(catalog, `scanner-${cult}`);
      engine.startRound(800, 600, cult);
      expect(engine.snapshot().scannerUsesTaxonomy).toBe(true);
    }
    const standard = new RoundEngine(catalog, 'scanner-icon');
    standard.startRound(800, 600, 'LILITH');
    expect(standard.snapshot().scannerUsesTaxonomy).toBe(false);
  });

  it('keeps OddOut ambient entities on all scanner categories and decoys on two randomized categories', () => {
    const engine = new RoundEngine(oddOutCatalog, 'oddout-ambient-seed');
    engine.startRound(800, 600, 'HASTUR');
    const first = engine.snapshot();
    const firstClues = first.scannerOddOutClues!;
    const originalIds = new Set(first.ambient.map((entity) => entity.id));
    const firstAmbients = first.ambient.filter(entity => !entity.oddOutDecoy);
    const firstDecoys = first.ambient.filter(entity => entity.oddOutDecoy);
    expect(firstAmbients.length).toBeGreaterThan(0);
    expect(firstAmbients.every((entity) => entity.emoji.primaryCategories.includes(firstClues.main)
      && entity.emoji.subCategories.includes(firstClues.sub)
      && entity.emoji.colorCategories.includes(firstClues.color))).toBe(true);
    expect(firstDecoys.length).toBeGreaterThan(0);
    expect(firstDecoys.every(entity => oddOutCategoryOverlapCount(entity.emoji, firstClues) === 2)).toBe(true);

    engine.clickAt(first.target!.x, first.target!.y);
    const next = engine.snapshot();
    expect(next.ambient.some((entity) => originalIds.has(entity.id))).toBe(true);
    const nextClues = next.scannerOddOutClues!;
    engine.tick(GAME_CONFIG.spawn.ambientSpawnMaxMs);
    const afterSpawn = engine.snapshot();
    const newEntities = afterSpawn.ambient.filter((entity) => !originalIds.has(entity.id));
    expect(newEntities.length).toBeGreaterThan(0);
    expect(newEntities.filter(entity => !entity.oddOutDecoy).every((entity) => entity.emoji.primaryCategories.includes(nextClues.main)
      && entity.emoji.subCategories.includes(nextClues.sub)
      && entity.emoji.colorCategories.includes(nextClues.color))).toBe(true);
    expect(newEntities.filter(entity => entity.oddOutDecoy).every(entity => oddOutCategoryOverlapCount(entity.emoji, nextClues) === 2)).toBe(true);
  });
  it('narrows OddOut decoys to one randomized scanner category with Narrowed Decoy Tuning', () => {
    const blight = MODIFIER_REGISTRY.getHazard('NARROWED_DECOY_TUNING')!;
    const engine = new RoundEngine(oddOutCatalog, 'oddout-one-category-decoy', { modifiers: [{ modifier: blight, stacks: 1 }] });
    engine.startRound(800, 600, 'HASTUR');
    const state = engine.snapshot();
    const clues = state.scannerOddOutClues!;
    const decoys = state.ambient.filter(entity => entity.oddOutDecoy);
    expect(decoys.length).toBeGreaterThan(0);
    expect(decoys.every(entity => oddOutCategoryOverlapCount(entity.emoji, clues) === 1)).toBe(true);
    expect(state.ambient.filter(entity => !entity.oddOutDecoy).every(entity => oddOutCategoryOverlapCount(entity.emoji, clues) === 3)).toBe(true);
  });
  it('splits the field for Directional Indication only at x2', () => {
    const modifier = MODIFIER_REGISTRY.getHazard('DIRECTIONAL_INDICATION')!;
    const one = new RoundEngine(catalog, 'directional-indication-x1', { modifiers: [{ modifier, stacks: 1 }] });
    one.startRound(800, 600, 'LILITH');
    expect(one.snapshot().splitField).toBe(false);
    expect(one.snapshot().target?.side).toBeUndefined();
    const two = new RoundEngine(catalog, 'directional-indication-x2', { modifiers: [{ modifier, stacks: 2 }] });
    two.startRound(800, 600, 'LILITH');
    expect(two.snapshot().splitField).toBe(true);
    expect(['LEFT', 'RIGHT']).toContain(two.snapshot().target?.side);
  });

  it('charges Hearts for current OddOut decoys and deducts 100ms from the target window for previous categories', () => {
    let seed = '';
    for (let attempt = 0; attempt < 50 && !seed; attempt += 1) {
      const candidateSeed = `oddout-ambient-seed-${attempt}`;
      const candidate = new RoundEngine(oddOutCatalog, candidateSeed);
      candidate.startRound(8_000, 6_000, 'HASTUR');
      const before = candidate.snapshot();
      candidate.clickAt(before.target!.x, before.target!.y);
      if (JSON.stringify(before.scannerOddOutClues) !== JSON.stringify(candidate.snapshot().scannerOddOutClues)) seed = candidateSeed;
    }
    expect(seed).not.toBe('');
    const engine = new RoundEngine(oddOutCatalog, seed);
    engine.startRound(8_000, 6_000, 'HASTUR');
    const first = engine.snapshot();
    const currentCategoryAmbients = first.ambient.filter(entity => !entity.oddOutDecoy);
    const clusterMember = currentCategoryAmbients[0]!;
    const ambient = currentCategoryAmbients[1]!;
    const lingeringAmbient = first.ambient.at(-1)!;

    engine.clickAt(clusterMember.x, clusterMember.y);
    expect(engine.snapshot().hearts).toBe(first.hearts - 1);
    engine.clickAt(ambient.x, ambient.y);
    expect(engine.snapshot().hearts).toBe(first.hearts - 2);
    expect(engine.snapshot().targetRemainingMs).toBe(first.targetRemainingMs);

    engine.clickAt(first.target!.x, first.target!.y);
    const next = engine.snapshot();
    expect(next.scannerOddOutClues).not.toEqual(first.scannerOddOutClues);
    engine.clickAt(lingeringAmbient.x, lingeringAmbient.y);

    const result = engine.snapshot();
    expect(result.hearts).toBe(next.hearts);
    expect(result.targetRemainingMs).toBe(next.targetRemainingMs - 100);
    expect(result.roundRemainingMs).toBe(next.roundRemainingMs);
    expect(result.ambient.some((entity) => entity.id === lingeringAmbient.id)).toBe(false);
  });

  it('mirrors ambient emojis across the center line and keeps target copies on their chosen side', () => {
    const engine = new RoundEngine(catalog, 'split-placement-seed', { cultStack: ['TECH', 'LILITH'] });
    engine.startRound(800, 600, 'TECH');
    const state = engine.snapshot();
    expect(state.ambient.length).toBeGreaterThanOrEqual(2 * GAME_CONFIG.spawn.initialAmbientCount);
    expect(state.ambient.length % 2).toBe(0);
    for (const ambient of state.ambient) {
      const mirror = state.ambient.find((entity) => entity.side !== ambient.side
        && entity.emoji.hexcode === ambient.emoji.hexcode && entity.x === 800 - ambient.x);
      expect(mirror).toMatchObject({ y: ambient.y, size: ambient.size, visualScale: ambient.visualScale });
    }
    expect(state.target?.side).toBeDefined();
    expect(state.additionalTargets).toHaveLength(1);
    expect(state.additionalTargets[0]?.side).toBe(state.target?.side);
    const allTargets = [state.target!, ...state.additionalTargets];
    for (const target of allTargets) {
      if (target.side === 'LEFT') expect(target.x + target.size / 2).toBeLessThanOrEqual(400);
      else expect(target.x - target.size / 2).toBeGreaterThanOrEqual(400);
    }

    engine.resizeField(1_000, 600);
    engine.tick(GAME_CONFIG.spawn.ambientSpawnMaxMs);
    const resized = engine.snapshot();
    for (const ambient of resized.ambient) {
      const mirror = resized.ambient.find((entity) => entity.side !== ambient.side
        && entity.emoji.hexcode === ambient.emoji.hexcode && Math.abs(entity.x + ambient.x - 1_000) < 0.001);
      expect(mirror).toMatchObject({ y: ambient.y, size: ambient.size, visualScale: ambient.visualScale });
    }
    for (const target of [resized.target!, ...resized.additionalTargets]) {
      if (target.side === 'LEFT') expect(target.x + target.size / 2).toBeLessThanOrEqual(500);
      else expect(target.x - target.size / 2).toBeGreaterThanOrEqual(500);
    }
  });

  it('removes both mirror copies for one ambient misclick in Spot the Difference', () => {
    const engine = new RoundEngine(catalog, 'mirrored-ambient-click', { cultStack: ['TECH'] });
    engine.startRound(8_000, 6_000, 'TECH');
    const before = engine.snapshot();
    expect(before.additionalTargets).toEqual([]);
    const ambient = before.ambient[0]!;
    const mirror = before.ambient[1]!;
    engine.clickAt(mirror.x, mirror.y);
    const after = engine.snapshot();
    expect(after.hearts).toBe(before.hearts - 1);
    expect(after.ambient.some((entity) => entity.id === ambient.id || entity.id === mirror.id)).toBe(false);
  });

  it('gives targets and ambient emojis similar, slightly varied sizes', () => {
    const engine = new RoundEngine(catalog, 'size-variance-seed');
    engine.startRound(800, 600, 'TECH');
    const targetSizes: number[] = [];
    for (let index = 0; index < 20; index += 1) {
      const target = engine.snapshot().target!;
      targetSizes.push(target.size);
      engine.clickAt(target.x, target.y);
      const ambientSizes = engine.snapshot().ambient.map((entity) => entity.size);
      expect(ambientSizes.every((size) => size >= 31 && size <= 41)).toBe(true);
    }
    expect(targetSizes.every((size) => size >= 32 && size <= 40)).toBe(true);
    expect(new Set(targetSizes).size).toBeGreaterThan(1);
    expect(new Set(engine.snapshot().ambient.map((entity) => entity.size)).size).toBeGreaterThan(1);
  });

  it('charges a Heart for an ambient click, leaves a blank miss harmless, and ends at zero Hearts', () => {
    const ending = vi.fn();
    const engine = new RoundEngine(catalog, 'misclick-seed', { onEnding: ending });
    engine.startRound(800, 600, 'HASTUR');
    const missStart = engine.snapshot();
    engine.clickAt(0, 0);
    expect(engine.snapshot().hearts).toBe(GAME_CONFIG.hearts.max);

    let state = engine.snapshot();
    for (let hit = 0; hit < GAME_CONFIG.hearts.max; hit += 1) {
      const ambient = state.ambient.find((entity) => Math.abs(entity.x - state.target!.x) >= (entity.size + state.target!.size) / 2
        || Math.abs(entity.y - state.target!.y) >= (entity.size + state.target!.size) / 2);
      expect(ambient).toBeDefined();
      engine.clickAt(ambient!.x, ambient!.y);
      state = engine.snapshot();
    }
    expect(state.hearts).toBe(0);
    expect(state.status).toBe('BAD_END');
    expect(ending).toHaveBeenCalledWith('BAD_END');
    expect(missStart.status).toBe('ACTIVE');
  });

  it('expires targets for one Heart and completes when the round timer reaches zero', () => {
    const engine = new RoundEngine(catalog, 'expiry-seed');
    engine.startRound(800, 600);
    engine.tick(GAME_CONFIG.standardRound.intruderShrinkMs);
    expect(engine.snapshot().hearts).toBe(GAME_CONFIG.hearts.max - 1);
    expect(engine.snapshot().target).not.toBeNull();

    const survivor = new RoundEngine(catalog, 'survivor-seed');
    survivor.startRound(800, 600);
    for (let elapsed = 0; elapsed < GAME_CONFIG.standardRound.durationMs; elapsed += 1_000) {
      const target = survivor.snapshot().target;
      expect(target).not.toBeNull();
      survivor.clickAt(target!.x, target!.y);
      survivor.tick(1_000);
      if (survivor.snapshot().status !== 'ACTIVE') break;
    }
    expect(survivor.snapshot().status).toBe('COMPLETE');
  });

  it('spawns Fecundity as a two-copy pair with one shared expiry and revokes Souls already earned by that pair', () => {
    const engine = new RoundEngine(catalog, 'fecundity-seed');
    engine.startRound(800, 600, 'LILITH');
    const pair = engine.snapshot();
    expect(pair.additionalTargets).toHaveLength(1);
    expect(pair.target?.emoji.hexcode).toBe(pair.additionalTargets[0]?.emoji.hexcode);
    engine.clickAt(pair.target!.x, pair.target!.y);
    expect(engine.snapshot().souls).toBe(11);
    expect(engine.snapshot().target).not.toBeNull();
    expect(engine.snapshot().additionalTargets).toHaveLength(0);
    engine.tick(GAME_CONFIG.standardRound.intruderShrinkMs);
    expect(engine.snapshot().souls).toBe(10);
    expect(engine.snapshot().hearts).toBe(GAME_CONFIG.hearts.max - 1);
    expect(engine.snapshot().additionalTargets).toHaveLength(1);
  });

  it("adds distinct Loki target emojis in EyeSpy and advances after their excision", () => {
    const loki = MODIFIER_REGISTRY.getHazard('LOKI_S_2_CENTS')!;
    const engine = new RoundEngine(catalog, 'loki-copies', { modifiers: [{ modifier: loki, stacks: 2 }] });
    engine.startRound(800, 600, 'NYARLATHOTEP');
    const initial = engine.snapshot();
    expect(initial.targets).toHaveLength(6); // primary, the activated Fecundity copy, plus two per Loki stack
    expect(new Set(initial.targets.map(target => target.emoji.hexcode)).size).toBe(initial.targets.length);
    for (const target of initial.targets) engine.clickAt(target.x, target.y);
    const next = engine.snapshot();
    expect(next.status).toBe('ACTIVE');
    expect(next.target).not.toBeNull();
    expect(Number.isFinite(next.targetRemainingMs)).toBe(true);
    const beforeTick = next.roundRemainingMs;
    engine.tick(100);
    expect(engine.snapshot().roundRemainingMs).toBe(beforeTick - 100);
  });

  it.each(['HASTUR', 'TECH', 'NYARLATHOTEP'] as const)('keeps Fecundity/Loki target copies distinct and mode-valid in %s', cult => {
    const loki = MODIFIER_REGISTRY.getHazard('LOKI_S_2_CENTS')!;
    const engine = new RoundEngine(cult === 'HASTUR' ? oddOutCatalog : catalog, `distinct-mode-copies-${cult}`, {
      modifiers: [{ modifier: loki, stacks: 1 }], cultStack: ['LILITH', cult],
    });
    engine.startRound(1_200, 800, cult);
    const state = engine.snapshot();
    expect(state.targets.length).toBeGreaterThan(1);
    expect(new Set(state.targets.map(target => target.emoji.hexcode)).size).toBe(state.targets.length);
    if (cult === 'HASTUR') {
      const clues = state.scannerOddOutClues!;
      expect(state.targets.every(target => !target.emoji.primaryCategories.includes(clues.main)
        && !target.emoji.subCategories.includes(clues.sub)
        && !target.emoji.colorCategories.includes(clues.color))).toBe(true);
    }
    if (cult === 'TECH') expect(state.targets.every(target => target.side === state.target?.side)).toBe(true);
    if (cult === 'NYARLATHOTEP') expect(state.scannerUsesTaxonomy).toBe(true);
  });

  it('spawns distinct Intruding Intruders with one shared timer and additive round-time bonuses', () => {
    const modifier = MODIFIER_REGISTRY.getHazard('INTRUDING_INTRUDERS')!;
    const engine = new RoundEngine(distinctIntruderCatalog, 'intruding-intruders-runtime', { modifiers: [{ modifier, stacks: 3 }] });
    engine.startRound(1_200, 800, 'NYARLATHOTEP');
    const snapshot = engine.snapshot();
    expect(snapshot.targets).toHaveLength(4);
    expect(new Set(snapshot.targets.map(entity => entity.emoji.hexcode)).size).toBe(4);
    expect(new Set(snapshot.targets.map(entity => entity.emoji.annotation)).size).toBe(4);
    for (const pick of ['primaryCategories', 'subCategories', 'colorCategories'] as const) {
      expect(new Set(snapshot.targets.map(entity => entity.emoji[pick][0])).size).toBe(4);
    }
    expect(snapshot.targetRemainingMs).toBe(GAME_CONFIG.standardRound.intruderShrinkMs + 3_000);
    expect(snapshot.roundRemainingMs).toBe(GAME_CONFIG.standardRound.durationMs + 3_000);
  });

  it('advances independent Intruding Intruder, OddOut group, and Double Agent spawn timers across target excision', () => {
    const loadout = ['INTRUDING_INTRUDERS', 'ADDITION', 'DOUBLE_AGENT'].map(id => ({ modifier: MODIFIER_REGISTRY.getHazard(id)!, stacks: 1 }));
    const engine = new RoundEngine(oddOutCatalog, 'independent-auxiliary-spawn-timers', { modifiers: loadout, cultStack: ['HASTUR'] });
    engine.startRound(1_200, 800, 'HASTUR');
    const initial = engine.snapshot();
    expect(initial.intrudingSpawnRemainingMs).toBe(initial.targetRemainingMs);
    expect(initial.oddOutSpawnRemainingMs).toBe(initial.targetRemainingMs);
    expect(initial.doubleAgentSpawnRemainingMs).toBe(initial.targetRemainingMs);
    engine.tick(1_500);
    const advanced = engine.snapshot();
    expect(advanced.intrudingSpawnRemainingMs).toBe(initial.intrudingSpawnRemainingMs - 1_500);
    expect(advanced.oddOutSpawnRemainingMs).toBe(initial.oddOutSpawnRemainingMs - 1_500);
    expect(advanced.doubleAgentSpawnRemainingMs).toBe(initial.doubleAgentSpawnRemainingMs - 1_500);
    const targets = [...advanced.targets];
    for (const target of targets) engine.clickAt(target.x, target.y);
    const afterCycle = engine.snapshot();
    expect(afterCycle.target?.id).not.toBe(initial.target?.id);
    expect(afterCycle.intrudingSpawnRemainingMs).toBe(advanced.intrudingSpawnRemainingMs);
    expect(afterCycle.oddOutSpawnRemainingMs).toBe(advanced.oddOutSpawnRemainingMs);
    expect(afterCycle.doubleAgentSpawnRemainingMs).toBe(advanced.doubleAgentSpawnRemainingMs);
    expect([afterCycle.intrudingSpawnRemainingMs, afterCycle.oddOutSpawnRemainingMs, afterCycle.doubleAgentSpawnRemainingMs].every(value => Number.isFinite(value) && value >= 0)).toBe(true);
    const beforeScheduledWave = afterCycle.targets.length;
    engine.tick(afterCycle.intrudingSpawnRemainingMs);
    const scheduledWave = engine.snapshot();
    expect(scheduledWave.targets.length).toBeGreaterThan(beforeScheduledWave);
    expect(scheduledWave.intrudingSpawnRemainingMs).toBe(initial.intrudingSpawnRemainingMs);
    expect(scheduledWave.oddOutSpawnRemainingMs).toBe(initial.oddOutSpawnRemainingMs);
    expect(scheduledWave.doubleAgentSpawnRemainingMs).toBe(initial.doubleAgentSpawnRemainingMs);
    engine.tick(scheduledWave.roundRemainingMs);
    const ended = engine.snapshot();
    expect(ended.status).toBe('COMPLETE');
    expect([ended.intrudingSpawnRemainingMs, ended.oddOutSpawnRemainingMs, ended.doubleAgentSpawnRemainingMs]).toEqual([0, 0, 0]);
  });

  it('keeps OddOut shared-category clues on every EyeSpy scanner target', () => {
    const intruders = MODIFIER_REGISTRY.getHazard('INTRUDING_INTRUDERS')!;
    const engine = new RoundEngine(oddOutCatalog, 'isolated-scanner-mechanics', {
      cultStack: ['HASTUR', 'NYARLATHOTEP'], modifiers: [{ modifier: intruders, stacks: 1 }],
    });
    engine.startRound(1_200, 800, 'HASTUR');
    const scanners = engine.snapshot().targets;

    expect(scanners).toHaveLength(2);
    expect(scanners.map(target => target.scannerMechanics)).toEqual([['OddOut', 'EyeSpy'], ['OddOut', 'EyeSpy']]);
    expect(scanners[0]!.scannerMechanics).not.toBe(scanners[1]!.scannerMechanics);
    expect(engine.snapshot().scannerOddOutClues).not.toBeNull();
    expect(scanners.every(target => target.scannerMechanics?.includes('EyeSpy') && engine.snapshot().modeComposition.scannerLayer === 'EyeSpy'
      && engine.snapshot().modeComposition.targetLayer === 'OddOut')).toBe(true);
  });

  it('keeps the shared timer advancing as Intruding Intruders are excised one by one', () => {
    const modifier = MODIFIER_REGISTRY.getHazard('INTRUDING_INTRUDERS')!;
    const engine = new RoundEngine(distinctIntruderCatalog, 'intruding-intruders-excision', { modifiers: [{ modifier }] });
    engine.startRound(1_200, 800, 'LILITH');
    const initial = engine.snapshot();
    const primaryId = initial.target!.id;
    const intruder = initial.additionalTargets.find(target => target.emoji.hexcode !== initial.target!.emoji.hexcode)!;
    expect(intruder).toBeDefined();

    engine.clickAt(intruder.x, intruder.y);
    const afterIntruder = engine.snapshot();
    expect(afterIntruder.souls).toBe(initial.souls + 1);
    expect(afterIntruder.target?.id).toBe(primaryId);
    expect(afterIntruder.targetRemainingMs).toBe(initial.targetRemainingMs);
    engine.tick(500);
    expect(engine.snapshot().targetRemainingMs).toBe(initial.targetRemainingMs - 500);

    const primary = engine.snapshot().target!;
    const fecundityCopy = engine.snapshot().additionalTargets[0]!;
    engine.clickAt(primary.x, primary.y);
    expect(engine.snapshot().target?.id).toBe(fecundityCopy.id);
    const remaining = engine.snapshot().targetRemainingMs;
    engine.tick(250);
    expect(engine.snapshot().targetRemainingMs).toBe(remaining - 250);
    const last = engine.snapshot().target!;
    engine.clickAt(last.x, last.y);
    const advanced = engine.snapshot();
    expect(advanced.souls).toBe(initial.souls + 3);
    expect(advanced.status).toBe('ACTIVE');
    expect(advanced.target).not.toBeNull();
    expect(advanced.target?.id).not.toBe(last.id);
    expect(Number.isFinite(advanced.targetRemainingMs)).toBe(true);
    const roundBefore = advanced.roundRemainingMs;
    engine.tick(100);
    expect(engine.snapshot().roundRemainingMs).toBe(roundBefore - 100);
  });

  it('expires the shared Intruding Intruders slot once and continues the round simulation', () => {
    const modifier = MODIFIER_REGISTRY.getHazard('INTRUDING_INTRUDERS')!;
    const engine = new RoundEngine(distinctIntruderCatalog, 'intruding-intruders-expiry', { modifiers: [{ modifier }] });
    engine.startRound(1_200, 800, 'LILITH');
    const initial = engine.snapshot();
    engine.tick(initial.targetRemainingMs);
    const afterExpiry = engine.snapshot();
    expect(afterExpiry.hearts).toBe(initial.hearts - 1);
    expect(afterExpiry.status).toBe('ACTIVE');
    expect(afterExpiry.target).not.toBeNull();
    expect(afterExpiry.additionalTargets).toHaveLength(2); // Fecundity copy and the independent timer's first wave.
    const roundBefore = afterExpiry.roundRemainingMs;
    engine.tick(100);
    expect(engine.snapshot().roundRemainingMs).toBe(roundBefore - 100);
  });

  it('refunds Un/Re-cundity and refreshes the shop when there is only one target', () => {
    const wallet = new SoulWallet(20);
    const inventory = new DraftManager('un-recundity-refund', wallet);
    inventory.configureDraft(1, false, { cult: 'CTHULHU' });
    expect(inventory.buyBoon('UN_RE_CUNDITY')).toBe(true);
    expect(wallet.balance).toBe(16);
    const resolved = vi.fn((id: string, refund: boolean, copies = 1) => inventory.resolveOneShotBoon(id, refund, copies));
    const engine = new RoundEngine(catalog, 'un-recundity-pair', {
      soulWallet: wallet,
      cultStack: ['CTHULHU'],
      modifiers: [{ modifier: MODIFIER_REGISTRY.getBoon('UN_RE_CUNDITY')! }],
      onOneShotBoonResolved: resolved,
    });
    engine.startRound(800, 600, 'CTHULHU');
    expect(resolved).toHaveBeenCalledWith('UN_RE_CUNDITY', true, 1);
    expect(wallet.balance).toBe(20);
    expect(inventory.inventory().boons).toHaveLength(0);
  });

  const unRe = (cult: 'LILITH' | 'CTHULHU', copies: number, others: ModifierLoadoutEntry[] = []) => {
    const wallet = new SoulWallet(40), inventory = new DraftManager('un-recundity', wallet);
    inventory.configureDraft(1, false, { cult });
    const resolved = vi.fn();
    const sync = () => engine.setModifiers([...others, ...inventory.inventory().boons.map(modifier => ({ modifier }))]);
    const buy = () => { expect(inventory.buyBoon('UN_RE_CUNDITY')).toBe(true); };
    for (let i = 0; i < copies; i += 1) buy();
    const engine: RoundEngine = new RoundEngine(catalog, 'un-recundity', {
      soulWallet: wallet, cultStack: [cult], modifiers: [...others, ...inventory.inventory().boons.map(modifier => ({ modifier }))],
      onOneShotBoonResolved: (id, refund, used = 1) => { resolved(id, refund, used); inventory.resolveOneShotBoon(id, refund, used); sync(); },
    });
    engine.startRound(1_200, 800, cult);
    return { engine, wallet, inventory, resolved, sync, buy, targets: () => engine.snapshot().targets.length };
  };
  const loki = (stacks: number) => ({ modifier: MODIFIER_REGISTRY.getHazard('LOKI_S_2_CENTS')!, stacks });

  it('refunds a single Un/Re-cundity at two targets while Fecundity is active', () => {
    const run = unRe('LILITH', 1);
    expect(run.resolved.mock.calls).toEqual([['UN_RE_CUNDITY', true, 1]]);
    expect([run.targets(), run.wallet.balance, run.inventory.inventory().boons.length]).toEqual([2, 40, 0]);
    run.buy(); run.sync();
    expect([run.resolved.mock.calls.length, run.targets(), run.wallet.balance]).toEqual([2, 2, 40]);
  });

  it('takes one target out of every wave with Un/Re-cundity, and is kept', () => {
    const base = unRe('LILITH', 0, [loki(1)]).targets(), run = unRe('LILITH', 1, [loki(1)]);
    expect(base).toBeGreaterThan(2);
    for (let wave = 0; wave < 3; wave += 1) {
      expect(run.targets()).toBe(base - 1);
      run.sync(); // Any other change to the loadout must not take a second one.
      expect(run.targets()).toBe(base - 1);
      (run.engine as unknown as { skipWave(): void }).skipWave();
    }
    expect(run.resolved).not.toHaveBeenCalled();
    expect(run.inventory.inventory().boons).toHaveLength(1);
  });

  it('counts targets from any source, and goes from two to one without Fecundity', () => {
    const run = unRe('CTHULHU', 1, [{ modifier: MODIFIER_REGISTRY.getHazard('INTRUDING_INTRUDERS')! }]);
    expect(run.targets()).toBe(1);
    expect(run.resolved).not.toHaveBeenCalled();
  });

  it('spends Un/Re-cundity stacks one at a time and refunds the ones left over', () => {
    const run = unRe('CTHULHU', 3, [{ modifier: MODIFIER_REGISTRY.getHazard('INTRUDING_INTRUDERS')! }]);
    expect(run.targets()).toBe(1);
    expect(run.resolved.mock.calls).toEqual([['UN_RE_CUNDITY', true, 2]]);
    expect(run.inventory.inventory().boons).toHaveLength(1);
  });

  it('leaves the clock on whichever target Un/Re-cundity spares', () => {
    const run = unRe('LILITH', 1, [loki(1), { modifier: MODIFIER_REGISTRY.getHazard('VOLATILE_DECK')! }]);
    for (let wave = 0; wave < 200; wave += 1) run.engine.tick(100);
    expect(run.engine.snapshot().hearts).toBeLessThan(3);
  });

  it('inverts emoji size from maximum to base size as the target expires', () => {
    const engine = new RoundEngine(catalog, 'inversion-shrink', {
      shrinkDurationMs: 4_000,
      modifiers: [{ modifier: MODIFIER_REGISTRY.getHazard('INVERSION')! }],
    });
    engine.startRound(800, 600, 'CTHULHU');
    expect(engine.snapshot().target?.visualScale).toBe(GAME_CONFIG.spawn.maxEmojiScale);
    expect(engine.snapshot().ambient.every(entity => entity.visualScale === GAME_CONFIG.spawn.maxEmojiScale)).toBe(true);
    engine.tick(2_000);
    expect(engine.snapshot().target?.visualScale).toBeCloseTo(1.5);
    engine.tick(1_999);
    expect(engine.snapshot().target?.visualScale).toBeCloseTo(1, 3);
    engine.tick(1);
    expect(engine.snapshot().target?.visualScale).toBe(GAME_CONFIG.spawn.maxEmojiScale);
  });

  it('widens the inverted spawn differential and accelerates the shrink curve by stack', () => {
    const engine = new RoundEngine(catalog, 'inversion-stacks', {
      shrinkDurationMs: 4_000,
      modifiers: [{ modifier: MODIFIER_REGISTRY.getHazard('INVERSION')!, stacks: 3 }],
    });
    engine.startRound(800, 600, 'CTHULHU');
    expect(engine.snapshot().target?.visualScale).toBe(4);
    engine.tick(2_000);
    const scale = engine.snapshot().target!.visualScale;
    expect(scale).toBeGreaterThan(1);
    expect(scale).toBeLessThan(2);
  });

  it('uses Coral Corralling reef clicks to bind and then consume a Heart using Cthulhu rules', () => {
    const engine = new RoundEngine(catalog, 'coral-corralling-tentacle', {
      modifiers: [{ modifier: MODIFIER_REGISTRY.getHazard('CORAL_CORRALLING')! }],
    });
    engine.startRound(800, 600, 'CTHULHU');
    engine.triggerCoralTentacle();
    expect(engine.snapshot().heartTentacled).toBe(true);
    expect(engine.snapshot().hearts).toBe(GAME_CONFIG.hearts.max);
    engine.triggerCoralTentacle();
    expect(engine.snapshot().heartTentacled).toBe(false);
    expect(engine.snapshot().hearts).toBe(GAME_CONFIG.hearts.max - 1);
  });

  it('applies the Cthulhu bubble hit, click grace, second-hit clear, and two Souls', () => {
    const engine = new RoundEngine(catalog, 'girly-pop-seed');
    engine.startRound(800, 600, 'CTHULHU');
    const target = engine.snapshot().target!;
    engine.clickAt(target.x, target.y);
    expect(engine.snapshot().target?.bubble).toBe(true);
    expect(engine.snapshot().souls).toBe(11);
    engine.clickAt(target.x, target.y);
    expect(engine.snapshot().souls).toBe(12);
    engine.tick(GAME_CONFIG.input.graceBufferMs + 1);
    engine.clickAt(target.x, target.y);
    expect(engine.snapshot().souls).toBe(12);
    expect(engine.snapshot().target?.id).not.toBe(target.id);
  });

  it('shows the Technology scanner only for the configured flash window', () => {
    const engine = new RoundEngine(catalog, 'tech-scan-seed');
    engine.startRound(800, 600, 'TECH');
    expect(engine.snapshot().scannerVisible).toBe(true);
    engine.tick(GAME_CONFIG.spotDifference.scannerFlashMs - 1);
    expect(engine.snapshot().scannerVisible).toBe(true);
    engine.tick(1);
    expect(engine.snapshot().scannerVisible).toBe(false);
  });

  it('composes Girly-Pop with Fecundity without double-counting and revokes both pair Souls on expiry', () => {
    const engine = new RoundEngine(catalog, 'stack-seed', { cultStack: ['LILITH', 'CTHULHU'] });
    engine.startRound(800, 600, 'LILITH');
    const firstCopy = engine.snapshot().target!;
    engine.clickAt(firstCopy.x, firstCopy.y);
    expect(engine.snapshot().souls).toBe(11);
    engine.tick(GAME_CONFIG.input.graceBufferMs + 1);
    engine.clickAt(firstCopy.x, firstCopy.y);
    expect(engine.snapshot().souls).toBe(12);
    expect(engine.snapshot().target).not.toBeNull();
    engine.tick(GAME_CONFIG.standardRound.intruderShrinkMs);
    expect(engine.snapshot().souls).toBe(10);
  });

  it('takes a full heart on EyeSpy expiry, including a previously corrupted heart', () => {
    const engine = new RoundEngine(catalog, 'eyes-expiry-seed');
    engine.startRound(800, 600, 'NYARLATHOTEP');
    const first = engine.snapshot();
    const ambient = first.ambient.find((entity) => Math.abs(entity.x - first.target!.x) > (entity.size + first.target!.size) / 2
      || Math.abs(entity.y - first.target!.y) > (entity.size + first.target!.size) / 2)!;
    engine.clickAt(ambient.x, ambient.y);
    expect(engine.snapshot().scannerClue).toBe('SUB');
    expect(engine.snapshot().hearts).toBe(first.hearts);
    expect(engine.snapshot().corruption).toBeCloseTo(1 / 3);
    engine.tick(GAME_CONFIG.standardRound.intruderShrinkMs);
    expect(engine.snapshot().scannerClue).toBe('MAIN');
    expect(engine.snapshot().hearts).toBe(first.hearts - 1);
    expect(engine.snapshot().corruption).toBe(0);
    engine.tick(GAME_CONFIG.standardRound.intruderShrinkMs);
    expect(engine.snapshot().hearts).toBe(first.hearts - 2);
  });

  it('activates EyedSpiral EyeSpy clue cadence and click corruption without changing OddOut/StD composition', () => {
    const eyedSpiral = MODIFIER_REGISTRY.getHazard('EYED_SPIRAL')!;
    const leaking = MODIFIER_REGISTRY.getHazard('LEAKING_LIFE')!;
    const engine = new RoundEngine(catalog, 'eyed-spiral-runtime', { cultStack: ['TECH', 'HASTUR'], modifiers: [{ modifier: eyedSpiral }, { modifier: leaking, stacks: 3 }] });
    engine.startRound(800, 600, 'TECH');
    expect(engine.snapshot().modeComposition).toMatchObject({ std: true, oddOut: true, eyeSpy: true, spatialLayer: 'StD', targetLayer: 'OddOut', scannerLayer: 'EyeSpy', clickDamageToCorruption: true });
    expect(engine.snapshot().scannerClue).toBe('MAIN');
    const ambient = engine.snapshot().ambient.find(entity => Math.hypot(entity.x - engine.snapshot().target!.x, entity.y - engine.snapshot().target!.y) > (entity.size + engine.snapshot().target!.size) / 2)!;
    engine.clickAt(ambient.x, ambient.y);
    expect(engine.snapshot().scannerClue).toBe('SUB');
    expect(engine.snapshot().corruption).toBeCloseTo(1 / 3);
    engine.tick(GAME_CONFIG.input.graceBufferMs + 1);
    engine.clickHeart((engine.snapshot().leakingLife!.heartIndex + 1) % engine.snapshot().hearts);
    expect(engine.snapshot().corruption).toBeCloseTo(2 / 3);
    engine.loseExternalHearts(1);
    expect(engine.snapshot().corruption).toBe(0);
    expect(engine.snapshot().scannerClue).toBe('MAIN');
  });

  it('keeps Cthulhu overlays active in Phase 1 and refreshes them after one second', () => {
    let phase = 1;
    const engine = new RoundEngine(catalog, 'cthulhu-tentacle-seed', { bossPhase: () => phase, cthulhuTentaclesActive: () => phase >= 1 });
    engine.startRound(8_000, 6_000, 'CTHULHU');
    const phaseOne = engine.snapshot();
    expect([phaseOne.target, ...phaseOne.additionalTargets, ...phaseOne.ambient].filter((entity) => entity?.tentacleTelegraphing).length).toBeGreaterThanOrEqual(5);
    engine.tick(500);
    const activatedPhaseOne = engine.snapshot();
    expect([activatedPhaseOne.target, ...activatedPhaseOne.additionalTargets, ...activatedPhaseOne.ambient].filter((entity) => entity?.tentacled).length).toBeGreaterThanOrEqual(5);
    phase = 2;
    engine.tick(16);
    const first = engine.snapshot();
    expect([first.target, ...first.additionalTargets, ...first.ambient].filter((entity) => entity?.tentacled).length).toBeGreaterThanOrEqual(5);
    const firstExpiry = first.target!.tentacledUntilMs!;
    engine.tick(GAME_CONFIG.cthulhu.overlayLifetimeMs);
    expect(engine.snapshot().targets.concat(engine.snapshot().ambient).some(entity => entity.tentacleTelegraphing)).toBe(true);
    engine.tick(500);
    const refreshed = engine.snapshot();
    expect(refreshed.target?.tentacled).toBe(false);
    expect(refreshed.target?.tentacleImmuneUntilMs).toBeGreaterThanOrEqual(firstExpiry + GAME_CONFIG.cthulhu.overlayCooldownMs);
    expect([refreshed.target, ...refreshed.additionalTargets, ...refreshed.ambient].filter((entity) => entity?.tentacled).length).toBeGreaterThanOrEqual(5);
    const overlay = refreshed.ambient.find((entity) => entity.tentacled)!;
    engine.clickAt(overlay.x, overlay.y);
    expect(engine.snapshot().heartTentacled).toBe(true);
    expect(engine.snapshot().hearts).toBe(first.hearts);
    engine.clearHeartTentacle();
    expect(engine.snapshot().hearts).toBe(first.hearts);
    expect(engine.snapshot().heartTentacled).toBe(false);
  });

  it('costs one Heart when another squid/octopus lands on an already tentacled Heart', () => {
    const engine = new RoundEngine(catalog, 'cthulhu-occupied-heart', {
      bossPhase: () => 1, cthulhuTentaclesActive: () => true,
    });
    engine.startRound(8_000, 6_000, 'CTHULHU');
    engine.tick(500);
    const before = engine.snapshot();
    const overlays = before.ambient.filter((entity) => entity.tentacled);
    expect(overlays.length).toBeGreaterThanOrEqual(2);
    engine.clickAt(overlays[0]!.x, overlays[0]!.y);
    expect(engine.snapshot().heartTentacled).toBe(true);
    const afterFirst = engine.snapshot();
    const remainingOverlay = afterFirst.ambient.find((entity) => entity.tentacled)!;
    engine.clickAt(remainingOverlay.x, remainingOverlay.y);
    const afterSecond = engine.snapshot();
    expect(afterSecond.hearts).toBe(before.hearts - 1);
    expect(afterSecond.heartTentacled).toBe(false);
  });

  it('clears an occupied Heart by direct click without losing another Heart', () => {
    const engine = new RoundEngine(catalog, 'cthulhu-heart-direct-clear', {
      bossPhase: () => 2, cthulhuTentaclesActive: () => true,
    });
    engine.startRound(8_000, 6_000, 'CTHULHU');
    engine.tick(500);
    const firstOverlay = engine.snapshot().ambient.find((entity) => entity.tentacled)!;
    engine.clickAt(firstOverlay.x, firstOverlay.y);
    const occupied = engine.snapshot();
    engine.clearHeartTentacle();
    const cleared = engine.snapshot();
    expect(cleared.heartTentacled).toBe(false);
    expect(cleared.hearts).toBe(occupied.hearts);
    engine.clearHeartTentacle();
    expect(engine.snapshot().hearts).toBe(occupied.hearts);
  });

  it('binds coral clicks to the heart only in Cthulhu Phase 2', () => {
    let phase = 1;
    const engine = new RoundEngine(catalog, 'cthulhu-overdrive-seed', { bossPhase: () => phase, cthulhuTentaclesActive: () => phase >= 1 });
    engine.startRound(8_000, 6_000, 'CTHULHU');
    const first = engine.snapshot();
    engine.triggerCoralTentacle();
    expect(engine.snapshot().heartTentacled).toBe(false);
    phase = 2;
    engine.triggerCoralTentacle();
    expect(engine.snapshot().heartTentacled).toBe(true);
    expect(engine.snapshot().hearts).toBe(first.hearts);
    engine.clearHeartTentacle();
    expect(engine.snapshot().hearts).toBe(first.hearts);
  });

  it('does not apply Phase 2 boss actions from stacked cults during another cult encounter', () => {
    const engine = new RoundEngine(catalog, 'scoped-stacked-boss-actions', {
      cultStack: ['LILITH', 'CTHULHU'], bossPhase: () => 2,
    });
    engine.startRound(800, 600, 'LILITH');
    engine.triggerCoralTentacle();
    expect(engine.snapshot().heartTentacled).toBe(false);
  });

  it('keeps Hastur cult categories visible without its boss emoji during an unrelated Phase 2 encounter', () => {
    const engine = new RoundEngine(oddOutCatalog, 'scoped-nyarlathotep-scanner', {
      cultStack: ['HASTUR', 'NYARLATHOTEP'], bossPhase: () => 2,
    });
    engine.startRound(800, 600, 'HASTUR');
    expect(engine.snapshot().scannerUsesTaxonomy).toBe(true);
    expect(engine.snapshot().scannerOddOutClues).not.toBeNull();
    expect(engine.snapshot().scannerEmoji).toBeNull();
  });

  it('shows the Hastur cult categories continuously without a matching emoji or emoji timer', () => {
    const engine = new RoundEngine(oddOutCatalog, 'hastur-cult-scanner', { shrinkDurationMs: 6_000 });
    engine.startRound(800, 600, 'HASTUR');
    expect(engine.snapshot().scannerUsesTaxonomy).toBe(true);
    expect(engine.snapshot().scannerOddOutClues).not.toBeNull();
    expect(engine.snapshot().scannerEmoji).toBeNull();

    engine.tick(3_000);
    expect(engine.snapshot().scannerVisible).toBe(true);
    expect(engine.snapshot().scannerEmoji).toBeNull();
  });

  it('shows the Hastur boss emoji for five seconds and resets the window on target expiry', () => {
    const engine = new RoundEngine(oddOutCatalog, 'hastur-boss-scanner-window', {
      shrinkDurationMs: 6_000, hasturBossEncounter: true,
    });
    engine.startRound(800, 600, 'HASTUR');
    expect(engine.snapshot().scannerUsesTaxonomy).toBe(false);
    expect(engine.snapshot().scannerOddOutClues).toBeNull();
    expect(engine.snapshot().scannerEmoji).not.toBeNull();

    engine.tick(GAME_CONFIG.hastur.p1ScannerWindowMs - 1);
    expect(engine.snapshot().scannerEmoji).not.toBeNull();
    engine.tick(1);
    expect(engine.snapshot().scannerOddOutVisible).toBe(false);
    expect(engine.snapshot().scannerEmoji).toBeNull();

    engine.tick(1_000);
    expect(engine.snapshot().scannerEmoji).not.toBeNull();
  });

  it('uses a one-second Hastur Phase 2 window and blanks Homecoming Phase 2', () => {
    let phase = 1;
    const boss = new RoundEngine(oddOutCatalog, 'hastur-boss-phase-two', {
      hasturBossEncounter: true, bossPhase: () => phase,
    });
    boss.startRound(800, 600, 'HASTUR');
    expect(boss.snapshot().scannerEmoji).not.toBeNull();
    boss.tick(GAME_CONFIG.hastur.p1ScannerWindowMs);
    expect(boss.snapshot().scannerEmoji).toBeNull();
    phase = 2;
    boss.tick(1);
    expect(boss.snapshot().scannerEmoji).not.toBeNull();
    boss.tick(GAME_CONFIG.hastur.p2ScannerWindowMs - 1);
    expect(boss.snapshot().scannerEmoji).toBeNull();

    const homecoming = new RoundEngine(oddOutCatalog, 'hastur-homecoming-phase-two', {
      hasturBossEncounter: true, homecoming: true, bossPhase: () => phase,
      cultStack: ['LILITH', 'CTHULHU', 'TECH', 'HASTUR'],
    });
    homecoming.startRound(800, 600, 'HASTUR');
    expect(homecoming.snapshot().scannerOddOutVisible).toBe(false);
    expect(homecoming.snapshot().scannerEmoji).toBeNull();
  });

  it('uses the configured three-second Hastur Homecoming Phase 1 expiry-reset window', () => {
    const engine = new RoundEngine(oddOutCatalog, 'hastur-homecoming-phase-one', {
      shrinkDurationMs: 6_000, hasturBossEncounter: true, homecoming: true, bossPhase: () => 1,
    });
    engine.startRound(800, 600, 'HASTUR');
    engine.tick(GAME_CONFIG.hastur.homecomingP1ScannerWindowMs);
    expect(engine.snapshot().scannerEmoji).toBeNull();

    engine.tick(3_000);
    expect(engine.snapshot().scannerEmoji).not.toBeNull();
  });

  it('blocks tentacle overlays from returning to an emoji for two seconds after removal', () => {
    const engine = new RoundEngine(catalog, 'cthulhu-overlay-immunity', { bossPhase: () => 1, cthulhuTentaclesActive: () => true });
    engine.startRound(8_000, 6_000, 'CTHULHU');
    const preview = engine.snapshot().target!;
    expect(preview.tentacled).toBe(false);
    expect(preview.tentacleTelegraphing).toBe(true);
    const hearts = engine.snapshot().hearts;
    engine.clickAt(preview.x, preview.y);
    expect(engine.snapshot().hearts).toBe(hearts);
    engine.tick(500);
    const original = engine.snapshot().target!;
    expect(original.tentacled).toBe(true);
    engine.clickAt(original.x, original.y);
    let target = engine.snapshot().target!;
    expect(target.id).toBe(original.id);
    expect(target.tentacled).toBe(false);
    expect(target.tentacleImmuneUntilMs).toBe(500 + GAME_CONFIG.cthulhu.overlayCooldownMs);
    engine.tick(GAME_CONFIG.cthulhu.overlayCooldownMs - 1);
    target = engine.snapshot().target!;
    expect(target.tentacled).toBe(false);
    engine.tick(GAME_CONFIG.cthulhu.overlayLifetimeMs);
    engine.tick(1);
    expect(engine.snapshot().target?.tentacleTelegraphing).toBe(true);
    engine.tick(500);
    expect(engine.snapshot().target?.tentacled).toBe(true);
  });

  it('removes intruder-bound temporary hazards when targets expire', () => {
    const spawned: string[] = [];
    const resolved: string[] = [];
    const engine = new RoundEngine(catalog, 'intruder-hazard-lifecycle', {
      onIntruderSpawned: (id) => spawned.push(id), onIntruderResolved: (id) => resolved.push(id),
    });
    engine.startRound(800, 600, 'LILITH');
    expect(spawned).toHaveLength(2);
    const initialIntruders = [...spawned];
    engine.tick(GAME_CONFIG.standardRound.intruderShrinkMs);
    expect(resolved).toEqual(initialIntruders);
    expect(spawned).toHaveLength(4);
  });

  it('adds Homecoming Phase 2 permanent hazards on target spawn, never on an ambient click', () => {
    const boss = new BossEngine('phase-two-hazard-spawn', undefined, undefined, ['BRISK_DECAY'], true);
    const inventory = new DraftManager('phase-two-hazard-spawn');
    boss.start('LILITH');
    const engine = new RoundEngine(catalog, 'phase-two-hazard-spawn', {
      onIntruderSpawned: () => boss.onIntruderSpawned().permanentHazards.forEach((id) => inventory.addHazardToInventory(id)),
      onTargetExcised: () => { boss.onIntruderCleared(); },
    });
    engine.startRound(800, 600, 'HASTUR');
    expect(inventory.inventory().hazards).toHaveLength(0);
    boss.tick(GAME_CONFIG.bossRound.durationMs - GAME_CONFIG.bossRound.phase2RemainingMs);
    const phaseTwo = engine.snapshot();
    const ambient = phaseTwo.ambient.find((entity) => Math.abs(entity.x - phaseTwo.target!.x) > (entity.size + phaseTwo.target!.size) / 2
      || Math.abs(entity.y - phaseTwo.target!.y) > (entity.size + phaseTwo.target!.size) / 2)!;
    engine.clickAt(ambient.x, ambient.y);
    expect(inventory.inventory().hazards).toHaveLength(0);
    engine.clickAt(phaseTwo.target!.x, phaseTwo.target!.y);
    expect(inventory.inventory().hazards).toHaveLength(2);
  });

  it('executes Fortune of Vault healing and freeze casts with their round limits, costs, and HUD state', () => {
    const ids = ['SOUL_TITHE','TRANSFUSION_PACT','COSMIC_DIVIDEND','BLACK_PHARAOH_FAVOR','SOUL_LEDGER'];
    const modifiers = ids.map(id => ({ modifier: MODIFIER_REGISTRY.getBoon(id) ?? MODIFIER_REGISTRY.getHazard(id)! }));
    const engine = new RoundEngine(catalog, 'fortune-vault-hotkeys', { initialSouls: 6_000, initialHearts: 2, modifiers });
    engine.startRound(800, 600);
    expect(engine.castFortuneHotkey('1')).toBe(true);
    expect(engine.snapshot().hearts).toBe(3);
    expect(engine.snapshot().souls).toBe(5_000);
    expect(engine.castFortuneHotkey('1')).toBe(false);
    expect(engine.castFortuneHotkey('2')).toBe(true);
    expect(engine.snapshot().souls).toBe(4_000);
    expect(engine.snapshot().fortuneCooldowns?.freezeCost).toBeGreaterThan(1_000);
    expect(engine.castFortuneHotkey('2')).toBe(false);
  });
  it('executes Arcing Barrage expansion through the live target-spawn path under Inversion', () => {
    const ids = ['POP_HELPER','NYA_RN_BALL','HARPOON','CHAIN_LIGHTNING','INVERSION'];
    const modifiers = ids.map(id => ({ modifier: MODIFIER_REGISTRY.getBoon(id) ?? MODIFIER_REGISTRY.getHazard(id)! }));
    const engine = new RoundEngine(catalog, 'arcing-barrage-live-expansion', { modifiers });
    engine.startRound(800, 600);
    expect(engine.snapshot().activeSynergies.some(item => item.id === 'ARCING_BARRAGE')).toBe(true);
    expect(engine.snapshot().targets.length).toBeGreaterThanOrEqual(11);
  });
  it('invokes Chaotic Decay temporary Blight generation and expiry from live round boundaries', () => {
    const ids = ['RA_NYA_OMIZER_RUN','THE_LAZING_CHAOS','PLEASE_HOLD','FEVERED_WHISPERS'];
    const modifiers = ids.map(id => ({ modifier: MODIFIER_REGISTRY.getHazard(id)! }));
    const granted: boolean[] = [];
    let expired = 0;
    const engine = new RoundEngine(catalog, 'chaotic-decay-round-hook', {
      modifiers,
      onTemporaryBlightSynergies: (_g, volatile) => granted.push(volatile),
      onTemporaryBlightSynergiesExpire: () => { expired += 1; },
    });
    engine.startRound(800, 600);
    expect(granted).toEqual([false]);
    engine.tick(GAME_CONFIG.standardRound.durationMs + 1_000);
    expect(expired).toBe(1);
  });
  it('runs Girly Pop Galvanic tick effects through the live engine hook path', () => {
    const ids = ['CORAL_CORRALLING','MIRROR_JITTER','CORNER_TENDRIL','BUBBLE_DRIFT','DOUBLE_BUBBLE'];
    const modifiers = ids.map(id => ({ modifier: MODIFIER_REGISTRY.getHazard(id)! }));
    const bus = new EventBus();
    const hooks: string[] = [];
    bus.on('SYNERGY_HOOK', event => { if (event.synergyId === 'GIRLY_POP_GALVANIC') hooks.push(event.hook); });
    const engine = new RoundEngine(catalog, 'girly-pop-galvanic-live', { modifiers, eventBus: bus });
    engine.startRound(800, 600);
    engine.tick(GAME_CONFIG.simulation.fixedStepMs);
    expect(engine.snapshot().activeSynergies.some(item => item.id === 'GIRLY_POP_GALVANIC')).toBe(true);
    expect(hooks).toContain('tick');
  });
  it('consumes scheduled boss interventions and freezes all simulation clocks behind the boss pause gate', () => {
    const engine = new RoundEngine(catalog, 'boss-runtime-consumer');
    engine.startRound(800, 600);
    const before = engine.snapshot().targetRemainingMs;
    engine.applyBossIntervention('trench-crunch');
    expect(engine.snapshot().targetRemainingMs).toBeLessThan(before);
    const pausedAt = engine.snapshot().targetRemainingMs;
    engine.setBossCycleState(['ambient-spill'], true);
    engine.tick(1_000);
    expect(engine.snapshot().targetRemainingMs).toBe(pausedAt);
    engine.setBossCycleState(['ambient-spill'], false);
    engine.tick(1_000);
    expect(engine.snapshot().targetRemainingMs).toBeLessThan(pausedAt);
  });
  it('applies active boss cycles to live click and timer behavior', () => {
    const engine = new RoundEngine(catalog, 'boss-cycle-live-consumer');
    engine.startRound(800, 600);
    const ambientCount = engine.snapshot().ambient.length;
    engine.setBossCycleState(['ambient-spill'], false);
    engine.clickAt(-20, -20);
    expect(engine.snapshot().ambient.length).toBeGreaterThan(ambientCount);
  });
  it('applies named boss interventions to their specific timer, scanner, and Heart behaviors', () => {
    const engine = new RoundEngine(catalog, 'specific-boss-interventions');
    engine.startRound(800, 600);
    engine.applyBossIntervention('bus-lock', 'Bus Lock', 'The scanner lags 0.4s for 5s');
    expect(engine.snapshot().boss?.notice).toEqual({ title: 'Bus Lock', text: 'The scanner lags 0.4s for 5s' });
    const targetBefore = engine.snapshot().targetRemainingMs;
    engine.applyBossIntervention('trench-crunch');
    expect(engine.snapshot().targetRemainingMs).toBeLessThan(targetBefore);
    const hearts = engine.snapshot().hearts, full = engine.snapshot().targetRemainingMs;
    engine.applyBossIntervention('covenant-break');
    expect(engine.snapshot().hearts).toBe(hearts);
    expect(engine.snapshot().targetRemainingMs).toBe(full);
    for (const target of engine.snapshot().targets) engine.clickAt(target.x, target.y);
    expect(engine.snapshot().targetRemainingMs).toBe(GAME_CONFIG.standardRound.intruderShrinkMs - 700);
  });
  it('resolves visible boss prompt choices with the specified clock and Soul outcomes', () => {
    const engine = new RoundEngine(catalog, 'boss-modal-resolution', { initialSouls: 100 });
    engine.startRound(800, 600);
    const before = engine.snapshot().roundRemainingMs;
    engine.resolveBossPrompt('down-payment', false);
    expect(engine.snapshot().hearts).toBe(2);
    expect(engine.snapshot().roundRemainingMs).toBe(before + 10_000);
  });
  it('gives synergies what they promise: a hint for the next target, blue Hearts, and the picture on a tag scanner', () => {
    const play = (ids: string[], copies: number, cult: 'CTHULHU' | 'NYARLATHOTEP' | 'TEST', clears: number) => {
      const engine = new RoundEngine(catalog, `promise-${ids[0]}`, { cultStack: [cult], shrinkDurationMs: 60_000, modifiers: ids.flatMap(id => { const modifier = (MODIFIER_REGISTRY.getBoon(id) ?? MODIFIER_REGISTRY.getHazard(id))!; return Array.from({ length: Math.min(copies, modifier.stackLimit) }, () => ({ modifier })); }) });
      engine.startRound(900, 600, cult); const seen = { hintForNext: false, blue: 0, picture: false };
      for (let step = 0, cleared = 0; step < 900 && cleared < clears; step += 1) {
        engine.tick(16); const shot = engine.snapshot(), target = shot.targets[0]; seen.blue = Math.max(seen.blue, shot.blueHeartShields ?? 0); seen.picture ||= !!shot.comboScannerFlip;
        if (shot.scannerHint && target?.emoji.primaryCategories[0] === shot.scannerHint) seen.hintForNext = true;
        if (step % 20 === 0 && target) { engine.clickAt(target.x, target.y); if (engine.snapshot().targets[0]?.id !== target.id) cleared += 1; }
      }
      return seen;
    };
    expect(play(['EARLY_WARNING_RING', 'THESPIAN_S_GRACE'], 3, 'TEST', 6).hintForNext).toBe(true);
    expect(play(['LUCID_ANCHOR', 'SOAP_NEEDLE', 'UNBLINKING_EYE', 'VESSEL_WARD', 'NYA_RCOLEPTIC_SHOP', 'DOUBLE_BUBBLE'], 3, 'CTHULHU', 8).blue).toBeGreaterThan(0);
    expect(play(['CALIBRATION_FLASH', 'CRISP_TELEMETRY', 'SUB_TAG_TETHER', 'ATTRIBUTE_LOCK'], 3, 'NYARLATHOTEP', 99).picture).toBe(true);
  });
});
