/** Board outlines. World 3 rooms may be triangles or pentagons. The bottom edge is always the drain, so only the other
 *  edges live here; a standard board uses the shared table's own walls and needs none of this. */
import type { Dir } from './dungeon';
import { LEFT, RIGHT, TOP } from './data';

export type Shape = 'square' | 'triangle' | 'pentagon';
type P = { x: number; y: number };
/** An edge of the outline and the direction that points into the room. */
export interface Edge { a: P; b: P; nx: number; ny: number }
const PEAK: P = { x: .735, y: .055 }, WEST = .135, EAST = 1.335, SHOULDER = .27, FOOT = .59;
const edge = (a: P, b: P): Edge => { const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy); let nx = -dy / len, ny = dx / len; if (ny < 0) { nx = -nx; ny = -ny; } return { a, b, nx, ny }; };
const roof = (y: number): Edge[] => [edge({ x: WEST, y }, PEAK), edge(PEAK, { x: EAST, y })];
export const EDGES: Record<Shape, readonly Edge[]> = { square: [], triangle: roof(FOOT), pentagon: roof(SHOULDER) };
/** Corners of the outline, for drawing. */
export const CORNERS: Record<Shape, readonly P[]> = { square: [], triangle: [{ x: WEST, y: FOOT }, PEAK, { x: EAST, y: FOOT }], pentagon: [{ x: WEST, y: FOOT }, { x: WEST, y: SHOULDER }, PEAK, { x: EAST, y: SHOULDER }, { x: EAST, y: FOOT }] };
const depth = (e: Edge, p: P) => (p.x - e.a.x) * e.nx + (p.y - e.a.y) * e.ny;
export const inside = (shape: Shape, p: P, pad = 0): boolean => EDGES[shape].every(e => depth(e, p) >= pad - 1e-9);
/** Move a point back inside, `pad` clear of every slanted edge. Returns the edge it was past. */
export function confine(shape: Shape, p: P, pad = 0): Edge | undefined {
  let hit: Edge | undefined;
  // Twice round, because the peak can push a point from one edge into the other.
  for (let i = 0; i < 3; i++) for (const e of EDGES[shape]) { const d = depth(e, p); if (d < pad - 1e-9) { p.x += e.nx * (pad - d); p.y += e.ny * (pad - d); hit = e; } }
  // Both edges at once: drop straight down from the peak.
  if (hit && !inside(shape, p, pad)) { p.x = PEAK.x; while (!inside(shape, p, pad) && p.y < 1) p.y += .005; }
  return hit;
}
/** Flip a velocity off an edge, keeping `bounce` of the head-on speed. */
export function rebound(e: Edge, v: { vx: number; vy: number }, bounce = 1): void {
  const along = v.vx * e.nx + v.vy * e.ny;
  if (along < 0) { v.vx -= (1 + bounce) * along * e.nx; v.vy -= (1 + bounce) * along * e.ny; }
}

/** Exits: middle of the left and right edges, and the top. On a pointed board the third door is the peak, where the two edges meet. */
export interface Door extends P { /** Along the wall. */ tx: number; ty: number }
const flat = { tx: 1, ty: 0 }, tall = { tx: 0, ty: 1 };
const slant = (e: Edge): Door => ({ x: (e.a.x + e.b.x) / 2 + e.nx * .015, y: (e.a.y + e.b.y) / 2 + e.ny * .015, tx: e.ny, ty: -e.nx });
const peak: Door = { x: PEAK.x, y: PEAK.y + .05, ...flat };
export const DOORS: Record<Shape, Record<Dir, Door>> = {
  square: { left: { x: LEFT, y: .34, ...tall }, right: { x: RIGHT, y: .34, ...tall }, up: { x: .735, y: TOP, ...flat } },
  triangle: { left: slant(EDGES.triangle[0]), right: slant(EDGES.triangle[1]), up: peak },
  pentagon: { left: { x: LEFT, y: .43, ...tall }, right: { x: RIGHT, y: .43, ...tall }, up: peak },
};
/** Where a launched ball comes in from the lane. */
export const entry = (shape: Shape): P => { if (shape === 'square') return { x: 1.29, y: .105 }; const p = { x: shape === 'triangle' ? 1.02 : 1.2, y: .24 }; confine(shape, p, .03); return p; };

/** Follow a straight line to the outline. `out` is the direction it would bounce off in; the open bottom gives none. */
export function trace(shape: Shape, from: P, angle: number): { x: number; y: number; out?: number } {
  const dx = Math.cos(angle), dy = Math.sin(angle), walls = [...EDGES[shape].map(e => ({ p: e.a, nx: e.nx, ny: e.ny })), { p: { x: LEFT, y: 0 }, nx: 1, ny: 0 }, { p: { x: RIGHT, y: 0 }, nx: -1, ny: 0 }, { p: { x: 0, y: TOP }, nx: 0, ny: 1 }];
  let best = dy > 0 ? (.9 - from.y) / dy : 9, out: number | undefined;
  for (const w of walls) {
    const into = dx * w.nx + dy * w.ny;
    if (into >= -1e-6) continue;
    const t = ((w.p.x - from.x) * w.nx + (w.p.y - from.y) * w.ny) / into;
    if (t > 1e-4 && t < best) { best = t; out = Math.atan2(dy - 2 * into * w.ny, dx - 2 * into * w.nx); }
  }
  return { x: from.x + dx * best, y: from.y + dy * best, out };
}
