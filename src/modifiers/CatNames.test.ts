import { describe, expect, it } from 'vitest';
import { CAT_NAMES } from './CatNames';
import { BLIGHT_CATALOG, BOON_CATALOG, MODIFIER_REGISTRY } from './ModifierCatalog';
import { SYNERGY_CATALOG } from './SynergyCatalog';
import { formatAllSynergies } from './SynergyReveal';

describe('cat names', () => {
  it('are on the shelf, one each, under the same ids', () => {
    const all = [...BOON_CATALOG, ...BLIGHT_CATALOG];
    for (const [id, { now }] of Object.entries(CAT_NAMES)) expect((MODIFIER_REGISTRY.getBoon(id) ?? MODIFIER_REGISTRY.getHazard(id))!.name).toContain(now);
    expect(new Set(all.map(item => item.name)).size).toBe(all.length);
  });
  it('leave no old name in anything a player reads', () => {
    const text = [...[...BOON_CATALOG, ...BLIGHT_CATALOG].flatMap(item => [item.name, item.summary]), ...formatAllSynergies(SYNERGY_CATALOG.flatMap(item => item.members))].join('\n');
    for (const { was } of Object.values(CAT_NAMES)) expect(text).not.toContain(was);
    expect(text).toContain('Meowny Tithe Debt');
  });
});
