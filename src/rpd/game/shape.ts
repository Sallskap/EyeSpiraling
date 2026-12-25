/** Board outlines. World 3 rooms may be triangles or pentagons. The bottom edge is always the drain, so only the other
 *  edges live here; a standard board uses the shared table's own walls and needs none of this. */
import type { Dir } from './dungeon';
import { LEFT, RIGHT, TOP } from './data';

export type Shape = 'square' | 'triangle' | 'pentagon' | 'star' | 'heart' | 'circle' | 'ell' | 'elr' | 'ess' | 'zee' | 'coil' | 'loc' | 'fork';
type P = { x: number; y: number };
/** An edge of the outline and the direction that points into the room. */
export interface Edge { a: P; b: P; nx: number; ny: number }
const PEAK: P = { x: .735, y: .055 }, WEST = .135, EAST = 1.335, SHOULDER = .27, FOOT = .59;
const edge = (a: P, b: P): Edge => { const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy); let nx = -dy / len, ny = dx / len; if (ny < 0) { nx = -nx; ny = -ny; } return { a, b, nx, ny }; };
const roof = (y: number): Edge[] => [edge({ x: WEST, y }, PEAK), edge(PEAK, { x: EAST, y })];
/** World 4's outlines have notches and curves, so they are drawn as a line from the left foot to the right one. */
const flip = (list: readonly P[]): P[] => [...list].reverse().map(p => ({ x: WEST + EAST - p.x, y: p.y })), P = (...n: number[]): P[] => Array.from({ length: n.length / 2 }, (_, i) => ({ x: n[i * 2], y: n[i * 2 + 1] }));
const half = { star: P(WEST, FOOT, .35, .42, WEST, .22, .53, .21), heart: P(WEST, FOOT, WEST, .29, .16, .19, .23, .105, .34, .06, .47, .065, .6, .115) };
const arc: P[] = Array.from({ length: 13 }, (_, i) => { const a = Math.PI * (1 + i / 12); return { x: PEAK.x + Math.cos(a) * .6, y: .5 + Math.sin(a) * .445 }; });
const ell = P(WEST, FOOT, WEST, .055, .76, .055, .76, .33, EAST, .33, EAST, FOOT);
export const LINES: Partial<Record<Shape, readonly P[]>> = {
  star: [...half.star, PEAK, ...flip(half.star)], heart: [...half.heart, { x: PEAK.x, y: .215 }, ...flip(half.heart)],
  circle: [{ x: WEST, y: FOOT }, ...arc, { x: EAST, y: FOOT }], ell, elr: flip(ell),
};
/* World 5's courses: floors stacked over each other, joined by a bend at one end (or both). */
const STOREY = .62, RAMP = .19, TIP = .92, tallness = (shelves: number) => -.16 - (shelves - 1) * STOREY - .5;
/** Where a shelf meets its wall: 0 is the lowest one. */
const shelfAt = (i: number) => -.16 - i * STOREY;
/** Shelves reach out from the wall and slope down to the bend. `first` is the side the highest one grows from. */
const course = (shelves: number, first: 'west' | 'east'): P[] => {
  const top = tallness(shelves), sides = Array.from({ length: shelves }, (_, i) => (shelves - 1 - i) % 2 === 0 === (first === 'west') ? 'west' : 'east'), mirror = (p: P) => ({ x: WEST + EAST - p.x, y: p.y });
  // Underside out to the tip, then back along the top.
  const shelf = (i: number): P[] => { const y = shelfAt(i); return [{ x: WEST, y: y + .13 }, { x: TIP, y: y + RAMP + .09 }, { x: TIP, y: y + RAMP }, { x: WEST, y }]; };
  const west = sides.flatMap((s, i) => s === 'west' ? shelf(i) : []), east = sides.flatMap((s, i) => s === 'east' ? shelf(i).map(mirror) : []);
  return [{ x: WEST, y: FOOT }, ...west, { x: WEST, y: top }, { x: EAST, y: top }, ...east.reverse(), { x: EAST, y: FOOT }];
};
const FORKS = [0, 1].map(shelfAt);
Object.assign(LINES, { ess: course(2, 'west'), zee: course(2, 'east'), coil: course(3, 'west'), loc: course(3, 'east'), fork: P(WEST, FOOT, WEST, tallness(2), EAST, tallness(2), EAST, FOOT) });
/** Islands in the middle of a course: the ball goes round one side or the other. */
export const ISLES: Partial<Record<Shape, readonly (readonly P[])[]>> = { fork: FORKS.map(y => P(.44, y + .13, PEAK.x, y - .02, 1.03, y + .13, 1.03, y + .21, .44, y + .21)) };
const SHELVES: Partial<Record<Shape, number>> = { ess: 2, zee: 2, coil: 3, loc: 3, fork: 2 };
export const TALL = ['ess', 'zee', 'coil', 'loc', 'fork'] as const;
export const isTall = (shape: Shape): boolean => shape in SHELVES;
/** The room's ceiling, for TOP. */
export const topOf = (shape: Shape): number => isTall(shape) ? tallness(SHELVES[shape]!) + .03 : .085;
/** One floor of a course, from the top down, with the middle of its open air. */
export interface Deck extends P { top: number; bottom: number }
/** A gap down to the next floor, and where its small flipper hangs. */
export interface Bend extends P { deck: number; pivot: P; side: 'left' | 'right' }
const deckCache = new Map<Shape, Deck[]>(), bendCache = new Map<Shape, Bend[]>();
export function decksOf(shape: Shape): readonly Deck[] {
  let list = deckCache.get(shape);
  if (list) return list;
  const n = SHELVES[shape] ?? 0;
  if (!n) list = [{ top: .085, bottom: .6, ...(CORE[shape] ?? { x: PEAK.x, y: shape === 'triangle' ? .42 : .34 }) }];
  // `bottom` is where a shelf's top is in the middle of the board, `top` its underside there.
  else list = Array.from({ length: n + 1 }, (_, k) => { const over = n - k, under = over - 1, top = k ? shelfAt(over) + (shape === 'fork' ? .21 : .22) : topOf(shape), bottom = under >= 0 ? shelfAt(under) + (shape === 'fork' ? 0 : .1) : .6; return { top, bottom, x: PEAK.x, y: (top + bottom) / 2 }; });
  deckCache.set(shape, list);
  return list;
}
export function bendsOf(shape: Shape): readonly Bend[] {
  let list = bendCache.get(shape);
  if (list) return list;
  const n = SHELVES[shape] ?? 0, high = shape === 'ess' || shape === 'coil';
  list = Array.from({ length: n }, (_, k) => k).flatMap((k): Bend[] => {
    const y = shelfAt(n - 1 - k);
    if (shape === 'fork') return [{ deck: k, x: .29, y: y + .15, pivot: { x: .44, y: y + .15 }, side: 'right' }, { deck: k, x: 1.18, y: y + .15, pivot: { x: 1.03, y: y + .15 }, side: 'left' }];
    const east = k % 2 === 0 === high, tip = east ? TIP : WEST + EAST - TIP;
    return [{ deck: k, x: east ? (TIP + EAST) / 2 : WEST + EAST - (TIP + EAST) / 2, y: y + RAMP, pivot: { x: tip, y: y + RAMP + .012 }, side: east ? 'left' : 'right' }];
  });
  bendCache.set(shape, list);
  return list;
}
/** Which floor a point is on, counting from the top. */
export function deckOf(shape: Shape, p: P): number {
  const n = SHELVES[shape] ?? 0;
  let k = 0;
  for (let i = n - 1; i >= 0; i--) { const bend = bendsOf(shape).find(b => b.deck === n - 1 - i)!, y = shelfAt(i), slope = shape === 'fork' ? y + .1 : y + .05 + RAMP * Math.max(0, Math.min(1, bend.side === 'left' ? (p.x - WEST) / (TIP - WEST) : (EAST - p.x) / (TIP - WEST))); if (p.y > slope) k++; }
  return k;
}
/** The racing line: down every floor and round every bend, from the launch to the flippers. */
const lineCache = new Map<Shape, { pts: P[]; at: number[] }>();
export function racing(shape: Shape): { pts: readonly P[]; at: readonly number[] } {
  let made = lineCache.get(shape);
  if (made) return made;
  const pts: P[] = [], decks = decksOf(shape), bends = bendsOf(shape);
  if (!isTall(shape)) pts.push({ x: .4, y: decks[0].y - .1 }, { x: 1.07, y: decks[0].y - .1 }, { x: 1.07, y: decks[0].y + .08 }, { x: .4, y: decks[0].y + .08 }, { x: PEAK.x, y: .56 });
  else {
    decks.forEach((d, k) => {
      const all = bends.filter(o => o.deck === k), out = all[k % all.length] ?? undefined, was = pts.at(-1);
      if (!out) { pts.push({ x: was!.x, y: .3 }, { x: PEAK.x, y: .56 }); return; }
      if (shape === 'fork') { pts.push(k ? { x: was!.x, y: d.y - .1 } : { x: PEAK.x, y: d.y }, ...(k ? [{ x: PEAK.x, y: d.bottom - .12 }] : []), { x: out.x, y: out.y - .1 }, { x: out.x, y: out.y + .14 }); return; }
      const from = WEST + EAST - out.x, y = out.y - RAMP;
      pts.push({ x: from, y: y - .03 }, { x: out.pivot.x, y: out.y - .11 }, { x: out.x, y: out.y - .02 }, { x: out.x, y: out.y + .15 });
    });
  }
  pts.forEach(p => confine(shape, p, .05));
  const at = [0];
  for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  lineCache.set(shape, made = { pts, at });
  return made;
}
export const courseLength = (shape: Shape): number => racing(shape).at.at(-1)!;
/** A spot on the racing line, `s` along it, and which way it runs there. */
export function alongCourse(shape: Shape, s: number): P & { angle: number } {
  const { pts, at } = racing(shape), far = Math.max(0, Math.min(at.at(-1)!, s));
  let i = 1;
  while (i < at.length - 1 && at[i] < far) i++;
  const a = pts[i - 1], b = pts[i], t = (far - at[i - 1]) / (at[i] - at[i - 1] || 1);
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, angle: Math.atan2(b.y - a.y, b.x - a.x) };
}
/** How far down the course a point is. Points on another floor never count as near. */
export function courseAt(shape: Shape, p: P): number {
  const { pts, at } = racing(shape), deck = deckOf(shape, p);
  let best = 0, near = 99;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1))), q = { x: a.x + dx * t, y: a.y + dy * t };
    const d = Math.hypot(p.x - q.x, p.y - q.y) + Math.abs(deckOf(shape, q) - deck);
    if (d < near) { near = d; best = at[i - 1] + (at[i] - at[i - 1]) * t; }
  }
  return best;
}
/** The roomiest spot on each of them. */
const CORE: Partial<Record<Shape, P>> = { star: { x: .735, y: .36 }, heart: { x: .735, y: .42 }, circle: { x: .735, y: .4 }, ell: { x: .45, y: .4 }, elr: { x: 1.02, y: .4 } };
const legsOf = (shape: Shape): Edge[] => [LINES[shape] ?? [], ...(ISLES[shape] ?? []).map(o => [...o, o[0]])].flatMap(run => run.slice(1).map((b, i) => [run[i], b] as const)).map(([a, b]) => { const e = edge(a, b), mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; return within(shape, { x: mid.x + e.nx * .004, y: mid.y + e.ny * .004 }) ? e : { ...e, nx: -e.nx, ny: -e.ny }; });
/** Ray casting. The open bottom carries on down past the flippers. */
function within(shape: Shape, p: P): boolean {
  const line = LINES[shape]!;
  return crosses([...line, { x: EAST, y: 2 }, { x: WEST, y: 2 }], p) && !ISLES[shape]?.some(o => crosses(o, p));
}
function crosses(all: readonly P[], p: P): boolean {
  let odd = false;
  for (let i = 0, j = all.length - 1; i < all.length; j = i++) { const a = all[i], b = all[j]; if (a.y > p.y !== b.y > p.y && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) odd = !odd; }
  return odd;
}
const onLeg = (e: Edge, p: P): P => { const dx = e.b.x - e.a.x, dy = e.b.y - e.a.y, t = Math.max(0, Math.min(1, ((p.x - e.a.x) * dx + (p.y - e.a.y) * dy) / (dx * dx + dy * dy))); return { x: e.a.x + dx * t, y: e.a.y + dy * t }; };
/** The nearest bit of wall, how far off it is (below zero when outside), and which way is in from there. */
function nearest(shape: Shape, p: P): { d: number; q: P; e: Edge; nx: number; ny: number } {
  const list = EDGES[shape].map(e => { const q = onLeg(e, p); return { e, q, d: Math.hypot(p.x - q.x, p.y - q.y) }; }), best = list.reduce((a, b) => b.d < a.d - 1e-12 ? b : a), out = !within(shape, p), k = out ? -1 : 1;
  return best.d < 1e-7 ? { ...best, d: 0, nx: best.e.nx, ny: best.e.ny } : { ...best, d: best.d * k, nx: (p.x - best.q.x) / best.d * k, ny: (p.y - best.q.y) / best.d * k };
}
export const EDGES: Record<Shape, readonly Edge[]> = { square: [], triangle: roof(FOOT), pentagon: roof(SHOULDER), star: legsOf('star'), heart: legsOf('heart'), circle: legsOf('circle'), ell: legsOf('ell'), elr: legsOf('elr'), ess: legsOf('ess'), zee: legsOf('zee'), coil: legsOf('coil'), loc: legsOf('loc'), fork: legsOf('fork') };
/** Corners of the outline, for drawing. */
export const CORNERS: Record<Shape, readonly P[]> = { square: [], triangle: [{ x: WEST, y: FOOT }, PEAK, { x: EAST, y: FOOT }], pentagon: [{ x: WEST, y: FOOT }, { x: WEST, y: SHOULDER }, PEAK, { x: EAST, y: SHOULDER }, { x: EAST, y: FOOT }], star: LINES.star!, heart: LINES.heart!, circle: LINES.circle!, ell: LINES.ell!, elr: LINES.elr!, ess: LINES.ess!, zee: LINES.zee!, coil: LINES.coil!, loc: LINES.loc!, fork: LINES.fork! };
const depth = (e: Edge, p: P) => (p.x - e.a.x) * e.nx + (p.y - e.a.y) * e.ny;
export const inside = (shape: Shape, p: P, pad = 0): boolean => LINES[shape] ? nearest(shape, p).d >= pad - 1e-9 : EDGES[shape].every(e => depth(e, p) >= pad - 1e-9);
/** Move a point back inside, `pad` clear of every slanted edge. Returns the edge it was past. */
export function confine(shape: Shape, p: P, pad = 0): Edge | undefined {
  if (LINES[shape]) {
    let first: Edge | undefined;
    for (let i = 0; i < 14; i++) {
      const n = nearest(shape, p);
      if (n.d >= pad - 1e-9) return first;
      first ??= { ...n.e, nx: n.nx, ny: n.ny };
      p.x = n.q.x + n.nx * pad; p.y = n.q.y + n.ny * pad;
    }
    // Wedged into a tip too narrow for it: walk toward the middle until it fits.
    const core = CORE[shape] ?? decksOf(shape)[deckOf(shape, p)];
    for (let i = 0; i < 60 && nearest(shape, p).d < pad; i++) { p.x += (core.x - p.x) * .06; p.y += (core.y - p.y) * .06; }
    return first;
  }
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
const long = (up: number, y: number): Record<Dir, Door> => ({ left: { x: LEFT, y: .36, ...tall }, right: { x: RIGHT, y: .36, ...tall }, up: { x: up, y, ...flat } });
const slant = (e: Edge): Door => ({ x: (e.a.x + e.b.x) / 2 + e.nx * .015, y: (e.a.y + e.b.y) / 2 + e.ny * .015, tx: e.ny, ty: -e.nx });
const peak: Door = { x: PEAK.x, y: PEAK.y + .05, ...flat };
export const DOORS: Record<Shape, Record<Dir, Door>> = {
  square: { left: { x: LEFT, y: .34, ...tall }, right: { x: RIGHT, y: .34, ...tall }, up: { x: .735, y: TOP, ...flat } },
  triangle: { left: slant(EDGES.triangle[0]), right: slant(EDGES.triangle[1]), up: peak },
  pentagon: { left: { x: LEFT, y: .43, ...tall }, right: { x: RIGHT, y: .43, ...tall }, up: peak },
  star: { left: slant(EDGES.star[1]), right: slant(EDGES.star[6]), up: { x: PEAK.x, y: PEAK.y + .06, ...flat } },
  heart: { left: { x: LEFT, y: .44, ...tall }, right: { x: RIGHT, y: .44, ...tall }, up: { x: PEAK.x, y: .235, ...flat } },
  circle: { left: slant(EDGES.circle[2]), right: slant(EDGES.circle[11]), up: { x: PEAK.x, y: .07, ...flat } },
  ell: { left: { x: LEFT, y: .34, ...tall }, right: { x: RIGHT, y: .46, ...tall }, up: { x: .45, y: TOP, ...flat } },
  elr: { left: { x: LEFT, y: .46, ...tall }, right: { x: RIGHT, y: .34, ...tall }, up: { x: 1.02, y: TOP, ...flat } },
  // On a course two doors are down by the flippers and one is up where you came in.
  ess: long(.62, topOf('ess')), zee: long(.62, topOf('zee')), coil: long(.62, topOf('coil')), loc: long(.62, topOf('loc')), fork: long(.735, topOf('fork')),
};
/** Where a launched ball comes in from the lane. */
export const entry = (shape: Shape): P => { if (isTall(shape)) { const p = { x: 1.27, y: topOf(shape) + .06 }; confine(shape, p, .03); return p; } if (shape === 'square' || shape === 'elr') return { x: 1.29, y: .105 }; if (LINES[shape]) { const p = { star: { x: 1.16, y: .27 }, heart: { x: 1.2, y: .2 }, circle: { x: 1.16, y: .25 }, ell: { x: 1.28, y: .38 } }[shape as 'star']; confine(shape, p, .03); return p; } const p = { x: shape === 'triangle' ? 1.02 : 1.2, y: .24 }; confine(shape, p, .03); return p; };

/** Follow a straight line to the outline. `out` is the direction it would bounce off in; the open bottom gives none. */
export function trace(shape: Shape, from: P, angle: number): { x: number; y: number; out?: number } {
  if (LINES[shape]) {
    const dx = Math.cos(angle), dy = Math.sin(angle);
    let best = dy > 0 ? (.9 - from.y) / dy : 9, out: number | undefined;
    for (const e of EDGES[shape]) {
      const into = dx * e.nx + dy * e.ny, ex = e.b.x - e.a.x, ey = e.b.y - e.a.y, det = dx * ey - dy * ex;
      if (into >= -1e-6 || Math.abs(det) < 1e-9) continue;
      const t = ((e.a.x - from.x) * ey - (e.a.y - from.y) * ex) / det, u = ((e.a.x - from.x) * dy - (e.a.y - from.y) * dx) / det;
      if (t > 1e-4 && u >= -1e-6 && u <= 1 + 1e-6 && t < best) { best = t; out = Math.atan2(dy - 2 * into * e.ny, dx - 2 * into * e.nx); }
    }
    // The foot of the board narrows toward the flippers, past the end of the drawn line.
    if (from.y > FOOT || out === undefined) for (const [x, nx] of [[LEFT, 1], [RIGHT, -1]]) { const t = (x - from.x) / dx; if (dx * nx < -1e-6 && t > 1e-4 && t < best) { best = t; out = Math.atan2(dy, -dx); } }
    return { x: from.x + dx * best, y: from.y + dy * best, out };
  }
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

/** Walk the walls from the left foot to the right one: `k` runs from 0 to 1, `pad` keeps off the rail. */
const FLAT: readonly P[] = [{ x: WEST, y: FOOT }, { x: WEST, y: .055 }, { x: EAST, y: .055 }, { x: EAST, y: FOOT }];
export function alongWall(shape: Shape, k: number, pad = .035): P {
  const line = CORNERS[shape].length ? CORNERS[shape] : FLAT, runs = line.slice(1).map((b, i) => Math.hypot(b.x - line[i].x, b.y - line[i].y));
  let left = Math.max(0, Math.min(1, k)) * runs.reduce((a, b) => a + b, 0), i = 0;
  while (i < runs.length - 1 && left > runs[i]) left -= runs[i++];
  const t = Math.min(1, left / runs[i]), p = { x: line[i].x + (line[i + 1].x - line[i].x) * t, y: line[i].y + (line[i + 1].y - line[i].y) * t };
  confine(shape, p, pad);
  return { x: Math.max(LEFT + .012, Math.min(RIGHT - .012, p.x)), y: Math.max(TOP + .008, p.y) };
}
/** How far round the walls a point is, and back again. */
export function wallAt(shape: Shape, p: P): number { let best = 0, near = 9; const n = isTall(shape) ? 200 : 60; for (let i = 0; i <= n; i++) { const q = alongWall(shape, i / n), d = Math.hypot(q.x - p.x, q.y - p.y); if (d < near) { near = d; best = i / n; } } return best; }
