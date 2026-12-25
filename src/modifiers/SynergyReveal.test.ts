import { describe, expect, it } from 'vitest';
import { formatAllSynergies, formatComponentSynergies, formatSynergyReveal, revealSynergy } from './SynergyReveal';
import { SYNERGY_CATALOG } from './SynergyCatalog';

describe('synergy scanner and component reveal', () => {
  const eyeLock = SYNERGY_CATALOG.find(item => item.id === 'EYE_LOCK')!;

  it('masks all component names and synergy details until ownership reveals them', () => {
    expect(formatSynergyReveal(eyeLock, [])).toBe('??? (??? + ???)');
    const partial = revealSynergy(eyeLock, ['MONOCHROME_LENS']);
    expect(partial.name).toBe('???');
    expect(partial.components).toEqual(['???', 'Monochrome Lens']);
    expect(partial.rebound).toBeUndefined();
    expect(formatSynergyReveal(eyeLock, ['MONOCHROME_LENS'])).toBe('??? (??? + Monochrome Lens)');
  });

  it('reveals the synergy name and both effects only when all components are owned', () => {
    const full = formatSynergyReveal(eyeLock, ['UNBLINKING_EYE', 'MONOCHROME_LENS']);
    expect(full).toContain('Eye Lock (Unblinking Cat’s Eye + Monochrome Lens)');
    expect(full).toContain('Rebound:');
    expect(full).toContain('Primary:');
    expect(formatAllSynergies(['UNBLINKING_EYE', 'MONOCHROME_LENS'])).toHaveLength(40);
  });

  it('lists every synergy on a shared component in separate vertical entries', () => {
    const entries = formatComponentSynergies('THESPIAN_S_GRACE', []);
    expect(entries).toHaveLength(2);
    expect(entries.every(entry => entry.startsWith('??? ('))).toBe(true);
    const revealed = formatComponentSynergies('THESPIAN_S_GRACE', ['THESPIAN_S_GRACE']);
    expect(revealed).toHaveLength(2);
    expect(revealed.every(entry => entry.includes('Thespian'))).toBe(true);
  });
});
