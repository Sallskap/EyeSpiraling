import { describe, expect, it } from 'vitest';
import { clampPanelTranslation, separatePanelTranslation, snapDockOffsets } from './useDraggableDock';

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
  it('keeps a freely dragged panel inside all viewport edges', () => {
    const rect = { left: 240, top: 180, width: 260, height: 200 };
    expect(clampPanelTranslation(rect, -900, -700, 900, 700)).toEqual({ x: -228, y: -168 });
    expect(clampPanelTranslation(rect, 900, 700, 900, 700)).toEqual({ x: 388, y: 308 });
  });
  it('centers a panel that is larger than the available viewport area', () => {
    expect(clampPanelTranslation({ left: 20, top: 10, width: 1_000, height: 900 }, 0, 0, 800, 600)).toEqual({ x: -120, y: -160 });
  });
  it('moves a scanner card to the nearest clear viewport slot instead of overlapping another scanner', () => {
    const card = { left: 100, top: 100, width: 100, height: 100 };
    const result = separatePanelTranslation(card, 0, 0, 500, 400, [{ left: 100, top: 100, width: 100, height: 100 }]);
    expect(result).toEqual({ x: 110, y: 0 });
    expect(card.left + result.x).toBeGreaterThanOrEqual(210);
  });
});
