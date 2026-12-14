import { describe, expect, it } from 'vitest';
import { clampDockPosition, clampPanelTranslation, dockPositionStorageKey, dockTranslationForAnchor, readSavedDockPosition, saveDockPosition, serializeDockPosition, separatePanelTranslation, snapDockOffsets } from './useDraggableDock';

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
  it('anchors an oversized panel at non-negative viewport coordinates', () => {
    expect(clampPanelTranslation({ left: 20, top: 10, width: 1_000, height: 900 }, 0, 0, 800, 600)).toEqual({ x: -20, y: -10 });
  });
  it('persists viewport positions and clamps restored coordinates within the current viewport', () => {
    const position = saveDockPosition({ left: 980, top: 750, width: 200, height: 120 }, 1_000, 800);
    expect(position).toEqual({ left: 800, top: 680 });
    expect(clampDockPosition(-200, 900, 200, 120, 1_000, 800)).toEqual({ left: 0, top: 680 });
    const storage = serializeDockPosition({ left: 980, top: 750, width: 200, height: 120 }, 1_000, 800);
    expect(dockPositionStorageKey('vitals')).toBe('eyespiraling-hud:v2:vitals');
    expect(readSavedDockPosition(storage, 1_000, 800)).toEqual(position);
    expect(readSavedDockPosition(JSON.stringify({ left: 900, top: 700 }), 800, 600)).toEqual({ left: 800, top: 600 });
    expect(readSavedDockPosition('{invalid', 800, 600)).toBeNull();
    const smallerViewport = readSavedDockPosition(storage, 800, 600)!;
    expect(dockTranslationForAnchor({ left: 40, top: 50, width: 200, height: 120 }, smallerViewport.left, smallerViewport.top, 800, 600)).toEqual({ x: 560, y: 430 });
  });
  it('restores the same viewport anchor when phase layout changes the panel flow position', () => {
    const firstBase = { left: 30, top: 160, width: 260, height: 120 };
    const saved = saveDockPosition({ left: 410, top: 225, width: 260, height: 120 }, 1_000, 800);
    const firstOffset = dockTranslationForAnchor(firstBase, saved.left, saved.top, 1_000, 800);
    const secondBase = { ...firstBase, left: 250, top: 80 };
    const secondOffset = dockTranslationForAnchor(secondBase, saved.left, saved.top, 1_000, 800);
    expect({ left: firstBase.left + firstOffset.x, top: firstBase.top + firstOffset.y }).toEqual(saved);
    expect({ left: secondBase.left + secondOffset.x, top: secondBase.top + secondOffset.y }).toEqual(saved);
  });
  it('moves a scanner card to the nearest clear viewport slot instead of overlapping another scanner', () => {
    const card = { left: 100, top: 100, width: 100, height: 100 };
    const result = separatePanelTranslation(card, 0, 0, 500, 400, [{ left: 100, top: 100, width: 100, height: 100 }]);
    expect(result).toEqual({ x: 110, y: 0 });
    expect(card.left + result.x).toBeGreaterThanOrEqual(210);
  });
});
