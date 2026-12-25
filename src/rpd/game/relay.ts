/** Attack building blocks that arrived with World 3, on top of moves.ts. */
import { FX } from './data';
import { LEFT, RIGHT, TOP, FLOOR, ball, clamp, dist, fx, later, live, type Foe, type Game, type Point } from './core';
import { field, type Ctx } from './moves';
import { trace } from './shape';

export const towards = (a: Point, b: Point) => Math.atan2(b.y - a.y, b.x - a.x);
export const around = (at: Point, angle: number, r: number): Point => ({ x: at.x + Math.cos(angle) * r, y: at.y + Math.sin(angle) * r });
export const alive = (g: Game, f: Foe) => g.foes.includes(f);
export const adds = (g: Game, f: Foe) => g.foes.filter(o => o.mite && o.owner === f);

export interface BeamOpts { from?: Point; to?: Point; angle?: number; tele?: number; hold?: number; /** How many walls it bounces off. */ bends?: number }
/** A straight beam: a harmless dashed line first, then a short live one along the same path. It keeps the line it showed. */
export function beam({ g, f }: Ctx, o: BeamOpts = {}): void {
  const from = { x: (o.from ?? f).x, y: (o.from ?? f).y }, tele = o.tele ?? .8, hold = o.hold ?? .3;
  let at: Point = from, angle = o.angle ?? towards(from, o.to ?? ball(g));
  const legs: [Point, Point][] = [];
  for (let i = 0; i <= (o.bends ?? 0); i++) {
    const end = trace(g.shape, at, angle);
    legs.push([at, { x: end.x, y: end.y }]);
    if (i < (o.bends ?? 0)) fx(g, end.x, end.y, FX.shard, .05, tele);
    if (end.out === undefined) break;
    angle = end.out; at = { x: end.x + Math.cos(angle) * .004, y: end.y + Math.sin(angle) * .004 };
  }
  for (const [a, b] of legs) g.tethers.push({ a, b, life: tele, kind: 'aim', at: 0, owner: f });
  later(g, tele, () => { if (alive(g, f)) for (const [a, b] of legs) g.tethers.push({ a, b, life: hold, kind: 'shock', at: 0, owner: f }); });
}
/** One beam after another, turning as they go. */
export function sweep(c: Ctx, n: number, first: number, turn: number, gap = .28, o: BeamOpts = {}): void {
  for (let i = 0; i < n; i++) later(c.g, i * gap, () => { if (alive(c.g, c.f)) beam(c, { tele: .7, hold: .22, ...o, angle: first + turn * i }); });
}
/** A level beam across the whole board. */
export const scan = (c: Ctx, y: number, tele = .9) => { for (const angle of [0, Math.PI]) beam(c, { from: { x: .735, y }, angle, tele }); };

/** Reel the ball toward a point. `done` runs if it was still held near the end. */
export function leash({ g, f }: Ctx, o: { to?: Point; life?: number; reach?: number; done?: () => void } = {}): boolean {
  const to = o.to ?? f, life = o.life ?? 1.1;
  if (!live(g) || dist(to, ball(g)) > (o.reach ?? 1.2)) return false;
  g.tethers = g.tethers.filter(t => !(t.kind === 'leash' && t.owner === f));
  g.tethers.push({ a: to, b: ball(g), life, kind: 'leash', at: 0, owner: f });
  if (o.done) later(g, life, () => { if (alive(g, f) && live(g) && dist(to, ball(g)) < .3) o.done!(); });
  return true;
}

/** Soak up the next few hits. */
export const ward = (g: Game, foe: Foe, n = 1) => { foe.ward = Math.max(foe.ward ?? 0, n); fx(g, foe.x, foe.y - .05, FX.shield, .05, .35); };
/** Two allies share every hit. */
export const bond = (a: Foe, b: Foe) => { a.bond = b; b.bond = a; };
export const allies = (g: Game, f: Foe) => g.foes.filter(o => o !== f && !o.decoy && !o.mite).sort((x, y) => dist(x, f) - dist(y, f));

/** A wedge of field down one side of the board. */
export const wedge = (g: Game, side: number, kind: 'slow' | 'burn' | 'static' | 'chill' | 'haste' | 'flip', icon: string, life = 4) => { for (const [dx, y] of [[.12, .3], [.12, .47], [.24, .56]]) field(g, { x: side < 0 ? LEFT + dx : RIGHT - dx, y }, kind, .085, life, icon, kind === 'static' ? { pulse: 3 } : {}); };

/** One spot around an armoured boss is open at a time. It glows, and hits that come from there count for more. */
export function weakSpot({ g, f }: Ctx, n: number, every: number, r: number, icon: string): void {
  if ((f.mem.shift ?? 0) <= g.time) { f.mem.shift = g.time + every; f.mem.weak = ((f.mem.weak ?? 0) + 1 + Math.floor(g.rng.next() * (n - 1))) % n; }
  if ((f.mem.glow ?? 0) <= g.time) { f.mem.glow = g.time + .15; const p = around(f, weakAngle(f, n), r); fx(g, p.x, p.y, icon, .055, .22); }
}
export const weakAngle = (f: Foe, n: number) => Math.PI / 2 + (f.mem.weak ?? 0) * Math.PI * 2 / n;
/** Damage multiplier for a hit from somewhere, given the open spot. */
export function throughGap(f: Foe, n: number, from: Point | undefined, open = 1.5, shut = .55): number {
  if (!from) return 1;
  const off = Math.abs(Math.atan2(Math.sin(towards(f, from) - weakAngle(f, n)), Math.cos(towards(f, from) - weakAngle(f, n))));
  return off < Math.PI / n + .15 ? open : shut;
}

/** Fly a slow path across the upper board. */
export function glide({ g, f }: Ctx, dt: number, speed: number, y = .22, wide = .36, bob = .05): void {
  if (f.dashes.length) return;
  f.mem.t = (f.mem.t ?? 0) + dt * speed;
  const to = { x: .735 + Math.sin(f.mem.t * .8) * wide, y: y + Math.sin(f.mem.t * 1.6) * bob };
  // Ease onto the path, so a dive or a blink never snaps back.
  f.x += (to.x - f.x) * Math.min(1, dt * 3); f.y += (to.y - f.y) * Math.min(1, dt * 3);
  if ((f.mem.dust = (f.mem.dust ?? 0) - dt) <= 0) { f.mem.dust = .3; fx(g, f.x, f.y, FX.hover, .035, .35); }
}
/** Keep helpers circling. */
export function orbiters(g: Game, f: Foe, r: number, spin: number, squash = 1): Foe[] {
  const list = adds(g, f).filter(o => o.mem.pod);
  list.forEach((o, i) => { const a = g.time * spin + i * Math.PI * 2 / Math.max(1, list.length); o.x = clamp(f.x + Math.cos(a) * r, LEFT + .05, RIGHT - .05); o.y = clamp(f.y + Math.sin(a) * r * squash, TOP + .05, FLOOR); o.vx = o.vy = 0; });
  return list;
}
export function pod({ g, f, spawn }: Ctx, icon: string, hp: number, cap: number): Foe | undefined {
  if (adds(g, f).filter(o => o.mem.pod).length >= cap) return undefined;
  const made = spawn(f.def, f.x, f.y);
  Object.assign(made, { mite: true, hp, maxHp: hp, icon, owner: f, size: .075, mem: { pod: 1 } });
  return made;
}
/** True once each time a flipper starts to swing. */
export function flipped({ g, f }: Ctx): boolean {
  const up = Math.max(g.table.leftFlipperProgress, g.table.rightFlipperProgress) > .4, was = f.mem.up;
  f.mem.up = up ? 1 : 0;
  return up && !was;
}
