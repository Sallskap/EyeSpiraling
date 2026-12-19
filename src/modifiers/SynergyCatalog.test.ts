import { describe, expect, it } from 'vitest';
import { MODIFIER_REGISTRY } from './ModifierCatalog';
import { ModifierRuntime } from './ModifierRuntime';
import { SYNERGY_CATALOG, synergyGroupStack } from './SynergyCatalog';

describe('modifier synergy catalog', () => {
  it('calculates G with member caps and the shared ceiling', () => {
    const synergy = SYNERGY_CATALOG.find(item => item.id === 'TITHE_LEDGER')!;
    expect(synergyGroupStack(synergy, { SOUL_TITHE_DEBT: 0, SOUL_LEDGER: 2 }, { SOUL_TITHE_DEBT: 1, SOUL_LEDGER: 3 })).toBe(2);
    expect(synergyGroupStack(synergy, { SOUL_TITHE_DEBT: 99, SOUL_LEDGER: 0 }, { SOUL_TITHE_DEBT: 1, SOUL_LEDGER: 3 })).toBe(3);
    expect(synergyGroupStack(synergy, { SOUL_TITHE_DEBT: 1, SOUL_LEDGER: 99 }, { SOUL_TITHE_DEBT: 1, SOUL_LEDGER: 3 })).toBe(3);
  });
  it('gates synergy G and hooks until every member is owned', () => {
    const tithe = MODIFIER_REGISTRY.getHazard('SOUL_TITHE_DEBT')!;
    const ledger = MODIFIER_REGISTRY.getBoon('SOUL_LEDGER')!;
    const partial = new ModifierRuntime([{ modifier: tithe }]);
    expect(partial.synergyG('TITHE_LEDGER')).toBe(0);
    expect(partial.synergyHooks('soul-skip')).toHaveLength(0);
    const active = new ModifierRuntime([{ modifier: tithe }, { modifier: ledger, stacks: 2 }]);
    expect(active.synergyG('TITHE_LEDGER')).toBe(2);
    expect(active.synergyHooks('soul-skip')).toMatchObject([{ synergy: { id: 'TITHE_LEDGER' }, groupStack: 2 }]);
    const jitter = MODIFIER_REGISTRY.getHazard('MIRROR_JITTER')!;
    const proliferation = MODIFIER_REGISTRY.getHazard('WILD_PROLIFERATION')!;
    const blightPair = new ModifierRuntime([{ modifier: jitter }, { modifier: proliferation }]);
    expect(blightPair.synergyHooks('extra-spawn')).toMatchObject([{ synergy: { id: 'SWARM_SHIFT' }, groupStack: 1 }]);
  });
  it('contains 15 Boon and 15 Blight synergies with members present in the modifier registry', () => {
    expect(SYNERGY_CATALOG.filter(item => item.kind === 'BOON')).toHaveLength(15);
    expect(SYNERGY_CATALOG.filter(item => item.kind === 'BLIGHT')).toHaveLength(15);
    for (const synergy of SYNERGY_CATALOG) for (const id of synergy.members) {
      expect(MODIFIER_REGISTRY.getBoon(id) ?? MODIFIER_REGISTRY.getHazard(id), `${synergy.id}:${id}`).toBeDefined();
    }
  });
});
