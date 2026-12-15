import { describe, expect, it } from 'vitest';
import { activeScannerTargets, blindspotForcesCategoryMode, blindspotOverridesScannerProtection, CATEGORY_MODE_BLIGHT_IDS, formatTargetWindow, modifierPreviewState, resolveBlindspotClues, scrambledTagOrder, scannerBlightsForceCategoryMode, scannerCardBounds, scannerIsModifierInspection, scannerOneVisible, scannerPanelGrid, scannerPanelStorageKey, SCANNER_INSPECTION_Z_INDEX, SCANNER_Z_INDEX, visibleScannerTargets } from './BottomScanner';
import type { FieldEntity } from '../core/RoundEngine';
import type { EmojiEntity } from '../data/emoji_taxonomy';

describe('BottomScanner modifier hover preview', () => {
  it('shows Scanner 1 only while the open-menu Vital Signs modifier is hovered or focused', () => {
    const targets = ['primary', 'additional'].map(id => ({ id } as unknown as FieldEntity));
    expect(scannerOneVisible(false, true)).toBe(false);
    expect(scannerOneVisible(true, false)).toBe(false);
    expect(visibleScannerTargets(targets, scannerOneVisible(false, true)).map(target => target.id)).toEqual(['additional']);
    expect(visibleScannerTargets(targets, scannerOneVisible(true, true)).map(target => target.id)).toEqual(['primary', 'additional']);
  });
  it('keeps Scanner 2+ visible and independently ordered while Scanner 1 is hidden', () => {
    const targets = ['primary', 'scanner-2', 'scanner-3'].map(id => ({ id } as unknown as FieldEntity));
    expect(visibleScannerTargets(targets, false).map(target => target.id)).toEqual(['scanner-2', 'scanner-3']);
    expect(visibleScannerTargets(targets, true).map(target => target.id)).toEqual(['primary', 'scanner-2', 'scanner-3']);
  });
  it('forces category-mode scanner rendering whenever Blindspot is active', () => {
    expect([0, 1, 2, 3].map(blindspotForcesCategoryMode)).toEqual([false, true, true, true]);
  });
  it('forces category mode for every Blight that masks, hides, delays, or scrambles scanner clues', () => {
    for (const id of CATEGORY_MODE_BLIGHT_IDS) expect(scannerBlightsForceCategoryMode([id]), id).toBe(true);
    expect(scannerBlightsForceCategoryMode(['BRISK_DECAY', 'CORNER_TENDRIL'])).toBe(false);
  });
  it('keeps scanner cards in a dedicated layer above ordinary HUD panels', () => {
    expect(SCANNER_Z_INDEX).toBeGreaterThan(99);
  });
  it('promotes only Scanner 1 when a Vital Signs modifier preview is active', () => {
    const preview = modifierPreviewState({ name: 'Test Boon', description: 'Preview text.' });
    expect(scannerIsModifierInspection(1, preview)).toBe(true);
    expect(scannerIsModifierInspection(1, null)).toBe(false);
    expect(scannerIsModifierInspection(2, preview)).toBe(false);
    expect(SCANNER_INSPECTION_Z_INDEX).toBeGreaterThan(10_000);
  });
  it('uses stable, independent storage identities for each scanner target', () => {
    expect(scannerPanelStorageKey('target-a')).toBe('scanner-target-a');
    expect(scannerPanelStorageKey('target-b')).toBe('scanner-target-b');
    expect(scannerPanelStorageKey(null)).toBe('scanner-primary');
    expect(scannerPanelStorageKey('primary')).toBe('scanner-primary');
  });
  it('allocates responsive, non-overlapping grid slots for all active target cards', () => {
    const desktop = scannerPanelGrid(5, 1_400);
    expect(desktop.columns).toBe(3);
    expect(desktop.slots).toEqual([
      { column: 1, row: 1 }, { column: 2, row: 1 }, { column: 3, row: 1 },
      { column: 1, row: 2 }, { column: 2, row: 2 },
    ]);
    expect(new Set(desktop.slots.map(slot => `${slot.column}:${slot.row}`)).size).toBe(5);
    const mobile = scannerPanelGrid(3, 390);
    expect(mobile.columns).toBe(1);
    expect(mobile.slots.map(slot => slot.row)).toEqual([1, 2, 3]);
  });
  it('keeps each scanner card compact and bounded on desktop and narrow screens', () => {
    expect(scannerCardBounds(1_400, 900)).toEqual({ width: 260, maxHeight: 420 });
    expect(scannerCardBounds(390, 600)).toEqual({ width: 260, maxHeight: 420 });
    expect(scannerCardBounds(320, 400)).toEqual({ width: 260, maxHeight: 376 });
    expect(scannerCardBounds(300, 180)).toEqual({ width: 260, maxHeight: 156 });
    expect(scannerCardBounds(390, 600, 4, 1).maxHeight).toBeLessThan(scannerCardBounds(390, 600, 1, 1).maxHeight);
    expect(scannerCardBounds(1_400, 900, 4, 3).maxHeight).toBe(420);
  });
  it.each([1, 2, 3])('converts image hints to distinct safe category clues and masks the expected slots at x%d', (stacks) => {
    const emoji = (hexcode: string, main: string, sub: string, color: string) => ({ hexcode, character: 'x', annotation: hexcode, assetPath: '', primaryCategories: [main], subCategories: [sub], colorCategories: [color], openmojiGroup: '', openmojiSubgroup: '', tags: [] }) as unknown as EmojiEntity;
    const target = emoji('target', 'Humanity', 'Face / Emotion', 'Red');
    const active = [{ id: 'target', emoji: target } as unknown as FieldEntity];
    const catalog = [emoji('main', 'Humanity', 'Animal', 'Blue'), emoji('sub', 'Nature', 'Face / Emotion', 'Green'), emoji('color', 'Food', 'Container', 'Red')];
    const clues = resolveBlindspotClues(target, active, catalog, stacks);
    expect(clues).toHaveLength(3);
    expect(new Set(clues.map(clue => clue.emoji.hexcode)).size).toBe(3);
    expect(clues.every(clue => clue.emoji.hexcode !== target.hexcode)).toBe(true);
    expect(clues.find(clue => clue.slot === 'MAIN')?.emoji.primaryCategories).toContain('Humanity');
    expect(clues.find(clue => clue.slot === 'SUB')?.emoji.subCategories).toContain('Face / Emotion');
    expect(clues.find(clue => clue.slot === 'COLOR')?.emoji.colorCategories).toContain('Red');
    expect(clues.filter(clue => clue.masked)).toHaveLength(stacks - 1);
    expect(clues.filter(clue => !clue.masked)).toHaveLength(4 - stacks);
  });
  it('keeps the converted MAIN clue when Attribute Lock is active', () => {
    const emoji = (hexcode: string, main: string, sub: string, color: string) => ({ hexcode, character: 'x', annotation: hexcode, assetPath: '', primaryCategories: [main], subCategories: [sub], colorCategories: [color], openmojiGroup: '', openmojiSubgroup: '', tags: [] }) as unknown as EmojiEntity;
    const target = emoji('target', 'Humanity', 'Face / Emotion', 'Red');
    const clues = resolveBlindspotClues(target, [{ id: 'target', emoji: target } as unknown as FieldEntity], [emoji('main', 'Humanity', 'Animal', 'Blue'), emoji('sub', 'Nature', 'Face / Emotion', 'Green'), emoji('color', 'Food', 'Container', 'Red')], 2, true);
    expect(clues.find(clue => clue.slot === 'MAIN')?.masked).toBe(false);
    expect(clues.filter(clue => clue.masked)).toHaveLength(1);
  });
  it('lets max-stack Blindspot override Attribute Lock and masks the MAIN clue', () => {
    const emoji = (hexcode: string, main: string, sub: string, color: string) => ({ hexcode, character: 'x', annotation: hexcode, assetPath: '', primaryCategories: [main], subCategories: [sub], colorCategories: [color], openmojiGroup: '', openmojiSubgroup: '', tags: [] }) as unknown as EmojiEntity;
    const target = emoji('target', 'Humanity', 'Face / Emotion', 'Red');
    const clues = resolveBlindspotClues(target, [{ id: 'target', emoji: target } as unknown as FieldEntity], [emoji('main', 'Humanity', 'Animal', 'Blue'), emoji('sub', 'Nature', 'Face / Emotion', 'Green'), emoji('color', 'Food', 'Container', 'Red')], 3, true);
    expect(clues.find(clue => clue.slot === 'MAIN')?.masked).toBe(true);
    expect(clues.filter(clue => clue.masked)).toHaveLength(2);
  });
  it('only overrides scanner-protecting Boons at max Blindspot stacks', () => {
    expect(blindspotOverridesScannerProtection(2)).toBe(false);
    expect(blindspotOverridesScannerProtection(3)).toBe(true);
  });
  it('exposes the modifier description and icon while a card is hovered', () => {
    expect(modifierPreviewState({ name: '🛍️ Bazaar Expansion', description: 'Adds one Boon offer slot per stack.' }, '/assets/openmoji/1F6CD-FE0F.svg')).toEqual({
      name: '🛍️ Bazaar Expansion', description: 'Adds one Boon offer slot per stack.', iconSrc: '/assets/openmoji/1F6CD-FE0F.svg',
    });
  });
  it('uses a short fallback description when catalog metadata is absent', () => {
    expect(modifierPreviewState({ name: 'Test modifier' }).description).toBe('A modifier that changes the ritual rules.');
  });
  it('returns distinct active targets for separate scanner units', () => {
    const target = (id: string, main: string) => ({ id, emoji: { primaryCategories: [main] } } as unknown as FieldEntity);
    const active = activeScannerTargets(target('one', 'Humanity'), [target('two', 'Nature'), target('three', 'Food')]);
    expect(active.map(entity => entity.emoji.primaryCategories[0])).toEqual(['Humanity', 'Nature', 'Food']);
    expect(activeScannerTargets(null, [target('only', 'Nature')]).map(entity => entity.id)).toEqual(['only']);
  });
  it('formats finite target windows and suppresses invalid timer values', () => {
    expect(formatTargetWindow(12_345)).toBe('12.3s');
    expect(formatTargetWindow(0)).toBe('0.0s');
    expect(formatTargetWindow(Number.NaN)).toBe('—');
    expect(formatTargetWindow(Number.POSITIVE_INFINITY)).toBe('—');
  });
  it('changes randomized scanner category positions on each scramble interval', () => {
    expect(new Set(scrambledTagOrder('target:0'))).toEqual(new Set(['MAIN', 'SUB', 'COLOR']));
    expect(scrambledTagOrder('target:0')).not.toEqual(scrambledTagOrder('target:1'));
  });
});
