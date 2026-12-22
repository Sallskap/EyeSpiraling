import { describe, expect, it } from 'vitest';
import { MODIFIER_REGISTRY } from './ModifierCatalog';
import { BOON_CATALOG, BLIGHT_CATALOG } from './ModifierCatalog';
import { ModifierRuntime, NyaRnballRuntime, resolveActiveModeComposition } from './ModifierRuntime';
import { SYNERGY_CATALOG } from './SynergyCatalog';
import { SPEC_BLIGHT_DEFINITIONS } from './ModifierCatalogSpecData';

describe('modifier runtime', () => {
  it('resolves every pairwise and three-way cult composition into stable ownership layers', () => {
    for (const [std, oddOut, eyeSpy] of [[true, true, false], [true, false, true], [false, true, true], [true, true, true]] as const) {
      const result = resolveActiveModeComposition(std, oddOut, eyeSpy);
      expect(result.composed).toBe(true);
      expect(result.spatialLayer).toBe(std ? 'StD' : null);
      expect(result.targetLayer).toBe(oddOut ? 'OddOut' : null);
      expect(result.scannerLayer).toBe(eyeSpy ? 'EyeSpy' : null);
      expect(result.clickDamageToCorruption).toBe(eyeSpy);
    }
    expect(resolveActiveModeComposition(true, false, false).composed).toBe(false);
    expect(resolveActiveModeComposition(false, false, true, true).clickDamageToCorruption).toBe(true);
  });
  it('composes stat changes from current values and honors safety clamps', () => {
    const steady = MODIFIER_REGISTRY.getBoon('STEADY_HAND')!;
    const heavy = MODIFIER_REGISTRY.getHazard('HEAVY_HAND')!;
    const runtime = new ModifierRuntime([{ modifier: steady, stacks: 2 }, { modifier: heavy, stacks: 3 }]);
    expect(runtime.add(200, 'graceBufferMs', 0)).toBe(210);
    expect(runtime.add(0.75, 'clueWindowSeconds', 0.5)).toBe(0.75);
  });
  it('keeps Thespian’s Grace expiry extension under the canonical ID', () => {
    const grace = MODIFIER_REGISTRY.getBoon("Thespian's Grace")!;
    expect(grace.id).toBe('THESPIAN_S_GRACE');
    expect(new ModifierRuntime([{ modifier: grace, stacks: 2 }]).value('targetExpirySeconds')).toBe(1);
  });
  it('multiplies numeric effects with Volatile Deck without changing acquired stack counts', () => {
    const steady = MODIFIER_REGISTRY.getBoon('STEADY_HAND')!;
    const volatile = MODIFIER_REGISTRY.getHazard('VOLATILE_DECK')!;
    const runtime = new ModifierRuntime([{ modifier: steady }, { modifier: volatile, stacks: 2 }]);
    expect(runtime.count('STEADY_HAND')).toBe(2);
    expect(runtime.baseCount('STEADY_HAND')).toBe(1);
    expect(runtime.count('VOLATILE_DECK')).toBe(2);
    expect(runtime.value('graceBufferMs')).toBe(160);
  });
  it('temporarily disables a Boon and restores it when the suppression duration ends', () => {
    const boon = MODIFIER_REGISTRY.getBoon('TWIN_RESONANCE')!;
    const runtime = new ModifierRuntime([{ modifier: boon, stacks: 2 }]);
    runtime.disable(boon.id, 5_000);
    expect(runtime.active(boon.id)).toBe(false);
    runtime.tick(4_999);
    expect(runtime.active(boon.id)).toBe(false);
    runtime.tick(1);
    expect(runtime.active(boon.id)).toBe(true);
  });
  it('applies round-scoped temporary modifier grants and their Volatile Deck multiplier', () => {
    const runtime = new ModifierRuntime([{ modifier: MODIFIER_REGISTRY.getBoon('STEADY_HAND')! }]);
    runtime.grantTemporary(MODIFIER_REGISTRY.getHazard('VOLATILE_DECK')!, 3);
    expect(runtime.baseCount('VOLATILE_DECK')).toBe(3);
    expect(runtime.count('STEADY_HAND')).toBe(3);
    runtime.clearTemporary();
    expect(runtime.count('STEADY_HAND')).toBe(1);
  });
  it('moves the single yarnball and creates capped wall anchored tethers', () => {
    const yarn = new NyaRnballRuntime();
    yarn.reset(100, 100);
    yarn.tick(1_000, 100, 100, 2);
    expect(yarn.snapshot().anchors.length).toBeGreaterThan(0);
    expect(yarn.snapshot().anchors.length).toBeLessThanOrEqual(2);
    const position = yarn.snapshot();
    expect(position.x).toBeGreaterThanOrEqual(12);
    expect(position.x).toBeLessThanOrEqual(88);
  });
  it('keeps every specified Blight expiry duration in parity with its flat round timer addition', () => {
    const documentedExpiryIds = SPEC_BLIGHT_DEFINITIONS.filter(item => item.description?.includes('Expiry & Flat Round-Timer Bonus')).map(item => item.id);
    expect(BLIGHT_CATALOG.filter(item => documentedExpiryIds.includes(item.id))).toHaveLength(documentedExpiryIds.length);
    for (const id of documentedExpiryIds) {
      const blight = BLIGHT_CATALOG.find(item => item.id === id)!;
      expect(blight.expiryDeltaSeconds, `${id} target-expiry bonus`).toBeDefined();
      expect(blight.roundTimerDeltaSeconds, `${id} flat round-time bonus`).toBe(blight.expiryDeltaSeconds);
    }
    expect(BOON_CATALOG.some(item => item.id === 'UNBLINKING_EYE')).toBe(true);
  });
  it('dispatches concrete named runtime hooks for every newly catalogued combo', () => {
    const ids = ['OMNISCIENT_SIGHTLINE','ANCHORED_SANCTUARY','FORTUNE_OF_VAULT','ARCING_BARRAGE','RETICLE_LOCK','STATIC_SPOTTER','PROLIFERATING_SWARM','GIRLY_POP_GALVANIC','MIRAGE_FLOCK','CHAOTIC_DECAY'];
    const all = [...BOON_CATALOG, ...BLIGHT_CATALOG];
    const runtime = new ModifierRuntime(ids.flatMap(id => {
      const combo = SYNERGY_CATALOG.find(item => item.id === id)!;
      return combo.members.map(member => ({ modifier: all.find(item => item.id === member)! }));
    }));
    const called: string[] = [];
    expect(runtime.executeComboHooks('tick', combo => called.push(combo.id))).toBe(6);
    expect(called).toEqual(expect.arrayContaining(['OMNISCIENT_SIGHTLINE','RETICLE_LOCK','STATIC_SPOTTER']));
    expect(runtime.executeComboHooks('round-start', combo => called.push(combo.id))).toBeGreaterThanOrEqual(1);
    expect(called).toContain('CHAOTIC_DECAY');
  });
});
