import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { modifierPreviewState } from './BottomScanner';
import { formatModifiers, modifierInventoryPreviewItems, VITAL_SIGNS_BLIGHTS_LABEL } from './vitalSigns';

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
  it('aggregates scanner stacks past catalog x3 limits into one visible badge', () => {
    const stacks = (count: number) => Array.from({ length: count }, () => ({ id: 'CHESTER_BACKLINE_BLIGHT', stackLimit: 3 }));
    expect(formatModifiers(stacks(4))).toBe('[🏯 Backline Reinforcements x4]');
    expect(formatModifiers(stacks(5))).toBe('[🏯 Backline Reinforcements x5]');
  });
});

describe('a clicked description', () => {
  it('is kept on the scanner from every Vital Signs list, the parts list and the daily brief, but not from shop offers', () => {
    const source = readFileSync(new URL('./App.tsx', import.meta.url), 'utf8').split('\n');
    const lists = source.filter(line => line.includes('class="inventory-modifiers') && line.includes('onMouseEnter'));
    expect(lists).toHaveLength(4);
    for (const line of lists) expect(line).toContain('onClick={togglePin}');
    expect(source.filter(line => line.includes('pinball-part-row-name') && line.includes('onClick={togglePin}'))).toHaveLength(1);
    expect(source.some(line => line.includes('<DailyBrief') && line.includes('onPin={togglePin}'))).toBe(true);
    for (const line of source.filter(line => line.includes('previewModifier(offer.boon)'))) expect(line).not.toContain('togglePin');
  });
});
