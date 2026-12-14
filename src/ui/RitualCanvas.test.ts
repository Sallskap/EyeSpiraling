import { describe, expect, it } from 'vitest';
import type { FieldEntity } from '../core/RoundEngine';
import { targetHighlightRegions } from './RitualCanvas';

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
