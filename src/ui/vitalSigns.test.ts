import { describe, expect, it } from 'vitest';
import { modifierPreviewState, scannerOneVisible } from './BottomScanner';
import { modifierInventoryPreviewItems, VITAL_SIGNS_BLIGHTS_LABEL } from './vitalSigns';

describe('Vital Signs modifier hover previews', () => {
  it('shows Scanner 1 only for a Vital Signs modifier hover while the menu is open', () => {
    expect(scannerOneVisible(false, true)).toBe(false);
    expect(scannerOneVisible(true, false)).toBe(false);
    expect(scannerOneVisible(true, true)).toBe(true);
  });
  it('uses Blights as the visible Vital Signs inventory label', () => {
    expect(VITAL_SIGNS_BLIGHTS_LABEL).toBe('BLIGHTS');
  });
  it('groups active Boons and Blights into previewable entries with temporary markers preserved', () => {
    const entries = modifierInventoryPreviewItems(
      ['TIMECUNDITY', 'TIMECUNDITY'],
      ['INTRUDING_INTRUDERS', 'INTRUDING_INTRUDERS'],
      ['INTRUDING_INTRUDERS'],
    );
    expect(entries.map(entry => [entry.kind, entry.id, entry.count, entry.temporary])).toEqual([
      ['BOON', 'TIMECUNDITY', 2, false],
      ['HAZARD', 'INTRUDING_INTRUDERS', 1, false],
      ['HAZARD', 'INTRUDING_INTRUDERS', 1, true],
    ]);
    expect(entries.map(entry => entry.label)).toEqual([
      '[⏳ Timecundity x2]',
      '[👥 Intruding Intruders]',
      '(👥 Intruding Intruders)',
    ]);
    for (const entry of entries) {
      expect(modifierPreviewState(entry.modifier).description.length).toBeGreaterThan(0);
    }
  });
});
