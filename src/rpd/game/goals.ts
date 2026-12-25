/** Objectives and rooms that arrived with World 4: gravity switches, relics, circuits, corrupt sockets, split paths and overloads. */
import { FX } from './data';
import { LEFT, RIGHT, TOP, ball, clamp, dist, fx, live, setBall, type Game, type Point } from './core';
import { DOWN, columns, sideways } from './gravity';
import { rollDrop, spill } from './drops';
import { bendsOf, confine, deckOf, decksOf, inside, isTall, rebound } from './shape';

/** A fragile orb to herd home. */
export interface Relic extends Point { vx: number; vy: number; hits: number; home: Point; pocket: Point; at: number }
/** One side of a Split-Path Room. */
export interface Cache extends Point { kind: 'souls' | 'loot'; shut?: number }
export const RELIC_HITS = 3;

/** Clear spots on the board, well apart. */
export function spread(g: Game, n: number, gap = .18, ok: (p: Point) => boolean = () => true): Point[] {
  const out: Point[] = [];
  for (let near = gap; out.length < n && near > .08; near -= .015) for (let i = 0; i < 120 && out.length < n; i++) {
    const p = { x: .24 + g.rng.next() * .99, y: TOP + .055 + g.rng.next() * (.525 - TOP) };
    if (inside(g.shape, p, .055) && bendsOf(g.shape).every(b => dist(b, p) > .17) && ok(p) && out.every(o => dist(o, p) > near) && g.table.board.attachmentPoints.every(s => dist({ x: s.x * 1.5, y: s.y }, p) > .065)) out.push(p);
  }
  return out;
}
/* ----------------------------------------------- Setting them up */
export function switches(g: Game): Point[] {
  const n = 3 + (g.level > 4 ? 1 : 0);
  g.sections = columns(n, i => sideways(i), { key: 0 });
  // One switch in each column, wherever that column has room.
  const at = g.sections.map(s => spread(g, 1, .16, p => p.x > s.x + .04 && p.x < s.x + s.w - .04)[0]);
  g.sections = g.sections.filter((_, i) => at[i]);
  return at.filter(Boolean);
}
export function relic(g: Game): void {
  // On a course it starts at the top, and its pocket is at the very bottom.
  const tall = isTall(g.shape), low = decksOf(g.shape).length - 1;
  const [home] = spread(g, 1, .2, p => tall ? deckOf(g.shape, p) === 0 : p.y < .3), far = spread(g, 12, .1, p => (!tall || deckOf(g.shape, p) === low && p.y < .42) && dist(p, home ?? { x: .7, y: .2 }) > .4).sort((a, b) => dist(b, home) - dist(a, home));
  const from = home ?? { x: .735, y: decksOf(g.shape)[0].y }, pocket = far[0] ?? { x: from.x < .735 ? 1.1 : .37, y: .4 };
  g.relic = { ...from, vx: 0, vy: 0, hits: RELIC_HITS, home: { ...from }, pocket, at: 0 };
}
export function corrupt(g: Game, n: number): number {
  const free = g.table.board.attachmentPoints.map(s => ({ x: s.x * 1.5, y: s.y })).filter(p => !g.parts.some(q => q.spec.key !== 'circuit' && q.socks.some(s => dist({ x: s.x * 1.5, y: s.y }, p) < .02))), picked: Point[] = [];
  // As far apart as the room allows, so every wing has one.
  while (picked.length < n && free.length) { free.sort((a, b) => Math.min(...picked.map(o => dist(o, b)), 9) - Math.min(...picked.map(o => dist(o, a)), 9)); picked.push(free.shift()!); }
  for (const p of picked) g.hexes.push({ ...p, life: 1e9, icon: FX.toxic, soft: true });
  return picked.length;
}
/** A wall down the middle with something waiting on each side. */
export function split(g: Game): void {
  if (isTall(g.shape)) {
    // Twin bends: one cache waits down each side of the middle floor.
    const y = decksOf(g.shape)[1].y - .02, first = g.rng.next() < .5;
    g.caches = [{ x: .23, y, kind: first ? 'souls' : 'loot' }, { x: 1.24, y, kind: first ? 'loot' : 'souls' }];
    return;
  }
  for (const y of [.2, .36, .5]) g.walls.push({ x1: .735, y1: y - .07, x2: .735, y2: y + .07, hits: 99, life: 1e9, at: 0, ox: .735, oy: y, len: .14, angle: DOWN, spin: 0, tag: 'rail', icon: FX.plate });
  g.walls = g.walls.filter(w => inside(g.shape, { x: w.ox, y: w.oy }, .02));
  const side = (left: boolean) => spread(g, 1, .2, p => p.y < .34 && (left ? p.x < .55 : p.x > .92))[0];
  const [a, b] = [side(true), side(false)], first = g.rng.next() < .5;
  g.caches = [a && { ...a, kind: first ? 'souls' : 'loot' }, b && { ...b, kind: first ? 'loot' : 'souls' }].filter(Boolean) as Cache[];
}
/** Gravity that rocks from side to side, slowest in the middle. */
export const rocking = (g: Game): void => { g.sections = columns(3, i => DOWN + (i - 1) * .35, { swing: .95 }); };

/* --------------------------------------------------- Every step */
export function updateRelic(g: Game, dt: number): boolean {
  const r = g.relic;
  if (!r) return false;
  r.vy += .28 * dt; r.vx *= 1 - .5 * dt; r.vy *= 1 - .5 * dt;
  r.x += r.vx * dt; r.y += r.vy * dt;
  // It never falls in the pit: the glow under it holds.
  if (r.y > .6) { r.y = .6; r.vy = -Math.abs(r.vy) * .5 - .12; r.vx += (.735 - r.x) * .4; }
  if (r.x < LEFT + .03 || r.x > RIGHT - .03) { r.x = clamp(r.x, LEFT + .03, RIGHT - .03); r.vx *= -.7; }
  if (r.y < TOP + .03) { r.y = TOP + .03; r.vy = Math.abs(r.vy) * .7; }
  const edge = confine(g.shape, r, .03); if (edge) rebound(edge, r, .7);
  if (live(g)) {
    const b = ball(g), d = dist(b, r), reach = .028 + g.table.ball.radius;
    if (d < reach) {
      const nx = d ? (r.x - b.x) / d : 0, ny = d ? (r.y - b.y) / d : -1, hit = (b.vx - r.vx) * nx + (b.vy - r.vy) * ny;
      r.x = b.x + nx * reach; r.y = b.y + ny * reach;
      if (hit > 0) { r.vx += hit * nx * 1.1; r.vy += hit * ny * 1.1; setBall(g, { vx: b.vx - hit * nx * .7, vy: b.vy - hit * ny * .7 }); fx(g, r.x, r.y, FX.gleam, .06, .25); }
      const v = Math.hypot(r.vx, r.vy); if (v > .9) { r.vx *= .9 / v; r.vy *= .9 / v; }
    }
  }
  // Fragile: three knocks from the other side and it starts over.
  const hurtBy = g.bullets.find(s => dist(s, r) < s.r + .028);
  if (hurtBy && g.time > r.at) { hurtBy.life = 0; r.at = g.time + 1; r.hits--; fx(g, r.x, r.y, FX.flash, .1, .4); if (r.hits <= 0) { Object.assign(r, r.home, { vx: 0, vy: 0, hits: RELIC_HITS }); g.message = 'The relic cracked. It is back where it started'; } }
  const d = dist(r, r.pocket);
  if (d < .13) { r.vx += (r.pocket.x - r.x) * 5 * dt; r.vy += (r.pocket.y - r.y) * 5 * dt - .28 * dt; }
  return d < .045;
}
/** Light circuit nodes in one flight. True when one has just come on. */
export function lightNodes(g: Game): boolean {
  const goal = g.goal!, b = ball(g), i = g.targets.findIndex((t, k) => !goal.lit?.includes(k) && dist(t, b) < .042 + g.table.ball.radius * .5);
  if (i < 0) return false;
  const last = goal.lit?.at(-1);
  (goal.lit ??= []).push(i);
  if (last !== undefined) g.tethers.push({ a: g.targets[last], b: g.targets[i], life: .5, kind: 'aim', at: 0 });
  fx(g, g.targets[i].x, g.targets[i].y, FX.zap, .12, .5); g.score += 300;
  return true;
}
export function updateCaches(g: Game): void {
  if (!g.caches?.length || !live(g)) return;
  const b = ball(g), hit = g.caches.find(c => !(c.shut && c.shut < g.time) && dist(c, b) < .06);
  if (hit) {
    if (hit.kind === 'souls') { const n = 10 + 4 * g.level; g.souls += n; g.message = `${n} Souls`; } else spill(g, hit, rollDrop(g, Math.min(5, Math.floor(g.level / 3) + 1)));
    fx(g, hit.x, hit.y, FX.flash, .15, .5);
    g.caches = g.caches.filter(c => c !== hit);
    // The other one closes soon: quick hands get both.
    for (const c of g.caches) { c.shut = g.time + 6; if (!g.message) g.message = 'The other cache is closing'; }
  }
  g.caches = g.caches.filter(c => !(c.shut && c.shut < g.time));
}
/** The Overload meter: Charm hits and reactions fill it. It pays out, and it wakes the room up. */
export function updateOverload(g: Game): void {
  const goal = g.goal!, heat = g.score / 1000 + 5 * Object.values(g.seen).reduce((a, b) => a + b, 0), was = goal.heatAt ?? heat;
  goal.heatAt = heat; goal.heat = (goal.heat ?? 0) + Math.max(0, heat - was);
  const need = 60 + 30 * (goal.paid ?? 0);
  goal.full = Math.min(1, goal.heat / need);
  if (goal.heat < need) return;
  goal.heat = 0; goal.paid = (goal.paid ?? 0) + 1;
  spill(g, { x: .735, y: .2 }, rollDrop(g, Math.min(5, Math.floor(g.level / 3) + goal.paid)));
  for (const f of g.foes) f.timer = Math.min(f.timer, .4);
  fx(g, .735, .2, FX.ring, .3, .5); g.shake = Math.max(g.shake, .2);
  g.message = 'Overload! It pays out, and everything wakes up';
}
