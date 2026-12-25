/** World 4's gravity sections: which way is down, here. Angles point the way things fall; a quarter turn is the usual down. */
import { LEFT, RIGHT, TOP, ball, clamp, fx, live, setBall, type Game, type Point } from './core';
import { FX } from './data';
import { bendsOf, deckOf, inside, isTall, type Shape } from './shape';

export const DOWN = Math.PI / 2;
/** A stretch of board with its own down. `swing` rocks it, `key` is the switch that rights it. */
export interface Section { x: number; y: number; w: number; h: number; angle: number; swing?: number; key?: number }
const MID = .735;
/** Each outline leans the ball around its own bends, never into a dead end. */
const LEAN: Partial<Record<Shape, (p: Point) => number | undefined>> = {
  // Star: the arms tip back toward the middle.
  star: p => p.y < .45 && Math.abs(p.x - MID) > .33 ? DOWN + (p.x < MID ? -1 : 1) * .85 : undefined,
  // Heart: each lobe rolls the ball round its outer side.
  heart: p => p.y < .27 && Math.abs(p.x - MID) > .06 ? DOWN + (p.x < MID ? 1 : -1) * .8 : undefined,
  // Circle: a slow clockwise current runs round the rim.
  circle: p => { const x = (p.x - MID) / .6, y = (p.y - .5) / .445; return p.y < .5 && Math.hypot(x, y) > .72 ? Math.atan2(y, x) + DOWN : undefined; },
  // L: the short leg pours toward the corner, so the ball flows round the bend.
  ell: p => p.x > .8 && p.y < .62 ? DOWN + .95 : undefined,
  elr: p => p.x < .67 && p.y < .62 ? DOWN - .95 : undefined,
};
const inSection = (s: Section, p: Point) => p.x >= s.x && p.x <= s.x + s.w && p.y >= s.y && p.y <= s.y + s.h;
export const sectionAngle = (g: Game, s: Section) => s.angle + (s.swing ? Math.sin(g.time * .7 + s.x * 3) * s.swing : 0);
/** Which way things fall at a point, or undefined for plain down. */
export function fallAt(g: Game, p: Point): number | undefined {
  if (g.tilt && g.tilt.until > g.time) return g.tilt.angle;
  const z = g.zones.find(o => o.kind === 'tilt' && Math.hypot(o.x - p.x, o.y - p.y) < o.r);
  if (z) return z.angle;
  const s = g.sections?.find(o => inSection(o, p));
  if (s) { const a = sectionAngle(g, s); return Math.abs(a - DOWN) < .05 ? undefined : a; }
  return g.phase === 'fight' || g.phase === 'doors' ? LEAN[g.shape]?.(p) : undefined;
}
/** Turn the ball's gravity for this step, and give it a little shove if it stalls on a seam. */
export function bend(g: Game, dt: number): void {
  const raw = g.table.ball;
  raw.ax = 0;
  if (!live(g)) return;
  const b = ball(g), a = fallAt(g, b);
  if (a === undefined) { g.ballState.stall = 0; return; }
  const pull = raw.ay ?? 1.05;
  raw.ax = Math.cos(a) * pull / 1.5; raw.ay = Math.sin(a) * pull;
  g.ballState.stall = Math.hypot(b.vx, b.vy) < .1 ? (g.ballState.stall ?? 0) + dt : 0;
  if (g.ballState.stall < .7) return;
  g.ballState.stall = 0;
  // On a course the way out is this floor's bend.
  const out = isTall(g.shape) ? bendsOf(g.shape).find(o => o.deck === deckOf(g.shape, b)) : undefined, aim = Math.atan2((out?.y ?? .72) - b.y, (out?.x ?? MID) - b.x);
  setBall(g, { vx: Math.cos(aim) * .5, vy: Math.sin(aim) * .5 - .15 });
  fx(g, b.x, b.y, FX.trail, .07, .35);
}
/** Where to draw the arrows that show a lean. */
export function flowMarks(g: Game): { x: number; y: number; angle: number }[] {
  const out: { x: number; y: number; angle: number }[] = [];
  for (let y = TOP + .06; y < .62; y += .115) for (let x = LEFT + .05; x < RIGHT; x += .13) { if (!inside(g.shape, { x, y }, .02)) continue; const a = fallAt(g, { x, y }); if (a !== undefined) out.push({ x, y, angle: a }); }
  return out;
}
/** Columns of board, each leaning its own way. */
export function columns(n: number, angle: (i: number) => number, extra: Partial<Section> = {}): Section[] {
  const w = (RIGHT - LEFT) / n;
  return Array.from({ length: n }, (_, i) => ({ x: LEFT + i * w, y: Math.min(0, TOP - .1), w, h: Math.max(.62, .72 - TOP), angle: angle(i), ...extra, ...(extra.key === undefined ? {} : { key: i }) }));
}
export const sideways = (i: number, by = 1.05) => DOWN + (i % 2 ? 1 : -1) * by;
export const safeAngle = (a: number) => clamp(a, -Math.PI, Math.PI * 1.5);
