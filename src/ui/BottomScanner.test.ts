import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { hideClues, protectedClues, scannerSlotBelowField, activeScannerTargets, applySubTagTether, attributeLockAppliesToScanner, blindspotForcesCategoryMode, blindspotOverridesScannerProtection, CATEGORY_MODE_BLIGHT_IDS, effectiveSubTagScrambleStacks, formatTargetWindow, modifierPreviewState, resolveBlindspotClues, resolveBlindspotMaskedBadges, scrambledTagOrder, scannerBlightsForceCategoryMode, scannerInventoryForcesCategoryMode, scannerCardBounds, scannerIsModifierInspection, scannerPanelGrid, scannerPanelStorageKey, SCANNER_INSPECTION_Z_INDEX, SCANNER_Z_INDEX } from './BottomScanner';
import type { FieldEntity } from '../core/RoundEngine';
import type { EmojiEntity } from '../data/emoji_taxonomy';

describe('BottomScanner modifier hover preview', () => {
  it('keeps Scanner 1 and Scanner 2+ as independently keyed targets in render order', () => {
    const targets = activeScannerTargets({ id: 'scanner-1' } as unknown as FieldEntity, ['scanner-2', 'scanner-3'].map(id => ({ id } as unknown as FieldEntity)));
    expect(targets.map(target => target.id)).toEqual(['scanner-1', 'scanner-2', 'scanner-3']);
    expect(scannerPanelStorageKey('scanner-2')).not.toBe(scannerPanelStorageKey('scanner-3'));
  });
  it('forces category-mode scanner rendering whenever Blindspot is active', () => {
    expect([0, 1, 2, 3].map(blindspotForcesCategoryMode)).toEqual([false, true, true, true]);
  });
  it('forces category mode for every Blight that masks, hides, delays, or scrambles scanner clues', () => {
    for (const id of CATEGORY_MODE_BLIGHT_IDS) expect(scannerBlightsForceCategoryMode([id]), id).toBe(true);
    expect(scannerBlightsForceCategoryMode(['BRISK_DECAY', 'CORNER_TENDRIL'])).toBe(false);
  });
  it('never derives forced category mode from Boons, including Court Crier and scanner protection Boons', () => {
    const boons = ['COURT_CRIER', 'ATTRIBUTE_LOCK', 'SUB_TAG_TETHER', 'CRISP_TELEMETRY', 'TRUE_SIGHT_MATRIX'];
    expect(scannerInventoryForcesCategoryMode(boons, [])).toBe(false);
    expect(scannerInventoryForcesCategoryMode(boons, ['STATIC_FLICKER'])).toBe(true);
    expect(CATEGORY_MODE_BLIGHT_IDS).not.toContain('ATTRIBUTE_LOCK');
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
    expect(scannerCardBounds(1_400, 900)).toEqual({ width: 260, minWidth: 220, minHeight: 180, maxHeight: 420 });
    expect(scannerCardBounds(390, 600)).toEqual({ width: 260, minWidth: 220, minHeight: 180, maxHeight: 420 });
    expect(scannerCardBounds(320, 400)).toEqual({ width: 260, minWidth: 220, minHeight: 180, maxHeight: 376 });
    expect(scannerCardBounds(300, 180)).toEqual({ width: 260, minWidth: 220, minHeight: 156, maxHeight: 156 });
    expect(scannerCardBounds(200, 500)).toMatchObject({ width: 176, minWidth: 176, minHeight: 180 });
    expect(scannerCardBounds(390, 600, 4, 1).maxHeight).toBeLessThan(scannerCardBounds(390, 600, 1, 1).maxHeight);
    expect(scannerCardBounds(390, 600, 10, 1).maxHeight).toBeGreaterThanOrEqual(180);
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
  it('restores one stripped SUB clue per Sub-Tag Tether copy', () => {
    expect(effectiveSubTagScrambleStacks(3, 1)).toBe(2);
    expect(effectiveSubTagScrambleStacks(2, 2)).toBe(0);
    expect(effectiveSubTagScrambleStacks(1, Number.NaN)).toBe(1);
    expect(effectiveSubTagScrambleStacks(Number.NaN, 3)).toBe(0);
    const oneRemainingScramble = effectiveSubTagScrambleStacks(2, 1) > 0 ? ['SUB' as const] : [];
    const noRemainingScramble = effectiveSubTagScrambleStacks(2, 2) > 0 ? ['SUB' as const] : [];
    expect(applySubTagTether(oneRemainingScramble, 2, 1)).toEqual(['SUB']);
    expect(applySubTagTether(noRemainingScramble, 2, 2)).toEqual([]);
    expect(applySubTagTether(['MAIN', 'SUB'], 0, 1)).toEqual(['MAIN']);
    const app = readFileSync(new URL('./App.tsx', import.meta.url), 'utf8');
    expect(app).toContain('subTagScrambleStacks={scannerImmune ? 0 : subTagScrambleStacks} subTagTetherStacks={subTagTetherStacks}');
  });
  it('caps Seal Breaker at x1, hides MAIN on all panels, and wins against Attribute Lock', () => {
    expect(attributeLockAppliesToScanner(true, 1, 1)).toBe(false);
    expect(attributeLockAppliesToScanner(true, 3, 3)).toBe(false);
    expect(attributeLockAppliesToScanner(true, 0, 1)).toBe(true);
    expect(resolveBlindspotMaskedBadges(0, true, 1, 1)).toEqual(['MAIN']);
    expect(resolveBlindspotMaskedBadges(0, true, 1, 2)).toEqual(['MAIN']);
    expect(resolveBlindspotMaskedBadges(2, true, 0, 1)).toEqual(['SUB']);
    expect(resolveBlindspotMaskedBadges(2, true, 1, 1)).toEqual(['MAIN']);
    expect(resolveBlindspotMaskedBadges(2, true, 1, 2)).toEqual(['MAIN']);
  });
  it('keeps Seal Breaker subject to True Sight until Blindspot overrides scanner protection', () => {
    const app = readFileSync(new URL('./App.tsx', import.meta.url), 'utf8');
    expect(app).toContain('blindspotStacks={scannerImmune ? 0 : blindspotStacks}');
    expect(app).toContain('sealBreakerStacks={scannerImmune ? 0 : sealBreakerStacks}');
    expect(app).toContain("liveInventory.boons.includes('TRUE_SIGHT_MATRIX') && !blindspotOverridesScannerBoons");
  });
  it('uses Directional Indication x2 to suppress non-directional clue readouts', () => {
    const app = readFileSync(new URL('./App.tsx', import.meta.url), 'utf8');
    const scanner = readFileSync(new URL('./BottomScanner.tsx', import.meta.url), 'utf8');
    expect(app).toContain('directionalIndicationRules(directionalIndicationStacks)');
    expect(app).toContain('directionalOnly={godMachinePhaseTwo}');
    expect(scanner).toContain('directionalOnly && !rescued ? null : emojiOnly');
    expect(scanner).toContain('!directionalOnly && !emojiOnly');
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
  it('keeps stacked synergy reveals beneath the component preview description', () => {
    expect(modifierPreviewState({ name: 'Lens', description: 'Changes the scanner.' }, undefined, [
      '??? (??? + Monochrome Lens)',
      'Counter-Pulse (Early Warning Ring + Thespian’s Grace)\nRebound: ...\nPrimary: ...',
    ])).toMatchObject({ componentSynergies: ['??? (??? + Monochrome Lens)', expect.stringContaining('Counter-Pulse')] });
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
  it('keeps scanners in the strip under the field, right to left, and gives up when they do not fit', () => {
    const field = { left: 44, right: 1_118, bottom: 620 };
    expect(scannerSlotBelowField(0, field, 950, 260)).toEqual({ left: 858, top: 632 });
    expect(scannerSlotBelowField(3, field, 950, 260)).toEqual({ left: 42, top: 632 });
    expect(scannerSlotBelowField(4, field, 950, 260)).toBeNull();
    expect(scannerSlotBelowField(0, field, 700, 260)).toBeNull();
  });
  it('protects each clue with its own Boon, and loses that to the Blights that break it', () => {
    const none = { sealBreakers: 0, scrambles: 0, blindspots: 0 }, all = { attributeLock: true, tethers: 1, crisp: true };
    expect(protectedClues({ attributeLock: false, tethers: 0, crisp: false }, none)).toEqual({ MAIN: false, SUB: false, COLOR: false });
    expect(protectedClues(all, none)).toEqual({ MAIN: true, SUB: true, COLOR: true });
    expect(protectedClues(all, { ...none, sealBreakers: 1 }).MAIN).toBe(false); expect(protectedClues(all, { ...none, scrambles: 2 }).SUB).toBe(false); expect(protectedClues(all, { ...none, blindspots: 3 })).toEqual({ MAIN: false, SUB: false, COLOR: false });
  });
  it('hides one more clue for each copy, and the same ones all the time a target is up', () => {
    const colors = ['White', 'Grey', 'Blue', 'Multi-color'], hidden = (count: number, seed = 'a') => hideClues(colors, count, seed).filter(one => one === null).length;
    expect([0, 1, 2, 3, 4, 9, Number.NaN].map(count => hidden(count))).toEqual([0, 1, 2, 3, 4, 4, 0]); expect(hideClues(colors, 2, 'a')).toEqual(hideClues(colors, 2, 'a'));
    for (const [index, color] of hideClues(colors, 1, 'a').entries()) if (color === null) expect(hideClues(colors, 2, 'a')[index]).toBeNull();
    expect(new Set(Array.from({ length: 40 }, (_, seed) => hideClues(colors, 1, `${seed}`).indexOf(null))).size).toBe(4);
  });
});
