/** World 6's own enemies and bosses. They step through missing walls, follow you up the stairs, and move the walls about.
 *  Every one of them also works in a plain room: with no gap or second floor to use, they fall back on something simpler. */
import { FX } from './data';
import { TOP, ball, clamp, dist, dragBall, fx, live, setBall, shoot, type Foe, type Game, type Point } from './core';
import { aimed, blink, dash, decoy, decoysOf, field, heal, keepPlates, mites, nudge, plate, plates, radial, randomAir, ring, speedOf, suck, tether, trail, type Brain, type Ctx } from './moves';
import { adds, allies, around, beam, leash, orbiters, pod, sweep, towards, ward } from './relay';
import { tempo } from './bosses3';
import { every, infect, lean, orbit, soon, throb } from './warp';
import { LEFTWARD, RIGHTWARD, UPWARD } from './warp';
import { linkWalls, middle, partner, slipAway, type Gap } from './fold';
import { grip } from './balls';

/* ---------------------------------------------------- What the halls allow */
interface Way { gap: Gap; out: Gap }
const ways = (g: Game): Way[] => (g.links ?? []).filter(l => (l.shut ?? 0) <= g.time).flatMap(l => l.gaps.map((gap, i) => ({ gap, out: partner(l, i) })));
const inside = (o: Gap, by: number): Point => { const m = middle(o); return { x: m.x + o.nx * by, y: m.y + o.ny * by }; };
/** The nearest missing wall. */
const wayFrom = ({ g }: Ctx, from: Point): Way | undefined => ways(g).sort((a, b) => dist(middle(a.gap), from) - dist(middle(b.gap), from))[0];
/** Shots sent into one wall and out of another, so they arrive from where nobody is standing. */
function roundabout(c: Ctx, count: number, icon: string, speed = .4): void {
  const way = wayFrom(c, c.f);
  if (!way) { aimed(c, { count, spread: .24, icon, speed }); return; }
  const to = middle(way.gap), at = inside(way.out, .05);
  fx(c.g, to.x, to.y, FX.reticle, .07, .8); fx(c.g, at.x, at.y, FX.warn, .07, .9);
  aimed(c, { count, spread: .1, icon, speed, at: to, reticle: false });
}
/** Dive into one wall and charge out of its partner. */
function squeeze(c: Ctx, tele = .7, far = .38): void {
  const { g, f } = c, way = wayFrom(c, f);
  if (!way) { dash(c, { x: ball(g).x, y: ball(g).y }, tele, { graze: !f.boss }); return; }
  const at = inside(way.out, .1);
  fx(g, at.x, at.y, FX.warn, .1, tele + .3);
  dash(c, inside(way.gap, .09), tele, { done: () => { blink(c, at, .15); dash(c, inside(way.out, far), .2, { graze: !f.boss }); } });
}
/** Board up a set of gaps for a while: they are walls again. */
function shutter({ g }: Ctx, secs: number): boolean {
  const open = (g.links ?? []).filter(l => (l.shut ?? 0) <= g.time), loop = open[Math.floor(g.rng.next() * open.length)];
  if (!loop) return false;
  loop.shut = g.time + secs;
  for (const e of loop.gaps) fx(g, middle(e).x, middle(e).y, FX.plate, .12, .7);
  return true;
}
/** Take away different walls instead. */
function rearrange(c: Ctx, tele = 1): void {
  const { g } = c;
  for (const { gap } of ways(g)) fx(g, middle(gap).x, middle(gap).y, FX.warn, .09, tele);
  soon(c, tele, () => { linkWalls(g); g.message = 'The walls change places'; for (const { gap } of ways(g)) fx(g, middle(gap).x, middle(gap).y, FX.flash, .12, .5); });
}
/** A marked patch of floor gives way. Be on it, and you are on the other floor. */
function trapdoor(c: Ctx, at: Point, r = .1, tele = 1.1): void {
  const { g } = c, spot = { x: clamp(at.x, .25, 1.22), y: clamp(at.y, TOP + .08, .56) };
  field(g, spot, 'void', r, tele, FX.hole);
  soon(c, tele, () => { fx(g, spot.x, spot.y, FX.hole, r * 1.8, .35); if (live(g) && !g.shift && dist(spot, ball(g)) < r) g.shift = {}; });
}
/** Things fall through the ceiling. */
function rain(c: Ctx, n: number, icon: string, gap = .16): void {
  const { g, f } = c, from = .28 + g.rng.next() * .1;
  for (let i = 0; i < n; i++) { const x = from + (i + .5) * .9 / n; fx(g, x, TOP + .05, FX.warn, .05, .6 + i * gap); soon(c, .6 + i * gap, () => shoot(g.bullets, { from: f, x, y: TOP + .03, vx: 0, vy: .34 * speedOf(g), icon, r: .022, life: 3 })); }
}
/** Follows you between floors. */
const follow = (c: Ctx) => { c.f.mem.tails = 1; };
const lead = (g: Game, t = .5): Point => { const b = ball(g); return { x: b.x + b.vx * t, y: b.y + b.vy * t * .6 }; };
const slow = ({ g }: Ctx, by: number) => { if (live(g)) dragBall(g, by * grip(g)); };

const ENEMIES: Record<string, Brain> = {
  // In at one wall, out of another, and between your flippers on the way.
  'Doormouse': {
    every: 3.6,
    act(c, turn) { if (turn % 3 === 2) roundabout(c, 2, FX.pin); else squeeze(c); },
    ballHit(c) { nudge(c, .5); if (every(c, 'bolt', 2)) blink(c, randomAir(c.g), .2); },
  },
  // Always one floor behind you, and then not.
  'Stair Stalker': {
    every: 3.8, init: follow,
    tick(c, dt) { const { g, f } = c, b = ball(g); if (live(g) && !f.dashes.length) { const d = dist(f, b) || 1; if (d > .3) { f.vx += (b.x - f.x) / d * .22 * dt; f.vy += (b.y - f.y) / d * .22 * dt; } } },
    act(c, turn) { if (dist(c.f, ball(c.g)) < .26) ring(c, .17, .8, .5); else if (turn % 2) leash(c, { life: .9, reach: .7 }); else aimed(c, { count: 2, spread: .3, icon: FX.ghost }); },
  },
  // Comes down the stairwell after you, a good deal faster than you did.
  'Attic Bat': {
    every: 3.2, init: follow,
    tick(c, dt) { const { f } = c; if (!f.dashes.length) orbit(c, dt, { x: .735, y: .26 }, .3, .9); },
    act(c, turn) { if (turn % 3 === 2) dash(c, lead(c.g, .3), .6, { graze: true }); else { throb(c, .3, .5); radial(c, 5, FX.sound, c.g.time, c.f, .3); } },
  },
  // Holds the walls on. When it feels like it.
  'Hinge Imp': {
    every: 4.4,
    init(c) { plate(c, { orbit: .1, spin: 1.1, len: .11, dy: 0, hits: 3, tag: 'hinge', icon: FX.bolt }); },
    act(c, turn) {
      if (turn % 3 === 0 && shutter(c, 3.2)) { /* that way is closed */ } else if (turn % 3 === 1) roundabout(c, 3, FX.bolt); else rearrange(c);
      if (!plates(c.g, c.f, 'hinge').length && turn % 2) plate(c, { orbit: .1, spin: 1.1, len: .11, dy: 0, hits: 3, tag: 'hinge', icon: FX.bolt });
    },
  },
  // The floor is not to be trusted wherever it has been.
  'Trapdoor Spider': {
    every: 4,
    act(c, turn) { const { g, f } = c; trapdoor(c, lead(g), .1); if (turn % 2) tether(g, 'web', { a: { x: f.x, y: f.y }, b: lead(g), life: 2.4, owner: f }); else mites(c, { count: 1, icon: FX.web, hp: 9, cap: 5 }); },
    death(c) { trapdoor(c, c.f, .13, .8); },
  },
  // Looks through one wall and is seen at another.
  'Keyhole Peeper': {
    every: 4.2,
    act(c, turn) {
      const { g, f } = c, way = wayFrom(c, f);
      if (turn % 3 === 2) { decoy(c, { max: 1, hp: 1, life: 3 }); aimed(c, { icon: FX.pin }); return; }
      if (!way) { beam(c, { tele: .9 }); return; }
      beam(c, { to: middle(way.gap), tele: .9 });
      beam(c, { from: inside(way.out, .02), to: ball(g), tele: .9 });
    },
  },
  // There were two of them a minute ago.
  'Dust Bunny': {
    every: 3.4,
    act(c, turn) { const { g, f } = c; if (turn % 2) { field(g, f, 'slow', .12, 3, FX.field); squeeze(c, .5, .3); } else { mites(c, { count: 2, icon: FX.field, hp: 7, cap: 7, speed: .5 }); radial(c, 4, FX.field, g.time, f, .26, true); } },
    death(c) { field(c.g, c.f, 'slow', .15, 3, FX.field); },
  },
  // Takes the long way down, and leaves the rail behind it slippery.
  'Banister Snake': {
    every: 3.4,
    act(c, turn) {
      const { g, f } = c, from = { x: f.x, y: f.y }, to = { x: f.x < .735 ? 1.15 : .32, y: clamp(f.y + (turn % 2 ? .16 : -.12), .2, .52) };
      dash(c, to, .7, { graze: true, done: () => trail(g, from, f, 'burn', FX.glob, 1.8, .05) });
      if (turn % 2) soon(c, .5, () => aimed(c, { count: 2, spread: .35, icon: FX.tooth }));
    },
  },
  // Do not stand on it.
  'Wobbly Stool': {
    every: 3.6,
    init(c) { for (const s of [-1, 1]) plate(c, { dx: s * .08, dy: 0, len: .09, angle: Math.PI / 2, hits: 4, tag: 'leg' }); },
    act(c, turn) { if (turn % 3 === 2) trapdoor(c, { x: c.f.x, y: c.f.y + .1 }, .11, .9); else if (dist(c.f, ball(c.g)) < .24) ring(c, .18, 1, .45); else radial(c, 4, FX.bolt, turn * .4); },
    ballHit(c, ny) { nudge(c, ny < 0 ? 1 : .7); },
  },
  // Announces everybody.
  'Echo Butler': {
    every: 4.8, init: follow,
    act(c, turn) {
      const { g, f } = c, [pal] = allies(g, f);
      if (turn % 2 === 0) { heal(c, .06); if (pal) ward(g, pal); }
      else if (g.loft?.foes.length && g.foes.length < 7) { const guest = g.loft.foes.find(o => !o.boss && !o.mite && !o.mem.tails); if (guest) { guest.mem.tails = 1; fx(g, f.x, f.y, FX.bell, .14, .7); g.message = `${guest.def.name} has been sent for`; } }
      else if (!decoysOf(g, f).length) decoy(c, { max: 1, hp: 6, life: 5 });
      aimed(c, { icon: FX.bell });
    },
  },
  // Stuck on the landing. Pivot.
  'Moving Sofa': {
    every: 4,
    init(c) { keepPlates(c, 2, i => ({ dx: 0, dy: i ? .09 : -.09, len: .15, hits: 4 }), 'arm'); },
    act(c, turn) { const { g } = c; if (turn % 2) squeeze(c, .9, .42); else dash(c, lead(g, .3), .9, { done: () => ring(c, .18, 1, .3) }); if (turn % 4 === 3) keepPlates(c, 2, i => ({ dx: 0, dy: i ? .09 : -.09, len: .15, hits: 4 }), 'arm'); },
    ballHit(c) { nudge(c, .9); },
  },
  // A light left on upstairs. Nobody remembers leaving it on.
  'Cold Landing': {
    every: 3.8, init: follow,
    tick(c) { const { g, f } = c; if (live(g) && dist(f, ball(g)) < .16) { if (every(c, 'nip', .6)) { slow(c, .25); fx(g, f.x, f.y, FX.ice, .06, .3); } } },
    act(c, turn) { const { g } = c; if (turn % 2) field(g, lead(g), 'chill', .13, 3, FX.ice); else rain(c, 4, FX.ice); if (turn % 4 === 3) field(g, randomAir(g), 'gravity', .15, 2.6, FX.suction); },
  },
};

type Do = () => void;
/** One lead move, then two in turn, then both, then the hall joins in, and from P5 everything feeds everything else. */
function climb(c: Ctx, p: number, turn: number, [first, answer, hall, chain, extra, finale]: [Do, Do, Do, Do, Do, Do]): void {
  if (p === 2) (turn % 2 ? answer : first)(); else { first(); if (p >= 3) soon(c, .35, answer); }
  if (p >= 4 && turn % 2 === 0 || turn % 4 === 3) hall();
  if (p >= 5) soon(c, .9, chain);
  if (p >= 6) soon(c, 1.5, turn % 2 ? first : answer);
  if (p >= 7) soon(c, .6, extra);
  if (p >= 8) soon(c, 2, finale);
}
/** Off to the other floor once at half health, and from P5 at two thirds and one third. */
function moveOut(c: Ctx, p: number): boolean {
  const { f } = c, marks = p >= 5 ? [.66, .33] : [.5], n = f.mem.moved ?? 0;
  if (n >= marks.length || f.hp > f.maxHp * marks[n]) return false;
  f.mem.moved = n + 1;
  return slipAway(c.g, f);
}
/** Sway about a spot in the upper half. */
function hover({ g, f }: Ctx, dt: number, x = .735, y = .3, wide = .26, pace = .7): void {
  if (f.dashes.length) return;
  const t = g.time * pace + f.phase, k = Math.min(1, dt * 2.5);
  f.x += (x + Math.sin(t) * wide - f.x) * k; f.y += (y + Math.sin(t * 1.7) * .06 - f.y) * k; f.vx = f.vy = 0;
}
const rented = (c: Ctx, n: number, icon: string, hp: number): Foe[] => { while (adds(c.g, c.f).filter(o => o.mem.pod).length < n && pod(c, icon, hp, n)) { /* one more */ } return adds(c.g, c.f); };
const sides = (c: Ctx, icon: string, n: number) => { for (const { gap } of ways(c.g).slice(0, 4)) aimed(c, { from: inside(gap, .04), count: n, spread: .3, icon, speed: .32, reticle: false }); if (!ways(c.g).length) radial(c, n + 4, icon, c.g.time); };

const BOSSES: Record<string, Brain> = {
  // Owns the building. Would like a word about the noise.
  'The Landlord': {
    every: tempo(3.8),
    tick(c, dt, p) { if (moveOut(c, p)) return; hover(c, dt); if (every(c, 'keys', 9)) keepPlates(c, p >= 6 ? 3 : 2, i => ({ orbit: .14, spin: .7, angle: i * 2.1, len: .13, dy: 0, hits: 4, icon: FX.pin }), 'keys'); },
    act(c, turn, p) {
      const { g } = c;
      climb(c, p, turn, [
        () => aimed(c, { count: p >= 6 ? 4 : 2, spread: .24, icon: FX.pin }),
        () => mites(c, { count: 2, icon: FX.coin, hp: 14, cap: 6, speed: .5 }),
        () => { if (!shutter(c, 3.4)) rearrange(c); },
        () => { trapdoor(c, lead(g), .11); },
        () => { roundabout(c, 4, FX.pin); ring(c, .2, .9, .5); },
        () => { rain(c, 7, FX.coin, .1); field(g, lead(g), 'slow', .15, 3, FX.field); },
      ]);
    },
    ballHit(c) { nudge(c, .7); },
  },
  // Every door in it opens. None of them where you left it.
  'Hall of Doors': {
    every: tempo(3.7),
    init(c) { if (!c.g.links) linkWalls(c.g); },
    tick(c, dt, p) { if (moveOut(c, p)) { return; } hover(c, dt, .735, .3, .08, .4); if (!c.g.links) linkWalls(c.g); if (every(c, 'frames', 8)) keepPlates(c, 4, i => ({ orbit: .15, spin: .35, angle: i * Math.PI / 2, len: .12, dy: 0, hits: 4 }), 'frames'); },
    act(c, turn, p) {
      const { g, f } = c;
      climb(c, p, turn, [
        () => sides(c, FX.bolt, p >= 6 ? 3 : 2),
        () => roundabout(c, p >= 6 ? 5 : 3, FX.zap),
        () => rearrange(c),
        () => { for (const { gap } of ways(g).slice(0, 2)) beam(c, { from: inside(gap, .02), angle: Math.atan2(gap.ny, gap.nx), tele: .9 }); if (!ways(g).length) beam(c, {}); },
        () => { const way = wayFrom(c, f); const at = way ? inside(way.out, .12) : randomAir(g); if (adds(g, f).length < 4) { const o = pod(c, FX.pin, 22, 4); if (o) Object.assign(o, at); } field(g, at, 'static', .1, 2.4, FX.zap, { pulse: 3 }); },
        () => { sweep(c, 6, 0, Math.PI / 6, .2, { tele: .7 }); sides(c, FX.zap, 3); },
      ]);
    },
  },
  // Walks up the stairs and arrives at the bottom of them.
  'Penrose Cat': {
    every: tempo(3.5),
    tick(c, dt, p) { if (moveOut(c, p)) return; hover(c, dt, .735, .32, .34, .9); if (p >= 3 && every(c, 'nine', 7)) decoy(c, { max: p >= 6 ? 3 : 2, life: 6, hp: 12 }); },
    act(c, turn, p) {
      const { g, f } = c;
      climb(c, p, turn, [
        () => { squeeze(c, p >= 6 ? .5 : .7, .4); soon(c, 1.4, () => radial(c, p >= 6 ? 7 : 4, FX.shard, g.time)); },
        () => aimed(c, { count: p >= 6 ? 5 : 3, spread: .22, icon: FX.shard }),
        () => lean(c, [LEFTWARD, RIGHTWARD, UPWARD][turn % 3], 1.8),
        () => { for (const o of decoysOf(g, f)) aimed({ ...c, f: o }, { icon: FX.shard, speed: .34, reticle: false }); trapdoor(c, lead(g), .1); },
        () => { if (!suck(c, .34, .5)) ring(c, .2, .9, .45); roundabout(c, 3, FX.shard); },
        () => { blink(c, around(ball(g), towards(ball(g), f), .24), .3); radial(c, 12, FX.mirror, g.time); lean(c, UPWARD, 1.4, .8); },
      ]);
    },
    ballHit(c) { if (every(c, 'land', 1.5)) blink(c, randomAir(c.g), .25); },
  },
  // Longer than the stairs are. Follows you up them.
  'Stairwell Dragon': {
    every: tempo(3.8), init: follow,
    tick(c, dt, p) { hover(c, dt, .735, .28, .3, .6); if (p >= 3) { rented(c, p >= 7 ? 4 : 2, FX.tooth, 26); orbiters(c.g, c.f, .17, 1, .8); } },
    act(c, turn, p) {
      const { g, f } = c;
      climb(c, p, turn, [
        () => aimed(c, { count: p >= 6 ? 6 : 4, spread: .16, icon: FX.glob, speed: .38 }),
        () => { const from = { x: f.x, y: f.y }; dash(c, lead(g, .3), .8, { done: () => trail(g, from, f, 'burn', FX.toxic, 1.6, .055) }); },
        () => { rain(c, 5, FX.cinder); trapdoor(c, ball(g), .1, 1.2); },
        () => { roundabout(c, 4, FX.glob, .46); infect(c, 5); },
        () => { leash(c, { life: 1, reach: .8 }); ring(c, .21, 1, .55); },
        () => { radial(c, 14, FX.glob, g.time); field(g, lead(g), 'burn', .11, 2.4, FX.toxic); rain(c, 6, FX.cinder, .08); },
      ]);
    },
    ballHit(c) { nudge(c, .7); },
  },
  // Everything you ever put up there, on its way back down.
  'The Attic': {
    every: tempo(3.7),
    tick(c, dt, p) { if (moveOut(c, p)) return; hover(c, dt, .735, .22, .16, .5); if (every(c, 'boards', 8)) keepPlates(c, 3, i => ({ dx: (i - 1) * .15, dy: .13, len: .13, hits: 3 }), 'boards'); },
    act(c, turn, p) {
      const { g } = c;
      climb(c, p, turn, [
        () => rain(c, p >= 6 ? 8 : 5, FX.packet, .12),
        () => mites(c, { count: 2, icon: FX.moth, hp: 10, cap: 7, speed: .6 }),
        () => { trapdoor(c, lead(g), .11); trapdoor(c, randomAir(g), .11); },
        () => { if (!suck(c, .4, .5)) field(g, lead(g), 'slow', .15, 3, FX.field); },
        () => { field(g, randomAir(g), 'gravity', .17, 3, FX.suction); aimed(c, { count: 4, spread: .3, icon: FX.packet }); },
        () => { for (const { gap } of ways(g)) mites(c, { count: 1, at: inside(gap, .1), icon: FX.moth, hp: 10, cap: 11 }); rain(c, 10, FX.packet, .07); radial(c, 8, FX.field, g.time, c.f, .3, true); },
      ]);
    },
  },
  // One side, one edge, no way of telling which half of it is behind you.
  'Mobius Worm': {
    every: tempo(3.4),
    init(c) { if (!c.g.links) linkWalls(c.g); },
    tick(c, dt, p) {
      if (moveOut(c, p)) return;
      const { f } = c, had = f.mem.hx === undefined ? undefined : { x: f.mem.hx, y: f.mem.hy };
      hover(c, dt, .735, .34, .4, .8);
      // The body trails the head, and jumps the gap a moment after it does.
      rented(c, p >= 7 ? 6 : p >= 4 ? 4 : 3, FX.ice, 24).filter(o => o.mem.pod).forEach((o, i, all) => { const to = i ? all[i - 1] : had ?? f, d = dist(o, to); if (d > .6) { o.x = to.x; o.y = to.y + .05; } else if (d > .095) { o.x += (to.x - o.x) / d * (d - .095); o.y += (to.y - o.y) / d * (d - .095); } o.vx = o.vy = 0; });
      f.mem.hx = f.x; f.mem.hy = f.y;
    },
    act(c, turn, p) {
      const { g, f } = c;
      climb(c, p, turn, [
        () => { squeeze(c, p >= 6 ? .45 : .7, .45); soon(c, 1.5, () => radial(c, p >= 6 ? 7 : 4, FX.ice, g.time)); },
        () => roundabout(c, p >= 6 ? 5 : 3, FX.ice),
        () => { field(g, lead(g), 'flip', .12, 3, FX.mirror); if (turn % 4 === 2) rearrange(c); },
        () => { const list = adds(g, f); for (let i = 1; i < list.length; i++) tether(g, i % 2 ? 'shock' : 'frost', { a: list[i - 1], b: list[i], life: 1.3, owner: f, follow: true }); radial(c, 6, FX.ice, g.time); },
        () => { ring(c, .2, .9, .45); sides(c, FX.ice, 2); },
        () => { radial(c, 12, FX.ice, g.time); squeeze(c, .4, .5); rain(c, 6, FX.ice, .1); },
      ]);
    },
    ballHit(c) { const b = ball(c.g); setBall(c.g, { vx: -b.vx * .9 }); },
  },
};
export const BRAINS6: Record<string, Brain> = { ...ENEMIES, ...BOSSES };
