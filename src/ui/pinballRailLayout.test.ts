import { describe, expect, it } from 'vitest';
import { pinballRailMode, pinballRailRects, railRectsIntersect } from './pinballRailLayout';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('./App.tsx', import.meta.url), 'utf8');
const dock = readFileSync(new URL('./useDraggableDock.ts', import.meta.url), 'utf8');

describe('Pinball right rail layout', () => {
  it('keeps the Board Editor rect separate from the shop/action column at desktop widths', () => {
    for (const viewportWidth of [1_024, 1_280, 1_440, 1_920]) {
      const editorMode = pinballRailRects(viewportWidth, 120, 900, pinballRailMode(true));
      const shopMode = pinballRailRects(viewportWidth, 120, 900, pinballRailMode(false));
      expect(editorMode.shop).toBeNull();
      expect(shopMode.editor).toBeNull();
      expect(railRectsIntersect(editorMode.editor, editorMode.shop)).toBe(false);
      expect(railRectsIntersect(shopMode.editor, shopMode.shop)).toBe(false);
    }
  });

  it('uses one collision-tracked Pinball rail and resizes its exclusion bounds with the editor', () => {
    expect(app).toContain('data-pinball-rail-mode={currentPinballRailMode}');
    expect(app).toContain("currentPinballRailMode === 'shop-board'");
    expect(app).toContain("currentPinballRailMode === 'board-editor'");
    expect(app).toContain('ref={pinballDock.panelRef}');
    expect(dock).toContain('new ResizeObserver');
    expect(dock).toContain('applyCollisionLayout(record, { ...position, width: size.width, height: size.height })');
  });
});
