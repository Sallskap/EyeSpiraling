/** World 4 bosses, P1..P8, from the v0.72 patch, with Fire played as Frost. Same climb as World 3: P1 one lead move,
 *  P2 two in turn, P3 both at once, P4 the arena joins in, P5 moves feed each other, P6 faster, P7 nearly all, P8 the lot. */
import { FX } from './data';
import { ARMOR } from './armor';
import { LEFT, RIGHT, ball, clamp, dist, live, setBall, shoot, type Foe, type Game, type Point } from './core';
import { aimed, blink, dash, decoy, decoysOf, field, heal, hex, keepPlates, mites, plate, plates, radial, randomAir, ring, sling, speedOf, suck, tether, type Brain, type Ctx } from './moves';
import { adds, around, beam, glide, leash, orbiters, pod, scan, sweep, throughGap, towards, ward, weakSpot } from './relay';
import { farSocket, lanes, pair, rail, sideOf, tempo } from './bosses3';
import { DOWN } from './gravity';
import { LEFTWARD, RIGHTWARD, UPWARD, arc, crawl, every, infect, lean, orbit, phase, railSpark, soon, throb, tilt, volt } from './warp';
import { alongWall, confine } from './shape';

const MID = .735, HUB: Point = { x: MID, y: .32 };
const TIPS: Point[] = [{ x: MID, y: .2 }, { x: 1.1, y: .29 }, { x: .98, y: .5 }, { x: .49, y: .5 }, { x: .37, y: .29 }];
const ICY = FX.ice;
/** Shards that circle a point before they fly off. */
const whirl = ({ g, f }: Ctx, n: number, icon: string, r = .16, hold = 1.1, from: Point = f) => {
  for (let i = 0; i < n; i++) {
    let a = i * Math.PI * 2 / n + g.time, t = hold;
    shoot(g.bullets, { from: f, x: from.x + Math.cos(a) * r, y: from.y + Math.sin(a) * r, vx: 0, vy: 0, icon, r: .02, life: hold + 2.2, spin: true, onTick: (s, dt) => { if (t <= 0) return; t -= dt; a += 3 * dt; if (t > 0) { s.x = from.x + Math.cos(a) * r; s.y = from.y + Math.sin(a) * r; return; } const v = .36 * speedOf(g); s.vx = Math.cos(a) * v; s.vy = Math.sin(a) * v; } });
  }
};
/** Sparks from several places round the wall at once. */
const wallSparks = (c: Ctx, n: number, icon: string = FX.zap, speed = .32) => { for (let i = 0; i < n; i++) railSpark(c, { from: alongWall(c.g.shape, (i + .5) / n), way: i % 2 ? 1 : -1, icon, speed, life: 2 }); };
const patches = (g: Game, n: number, turn: number, r = .13, life = 3) => { for (let i = 0; i < n; i++) tilt(g, { x: .35 + (i + .5) * .8 / n, y: i % 2 ? .27 : .47 }, r, [LEFTWARD, UPWARD, RIGHTWARD, DOWN + Math.PI * .75][(i + turn) % 4], life); };
const home = (c: Ctx, at: Point = HUB) => { c.f.x = at.x; c.f.y = at.y; confine(c.g.shape, c.f, .095); };

export const BOSS4_BRAINS: Record<string, Brain> = {
  // The middle of the room is a heart, and the room beats with it.
  'The Compass Heart': {
    every: tempo(3.6),
    init(c) { home(c); },
    tick(c, _dt, p) {
      const { f } = c;
      if (!every(c, 'beat', p >= 6 ? 1.1 : 1.6)) return;
      f.mem.lub = f.mem.lub ? 0 : 1; f.size = f.mem.lub ? .2 : .165;
      throb(c, f.mem.lub ? .26 : .34, f.mem.lub ? .5 : -.35);
    },
    act(c, turn, p) {
      const { g, f } = c;
      const valves = () => keepPlates(c, p >= 7 ? 4 : 2, i => ({ orbit: .15, spin: p >= 6 ? 1.4 : .8, angle: i * Math.PI * 2 / (p >= 7 ? 4 : 2), len: .16, dy: 0, hits: 4 }), 'valve');
      const pull = () => { field(g, f, 'gravity', p >= 6 ? .3 : .22, 2, FX.suction, { follow: f }); radial(c, p >= 6 ? 8 : 5, ICY, turn * .4, f, .28); };
      pair(p, turn, pull, valves);
      if (p >= 3) soon(c, .9, () => ring(c, .24, 1, .6));
      // P4: the needle swings, and the room falls the way it points.
      if (p >= 4 && turn % 2 === 0) lean(c, [LEFTWARD, RIGHTWARD, UPWARD][(turn / 2) % 3], p >= 7 ? 2.4 : 1.7);
      if (p >= 5) { leash(c, { life: 1.1, reach: .8, done: () => ring(c, .22, 1.1, .3) }); }
      if (p >= 6) soon(c, 1.4, pull);
      if (p >= 7) for (const s of [-1, 1]) field(g, { x: MID + s * .4, y: .45 }, 'void', .11, 3, FX.hole);
      if (p >= 8) { sweep(c, 6, turn, Math.PI / 3, .2, { tele: .7 }); soon(c, 1.8, () => { throb(c, .45, -.7); soon(c, .7, () => { throb(c, .45, 1); radial(c, 12, ICY, .2, f, .34); }); }); }
    },
  },

  // Slides from leg to leg and locks the one you are standing in.
  'Cardinal L-Lock': {
    every: tempo(3.7),
    tick(c, _dt, p) { if (every(c, 'bolt', p >= 6 ? 5 : 8) || !c.f.mem.built) { c.f.mem.built = 1; keepPlates(c, 2, i => ({ dx: (i ? 1 : -1) * .12, dy: 0, len: .16, angle: DOWN, hits: 5 }), 'jamb'); } },
    act(c, turn, p) {
      const { g, f } = c, legs: Point[] = [{ x: .4, y: .24 }, { x: .4, y: .48 }, { x: 1.05, y: .48 }, { x: 1.05, y: .26 }];
      const slide = () => dash(c, legs[(f.mem.leg = ((f.mem.leg ?? 0) + (turn % 3 === 2 ? 2 : 1)) % 4)], p >= 6 ? .6 : 1, { done: () => ring(c, .19, .9, .3) });
      const bolts = () => lanes(c, FX.bolt, .36, p >= 6 ? .14 : .2);
      pair(p, turn, slide, bolts);
      if (p >= 3 && turn % 2) wallSparks(c, p >= 6 ? 4 : 2);
      if (p >= 4) { const s = sideOf(turn); rail(c, MID + s * .22, .4, DOWN + s * .5, .2, 4.5); soon(c, .4, () => lean(c, s > 0 ? LEFTWARD : RIGHTWARD, 1.6)); }
      // P5: the lock clicks shut round the ball, and the key is thrown.
      if (p >= 5 && live(g)) { const b = ball(g); for (const s of [-1, 1]) plate(c, { free: true, dx: b.x + s * .13, dy: b.y, angle: DOWN, len: .16, hits: 2, life: 2.2, tag: 'cell' }); soon(c, .9, () => aimed(c, { icon: FX.pin, speed: .46 })); }
      if (p >= 6) soon(c, 1.4, bolts);
      if (p >= 7) tether(g, 'shock', { a: legs[turn % 4], b: legs[(turn + 2) % 4], life: 2.4, owner: f });
      if (p >= 8) { slide(); soon(c, 1.6, () => { slide(); wallSparks(c, 6); }); soon(c, 2.2, () => aimed(c, { count: 5, spread: .22, icon: FX.pin, speed: .4 })); }
    },
  },

  // Draws a five-pointed star, one point at a time, and is only there for some of them.
  'Astral Pentagram': {
    every: tempo(3.2, 2.5),
    tick(c, _dt, p) { if (p >= 3) phase(c, p >= 6 ? 2 : 2.8, 1); },
    act(c, turn, p) {
      const { g, f } = c, tip = (i: number) => TIPS[(i * 2) % 5];
      const hop = () => { const from = { x: f.x, y: f.y }; blink(c, tip(turn)); if (p >= 5) arc(c, from, f, .6, .5); };
      const stars = () => radial(c, 5, FX.star, -DOWN + turn * .3, f, .3);
      if (p === 1) { dash(c, tip(turn), .9, { graze: true }); soon(c, 1.2, stars); return; }
      hop(); if (p >= 3 || turn % 2) soon(c, .4, stars);
      if (p >= 4 && turn % 2 === 0) patches(g, 3, turn);
      if (p >= 5) whirl(c, p >= 7 ? 6 : 4, FX.star);
      if (p >= 6) decoy(c, { max: p >= 8 ? 2 : 1, at: tip(turn + 2), life: 4 });
      if (p >= 7) field(g, tip(turn + 1), 'chill', .13, 3, ICY);
      // P8: the whole star, drawn in light.
      if (p >= 8 && turn % 2 === 0) for (let i = 0; i < 5; i++) soon(c, .6 + i * .22, () => arc(c, tip(i + 1), tip(i), .6, 1.1));
    },
  },

  // It is the room. The rail is its racetrack.
  'Ring-Vault Colossus': {
    every: tempo(3.6),
    init(c) { home(c, { x: MID, y: .3 }); },
    tick(c, _dt, p) { weakSpot(c, 4, p >= 6 ? 2.4 : 4, .13, FX.gleam); if (every(c, 'wall', 9) || !c.f.mem.built) { c.f.mem.built = 1; keepPlates(c, 3, i => ({ orbit: .15, spin: .5, angle: i * Math.PI / 2, len: .18, dy: 0, hits: 5 }), 'ring'); } },
    act(c, turn, p) {
      const { g, f } = c;
      const race = () => wallSparks(c, p >= 7 ? 6 : p >= 3 ? 4 : 2, FX.zap, p >= 6 ? .42 : .3);
      const drop = () => { hex(c, { count: p >= 6 ? 3 : 2, life: 7, icon: FX.pin }); if (p >= 5) mites(c, { count: 1, icon: FX.gear, hp: 12, cap: 5 }); };
      pair(p, turn, race, drop);
      if (p >= 3 && turn % 2) ring(c, .22, 1, .7);
      if (p >= 4 && turn % 2 === 0) lean(c, turn % 4 ? RIGHTWARD : LEFTWARD, 1.8);
      if (p >= 5) for (const o of adds(g, f).slice(0, 3)) arc(c, o, f, .8, .5);
      if (p >= 6) soon(c, 1.5, race);
      if (p >= 7) { for (const x of [.36, 1.11]) field(g, { x, y: .4 }, 'static', .1, 3, FX.zap, { pulse: 3 }); }
      if (p >= 8) { sweep(c, 8, turn, Math.PI / 4, .18, { tele: .7 }); soon(c, 2, () => { throb(c, .4, .9); race(); }); }
    },
    ballHit(c) { if (volt(c, 4)) wallSparks(c, 3); },
  },

  // Everything it touches gets something living on it.
  'The Parasite Sovereign': {
    every: tempo(3.7),
    tick(c, dt, p) { glide(c, dt, p >= 6 ? .8 : .45, .26, .3, .06); for (const o of adds(c.g, c.f)) if (live(c.g) && o.mem.rider && dist(o, ball(c.g)) < .07 && c.g.time > (o.mem.bit ?? 0)) { o.mem.bit = c.g.time + 1.2; const b = ball(c.g); setBall(c.g, { vx: b.vx * .6, vy: b.vy * .6 + .15 }); } },
    act(c, turn, p) {
      const { g, f } = c;
      const brood = () => { mites(c, { count: p >= 6 ? 3 : 2, icon: FX.mite, hp: 9, cap: p >= 7 ? 9 : 6, speed: .5 }); for (const o of adds(g, f)) o.mem.rider = 1; };
      const rot = () => { for (let i = 0; i < (p >= 7 ? 3 : p >= 5 ? 2 : 1); i++) infect(c, 6); };
      pair(p, turn, brood, rot);
      if (p >= 3) soon(c, .7, () => aimed(c, { count: p >= 6 ? 3 : 1, icon: FX.glob, speed: .3, slow: true }));
      if (p >= 4 && turn % 2 === 0) for (const x of [.4, 1.07]) field(g, { x, y: .48 }, 'slow', .13, 5, FX.glob);
      // P5: it drinks through the ones that are fed.
      if (p >= 5) { for (const h of g.hexes.filter(o => o.icon === FX.toxic).slice(0, 3)) tether(g, 'leech', { a: f, b: h, life: 2.5, owner: f, onPass: () => heal(c, .01) }); heal(c, .012); }
      if (p >= 6 && turn % 2) decoy(c, { max: 1, life: 5 });
      if (p >= 7) for (const o of adds(g, f).slice(0, 4)) ward(g, o, 1);
      if (p >= 8) { brood(); soon(c, 1.3, () => { for (const o of adds(g, f).slice(0, 6)) aimed(c, { from: o, icon: FX.glob, speed: .3, reticle: false }); }); soon(c, 2, () => suck(c, .5, .5)); }
    },
  },

  // Two silhouettes on two ledges, taking turns at being real.
  'Phase-Glass Seraph': {
    every: tempo(3.4),
    tick(c, dt, p) {
      const { g, f } = c;
      glide(c, dt, p >= 6 ? .9 : .55, .23, .38, .05);
      if (p >= 2) phase(c, p >= 6 ? 2.2 : 3, p >= 5 ? 1.4 : 1, ghost => { if (ghost && p >= 5) { const [d] = decoysOf(g, f); if (d) { [f.x, d.x] = [d.x, f.x]; [f.y, d.y] = [d.y, f.y]; f.mem.t = (f.mem.t ?? 0) + Math.PI / .8; } } });
    },
    act(c, turn, p) {
      const { g, f } = c, other: Point = { x: 2 * MID - f.x, y: f.y + .06 };
      const lances = () => { beam(c, { bends: p >= 4 ? 1 : 0, tele: p >= 6 ? .8 : 1.1 }); };
      const feathers = () => aimed(c, { count: p >= 6 ? 5 : 3, spread: .24, icon: ICY, speed: .32 });
      pair(p, turn, lances, feathers);
      if (p >= 3) decoy(c, { max: p >= 8 ? 2 : 1, at: other, life: 7 });
      if (p >= 4 && turn % 2 === 0) for (const s of [-1, 1]) rail(c, MID + s * .3, .42, s * .6, .18, 4, FX.pane);
      if (p >= 5) for (const d of decoysOf(g, f)) soon(c, .5, () => beam(c, { from: d, bends: 1, tele: .9 }));
      if (p >= 6) tilt(g, { x: ball(g).x, y: ball(g).y }, .18, UPWARD, 1.4);
      if (p >= 7) whirl(c, 6, ICY, .17, .9);
      if (p >= 8) { scan(c, turn % 2 ? .3 : .46, 1); soon(c, 1.6, () => { feathers(); lances(); }); soon(c, 2.3, () => radial(c, 12, ICY, .1, f, .3)); }
    },
  },

  // Swings, stores every knock, and pays them back along the walls.
  'Tesla Pendulum': {
    every: tempo(3.5),
    tick(c, dt, p) { const { f } = c; if (f.dashes.length) return; f.mem.t = (f.mem.t ?? 0) + dt * (p >= 6 ? 1.5 : 1); const a = Math.sin(f.mem.t) * 1.15; f.x += (MID + Math.sin(a) * .42 - f.x) * Math.min(1, dt * 5); f.y += (.12 + Math.cos(a) * .24 - f.y) * Math.min(1, dt * 5); if (every(c, 'line', .1)) fxDot(c); },
    act(c, turn, p) {
      const { g, f } = c;
      const zap = () => { for (let i = 0; i < (p >= 6 ? 3 : 1) + Math.min(3, f.mem.volt ?? 0); i++) arc(c, farSocket(g, f), f, p >= 6 ? .6 : .9, .35); };
      const sparks = () => railSpark(c, { both: p >= 3, speed: p >= 6 ? .44 : .32 });
      pair(p, turn, zap, sparks);
      if (p >= 3 && turn % 2) ring(c, .2, 1, .5, FX.zap);
      if (p >= 4) lean(c, f.x > MID ? RIGHTWARD : LEFTWARD, 1.3, .8);
      if (p >= 5) { tether(g, 'shock', { a: { x: MID, y: .1 }, b: f, life: 1.6, owner: f, follow: true }); soon(c, 1, () => dash(c, { x: 2 * MID - f.x, y: f.y }, .4, { trail: 'static' })); }
      if (p >= 6) soon(c, 1.3, sparks);
      if (p >= 7) for (const x of [.32, 1.15]) field(g, { x, y: .5 }, 'static', .1, 3, FX.zap, { pulse: 3 });
      if (p >= 8) { wallSparks(c, 5, FX.zap, .42); soon(c, 1.4, () => { zap(); zap(); }); soon(c, 2, () => leash(c, { life: 1, done: () => ring(c, .24, 1.2, .3, FX.zap) })); }
    },
    ballHit(c) { if (volt(c, 5)) wallSparks(c, 4); },
  },

  // Two chambers, never full at the same time.
  'Myocardium Engine': {
    every: tempo(3.8),
    init(c) { home(c, { x: MID, y: .28 }); },
    tick(c, _dt, p) {
      const { g, f } = c;
      if (!every(c, 'pump', p >= 6 ? 1.3 : 1.9)) return;
      const s = (f.mem.side = -(f.mem.side ?? 1));
      field(g, { x: MID + s * .3, y: .36 }, 'chill', .16, 1.2, ICY); tilt(g, { x: MID - s * .3, y: .36 }, .17, s > 0 ? LEFTWARD : RIGHTWARD, 1.2);
    },
    act(c, turn, p) {
      const { g, f } = c;
      const clots = () => mites(c, { count: 2, icon: FX.sac, hp: 12, cap: p >= 7 ? 8 : 5, speed: .3 });
      const spray = () => { for (const s of [-1, 1]) aimed(c, { from: { x: f.x + s * .1, y: f.y }, count: p >= 6 ? 3 : 1, spread: .3, icon: ICY, speed: .3, reticle: s > 0 }); };
      pair(p, turn, spray, clots);
      if (p >= 3) keepPlates(c, p >= 7 ? 3 : 2, i => ({ orbit: .14, spin: .7, angle: i * Math.PI * 2 / (p >= 7 ? 3 : 2), len: .15, dy: 0, hits: 4 }), 'wall');
      if (p >= 4 && turn % 2 === 0) lean(c, turn % 4 ? UPWARD : DOWN, 1.4);
      if (p >= 5) { heal(c, .014); infect(c, 6); for (const o of adds(g, f).slice(0, 3)) tether(g, 'leech', { a: f, b: o, life: 2.4, owner: f, follow: true, onPass: () => heal(c, .01) }); }
      if (p >= 6) soon(c, 1.4, spray);
      if (p >= 7) soon(c, .8, () => throb(c, .32, 1));
      if (p >= 8) { for (let i = 0; i < 4; i++) soon(c, i * .45, () => { throb(c, .3 + i * .04, i % 2 ? .7 : -.5); radial(c, 6, ICY, i * .5, f, .3); }); infect(c, 6); }
    },
  },

  // Bells on a ring. Each one hands the last note to the next.
  'Orbiting Chime-Crown': {
    every: tempo(3.6),
    init(c) { home(c, HUB); for (let i = 0; i < 4; i++) pod(c, FX.bell, 26, 4); },
    tick(c, _dt, p) { const { g, f } = c; f.mem.spin = p >= 4 && Math.floor(g.time / 6) % 2 ? -1 : 1; orbiters(g, f, p >= 6 ? .27 : .22, (p >= 6 ? 1.6 : .9) * f.mem.spin, .75); f.x += (MID + Math.sin(g.time * .5) * .12 - f.x) * .02; },
    act(c, turn, p) {
      const { g, f } = c, bells = () => adds(g, f).filter(o => o.mem.pod);
      const toll = () => { for (const [i, o] of bells().entries()) soon(c, i * .22, () => { if (g.foes.includes(o)) aimed(c, { from: o, icon: FX.sound, speed: .32, reticle: false }); }); };
      const pass = () => { const list = bells(); list.forEach((o, i) => { const n = list[(i + 1) % list.length]; if (n !== o) arc(c, n, o, .7, p >= 6 ? .8 : .4); }); };
      pair(p, turn, toll, pass);
      if (bells().length < (p >= 7 ? 6 : 4) && turn % 2) pod(c, FX.bell, 26, p >= 7 ? 6 : 4);
      if (p >= 3) { field(g, f, 'chill', .16, 2, FX.sound, { pulse: 5 }); if (turn % 2) ring(c, .2, .9, .6, FX.sound); }
      if (p >= 4 && turn % 2 === 0) patches(g, 2, turn);
      if (p >= 5) { for (const o of bells()) { ward(g, o, 1); } heal(c, .012); }
      if (p >= 6) soon(c, 1.3, toll);
      if (p >= 7) wallSparks(c, 3, FX.sound);
      if (p >= 8) { soon(c, .8, pass); soon(c, 1.8, () => { radial(c, 12, FX.sound, turn * .2, f, .32); toll(); }); }
    },
  },

  // Sews the room in half wherever it walks.
  'The Seam-Warden': {
    every: tempo(3.5),
    tick(c, dt, p) { crawl(c, dt, p >= 6 ? .32 : .2, .1); if (p >= 5) phase(c, 3, 1); },
    act(c, turn, p) {
      const { g, f } = c, over: Point = { x: 2 * MID - f.x, y: clamp(.68 - f.y, .16, .54) };
      const stitch = () => { tether(g, p >= 6 ? 'shock' : 'web', { a: { x: f.x, y: f.y }, b: over, life: p >= 7 ? 4 : 3, owner: f }); };
      const needles = () => aimed(c, { count: p >= 6 ? 4 : 2, spread: .2, icon: FX.pin, speed: .4 });
      pair(p, turn, stitch, needles);
      if (p >= 3) keepPlates(c, 2, i => ({ orbit: .12, spin: 1, angle: i * Math.PI, len: .12, dy: 0, hits: 3 }), 'cloth');
      if (p >= 4) { const s = sideOf(turn); tilt(g, { x: MID + s * .28, y: .4 }, .2, s > 0 ? LEFTWARD : RIGHTWARD, 2.6); }
      // P5: pulls the thread tight with you inside.
      if (p >= 5) soon(c, .8, () => leash(c, { to: { x: MID, y: .4 }, life: 1, done: needles }));
      if (p >= 6 && turn % 2) decoy(c, { max: 1, at: over, life: 4 });
      if (p >= 7) for (const y of [.26, .48]) tether(g, 'ink', { a: { x: LEFT + .1, y }, b: { x: RIGHT - .1, y: .74 - y }, life: 3, owner: f });
      if (p >= 8) { for (let i = 0; i < 4; i++) soon(c, i * .3, () => arc(c, { x: .35 + i * .26, y: .55 }, { x: 1.12 - i * .26, y: .16 }, .7, .9)); soon(c, 1.9, () => { needles(); dash(c, over, .4, { trail: 'slow' }); }); }
    },
  },

  // Some of those targets are not targets.
  'Star-Eater Mimic': {
    every: tempo(3.4),
    tick(c, dt, p) { const { f } = c; if (f.mem.play && f.mem.play > c.g.time) { f.icon = FX.star; f.size = .08; f.mem.shy = 1; return; } f.icon = undefined; f.size = undefined; f.mem.shy = 0; if (!f.dashes.length) glide(c, dt, p >= 6 ? .9 : .5, .3, .34, .1); },
    act(c, turn, p) {
      const { g, f } = c;
      const hide = () => { blink(c); f.mem.play = g.time + (p >= 6 ? 1.2 : 1.8); for (let i = 0; i < (p >= 7 ? 4 : 2); i++) decoy(c, { max: 4, at: randomAir(g), hp: 1, life: 2.4, icon: FX.star }); soon(c, p >= 6 ? 1.2 : 1.8, pounce); };
      const pounce = () => { f.mem.play = 0; dash(c, live(g) ? ball(g) : randomAir(g), .35, { speed: 1.7, done: () => { if (p >= 3) suck(c, .3, .4); } }); };
      const spit = () => aimed(c, { count: p >= 6 ? 5 : 3, spread: .25, icon: FX.star, speed: .34 });
      pair(p, turn, spit, hide);
      if (p >= 3 && turn % 2) field(g, f, 'gravity', .24, 2.4, FX.suction, { follow: f });
      if (p >= 4 && turn % 2 === 0) patches(g, 3, turn, .14);
      if (p >= 5) infect(c, 5.5);
      if (p >= 6) soon(c, 2, spit);
      if (p >= 7) { const b = ball(g); field(g, b, 'void', .12, 2, FX.hole); }
      if (p >= 8) { for (const d of decoysOf(g, f)) soon(c, .9, () => aimed(c, { from: d, icon: FX.star, speed: .32, reticle: false })); lean(c, UPWARD, 1.5); soon(c, 2.3, () => { whirl(c, 8, FX.star, .18, .8); pounce(); }); }
    },
  },

  // Slow, sticky, live. The shell only opens at the back.
  'Dynamo Snail': {
    every: tempo(3.8),
    tick(c, dt, p) { const { g, f } = c; orbit(c, dt, { x: MID, y: .34 }, .34, p >= 6 ? .55 : .32, .5); if (every(c, 'slime', p >= 6 ? .5 : .8)) field(g, { x: f.x, y: f.y }, p >= 4 && f.turn % 2 ? 'static' : 'slow', .07, p >= 6 ? 6 : 4, FX.glob, p >= 4 ? { pulse: 3 } : {}); weakSpot(c, 3, 4, .12, FX.gleam); },
    act(c, turn, p) {
      const { g, f } = c;
      const spin = () => whirl(c, p >= 6 ? 8 : p >= 3 ? 5 : 3, FX.zap, .15, 1);
      const horns = () => lanes(c, FX.glob, .3, .16);
      pair(p, turn, horns, spin);
      if (p >= 3 && turn % 2) ring(c, .2, 1, .7);
      if (p >= 4) { const pools = g.zones.filter(z => z.kind === 'static' || z.kind === 'slow').slice(-3); for (const z of pools) arc(c, z, f, .9, .3); }
      if (p >= 5) { infect(c, 6); keepPlates(c, 2, i => ({ orbit: .14, spin: 1.2, angle: i * Math.PI, len: .15, dy: 0, hits: 4 }), 'shell'); }
      if (p >= 6) railSpark(c, { both: true, speed: .4 });
      if (p >= 7) soon(c, 1.5, () => { spin(); horns(); });
      if (p >= 8) { wallSparks(c, 5); sweep(c, 7, towards(f, ball(g)) - 1, .33, .17, { tele: .7 }); soon(c, 2.2, () => dash(c, ball(g), .4, { trail: 'static' })); }
    },
    ballHit(c) { if (volt(c, 4)) radial(c, 8, FX.zap, 0, c.f, .34); },
  },

  // One pulls, one pushes. They share every wound.
  'Polarity Twins': {
    every: tempo(3.6),
    init(c) { const { f } = c, mate = pod(c, FX.orbit, 1, 1); if (mate) Object.assign(mate, { hp: f.maxHp, maxHp: f.maxHp, bond: f, size: .13, icon: FX.ice }); },
    tick(c, dt, p) {
      const { g, f } = c, mate = adds(g, f).find(o => o.mem.pod), spin = p >= 6 ? 1.3 : .75;
      f.mem.a = (f.mem.a ?? 0) + spin * dt; const r = .24 + Math.sin(g.time * .6) * .08, at = around(HUB, f.mem.a, 1);
      if (!f.dashes.length) { f.x += (HUB.x + (at.x - HUB.x) * r - f.x) * Math.min(1, dt * 4); f.y += (HUB.y + (at.y - HUB.y) * r * .6 - f.y) * Math.min(1, dt * 4); }
      if (mate) { mate.x = clamp(2 * HUB.x - f.x, LEFT + .08, RIGHT - .08); mate.y = clamp(2 * HUB.y - f.y, .16, .54); mate.vx = mate.vy = 0; mate.hp = Math.max(1, mate.hp); if (mate.bond !== f) mate.bond = f; }
      if (!live(g)) return;
      for (const [o, k] of [[f, 1], [mate, -1]] as const) if (o) { const b = ball(g), d = dist(o, b); if (d < .32 && d > .03) setBall(g, { vx: b.vx + (o.x - b.x) / d * k * .8 * dt, vy: b.vy + (o.y - b.y) / d * k * .8 * dt }); }
    },
    act(c, turn, p) {
      const { g, f } = c, mate = adds(g, f).find(o => o.mem.pod) ?? f;
      const volley = () => { for (const [o, icon] of [[f, FX.zap], [mate, ICY]] as const) aimed(c, { from: o, count: p >= 6 ? 3 : 1, spread: .25, icon, speed: .32, reticle: o === f }); };
      const line = () => tether(g, 'shock', { a: f, b: mate, life: p >= 6 ? 2.4 : 1.4, owner: f, follow: true });
      pair(p, turn, volley, line);
      if (p >= 3) field(g, turn % 2 ? f : mate, 'chill', .15, 2.2, ICY);
      if (p >= 4 && turn % 2 === 0) { tilt(g, { x: .42, y: .42 }, .19, RIGHTWARD, 2.6); tilt(g, { x: 1.05, y: .42 }, .19, LEFTWARD, 2.6); }
      if (p >= 5) { heal(c, .012); soon(c, .9, () => { whirl(c, 4, FX.zap, .13, .8, f); whirl(c, 4, ICY, .13, .8, mate); }); }
      if (p >= 6) { f.hidden = turn % 2 ? .9 : 0; mate.hidden = turn % 2 ? 0 : .9; }
      if (p >= 7) soon(c, 1.6, volley);
      if (p >= 8) { dash(c, { x: 2 * MID - f.x, y: f.y }, .7, { trail: 'static' }); soon(c, 1.7, () => { for (const o of [f, mate]) radial(c, 8, o === f ? FX.zap : ICY, turn * .3, o, .3); }); }
    },
  },

  // It can only watch one lane. Be in another one.
  'The Blind-Spot Eye': {
    every: tempo(3.5),
    init(c) { home(c, { x: MID, y: .24 }); },
    tick(c, dt, p) {
      const { g, f } = c;
      f.mem.gaze = (f.mem.gaze ?? DOWN) + Math.sin(Math.atan2(Math.sin(towards(f, ball(g)) - (f.mem.gaze ?? DOWN)), Math.cos(towards(f, ball(g)) - (f.mem.gaze ?? DOWN)))) * (p >= 6 ? 1.1 : .6) * dt;
      if (every(c, 'look', .16)) { const at = around(f, f.mem.gaze, .13); g.effects.push({ x: at.x, y: at.y, icon: FX.reticle, size: .05, life: .2 }); }
      if (p >= 5) phase(c, 4, 1);
    },
    act(c, turn, p) {
      const { g, f } = c, gaze = f.mem.gaze ?? DOWN;
      const glare = () => { for (const k of p >= 6 ? [-.16, 0, .16] : [0]) beam(c, { angle: gaze + k, tele: p >= 6 ? .8 : 1.1, hold: .45 }); };
      const tears = () => aimed(c, { count: p >= 6 ? 4 : 2, spread: .3, icon: FX.shard, speed: .32 });
      pair(p, turn, glare, tears);
      if (p >= 3) { const at = around(f, gaze, .32); field(g, at, 'static', .13, 2.4, FX.zap, { pulse: 3 }); }
      if (p >= 4 && turn % 2 === 0) lean(c, gaze > DOWN ? RIGHTWARD : LEFTWARD, 1.6);
      if (p >= 5) decoy(c, { max: p >= 7 ? 2 : 1, at: { x: MID + sideOf(turn) * .38, y: .3 }, life: 5 });
      if (p >= 6) for (const d of decoysOf(g, f)) soon(c, .6, () => beam(c, { from: d, tele: .9 }));
      if (p >= 7) railSpark(c, { both: true, icon: FX.reticle, speed: .36 });
      if (p >= 8) { soon(c, .9, () => sweep(c, 9, (f.mem.gaze ?? DOWN) - 1.2, .3, .15, { tele: .6 })); soon(c, 2.6, () => { blink(c, { x: MID + sideOf(turn) * .25, y: .22 }); tears(); }); }
    },
  },

  // Runs cold, stamps out slugs, and wants your sockets for parts.
  'Corrupt Cryo-Foundry': {
    every: tempo(3.7),
    init(c) { home(c, { x: MID, y: .24 }); },
    tick(c, _dt, p) { if (every(c, 'door', 8) || !c.f.mem.built) { c.f.mem.built = 1; keepPlates(c, 2, i => ({ dx: (i ? 1 : -1) * .09, dy: .11, len: .11, hits: 5, sweep: p >= 5 ? .04 : 0 }), 'door'); } },
    act(c, turn, p) {
      const { g, f } = c;
      const slugs = () => wallSparks(c, p >= 7 ? 5 : p >= 3 ? 3 : 2, ICY, p >= 6 ? .4 : .28);
      const stamp = () => { hex(c, { count: p >= 6 ? 3 : 2, life: 8, icon: FX.gear, onPop: at => { if (p >= 5) radial(c, 4, ICY, .4, at, .26); } }); };
      pair(p, turn, slugs, stamp);
      if (p >= 3 && turn % 2) mites(c, { count: 2, icon: FX.gear, hp: 12, cap: p >= 7 ? 8 : 5, speed: .35 });
      if (p >= 4) { infect(c, 6.5); for (const x of turn % 2 ? [.34, .85] : [.62, 1.13]) field(g, { x, y: .52 }, 'chill', .1, 3, ICY); }
      if (p >= 5) for (const h of g.hexes.filter(o => o.owner === f).slice(0, 3)) arc(c, h, f, 1, .4);
      if (p >= 6) { ring(c, .22, 1, .6); soon(c, 1.4, slugs); }
      if (p >= 7) { infect(c, 6.5); soon(c, .8, () => aimed(c, { count: 3, spread: .3, icon: FX.bolt, speed: .4 })); }
      if (p >= 8) { for (let i = 0; i < 5; i++) soon(c, .3 * i, () => aimed(c, { from: { x: .33 + i * .2, y: .12 }, at: { x: .33 + i * .2, y: 1 }, icon: ICY, speed: .4, reticle: false })); soon(c, 1.8, () => { stamp(); radial(c, 10, FX.gear, turn * .3, f, .3); }); }
    },
    ballHit(c) { if (volt(c, 4)) wallSparks(c, 2, ICY); },
  },

  // Which way is down? It just changed its mind.
  'Event-Horizon Jester': {
    every: tempo(3.2, 2.6),
    tick(c, dt, p) { if (!c.f.dashes.length) glide(c, dt, p >= 6 ? 1.1 : .7, .27, .36, .08); if (p >= 5) phase(c, 2.6, 1); },
    act(c, turn, p) {
      const { g, f } = c, way = [LEFTWARD, UPWARD, RIGHTWARD, DOWN][Math.floor(g.rng.next() * 4)];
      const prank = () => { lean(c, way, p >= 6 ? 2 : 1.5, p >= 6 ? .6 : 1); curl(way); }, curl = (a: number) => { for (const k of [-.3, .3]) aimed(c, { at: around(f, a + k, .5), icon: FX.shimmer, speed: .24, reticle: false }); };
      const cards = () => aimed(c, { count: p >= 6 ? 5 : 3, spread: .3, icon: FX.shimmer, speed: .34 });
      pair(p, turn, prank, cards);
      if (p >= 3) decoy(c, { max: p >= 6 ? 2 : 1, life: 5 });
      if (p >= 4 && turn % 2) { patches(g, 4, turn, .12, 2.5); }
      // P5: swaps itself with a copy, and leaves something unpleasant on a Charm.
      if (p >= 5) { const [d] = decoysOf(g, f); if (d) { [f.x, d.x] = [d.x, f.x]; [f.y, d.y] = [d.y, f.y]; } infect(c, 5); }
      if (p >= 6) soon(c, .9, () => dash(c, live(g) ? ball(g) : randomAir(g), .35, { graze: turn % 2 === 0, speed: 1.6 }));
      if (p >= 7) { heal(c, .014); for (const d of decoysOf(g, f)) soon(c, .5, () => radial(c, 6, FX.shimmer, .3, d, .28)); }
      if (p >= 8) { suck(c, .6, .5, () => sling(g, { x: MID + sideOf(turn) * .4, y: .12 }, 1)); soon(c, 1.2, prank); soon(c, 1.6, () => whirl(c, 8, FX.shimmer, .2, .9)); soon(c, 2.2, cards); }
    },
  },
};
function fxDot({ g, f }: Ctx): void { g.effects.push({ x: (f.x + MID) / 2, y: (f.y + .12) / 2, icon: FX.zap, size: .025, life: .2 }); }

const orbitArmor = (n: number, open: number, shut: number) => (_g: Game, f: Foe, _t: unknown, from?: Point) => throughGap(f, n, from, open, shut);
ARMOR['Ring-Vault Colossus'] = orbitArmor(4, 1.5, .6);
ARMOR['Dynamo Snail'] = orbitArmor(3, 1.6, .55);
ARMOR['The Compass Heart'] = (_g, f) => f.mem.lub ? 1.2 : .7;
ARMOR['Myocardium Engine'] = (g, f) => plates(g, f, 'wall').length ? .75 : 1.2;
// From behind its gaze, it never sees it coming.
ARMOR['The Blind-Spot Eye'] = (_g, f, _t, from) => !from ? 1 : Math.cos(towards(f, from) - (f.mem.gaze ?? DOWN)) < .3 ? 1.5 : .55;
