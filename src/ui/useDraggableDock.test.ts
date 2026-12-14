import { describe, expect, it } from 'vitest';
import { clampPanelTranslation, separatePanelTranslation, snapDockOffsets } from './useDraggableDock';

describe('HUD dock positioning', () => {
  it('snaps flush only when released within the edge threshold', () => {
    const near = snapDockOffsets({ left: 9, top: 100, width: 200, height: 120 }, 0, 30, 1_200, 800, 10);
    expect(near).toEqual({ x: -9, y: 30 });
    const farther = snapDockOffsets({ left: 14, top: 100, width: 200, height: 120 }, 0, 30, 1_200, 800, 10);
    expect(farther).toEqual({ x: 0, y: 30 });
  });
  it('snaps to top and bottom edges and safely clamps unrelated axes', () => {
    expect(snapDockOffsets({ left: 800, top: 8, width: 200, height: 120 }, 50, 0, 1_200, 800)).toEqual({ x: 50, y: -8 });
    expect(snapDockOffsets({ left: 800, top: 672, width: 200, height: 120 }, 50, 0, 1_200, 800)).toEqual({ x: 50, y: 8 });
    expect(snapDockOffsets({ left: 1_100, top: 100, width: 200, height: 120 }, 300, 0, 1_200, 800)).toEqual({ x: 200, y: 0 });
  });
  it('keeps a freely dragged panel inside all viewport edges', () => {
    const rect = { left: 240, top: 180, width: 260, height: 200 };
    expect(clampPanelTranslation(rect, -900, -700, 900, 700)).toEqual({ x: -240, y: -180 });
    expect(clampPanelTranslation(rect, 900, 700, 900, 700)).toEqual({ x: 400, y: 320 });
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
