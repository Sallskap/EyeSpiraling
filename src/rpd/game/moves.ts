/** Attack building blocks shared by every enemy and boss. */
import { hazards } from './parts';
import { healScale } from './status';
import { FX, type FoeDef } from './data';
import { LEFT, RIGHT, TOP, FLOOR, ball, clamp, dist, freeSockets, fx, later, live, radius, randomSocket, setBall, shoot, sockets, zone, type Dash, type Foe, type Game, type Hex, type Point, type Shot, type TetherKind, type Wall, type ZoneKind } from './core';
import { levelEscalation } from '../runtime/rules';
import { confine, decksOf, isTall } from './shape';
import { deckAir, sameDeck } from './course';

export interface Ctx { g: Game; f: Foe; damageBall: (g: Game) => void; spawn: (def: FoeDef, x: number, y: number) => Foe }
export interface Brain {
  every?: number | ((p: number) => number);
  init?: (c: Ctx) => void;
  act?: (c: Ctx, turn: number, p: number) => void;
  tick?: (c: Ctx, dt: number, p: number) => void;
  ballHit?: (c: Ctx, ny: number, p: number) => void;
  death?: (c: Ctx, p: number) => void;
}

export const speedOf = (g: Game) => levelEscalation(g.level, g.world - 1).projectileSpeed;
export const randomAir = (g: Game): Point => isTall(g.shape) ? deckAir(g, Math.floor(g.rng.next() * decksOf(g.shape).length)) : ({ x: .3 + g.rng.next() * .9, y: .16 + g.rng.next() * .36 });
export const pick = <T>(g: Game, list: readonly T[]): T => list[Math.floor(g.rng.next() * list.length)];

/** How hard enemies can shove this ball. */
const shove = (g: Game) => g.ball === 9 ? .5 : 1;

/** Telegraphed melee shockwave. */
export function ring(c: Ctx, r = .19, push = .9, delay = .45, icon: string = FX.ring): void {
  const { g, f, damageBall } = c;
  zone(g, { x: f.x, y: f.y, r, kind: 'ring', life: delay, icon: FX.warn, follow: f });
  later(g, delay, () => {
    if (!g.foes.includes(f)) return;
    zone(g, { x: f.x, y: f.y, r, kind: 'slash', life: .3, icon });
    fx(g, f.x, f.y, icon, r * 1.2, .3);
    const b = ball(g), d = dist(f, b);
    if (d < r + g.table.ball.radius && live(g)) { setBall(g, { vx: (b.x - f.x) / (d || 1) * push * shove(g), vy: (b.y - f.y) / (d || 1) * push * shove(g) }); damageBall(g); }
  });
}
/** Small contact burst: a nudge, no crack. */
export function nudge({ g, f }: Ctx, push = .5): void {
  const b = ball(g), d = dist(f, b) || 1;
  setBall(g, { vx: (b.x - f.x) / d * push * shove(g), vy: (b.y - f.y) / d * push * shove(g) });
  fx(g, (b.x + f.x) / 2, (b.y + f.y) / 2, FX.ring, .08, .25);
}

export function dash({ g, f }: Ctx, to: Point, tele = 1.2, extra: Partial<Dash> = {}): void {
  if (!extra.far) to = sameDeck(g.shape, f, to);
  const target = { x: clamp(to.x, LEFT + .08, RIGHT - .08), y: clamp(to.y, TOP + .08, FLOOR) };
  confine(g.shape, target, .07);
  f.dashes.push({ ...target, t: tele, ...extra });
  fx(g, target.x, target.y, FX.arrow, .06, Math.min(1, tele));
}
export const laneEnd = (g: Game, f: Foe): Point => ({ x: f.x < .75 ? RIGHT - .1 : LEFT + .1, y: clamp(f.y + (g.rng.next() - .5) * .2, .15, .55) });

/** Vacuum the ball in, hold it, then run `then` (default: spit it toward a Hex or the drain). */
export function suck({ g, f }: Ctx, reach = .42, hold = .6, then?: () => void): boolean {
  fx(g, f.x, f.y, FX.suction, Math.min(.35, reach * .7), .7);
  zone(g, { x: f.x, y: f.y, r: reach, kind: 'suck', life: .5, icon: FX.suction, follow: f });
  if (!live(g) || g.ballState.phasing > 0 || dist(f, ball(g)) > reach) return false;
  f.pull = hold;
  f.sling = then ?? (() => {
    const b = ball(g), hazard = hazards(g).sort((a, z) => dist(a, b) - dist(z, b))[0];
    sling(g, hazard ?? { x: .75, y: 1 }, .9);
  });
  return true;
}
export function sling(g: Game, to: Point, speed = .9): void {
  const b = ball(g), d = dist(b, to) || 1;
  setBall(g, { vx: (to.x - b.x) / d * speed, vy: (to.y - b.y) / d * speed });
  fx(g, b.x + (to.x - b.x) / d * .08, b.y + (to.y - b.y) / d * .08, FX.arrow, .09, .6);
}

export interface HexOpts { count?: number; where?: 'upper' | 'side'; life?: number; icon?: string; owner?: Foe; onPop?: (at: Point) => void; near?: Point }
export function hex({ g, f }: Ctx, o: HexOpts = {}): Hex[] {
  const made: Hex[] = [];
  for (let i = 0; i < (o.count ?? 1); i++) {
    if (g.hexes.length >= 8) break;
    let free = freeSockets(g).filter(s => o.where === 'upper' ? s.y < .4 : o.where === 'side' ? Math.abs(s.x - .75) > .2 : true);
    if (!free.length) free = freeSockets(g);
    if (!free.length) break;
    const spot = o.near ? [...free].sort((a, b) => dist(a, o.near!) - dist(b, o.near!))[0] : pick(g, free);
    const made1: Hex = { x: spot.x, y: spot.y, life: o.life ?? 9, owner: o.owner ?? f, icon: o.icon ?? FX.warn };
    made1.onPop = o.onPop && (() => o.onPop!(made1));
    g.hexes.push(made1);
    made.push(made1);
    fx(g, spot.x, spot.y, made1.icon, .1, .7);
  }
  return made;
}

export interface ShotOpts { count?: number; spread?: number; icon?: string; from?: Point; speed?: number; slow?: boolean; at?: Point; onEnd?: (s: Shot) => void; reticle?: boolean; color?: string }
/** Fire at where the ball is heading. */
export function aimed({ g, f }: Ctx, o: ShotOpts = {}): void {
  const b = ball(g), from = o.from ?? f, speed = (o.speed ?? .42) * speedOf(g);
  const tx = o.at?.x ?? clamp(b.x + b.vx * .5, LEFT, RIGHT), ty = o.at?.y ?? clamp(b.y + b.vy * .3, TOP, .8);
  if (o.reticle !== false) fx(g, tx, ty, FX.reticle, .07, .8);
  const count = o.count ?? 1;
  for (let i = 0; i < count; i++) {
    const a = Math.atan2(ty - from.y, tx - from.x) + (i - (count - 1) / 2) * (o.spread ?? .25);
    shoot(g.bullets, { from: f, x: from.x, y: from.y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, icon: o.icon ?? FX.glob, r: .022, life: 4, slow: o.slow ? .7 : undefined, onEnd: o.onEnd, color: o.color });
  }
}
export function radial({ g, f }: Ctx, count: number, icon: string, offset = 0, from: Point = f, speed = .35, slow = false): void {
  for (let i = 0; i < count; i++) {
    const a = offset + i * Math.PI * 2 / count;
    shoot(g.bullets, { from: f, x: from.x, y: from.y, vx: Math.cos(a) * speed * speedOf(g), vy: Math.sin(a) * speed * speedOf(g), icon, r: .022, life: 3, slow: slow ? .7 : undefined });
  }
}

export function field(g: Game, at: Point, kind: ZoneKind, r = .15, life = 3.5, icon: string = FX.field, extra: { follow?: Foe; pulse?: number } = {}): void {
  const spot = { x: at.x, y: at.y };
  confine(g.shape, spot, .02);
  zone(g, { ...spot, kind, r, life, icon, ...extra });
}
export const trail = (g: Game, a: Point, b: Point, kind: ZoneKind, icon: string, life = 3, r = .075) => {
  for (let i = 0; i <= 4; i++) field(g, { x: a.x + (b.x - a.x) * i / 4, y: a.y + (b.y - a.y) * i / 4 }, kind, r, life, icon);
};

export interface PlateOpts { dx?: number; dy?: number; len?: number; angle?: number; hits?: number; life?: number; spin?: number; orbit?: number; sweep?: number; flicker?: boolean; glass?: boolean; tag?: string; icon?: string; onBreak?: (w: Wall) => void; free?: boolean }
/** A no-health wall plate. It blocks the ball and shots, rides its owner, and may rotate, slide or orbit. */
export function plate({ g, f }: Ctx, o: PlateOpts = {}): Wall {
  const w: Wall = { x1: 0, y1: 0, x2: 0, y2: 0, hits: o.hits ?? 3, life: o.life ?? 999, at: 0, owner: o.free ? undefined : f, ox: o.dx ?? 0, oy: o.dy ?? .13, len: o.len ?? .18, angle: o.angle ?? 0, spin: o.spin ?? 0, orbit: o.orbit, sweep: o.sweep, flicker: o.flicker, glass: o.glass, tag: o.tag ?? 'plate', icon: o.icon ?? FX.plate };
  if (o.free) { w.ox = o.dx ?? f.x; w.oy = o.dy ?? f.y; }
  w.onBreak = o.onBreak && (() => o.onBreak!(w));
  placeWall(w, 0);
  g.walls.push(w);
  fx(g, (w.x1 + w.x2) / 2, (w.y1 + w.y2) / 2, w.icon, .08, .4);
  return w;
}
export function placeWall(w: Wall, time: number): void {
  let cx = (w.owner?.x ?? 0) + w.ox, cy = (w.owner?.y ?? 0) + w.oy, angle = w.angle;
  if (w.orbit !== undefined) {
    const turn = w.angle + time * w.spin;
    cx = (w.owner?.x ?? w.ox) + Math.cos(turn) * w.orbit; cy = (w.owner?.y ?? w.oy) + Math.sin(turn) * w.orbit;
    angle = turn + Math.PI / 2;
  } else angle += time * w.spin;
  if (w.sweep) cx += Math.sin(time * 1.6) * w.sweep;
  const dx = Math.cos(angle) * w.len / 2, dy = Math.sin(angle) * w.len / 2;
  w.x1 = cx - dx; w.y1 = cy - dy; w.x2 = cx + dx; w.y2 = cy + dy;
}
export const plates = (g: Game, f: Foe, tag = 'plate') => g.walls.filter(w => w.owner === f && w.tag === tag);
/** Top up to `n` plates of one tag, built by `make(index)`. */
export function keepPlates(c: Ctx, n: number, make: (i: number) => PlateOpts, tag = 'plate'): void {
  const have = plates(c.g, c.f, tag);
  let need = n - have.length;
  for (let i = 0; i < n && need > 0; i++) if (!have.some(w => w.slot === i)) { plate(c, { tag, ...make(i) }).slot = i; need--; }
}

export interface TetherOpts { life?: number; a?: Point; b?: Point; owner?: Foe; follow?: boolean; onPass?: () => void }
export function tether(g: Game, kind: TetherKind, o: TetherOpts = {}): void {
  const all = sockets(g);
  const from = o.a ?? randomSocket(g);
  const far = all.filter(s => dist(s, from) > .25);
  const to = o.b ?? (far.length ? pick(g, far) : all[0]);
  g.tethers.push({ a: from, b: to, life: o.life ?? 4, kind, at: 0, owner: o.owner, follow: o.follow, onPass: o.onPass });
  fx(g, from.x, from.y, FX.link, .06, .8); fx(g, to.x, to.y, FX.link, .06, .8);
}

/** Heal the most hurt ally, optionally dragging the ball too. */
export function heal({ g, f }: Ctx, share = .04, slowBall = false, includeSelf = true): boolean {
  const target = g.foes.filter(o => o.hp < o.maxHp && !o.decoy && (includeSelf || o !== f)).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
  if (slowBall && live(g)) { field(g, ball(g), 'chill', .12, .9, FX.snail); }
  if (!target) return false;
  const n = Math.ceil(target.maxHp * share * healScale(target));
  if (n <= 0) return false;
  target.hp = Math.min(target.maxHp, target.hp + n);
  g.tethers.push({ a: { x: f.x, y: f.y }, b: { x: target.x, y: target.y }, life: .35, kind: 'repair', at: g.time + 9 });
  fx(g, target.x, target.y, FX.heal, .1, .8, `+${n}`);
  return true;
}

export interface DecoyOpts { max?: number; at?: Point; hp?: number; life?: number; icon?: string }
export function decoy({ g, f, spawn }: Ctx, o: DecoyOpts = {}): Foe | undefined {
  if (g.foes.filter(x => x.decoy && x.owner === f).length >= (o.max ?? 1)) return undefined;
  const at = o.at ?? { x: clamp(f.x + (g.rng.next() < .5 ? -.24 : .24), LEFT + .08, RIGHT - .08), y: f.y };
  const copy = spawn(f.def, at.x, at.y);
  const hp = o.hp ?? Math.max(1, Math.ceil(f.maxHp * (f.boss ? .06 : .5)));
  Object.assign(copy, { decoy: true, owner: f, hp, maxHp: hp, fade: o.life, icon: o.icon, size: f.boss ? .13 : .085 });
  fx(g, at.x, at.y, FX.mirror, .08, .6);
  return copy;
}
export const decoysOf = (g: Game, f: Foe) => g.foes.filter(x => x.decoy && x.owner === f);

export function blink({ g, f }: Ctx, to = randomAir(g), hidden = 0): void {
  fx(g, f.x, f.y, FX.flash, .14);
  const spot = { x: to.x, y: to.y };
  confine(g.shape, spot, radius(f));
  Object.assign(f, { ...spot, vx: 0, vy: 0, hidden });
  fx(g, to.x, to.y, hidden ? FX.shimmer : FX.flash, .12, .7);
}

export interface SwarmOpts { count?: number; splits?: number; cap?: number; at?: Point; hp?: number; icon?: string; speed?: number }
export function mites({ g, f, spawn }: Ctx, o: SwarmOpts = {}): void {
  const at = o.at ?? f;
  for (let i = 0; i < (o.count ?? 1) && g.foes.filter(x => x.mite).length < (o.cap ?? 8); i++) {
    const mite = spawn(f.def, clamp(at.x + (g.rng.next() - .5) * .18, LEFT + .05, RIGHT - .05), clamp(at.y + .06, TOP + .05, FLOOR));
    const hp = o.hp ?? 8, speed = o.speed ?? .4;
    Object.assign(mite, { mite: true, hp, maxHp: hp, splits: o.splits ?? 0, vx: (g.rng.next() - .5) * speed, vy: (g.rng.next() - .5) * speed, icon: o.icon ?? FX.mite, owner: f });
  }
}
