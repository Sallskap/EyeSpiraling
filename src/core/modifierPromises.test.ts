import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { RoundEngine, unlockSliderPositions, type CultId } from './RoundEngine';
import { BLIGHT_CATALOG, BOON_CATALOG, MODIFIER_REGISTRY } from '../modifiers/ModifierCatalog';
import { DraftManager } from '../modifiers/DraftManager';
import { SoulWallet } from './SoulWallet';
import { SeededRng, type ISeededRng } from './Rng';
import type { EmojiEntity } from '../data/emoji_taxonomy';

const catalog = JSON.parse(readFileSync(new URL('../../public/data/emoji_catalog.json', import.meta.url), 'utf8')) as EmojiEntity[];
const mod = (id: string, stacks = 1) => ({ modifier: MODIFIER_REGISTRY.getBoon(id) ?? MODIFIER_REGISTRY.getHazard(id)!, stacks });
const fixed = (next: number): ISeededRng => { const base = new SeededRng('fixed'); const rng: ISeededRng = { next: () => next, int: (a, b) => base.int(a, b), pick: items => base.pick(items), shuffle: items => base.shuffle(items), fork: () => rng }; return rng; };
type Inside = { modifierCorruptionThirds: number; currentTarget: { id: string; x: number; y: number } | null; hearts: number; yarnballRuntime: { x: number; y: number } };
const inside = (engine: RoundEngine) => engine as unknown as Inside;

describe('modifiers do what their descriptions say', () => {
  it('Soap Needle x3 brings an empty Heart back at one third, and fewer copies do not', () => {
    for (const stacks of [2, 3]) {
      const engine = new RoundEngine(catalog, `needle-${stacks}`, { rng: fixed(0), modifiers: [mod('SOAP_NEEDLE', stacks)] });
      engine.startRound(900, 600, 'CTHULHU'); inside(engine).hearts = 2;
      const target = engine.snapshot().target!; engine.clickAt(target.x, target.y);
      expect(engine.snapshot().hearts).toBe(stacks === 3 ? 3 : 2);
      if (stacks === 3) expect(engine.snapshot().corruption).toBeCloseTo(2 / 3);
    }
  });
  it('Thickened Membrane pays a Soul and leaves the bubble where it was', () => {
    const engine = new RoundEngine(catalog, 'membrane', { rng: fixed(0), modifiers: [mod('THICKENED_MEMBRANE')] });
    engine.startRound(900, 600, 'CTHULHU');
    const before = engine.snapshot();
    for (let click = 0; click < 3; click += 1) { engine.clickAt(before.target!.x, before.target!.y); engine.tick(400); }
    expect(engine.snapshot().target!.id).toBe(before.target!.id);
    expect(engine.snapshot().souls).toBe(before.souls + 3);
  });
  it('the yarn ball clears whichever target it touches, and pays for it', () => {
    const engine = new RoundEngine(catalog, 'yarn', { modifiers: [mod('NYA_RN_BALL')] });
    engine.startRound(900, 600, 'LILITH'); engine.tick(1);
    const { targets, souls } = engine.snapshot(); const copy = targets[1]!;
    Object.assign(inside(engine).yarnballRuntime, { x: copy.x, y: copy.y }); engine.tick(1);
    expect(engine.snapshot().targets.map(item => item.id)).not.toContain(copy.id);
    expect(engine.snapshot().souls).toBe(souls + 1);
  });
  it('three Fevered Whispers double every lost Heart', () => {
    const engine = new RoundEngine(catalog, 'fevered', { modifiers: [mod('FEVERED_WHISPERS', 3)] });
    engine.startRound(900, 600, 'LILITH'); engine.loseExternalHearts(1);
    expect(engine.snapshot().hearts).toBe(1);
  });
  it('emojis stay in their own half of a split field when they jitter or drift', () => {
    const engine = new RoundEngine(catalog, 'halves', { rng: fixed(0), modifiers: [mod('MIRROR_JITTER', 3), mod('BUBBLE_DRIFT', 3)] });
    engine.startRound(900, 600, 'TECH');
    for (let step = 0; step < 120 && engine.snapshot().status === 'ACTIVE'; step += 1) {
      const target = engine.snapshot().target!; engine.clickAt(target.x, target.y); engine.tick(50);
      for (const item of engine.snapshot().targets) if (item.side) expect(item.side === 'LEFT' ? item.x <= 450 : item.x >= 450).toBe(true);
    }
  });
  it('Fool’s Boon counts the targets Wild Proliferation adds', () => {
    const granted = new Set<string>();
    const engine = new RoundEngine(catalog, 'fool-wild', { rng: fixed(0), modifiers: [mod('FOOL_S_BOON'), mod('WILD_PROLIFERATION', 3)], onTemporaryBoonGranted: id => granted.add(id) });
    engine.startRound(900, 600, 'LILITH');
    for (const target of engine.snapshot().targets) expect(granted.has(target.id)).toBe(true);
  });
  it('Fool’s Blight only hands out Blights that can work in this run and are not maxed', () => {
    const manager = new DraftManager('fools-blight', new SoulWallet(10));
    manager.configureDraft(3, false, { cult: 'LILITH' }); manager.addRandomPermanentHazards(60);
    const owned = manager.inventory().hazards; const volatile = owned.some(item => item.id === 'VOLATILE_DECK');
    for (const item of owned) if (!volatile) expect(owned.filter(other => other.id === item.id).length, item.id).toBeLessThanOrEqual(item.stackLimit);
  });
  it('says how much time each modifier adds, using the numbers the round uses', () => {
    expect(MODIFIER_REGISTRY.getHazard('INTRUDING_INTRUDERS')!.description).toMatch(/Adds 1 second per copy to every target and to the round\.$/);
    for (const item of [...BOON_CATALOG, ...BLIGHT_CATALOG]) if (item.roundTimerDeltaSeconds) expect(item.description, item.id).toContain('to the round');
  });
});

describe('every modifier survives a full round on every cult', () => {
  const cults: CultId[] = ['LILITH', 'CTHULHU', 'TECH', 'HASTUR', 'BROTHERHOOD', 'NYARLATHOTEP'];
  it.each([...BOON_CATALOG, ...BLIGHT_CATALOG].map(item => [item.id, item] as const))('%s', (id, item) => {
    for (const cult of cults) {
      const engine = new RoundEngine(catalog, `${id}-${cult}`, { modifiers: [{ modifier: item, stacks: item.stackLimit }], initialHearts: 3 });
      const rng = new SeededRng(`${id}${cult}`);
      engine.startRound(1_000, 480, cult);
      for (let step = 0; step < 500 && engine.snapshot().status === 'ACTIVE'; step += 1) {
        engine.tick(400);
        const state = engine.snapshot();
        if (state.status !== 'ACTIVE') break;
        expect(state.targets.length).toBeGreaterThan(0);
        for (const entity of [...state.targets, ...state.ambient]) if (!(Number.isFinite(entity.x) && Number.isFinite(entity.y) && entity.x >= -60 && entity.x <= 1_060 && entity.y >= -60 && entity.y <= 540)) throw new Error(`${id} ${cult}: ${entity.modifierMarker ?? entity.role} at ${entity.x},${entity.y}`);
        if (!Number.isFinite(state.souls) || state.souls < 0 || state.hearts > state.maximumHearts || state.corruption < 0) throw new Error(`${id} ${cult}: souls ${state.souls}, hearts ${state.hearts}, corruption ${state.corruption}`);
        if (state.unlockDirection) {
          const { start, target } = unlockSliderPositions(state.unlockDirection, 1_000, 480);
          engine.pointerDown(start.x, start.y); engine.pointerMove(target.x, target.y); engine.pointerUp(target.x, target.y);
          expect(engine.snapshot().unlockDirection, id).toBeNull();
          continue;
        }
        if (step % 6 === 0) { const hit = state.targets[rng.int(0, state.targets.length)]!; engine.pointerDown(hit.x, hit.y); engine.clickAt(hit.x, hit.y); }
        if (step % 40 === 7) engine.clickAt(rng.int(0, 1_000), rng.int(0, 480));
      }
      expect(['COMPLETE', 'BAD_END'], `${id} on ${cult} never ended`).toContain(engine.snapshot().status);
    }
  });
});
