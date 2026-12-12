import { describe, expect, it } from 'vitest';
import { activeScannerTargets, formatTargetWindow, joinTargetClues, modifierPreviewState, resolveBlindspotClues } from './BottomScanner';
import type { FieldEntity } from '../core/RoundEngine';
import type { EmojiEntity } from '../data/emoji_taxonomy';

describe('BottomScanner modifier hover preview', () => {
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
    const clues = resolveBlindspotClues(target, [{ id: 'target', emoji: target } as unknown as FieldEntity], [emoji('main', 'Humanity', 'Animal', 'Blue'), emoji('sub', 'Nature', 'Face / Emotion', 'Green'), emoji('color', 'Food', 'Container', 'Red')], 3, true);
    expect(clues.find(clue => clue.slot === 'MAIN')?.masked).toBe(false);
    expect(clues.filter(clue => clue.masked)).toHaveLength(2);
  });
  it('exposes the modifier description and icon while a card is hovered', () => {
    expect(modifierPreviewState({ name: '🛍️ Bazaar Expansion', description: 'Adds one Boon offer slot per stack.' }, '/assets/openmoji/1F6CD-FE0F.svg')).toEqual({
      name: '🛍️ Bazaar Expansion', description: 'Adds one Boon offer slot per stack.', iconSrc: '/assets/openmoji/1F6CD-FE0F.svg',
    });
  });
  it('uses a short fallback description when catalog metadata is absent', () => {
    expect(modifierPreviewState({ name: 'Test modifier' }).description).toBe('A modifier that changes the ritual rules.');
  });
  it('joins only active target clues with slash separators for multi-target scanner states', () => {
    const target = (id: string, main: string) => ({ id, emoji: { primaryCategories: [main] } } as unknown as FieldEntity);
    const active = activeScannerTargets(target('one', 'Humanity'), [target('two', 'Nature'), target('three', 'Food')]);
    expect(joinTargetClues(active, entity => entity.emoji.primaryCategories))
      .toBe('Humanity / Nature / Food');
    expect(activeScannerTargets(null, [target('only', 'Nature')]).map(entity => entity.id)).toEqual(['only']);
  });
  it('formats finite target windows and suppresses invalid timer values', () => {
    expect(formatTargetWindow(12_345)).toBe('12.3s');
    expect(formatTargetWindow(0)).toBe('0.0s');
    expect(formatTargetWindow(Number.NaN)).toBe('—');
    expect(formatTargetWindow(Number.POSITIVE_INFINITY)).toBe('—');
  });
});
