export type PinballRailMode = 'shop-board' | 'board-editor';
export interface RailRect { left: number; top: number; right: number; bottom: number; }

export function pinballRailMode(editorOpen: boolean): PinballRailMode {
  return editorOpen ? 'board-editor' : 'shop-board';
}

export function pinballRailRects(viewportWidth: number, top: number, height: number, mode: PinballRailMode): { shop: RailRect | null; editor: RailRect | null } {
  const width = Math.max(0, Math.min(360, viewportWidth - 24));
  const rail = { left: Math.max(0, viewportWidth - width - 12), top, right: Math.max(0, viewportWidth - 12), bottom: top + height };
  return mode === 'board-editor' ? { shop: null, editor: rail } : { shop: rail, editor: null };
}

export function railRectsIntersect(a: RailRect | null, b: RailRect | null): boolean {
  return !!a && !!b && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}
