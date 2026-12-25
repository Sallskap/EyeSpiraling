/** Building blocks for World 5: moving along a course, and knowing which floor you are on. On a normal board there is just the one floor. */
import { FX } from './data';
import { ball, clamp, dist, fx, live, setBall, shoot, type Foe, type Game, type Point, type Shot, type ZoneKind } from './core';
import { field, plate, speedOf, type Ctx } from './moves';
import { adds, pod } from './relay';
import { soon } from './warp';
import { alongCourse, bendsOf, confine, courseAt, courseLength, deckOf, decksOf, type Deck, type Shape } from './shape';

export const floorOf = (g: Game, p: Point) => deckOf(g.shape, p);
export const deckHere = ({ g, f }: Ctx): Deck => decksOf(g.shape)[deckOf(g.shape, f)];
/** The ball is in play, on the same floor. */
export const near = ({ g, f }: Ctx): boolean => live(g) && deckOf(g.shape, ball(g)) === deckOf(g.shape, f);
/** A spot on a floor: `u` across, `v` down, both 0 to 1. */
export function spot(g: Game, deck: number, u: number, v: number, pad = .06): Point {
  const list = decksOf(g.shape), d = list[clamp(deck, 0, list.length - 1)], p = { x: .24 + u * .99, y: d.top + .1 + v * (d.bottom - d.top - .22) };
  confine(g.shape, p, pad);
  return p;
}
export const spotHere = (c: Ctx, u: number, v: number) => spot(c.g, deckOf(c.g.shape, c.f), u, v);
/** The way off a floor: its bend, or the flippers. */
export const wayOut = (g: Game, deck: number): Point => { const b = bendsOf(g.shape).filter(o => o.deck === deck); return b.length ? b[Math.floor(g.time) % b.length] : { x: .735, y: .56 }; };
/** Which stretch of the racing line lies on each floor. */
const spans = new Map<Shape, [number, number][]>();
export function stretch(shape: Shape, deck: number): [number, number] {
  let all = spans.get(shape);
  if (!all) {
    const L = courseLength(shape), n = decksOf(shape).length;
    all = Array.from({ length: n }, () => [L, 0]);
    for (let s = 0; s <= L; s += .02) { const k = deckOf(shape, alongCourse(shape, s)); all[k][0] = Math.min(all[k][0], s); all[k][1] = Math.max(all[k][1], s); }
    spans.set(shape, all);
  }
  return all[clamp(deck, 0, all.length - 1)];
}
/** Travel the racing line, turning round at each end. By default it keeps to its own floor. True when it turns. */
export function race({ g, f }: Ctx, dt: number, speed: number, lo?: number, hi?: number): boolean {
  if (f.dashes.length) { f.mem.s = undefined as unknown as number; return false; }
  f.mem.deck ??= deckOf(g.shape, f);
  const own = stretch(g.shape, f.mem.deck);
  f.mem.s ??= courseAt(g.shape, f); f.mem.go ??= f.phase > 3 ? 1 : -1;
  f.mem.s += f.mem.go * speed * dt;
  const a = lo ?? own[0] + .04, b = hi ?? own[1] - .1;
  let turned = false;
  if (f.mem.s < a) { f.mem.s = a; turned = f.mem.go < 0; f.mem.go = 1; } else if (f.mem.s > b) { f.mem.s = b; turned = f.mem.go > 0; f.mem.go = -1; }
  const to = alongCourse(g.shape, f.mem.s), k = Math.min(1, dt * 7);
  f.x += (to.x - f.x) * k; f.y += (to.y - f.y) * k; f.vx = f.vy = 0;
  return turned;
}
/** Hold a place on a floor, swaying. */
export function hold({ g, f }: Ctx, dt: number, u = .5, v = .4, sway = .12, pace = .8): void {
  if (f.dashes.length) return;
  f.mem.deck ??= deckOf(g.shape, f);
  const to = spot(g, f.mem.deck, u, v, .1), k = Math.min(1, dt * 2.5), t = g.time * pace + f.phase;
  f.x += (to.x + Math.sin(t) * sway - f.x) * k; f.y += (to.y + Math.sin(t * 1.7) * sway * .35 - f.y) * k; f.vx = f.vy = 0;
}
/** Dual-stage bosses: from P5, at half health, slip round the bend to the next floor down. True while on the way. */
export function retreat(c: Ctx, dt: number, p: number, at = .5): boolean {
  const { g, f } = c, n = decksOf(g.shape).length;
  f.mem.deck ??= deckOf(g.shape, f);
  if (!f.mem.leaving) {
    if (p < 5 || f.mem.left || f.hp > f.maxHp * at || f.mem.deck >= n - 1) return false;
    f.mem.left = f.mem.leaving = 1; f.mem.s = courseAt(g.shape, f); f.dashes = [];
    g.message = `${f.def.name} slips round the bend`; fx(g, f.x, f.y, FX.trail, .2, .7);
  }
  const [a, b] = stretch(g.shape, f.mem.deck + 1), aim = Math.min(a + .4, b);
  f.mem.s = Math.min(aim, f.mem.s + .75 * dt);
  const to = alongCourse(g.shape, f.mem.s), k = Math.min(1, dt * 7);
  f.x += (to.x - f.x) * k; f.y += (to.y - f.y) * k; f.vx = f.vy = 0; f.timer = Math.max(f.timer, .6);
  if (f.mem.s >= aim && dist(to, f) < .08) { f.mem.leaving = 0; f.mem.deck++; }
  return true;
}
/** A body that follows its head down the course. */
export function train(c: Ctx, n: number, icon: string, hp: number, gap = .115): Foe[] {
  const { g, f } = c;
  while (adds(g, f).filter(o => o.mem.pod).length < n && pod(c, icon, hp, n)) { /* one more carriage */ }
  const list = adds(g, f).filter(o => o.mem.pod), s = f.mem.s ?? courseAt(g.shape, f);
  list.forEach((o, i) => { const to = alongCourse(g.shape, s - (f.mem.go ?? 1) * gap * (i + 1.1)); o.x += (to.x - o.x) * .12; o.y += (to.y - o.y) * .12; confine(g.shape, o, .045); o.vx = o.vy = 0; });
  return list;
}
/** Hazards opening one after another along the course, from a spot toward the ball. */
export function rolling(c: Ctx, kind: ZoneKind, icon: string, n = 6, o: { from?: number; gap?: number; r?: number; life?: number; beat?: number; way?: number } = {}): void {
  const { g, f } = c, from = o.from ?? courseAt(g.shape, f), way = o.way ?? (live(g) && courseAt(g.shape, ball(g)) < from ? -1 : 1);
  for (let i = 1; i <= n; i++) { const at = alongCourse(g.shape, from + way * i * (o.gap ?? .14)); fx(g, at.x, at.y, FX.warn, .045, .3 + i * (o.beat ?? .14)); soon(c, .3 + i * (o.beat ?? .14), () => field(g, at, kind, o.r ?? .07, o.life ?? 1.3, icon)); }
}
/** A shot that rides the racing line round the bends. */
export function runner({ g, f }: Ctx, way: 1 | -1, icon: string, speed = .42, life = 3.2, from = courseAt(g.shape, f)): void {
  let s = from;
  const v = speed * speedOf(g), at = alongCourse(g.shape, s);
  shoot(g.bullets, { from: f, x: at.x, y: at.y, vx: 0, vy: 0, icon, r: .022, life, onTick: (b: Shot, dt: number) => { s += way * v * dt; if (s <= 0 || s >= courseLength(g.shape)) { b.life = 0; return; } const p = alongCourse(g.shape, s); b.x = p.x; b.y = p.y; } });
}
/** A plate laid across a bend, so the ball has to break it or bank round. On a normal board it hangs in the middle. */
export function bar(c: Ctx, deck: number, life = 4, hits = 3, icon: string = FX.plate): void {
  const { g } = c, b = bendsOf(g.shape).find(o => o.deck === deck);
  plate(c, { free: true, dx: b?.x ?? .735, dy: (b?.y ?? .42) - .08, len: b ? .2 : .24, hits, life, tag: 'bar', icon });
}
/** Give the ball a push along the course. */
export function hurry(g: Game, by: number): void { if (!live(g)) return; const b = ball(g), a = alongCourse(g.shape, courseAt(g.shape, b)).angle; setBall(g, { vx: b.vx + Math.cos(a) * by, vy: b.vy + Math.sin(a) * by }); }
