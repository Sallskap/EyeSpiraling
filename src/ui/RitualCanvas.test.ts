import { describe, expect, it } from 'vitest';
import type { FieldEntity } from '../core/RoundEngine';
import { lineNoiseBlurPixels, omniscientLabelValues, targetHighlightRegions } from './RitualCanvas';

const entity = (id: string, role: FieldEntity['role'], x: number, y: number, side?: FieldEntity['side']) => ({
  id, role, x, y, side,
} as FieldEntity);

describe('Quadrant Lock target highlighting', () => {
  it('highlights each half occupied by targets in Spot the Difference', () => {
    expect(targetHighlightRegions([
      entity('left', 'TARGET', 20, 20, 'LEFT'), entity('right', 'TARGET', 80, 20, 'RIGHT'), entity('ambient', 'AMBIENT', 80, 80),
    ], false, 100, 100)).toEqual([{ axis: 'half', index: 0 }, { axis: 'half', index: 1 }]);
  });
  it('highlights the occupied quadrants, including multiple target quadrants', () => {
    expect(targetHighlightRegions([
      entity('tl', 'TARGET', 20, 20), entity('br', 'TARGET', 80, 80), entity('ambient', 'AMBIENT', 20, 80),
    ], true, 100, 100)).toEqual([{ axis: 'quadrant', index: 0 }, { axis: 'quadrant', index: 3 }]);
  });
});

describe('Line Noise canvas blur', () => {
  it('converts the additive 10% per-stack modifier delta into visible blur while guarding invalid values', () => {
    expect(lineNoiseBlurPixels(.1)).toBe(1);
    expect(lineNoiseBlurPixels(.3)).toBe(3);
    expect(lineNoiseBlurPixels(Number.NaN)).toBe(0);
    expect(lineNoiseBlurPixels(-.1)).toBe(0);
  });
});

describe('Omniscient Lens progressive labels', () => {
  const emoji = { primaryCategories: ['Food'], subCategories: ['Fruit'], colorCategories: ['Red'] };
  it('reveals main at one copy, main plus sub at two, then color at three or more', () => {
    expect(omniscientLabelValues(emoji, 1)).toEqual(['Food']);
    expect(omniscientLabelValues(emoji, 2)).toEqual(['Food', 'Fruit']);
    expect(omniscientLabelValues(emoji, 3)).toEqual(['Food', 'Fruit', 'Red']);
    expect(omniscientLabelValues(emoji, 5)).toEqual(['Food', 'Fruit', 'Red']);
  });
  it('does not skip a missing tier to reveal a later category', () => {
    expect(omniscientLabelValues({ primaryCategories: ['Food'], subCategories: [], colorCategories: ['Red'] }, 2)).toEqual(['Food']);
  });
});
