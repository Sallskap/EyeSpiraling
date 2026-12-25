/** The four archetypes that arrived with World 4: Graviton, Phase, Conductor and Parasite. */
import { FX } from './data';
import { LEFT, RIGHT, TOP, FLOOR, ball, clamp, dist, dragBall, fx, later, live, placedParts, setBall, shoot, zone, type Foe, type Game, type Point, type Shot } from './core';
import { speedOf, type Ctx } from './moves';
import { alive } from './relay';
import { DOWN } from './gravity';
import { alongWall, isTall, wallAt } from './shape';
/** A long course has about three times the wall, so anything running along it covers a smaller share at a time. */
const share = (g: Game) => isTall(g.shape) ? .36 : 1;
import { grip } from './balls';

/* ------------------------------------------------------ Graviton */
/** A patch where things fall another way. */
export function tilt(g: Game, at: Point, r: number, angle: number, life = 2.5, follow?: Foe): void {
  zone(g, { x: at.x, y: at.y, r, kind: 'tilt', life, icon: FX.arrow, angle, follow });
}
/** The whole board leans, after a warning. */
export function lean({ g, f }: Ctx, angle: number, life = 2.2, tele = .9): void {
  for (let i = 0; i < 5; i++) fx(g, .3 + i * .22 + Math.cos(angle) * .03, (isTall(g.shape) ? live(g) ? ball(g).y - .1 : f.y : .34) + Math.sin(angle) * .03, FX.arrow, .07, tele);
  fx(g, f.x, f.y, FX.suction, .14, tele);
  later(g, tele, () => { if (alive(g, f)) g.tilt = { angle, until: g.time + life }; });
}
export const LEFTWARD = DOWN + 1.05, RIGHTWARD = DOWN - 1.05, UPWARD = -DOWN;
/** Shove or tug the ball if it is close, on a heartbeat. */
export function throb({ g, f }: Ctx, reach: number, force: number): void {
  const b = ball(g), d = dist(f, b);
  zone(g, { x: f.x, y: f.y, r: reach, kind: force > 0 ? 'slash' : 'suck', life: .3, icon: FX.ring });
  if (live(g) && d < reach && d > .01) setBall(g, { vx: b.vx + (b.x - f.x) / d * force * grip(g), vy: b.vy + (b.y - f.y) / d * force * grip(g) });
}

/* --------------------------------------------------------- Phase */
/** Solid for a while, then a ghost for a while. True while it is a ghost. `turned` runs at each change. */
export function phase({ g, f }: Ctx, solid: number, ghost: number, turned?: (ghost: boolean) => void): boolean {
  const t = (g.time + f.phase) % (solid + ghost), now = t > solid;
  if (now) f.hidden = Math.max(f.hidden, .36);
  // A flicker just before it goes, so the beat can be read.
  else if (solid - t < .35) f.mem.flicker = 1; else f.mem.flicker = 0;
  if (now !== !!f.mem.ghostly) { f.mem.ghostly = now ? 1 : 0; fx(g, f.x, f.y, now ? FX.shimmer : FX.flash, .1, .35); turned?.(now); }
  return now;
}

/* ----------------------------------------------------- Conductor */
/** Store a charge. True, and empty again, once it is full. */
export function volt({ g, f }: Ctx, full: number, n = 1): boolean {
  f.mem.volt = (f.mem.volt ?? 0) + n;
  fx(g, f.x, f.y - .05, FX.zap, .05 + .02 * f.mem.volt, .35);
  if (f.mem.volt < full) return false;
  f.mem.volt = 0;
  return true;
}
export interface RailOpts { from?: Point; way?: 1 | -1; speed?: number; life?: number; icon?: string; both?: boolean }
/** A spark that runs along the wall, round every corner of the room. */
export function railSpark(c: Ctx, o: RailOpts = {}): void {
  const { g, f } = c, start = wallAt(g.shape, o.from ?? f), speed = (o.speed ?? .3) * speedOf(g);
  for (const way of o.both ? [1, -1] : [o.way ?? 1]) {
    let k = start;
    const at = alongWall(g.shape, k);
    shoot(g.bullets, { from: f, x: at.x, y: at.y, vx: 0, vy: 0, icon: o.icon ?? FX.zap, r: .02, life: o.life ?? 2.4, onTick: (s: Shot, dt: number) => { k += way * speed * dt * .5 * share(g); if (k <= 0 || k >= 1) { s.life = 0; return; } const p = alongWall(g.shape, k); s.x = p.x; s.y = p.y; } });
  }
}
/** A jagged arc to a spot: a thin warning line, then the zap. */
export function arc({ g, f }: Ctx, to: Point, from: Point = f, tele = .6, hold = .25): void {
  const a = { x: from.x, y: from.y }, b = { x: to.x, y: to.y };
  g.tethers.push({ a, b, life: tele, kind: 'aim', at: 0, owner: f });
  later(g, tele, () => { if (alive(g, f)) g.tethers.push({ a, b, life: hold, kind: 'shock', at: 0, owner: f }); });
}

/* ------------------------------------------------------ Parasite */
export interface RideOpts { time?: number; weight?: number; reach?: number; rest?: number; /** Bounces that shake it off. */ grip?: number; on?: () => void; off?: (shaken: boolean) => void }
/** Hitch a ride on the ball as dead weight. A few hard bounces shake it off. True while it rides. */
export function ride({ g, f }: Ctx, dt: number, o: RideOpts = {}): boolean {
  const b = ball(g), bounces = g.ballState.bounces ?? 0;
  if (f.mem.riding) {
    f.mem.ride -= dt;
    const shaken = bounces - f.mem.held >= (o.grip ?? 3);
    if (!live(g) || shaken || f.mem.ride <= 0) {
      f.mem.riding = 0; f.mem.rest = g.time + (o.rest ?? 3.5);
      const a = g.rng.next() * 6.28; f.vx = Math.cos(a) * .7; f.vy = -Math.abs(Math.sin(a)) * .5 - .2;
      f.y = clamp(f.y, TOP + .06, FLOOR);
      if (shaken) { f.stunned = Math.max(f.stunned, .01); fx(g, f.x, f.y, FX.flash, .1, .4); }
      o.off?.(shaken); return false;
    }
    f.x = b.x + Math.cos(f.phase) * .03; f.y = b.y - .03; f.vx = f.vy = 0; f.dashes = [];
    dragBall(g, grip(g) * (o.weight ?? .8) * dt); setBall(g, { vy: ball(g).vy + .3 * grip(g) * dt });
    return true;
  }
  if (live(g) && f.hidden <= 0 && (f.mem.rest ?? 0) <= g.time && dist(f, b) < (o.reach ?? .085) && !(g.ballState.phasing > 0) && !g.foes.some(x => x.mem.riding)) {
    Object.assign(f.mem, { riding: 1, ride: o.time ?? 3.5, held: bounces }); fx(g, b.x, b.y, FX.tack, .07, .5); o.on?.();
    return true;
  }
  return false;
}
/** Turn a Charm bad for a while. Break the Hex on it, or wait, and it comes back. */
export function infect({ g, f }: Ctx, secs = 6, near?: Point): boolean {
  const well = placedParts(g).filter(p => p.spec.span === 1 && !(p.sick && p.sick > g.time)).map(p => ({ p, at: { x: p.x * 1.5, y: p.y } })), pickOne = near ? well.sort((a, b) => dist(a.at, near) - dist(b.at, near))[0] : well[Math.floor(g.rng.next() * well.length)];
  if (!pickOne || g.hexes.length >= 8) return false;
  const { p, at } = pickOne;
  p.sick = g.time + secs;
  g.hexes.push({ x: at.x, y: at.y, life: secs, owner: f, icon: FX.toxic });
  fx(g, at.x, at.y, FX.toxic, .11, .7);
  return true;
}

/* ------------------------------------------------------- Movement */
/** Crawl along the walls. */
export function crawl({ g, f }: Ctx, dt: number, speed: number, pad = .06): void {
  if (f.dashes.length) return;
  f.mem.k ??= wallAt(g.shape, f); f.mem.way ??= f.phase > 3 ? 1 : -1;
  f.mem.k += f.mem.way * speed * dt * .5 * share(g);
  if (f.mem.k < .04 || f.mem.k > .96) { f.mem.way *= -1; f.mem.k = clamp(f.mem.k, .04, .96); }
  const to = alongWall(g.shape, f.mem.k, pad);
  f.x += (to.x - f.x) * Math.min(1, dt * 6); f.y += (to.y - f.y) * Math.min(1, dt * 6); f.vx = f.vy = 0;
}
/** Circle a point. */
export function orbit({ f }: Ctx, dt: number, at: Point, r: number, spin: number, squash = .6): void {
  if (f.dashes.length) return;
  f.mem.a = (f.mem.a ?? f.phase) + spin * dt;
  const to = { x: clamp(at.x + Math.cos(f.mem.a) * r, LEFT + .06, RIGHT - .06), y: clamp(at.y + Math.sin(f.mem.a) * r * squash, TOP + .06, FLOOR) };
  f.x += (to.x - f.x) * Math.min(1, dt * 4); f.y += (to.y - f.y) * Math.min(1, dt * 4); f.vx = f.vy = 0;
}
/** Do something every so often from a tick. */
export const every = ({ g, f }: Ctx, key: string, secs: number): boolean => { f.mem[key] ??= g.time + secs * .5; if (f.mem[key] > g.time) return false; f.mem[key] = g.time + secs; return true; };
export const soon = ({ g, f }: Ctx, t: number, run: () => void) => later(g, t, () => { if (alive(g, f)) run(); });
