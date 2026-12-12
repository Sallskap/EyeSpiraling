import { describe, expect, it } from 'vitest';
import { MODIFIER_REGISTRY } from './ModifierCatalog';
import { BOON_CATALOG, BLIGHT_CATALOG } from './ModifierCatalog';
import { ModifierRuntime, NyaRnballRuntime } from './ModifierRuntime';

describe('modifier runtime', () => {
  it('composes stat changes from current values and honors safety clamps', () => {
    const steady = MODIFIER_REGISTRY.getBoon('STEADY_HAND')!;
    const heavy = MODIFIER_REGISTRY.getHazard('HEAVY_HAND')!;
    const runtime = new ModifierRuntime([{ modifier: steady, stacks: 2 }, { modifier: heavy, stacks: 3 }]);
    expect(runtime.add(200, 'graceBufferMs', 0)).toBe(210);
    expect(runtime.add(0.75, 'clueWindowSeconds', 0.5)).toBe(0.75);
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
    expect(BLIGHT_CATALOG.filter(item => item.expiryDeltaSeconds !== undefined).every(item => item.roundTimerDeltaSeconds === item.expiryDeltaSeconds)).toBe(true);
    expect(BOON_CATALOG.some(item => item.id === 'UNBLINKING_EYE')).toBe(true);
  });
});
