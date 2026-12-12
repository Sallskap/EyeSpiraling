import { describe, expect, it } from 'vitest';
import { snapDockOffsets } from './useDraggableDock';

describe('HUD dock positioning', () => {
  it('snaps to the closest viewport edge and clamps the panel vertically', () => {
    const result = snapDockOffsets({ left: 280, top: 750, width: 200, height: 120 }, 180, 650, 1_200, 800, 12);
    expect(result.x).toBe(-88);
    expect(result.y).toBe(568);
  });
  it('chooses the right edge when that is nearer', () => {
    const result = snapDockOffsets({ left: 800, top: 100, width: 200, height: 120 }, 50, 0, 1_200, 800, 12);
    expect(result.x).toBe(238);
    expect(result.y).toBe(0);
  });
});
