import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modifierPreviewState } from './BottomScanner';
import { modifierInventoryPreviewItems, VITAL_SIGNS_BLIGHTS_LABEL } from './vitalSigns';

const appSource = readFileSync(new URL('./App.tsx', import.meta.url), 'utf8');

describe('Vital Signs modifier hover previews', () => {
  it('shows full Boon and Blight descriptions on hover or focus with the menu either open or closed', () => {
    expect(appSource).toContain('onMouseEnter={() => previewModifier(item.modifier)}');
    expect(appSource).toContain('onFocus={() => previewModifier(item.modifier)}');
    expect(appSource).toContain('<BottomScanner modifierPreview={modifierPreview}');
    expect(appSource).not.toContain('setVitalSignsPreview');
    expect(appSource).not.toMatch(/if\s*\(showMenu\)[^\n]*(?:previewModifier|ModifierPreview)/);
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
