/** World 5 bosses, P1..P8, from the v0.72 patch, with Fire played as Frost. Seven to ten archetypes each.
 *  P1 one lead move, P2 two in turn, P3 both at once, P4 the course joins in, P5 moves feed each other (and the dual-stage
 *  ones slip round the bend at half health), P6 faster, P7 nearly all of it, P8 the lot. */
import { FX } from './data';
import { ARMOR } from './armor';
import { ball, dist, dragBall, fx, live, setBall, type Foe, type Point } from './core';
import { aimed, blink, dash, decoy, decoysOf, field, heal, keepPlates, mites, plate, plates, radial, ring, sling, suck, tether, type Brain, type Ctx } from './moves';
import { adds, around, beam, leash, orbiters, pod, sweep, throughGap, towards, ward, weakSpot } from './relay';
import { sideOf, tempo } from './bosses3';
import { DOWN } from './gravity';
import { LEFTWARD, RIGHTWARD, UPWARD, arc, every, infect, lean, phase, railSpark, soon, throb, tilt, volt } from './warp';
import { bar, deckHere, floorOf, hold, near, race, retreat, rolling, runner, spotHere, stretch, train, wayOut } from './track';
import { jam } from './course';
import { alongCourse, courseLength, decksOf } from './shape';
import { grip } from './balls';

type Do = () => void;
/** The climb every World 5 boss shares: lead, answer, arena, chain, extra, finale. */
function climb(c: Ctx, p: number, turn: number, lead: Do, answer: Do, arena: Do, chain: Do, extra: Do, finale: Do): void {
  if (p === 2) (turn % 2 ? answer : lead)(); else { lead(); if (p >= 3) soon(c, .35, answer); }
  if (p >= 4 && turn % 2 === 0) arena();
  if (p >= 5) soon(c, .9, chain);
  if (p >= 6) soon(c, 1.5, turn % 2 ? lead : answer);
  if (p >= 7) soon(c, .6, extra);
  if (p >= 8) soon(c, 2, finale);
}
const MID = .735;
/** The last two floors: where a boss that never stops running keeps itself. */
const lower = (c: Ctx): [number, number] => { const n = decksOf(c.g.shape).length; return [n > 1 ? stretch(c.g.shape, n - 2)[0] + .06 : .04, courseLength(c.g.shape) - .12]; };
const roam = (c: Ctx, dt: number, speed: number) => { const [a, b] = lower(c); return race(c, dt, speed, a, b); };
const both = (c: Ctx, icon: string, speed = .42, life = 3) => { runner(c, 1, icon, speed, life); runner(c, -1, icon, speed, life); };
/** Tilt this whole floor, after a warning. */
const slope = (c: Ctx, angle: number, life = 1.9) => { const d = deckHere(c); for (const x of [.36, .735, 1.11]) { fx(c.g, x, d.y, FX.arrow, .07, .8); soon(c, .8, () => tilt(c.g, { x, y: d.y }, .24, angle, life)); } };
const wells = (c: Ctx, turn: number, r = .15, life = 2.4) => { for (const u of [.12, .88]) field(c.g, spotHere(c, u, turn % 2 ? .3 : .7), 'gravity', r, life, FX.suction); };
const floorFields = (c: Ctx, kind: 'slow' | 'chill' | 'static' | 'void', icon: string, n = 3, turn = 0, life = 3) => { for (let i = 0; i < n; i++) field(c.g, spotHere(c, (i + (turn % 2 ? .25 : .75)) / n, .92), kind, .09, life, icon, kind === 'static' ? { pulse: 3 } : {}); };
const fan = (c: Ctx, n: number, icon: string, speed = .34, from: Point = c.f) => near(c) ? aimed(c, { count: n, spread: .28, icon, speed, from }) : radial(c, n + 2, icon, c.g.time, from, speed * .85);
/** Things that stand about the floor and answer to the boss. */
const towers = (c: Ctx, n: number, icon: string, hp: number): Foe[] => { const { g, f } = c; while (adds(g, f).filter(o => o.mem.tower).length < n) { const k = adds(g, f).filter(o => o.mem.tower).length, at = spotHere(c, (k + .5) / n, k % 2 ? .2 : .75), o = pod(c, icon, hp, 9); if (!o) break; Object.assign(o, { x: at.x, y: at.y }); o.mem = { tower: 1, tx: at.x, ty: at.y }; } return adds(g, f).filter(o => o.mem.tower); };
const stand = (c: Ctx) => { for (const o of adds(c.g, c.f)) if (o.mem.tower) { o.x += (o.mem.tx - o.x) * .1; o.y += (o.mem.ty - o.y) * .1; o.vx = o.vy = 0; } };
const ringOf = (c: Ctx, n: number, r: number, spin: number, icon: string, tag = 'ring', hits = 4, len = .16) => keepPlates(c, n, i => ({ orbit: r, spin, angle: i * Math.PI * 2 / n, len, dy: 0, hits, icon }), tag);

export const BOSS5_BRAINS: Record<string, Brain> = {
  // The track itself. Points, signals, and a whole bend to run away round.
  'The Grand Switchback': {
    every: tempo(3.8),
    init(c) { ringOf(c, 2, .14, .5, FX.plate, 'sleeper', 5); },
    tick(c, dt, p) { if (retreat(c, dt, p)) return; hold(c, dt, .5, .3, .22, p >= 6 ? 1.1 : .7); if (every(c, 'lay', 8)) ringOf(c, 2, .14, .5, FX.plate, 'sleeper', 5); },
    act(c, turn, p) {
      const { g, f } = c;
      climb(c, p, turn,
        () => rolling(c, 'static', FX.zap, p >= 6 ? 7 : 5, { r: .065, life: .9 }),
        () => { dash(c, spotHere(c, turn % 2 ? .12 : .88, .7), .7, { done: () => ring(c, .19, .9, .25) }); },
        () => { slope(c, sideOf(turn / 2) > 0 ? LEFTWARD : RIGHTWARD); bar(c, floorOf(g, f), 4, 3); },
        () => fan(c, p >= 7 ? 5 : 3, FX.bolt),
        () => { leash(c, { life: 1, reach: .8 }); floorFields(c, 'chill', FX.ice, 3, turn); },
        () => { both(c, FX.zap, .5); railSpark(c, { both: true }); sweep(c, 5, 0, Math.PI / 5, .2, { tele: .7 }); });
    },
    ballHit(c) { if (volt(c, 4)) both(c, FX.zap); },
  },
  // Miles of it. Some of the miles are not there.
  'Viaduct Leviathan': {
    every: tempo(3.7),
    tick(c, dt, p) {
      const { g } = c;
      roam(c, dt, p >= 6 ? .3 : .2);
      train(c, p >= 7 ? 7 : p >= 4 ? 5 : 3, FX.tooth, 26).forEach((o, i) => { const thin = Math.sin(g.time * 1.4 + i * 1.2) > .4; if (p >= 3 && thin) o.hidden = .36; });
      weakSpot(c, 4, 4, .12, FX.gleam);
      if (every(c, 'arch', 9)) plate(c, { orbit: .13, spin: .7, len: .15, dy: 0, hits: 4, life: 7 });
    },
    act(c, turn, p) {
      const { g, f } = c, body = () => adds(g, f);
      climb(c, p, turn,
        () => fan(c, p >= 6 ? 4 : 2, FX.glob),
        () => { const list = body(); for (let i = 1; i < list.length; i += 2) tether(g, 'shock', { a: list[i - 1], b: list[i], life: 1.4, owner: f, follow: true }); },
        () => { wells(c, turn); floorFields(c, 'slow', FX.glob, 2, turn); },
        () => { for (const o of body().slice(0, 3)) aimed(c, { from: o, icon: FX.shard, speed: .32, reticle: false }); },
        () => { if (!suck(c, .32, .45, () => sling(g, wayOut(g, floorOf(g, f)), 1))) ring(c, .2, .9, .5); },
        () => { slope(c, UPWARD, 1.4); rolling(c, 'static', FX.zap, 9, { r: .06, beat: .1 }); });
    },
  },
  // Towers on every corner, all saying the same thing.
  'Relay Overlord': {
    every: tempo(3.6),
    tick(c, dt, p) { if (retreat(c, dt, p)) { for (const o of adds(c.g, c.f)) if (o.mem.tower) o.hp = 0; return; } hold(c, dt, .5, .15, .3, .6); stand(c); if (every(c, 'raise', p >= 6 ? 5 : 7) || !c.f.mem.up) { c.f.mem.up = 1; towers(c, p >= 7 ? 4 : p >= 4 ? 3 : 2, FX.sound, 22); } },
    act(c, turn, p) {
      const { g, f } = c, posts = () => adds(g, f).filter(o => o.mem.tower);
      climb(c, p, turn,
        () => { const list = posts(); if (list.length) for (const o of list) arc(c, ball(g), o, .8, .22); else fan(c, 3, FX.zap); },
        () => { const list = posts(); list.forEach((o, i) => { const to = list[(i + 1) % list.length]; if (to !== o) tether(g, 'shock', { a: o, b: to, life: 1.8, owner: f }); }); railSpark(c, { both: true }); },
        () => { field(g, live(g) ? ball(g) : f, 'chill', .15, 2.6, FX.ice); for (const o of posts()) ward(g, o, 1); },
        () => { for (const o of posts()) aimed(c, { from: o, icon: FX.packet, speed: .33, reticle: false }); heal(c, .012); },
        () => { decoy(c, { max: 1, life: 4 }); jam(g, 1.4); },
        () => { towers(c, 4, FX.sound, 22); soon(c, .5, () => posts().forEach((o, i) => soon(c, i * .25, () => radial(c, 6, FX.zap, i, o, .32)))); });
    },
  },
  // Up. Down. It will race you either way.
  'The Endless Plunger': {
    every: tempo(3.3, 2.6),
    tick(c, dt, p) { if (roam(c, dt, p >= 6 ? .62 : .44)) { ring(c, .18, 1, .2, FX.plate); if (p >= 3) c.f.mem.brake = c.g.time + .8; } if (every(c, 'wake', .4)) field(c.g, { x: c.f.x, y: c.f.y }, 'chill', .05, 1.2, FX.frost); },
    act(c, turn, p) {
      const { g } = c;
      climb(c, p, turn,
        () => fan(c, p >= 6 ? 5 : 3, FX.bolt, .42),
        () => { both(c, FX.bolt, .55, 2.4); },
        () => { slope(c, UPWARD, 1.5); },
        () => { if (near(c)) sling(g, { x: ball(g).x + sideOf(turn) * .4, y: ball(g).y - .4 }, .9); railSpark(c, { both: true, speed: .42 }); },
        () => { plate(c, { orbit: .12, spin: 2, len: .14, dy: 0, hits: 3, life: 4 }); radial(c, 7, FX.ice, turn); },
        () => { for (let i = 0; i < 4; i++) soon(c, i * .35, () => { both(c, i % 2 ? FX.ice : FX.zap, .5, 2); fan(c, 2, FX.bolt, .46); }); });
    },
    ballHit(c) { c.f.mem.go = -(c.f.mem.go ?? 1); },
  },
  // Stone, then light, then stone. Services every few seconds.
  'Cathedral of Curves': {
    every: tempo(3.9),
    init(c) { ringOf(c, 3, .145, .35, FX.pane, 'nave', 5); },
    tick(c, dt, p) { if (retreat(c, dt, p)) return; hold(c, dt, .5, .35, .05, .4); phase(c, 4, p >= 6 ? 1.4 : .9, ghost => { for (const w of plates(c.g, c.f, 'nave')) w.flicker = ghost; }); if (every(c, 'mend', 9)) ringOf(c, 3, .145, .35, FX.pane, 'nave', 5); },
    act(c, turn, p) {
      const { g, f } = c;
      climb(c, p, turn,
        () => { for (const u of p >= 6 ? [.1, .37, .63, .9] : [.25, .75]) beam(c, { from: spotHere(c, u, 0), angle: DOWN, tele: .9, hold: .3 }); },
        () => { radial(c, p >= 6 ? 9 : 6, FX.prism, turn * .35, f, .3); },
        () => { bar(c, floorOf(g, f), 5, 3, FX.pane); wells(c, turn, .13); },
        () => { heal(c, .015); floorFields(c, 'chill', FX.ice, 4, turn); },
        () => { leash(c, { life: 1, reach: .9, done: () => ring(c, .22, 1, .3, FX.bell) }); railSpark(c, { both: true }); },
        () => { slope(c, turn % 2 ? LEFTWARD : RIGHTWARD); sweep(c, 7, .2, Math.PI / 7, .18, { tele: .7 }); });
    },
  },
  // Does not stop at this station.
  'Plague-Rail Express': {
    every: tempo(3.6),
    init(c) { plate(c, { dx: .11, dy: 0, len: .15, angle: DOWN, hits: 6, tag: 'plough' }); },
    tick(c, dt, p) {
      const { g, f } = c;
      const turned = roam(c, dt, p >= 6 ? .42 : .3); train(c, p >= 7 ? 6 : 4, FX.packet, 24);
      for (const w of plates(g, f, 'plough')) w.ox = (Math.cos(alongCourse(g.shape, f.mem.s ?? 0).angle) * (f.mem.go ?? 1) < 0 ? -1 : 1) * .11;
      if (every(c, 'smoke', .6)) field(g, { x: f.x, y: f.y + .05 }, p >= 4 ? 'slow' : 'chill', .06, 2.2, FX.frost);
      if (turned && !plates(g, f, 'plough').length) plate(c, { dx: .11, dy: 0, len: .15, angle: DOWN, hits: 5, tag: 'plough' });
    },
    act(c, turn, p) {
      const { g, f } = c;
      climb(c, p, turn,
        () => { for (const o of adds(g, f).filter(x => x.mem.pod).slice(0, p >= 6 ? 4 : 2)) aimed(c, { from: o, icon: FX.glob, speed: .3, reticle: false }); fx(g, f.x, f.y, FX.sound, .15, .5); },
        () => { mites(c, { count: 2, icon: FX.mite, hp: 9, cap: 11, speed: .5 }); infect(c, 5); },
        () => { rolling(c, 'static', FX.ice, 6, { r: .06, life: 1, way: f.mem.go }); },
        () => { ring(c, .2, 1, .4); fan(c, 2, FX.ice, .38); },
        () => { leash(c, { life: 1.1, reach: .7 }); infect(c, 5); },
        () => { both(c, FX.ice, .5); soon(c, .5, () => radial(c, 10, FX.glob, turn, f, .32)); f.mem.go = -(f.mem.go ?? 1); });
    },
  },
  // It plays your side of the room against you.
  'Mirror-Course Sovereign': {
    every: tempo(3.5),
    tick(c, dt, p) { const { g, f } = c; if (!retreat(c, dt, p)) hold(c, dt, .28, .3, .16, .9); if (p >= 3) phase(c, 3.4, .9); if (!decoysOf(g, f).length && every(c, 'pair', 4)) decoy(c, { max: 1, at: { x: 1.47 - f.x, y: f.y } }); for (const o of decoysOf(g, f)) { o.x += (1.47 - f.x - o.x) * .08; o.y += (f.y - o.y) * .08; o.vx = o.vy = 0; } },
    act(c, turn, p) {
      const { g, f } = c, pair = () => [f, ...decoysOf(g, f)];
      climb(c, p, turn,
        () => { for (const o of pair()) aimed(c, { from: o, count: p >= 6 ? 3 : 2, spread: .3, icon: FX.shard, speed: .34, reticle: false }); },
        () => { for (const x of [MID]) tether(g, 'mirror', { a: { x, y: deckHere(c).top + .06 }, b: { x, y: deckHere(c).bottom - .04 }, life: 3, owner: f }); },
        () => { for (const u of [.2, .8]) field(g, spotHere(c, u, .6), 'flip', .1, 3.5, FX.mirror); },
        () => { const [o] = decoysOf(g, f); if (o) { [f.x, o.x] = [o.x, f.x]; [f.y, o.y] = [o.y, f.y]; f.mem.a = 0; } heal(c, .012); },
        () => { slope(c, turn % 2 ? LEFTWARD : RIGHTWARD, 1.5); leash(c, { life: .8, reach: .8 }); },
        () => { for (const o of pair()) { radial(c, 9, FX.prism, turn * .2, o, .32); beam(c, { from: o, tele: .8, hold: .3, bends: 1 }); } });
    },
  },
  // Many small voices. Purge the sockets and they lose their place.
  'The Parasite Chorus': {
    every: tempo(3.7),
    tick(c, dt, p) { const { g, f } = c; hold(c, dt, .5, .35, .28, .5); if (every(c, 'gather', 5)) { while (adds(g, f).filter(o => o.mem.pod).length < (p >= 7 ? 6 : p >= 4 ? 4 : 3) && pod(c, FX.mite, 18, 6)) { /* another voice */ } } orbiters(g, f, .17, 1, .8); if (live(g)) for (const o of adds(g, f)) if (!o.mem.pod && dist(o, ball(g)) < .07 && every(c, 'cling', .8)) dragBall(g, .3 * grip(g)); },
    act(c, turn, p) {
      const { g, f } = c, voices = () => adds(g, f);
      climb(c, p, turn,
        () => { mites(c, { count: p >= 6 ? 3 : 2, icon: FX.mite, hp: 8, cap: 10, speed: .55 }); },
        () => { for (let i = 0; i < (p >= 7 ? 3 : 2); i++) infect(c, 6); if (!g.hexes.length) fan(c, 3, FX.glob); },
        () => { floorFields(c, 'slow', FX.glob, 3, turn, 4); heal(c, .015); },
        () => { for (const h of g.hexes.filter(o => o.owner === f).slice(0, 3)) aimed(c, { from: h, icon: FX.glob, speed: .3, reticle: false }); for (const o of voices().slice(0, 3)) ward(g, o, 1); },
        () => { decoy(c, { max: 1, life: 5 }); leash(c, { life: 1, reach: .6 }); },
        () => { voices().slice(0, 8).forEach((o, i) => soon(c, i * .12, () => aimed(c, { from: o, icon: FX.glob, speed: .34, reticle: false }))); wells(c, turn); });
    },
  },
  // A ribbon of light, doing laps.
  'Dynamo Serpentine': {
    every: tempo(3.2, 2.5),
    tick(c, dt, p) { const { g, f } = c; roam(c, dt, p >= 6 ? .72 : .5); train(c, p >= 6 ? 5 : 3, FX.zap, 16, .08); if (every(c, 'glow', .14)) fx(g, f.x, f.y, FX.zap, .05, .3); if (p >= 4) phase(c, 3.2, .7); },
    act(c, turn, p) {
      const { g, f } = c;
      climb(c, p, turn,
        () => { railSpark(c, { both: true, speed: .36 }); if (p >= 6) railSpark(c, { from: { x: 1.47 - f.x, y: f.y }, both: true, speed: .36 }); },
        () => { both(c, FX.zap, .55, 2.2); },
        () => { for (const u of [.25, .75]) tilt(g, spotHere(c, u, .6), .16, [UPWARD, RIGHTWARD, LEFTWARD][turn % 3], 2.4); },
        () => { const a = { x: f.x, y: f.y }; soon(c, .5, () => arc(c, a, f, .5, .5)); fan(c, 2, FX.bolt, .42); },
        () => { ring(c, .18, 1, .3, FX.zap); if (near(c) && dist(f, ball(g)) < .3) sling(g, { x: MID, y: ball(g).y - .4 }, .95); },
        () => { const list = [f, ...adds(g, f)]; for (let i = 1; i < list.length; i++) tether(g, 'shock', { a: list[i - 1], b: list[i], life: 2, owner: f, follow: true }); floorFields(c, 'static', FX.zap, 3, turn); });
    },
  },
  // Two locks, one on each side. Only one of them is ever the right one.
  'The Dual-Key Warden': {
    every: tempo(3.8),
    tick(c, dt, p) {
      const { g, f } = c;
      if (retreat(c, dt, p)) { for (const o of adds(g, f)) if (o.mem.lock) o.hp = 0; return; }
      hold(c, dt, .5, .3, .1, .6);
      let locks = adds(g, f).filter(o => o.mem.lock);
      if (!locks.length && every(c, 'locks', 6)) { for (const u of [.08, .92]) { const at = spotHere(c, u, .45), o = pod(c, FX.pin, 30, 9); if (o) { o.x = at.x; o.y = at.y; o.mem = { lock: 1, lx: at.x, ly: at.y }; } } locks = adds(g, f).filter(o => o.mem.lock); }
      if (every(c, 'swap', p >= 6 ? 2.4 : 3.6)) f.mem.live = f.mem.live ? 0 : 1;
      locks.forEach((o, i) => { o.x = o.mem.lx; o.y = o.mem.ly; o.vx = o.vy = 0; const open = locks.length < 2 || i === (f.mem.live ?? 0); o.icon = open ? FX.pin : FX.shieldPlate; if (!open) o.hidden = Math.max(o.hidden, .34); });
      if (!locks.length) f.vulnerable = Math.max(f.vulnerable, .1);
    },
    act(c, turn, p) {
      const { g, f } = c, locks = () => adds(g, f).filter(o => o.mem.lock);
      climb(c, p, turn,
        () => { fan(c, p >= 6 ? 4 : 2, FX.pin, .38); },
        () => { for (const o of locks()) beam(c, { from: o, to: { x: 1.47 - o.x, y: o.y + .08 * sideOf(turn) }, tele: .9, hold: .3 }); if (!locks().length) radial(c, 6, FX.pin, turn); },
        () => { slope(c, turn % 4 ? RIGHTWARD : LEFTWARD); bar(c, floorOf(g, f), 4); },
        () => { heal(c, .012); for (const o of locks()) aimed(c, { from: o, icon: FX.shard, speed: .32, reticle: false }); },
        () => { decoy(c, { max: 1, life: 4 }); floorFields(c, 'void', FX.hole, 3, turn); },
        () => { ringOf(c, 4, .15, 1.2, FX.pin, 'vault', 2, .12); both(c, FX.pin, .46); radial(c, 9, FX.pin, turn * .3, f, .34); });
    },
  },
  // Arms in every pool.
  'Gravity-Sluice Kraken': {
    every: tempo(3.8),
    tick(c, dt, p) { if (retreat(c, dt, p)) return; hold(c, dt, .5, .5, .2, .5); if (every(c, 'pool', 3)) field(c.g, spotHere(c, c.g.rng.next(), .9), 'chill', .11, 3.5, FX.ice); weakSpot(c, 5, 3.6, .13, FX.gleam); },
    act(c, turn, p) {
      const { g, f } = c;
      climb(c, p, turn,
        () => { const n = p >= 6 ? 5 : 3; for (let i = 0; i < n; i++) { const to = around(f, turn * .5 + i * Math.PI * 2 / n, .34); tether(g, 'ink', { a: f, b: to, life: 2.4, owner: f, follow: true }); } },
        () => { wells(c, turn, p >= 6 ? .19 : .15); },
        () => { slope(c, turn % 4 ? LEFTWARD : RIGHTWARD, 2.2); floorFields(c, 'slow', FX.squid, 3, turn); },
        () => { if (!suck(c, .36, .5, () => sling(g, spotHere(c, turn % 2 ? .05 : .95, .1), 1))) fan(c, 4, FX.ink, .32); },
        () => { mites(c, { count: 2, icon: FX.squid, hp: 12, cap: 6 }); infect(c, 5); },
        () => { for (let i = 0; i < 6; i++) soon(c, i * .18, () => { const a = around(f, turn + i * 1.05, .45); arc(c, a, f, .6, .3); }); leash(c, { life: 1.2, reach: 1 }); radial(c, 8, FX.ink, turn, f, .3); });
    },
  },
  // Click. Everything you were standing on is off.
  'Kill-Switch Architect': {
    every: tempo(3.5),
    tick(c, dt, p) { if (retreat(c, dt, p)) return; hold(c, dt, .5, .15, .3, .8); if (every(c, 'metronome', p >= 6 ? 1.6 : 2.4)) { c.f.mem.beat = c.f.mem.beat ? 0 : 1; for (const w of c.g.walls) if (w.owner === c.f || w.tag === 'grid') w.flicker = !w.flicker; } if (p >= 5) phase(c, 4, .8); },
    act(c, turn, p) {
      const { g, f } = c, d = deckHere(c);
      climb(c, p, turn,
        () => { const n = p >= 6 ? 4 : 3, on = turn % 2; for (let i = 0; i < n * 2; i++) if (i % 2 === on) field(g, spotHere(c, (i + .5) / (n * 2), .85), 'static', .075, 1.8, FX.zap, { pulse: 3 }); },
        () => { for (const u of [.3, .7]) { const at = spotHere(c, u, .5); plate(c, { free: true, dx: at.x, dy: at.y, angle: DOWN, len: .2, hits: 3, life: 5, flicker: turn % 2 === 0, tag: 'grid', icon: FX.tile }); } },
        () => { jam(g, p >= 6 ? 2 : 1.3); beam(c, { from: { x: MID, y: d.y }, angle: 0, tele: 1 }); beam(c, { from: { x: MID, y: d.y }, angle: Math.PI, tele: 1 }); },
        () => { fan(c, 3, FX.packet, .38); heal(c, .01); },
        () => { decoy(c, { max: 1, life: 4, at: spotHere(c, turn % 2 ? .1 : .9, .2) }); field(g, live(g) ? ball(g) : f, 'chill', .14, 2, FX.ice); },
        () => { for (let i = 0; i < 5; i++) soon(c, i * .3, () => beam(c, { from: spotHere(c, (turn % 2 ? 4 - i : i) / 4, 0), angle: DOWN, tele: .7, hold: .25 })); radial(c, 8, FX.dial, turn, f, .32); });
    },
  },
  // Wham.
  'Loop-Breaker Titan': {
    every: tempo(4),
    init(c) { plate(c, { dy: .12, len: .2, hits: 7, tag: 'brow' }); },
    tick(c, dt, p) { if (retreat(c, dt, p)) return; hold(c, dt, .5, .25, .2, .5); if (every(c, 'brow', 9) && !plates(c.g, c.f, 'brow').length) plate(c, { dy: .12, len: .2, hits: 6, tag: 'brow' }); },
    act(c, turn, p) {
      const { g, f } = c;
      const slam = () => { const to = live(g) && near(c) ? { x: ball(g).x, y: ball(g).y } : spotHere(c, g.rng.next(), .8); dash(c, to, .8, { speed: 1.8, done: () => { ring(c, .23, 1.1, .1, FX.plate); g.shake = Math.max(g.shake, .25); if (p >= 5) railSpark(c, { both: true }); } }); };
      climb(c, p, turn, slam,
        () => { if (!live(g) || !near(c)) { radial(c, 6, FX.cinder, turn); return; } const b = ball(g); for (const s of [-1, 1]) plate(c, { free: true, dx: b.x + s * .15, dy: b.y, angle: DOWN + s * .15, len: .22, hits: 3, life: 3, tag: 'cell' }); },
        () => { slope(c, UPWARD, 1.2); floorFields(c, 'chill', FX.ice, 3, turn); },
        () => { fan(c, p >= 7 ? 5 : 3, FX.cinder, .36); },
        () => { leash(c, { life: 1, reach: .9, done: () => ring(c, .24, 1.1, .3) }); bar(c, floorOf(g, f), 4, 2); },
        () => { for (let i = 0; i < 3; i++) soon(c, .2 + i * .7, () => { throb(c, .4, .9); radial(c, 8, FX.cinder, i * .4, f, .34); }); rolling(c, 'static', FX.zap, 8, { r: .06 }); });
    },
  },
  // They have all night. They have every night.
  'Spectral Caravan': {
    every: tempo(3.6),
    tick(c, dt, p) { const { g, f } = c; roam(c, dt, p >= 6 ? .2 : .13); train(c, p >= 7 ? 7 : p >= 4 ? 5 : 4, FX.ghost, 22, .13).forEach((o, i) => { if ((Math.floor(g.time / 1.6) + i) % 2) o.hidden = .36; }); phase(c, 3, 1); if (every(c, 'mist', 1.4)) field(g, { x: f.x, y: f.y }, 'chill', .08, 2.4, FX.trail); },
    act(c, turn, p) {
      const { g, f } = c, solid = () => adds(g, f).filter(o => o.hidden <= 0);
      climb(c, p, turn,
        () => { const list = solid(); for (const o of list.slice(0, p >= 6 ? 4 : 2)) aimed(c, { from: o, icon: FX.ghost, speed: .3, reticle: false }); if (!list.length) fan(c, 2, FX.ghost, .3); },
        () => { const [o] = solid(); if (o && near(c)) blink({ ...c, f: o }, around(ball(g), g.rng.next() * 6.3, .2)); decoy(c, { max: 1, hp: 6, life: 3 }); },
        () => { floorFields(c, 'void', FX.hole, 3, turn); heal(c, .015); },
        () => { for (const o of solid().slice(0, 3)) tether(g, 'frost', { a: f, b: o, life: 2.4, owner: f, follow: true }); radial(c, 5, FX.ice, turn); },
        () => { mites(c, { count: 2, icon: FX.ghost, hp: 8, cap: 11 }); if (near(c)) sling(g, wayOut(g, floorOf(g, f)), .7); },
        () => { for (const o of adds(g, f)) { o.hidden = 0; ward(g, o, 1); } adds(g, f).slice(0, 7).forEach((o, i) => soon(c, i * .16, () => aimed(c, { from: o, icon: FX.ghost, speed: .38, reticle: false }))); both(c, FX.ghost, .4); });
    },
  },
  // Every thread is live.
  'Volt-Weaver Matriarch': {
    every: tempo(3.7),
    tick(c, dt, p) { if (retreat(c, dt, p)) return; hold(c, dt, .5, .15, .32, .6); weakSpot(c, 4, 4, .12, FX.gleam); if (every(c, 'thread', 1.2)) c.g.tethers.push({ a: { x: c.f.x, y: deckHere(c).top + .05 }, b: c.f, life: 1.2, kind: 'web', at: 0, owner: c.f, follow: true }); },
    act(c, turn, p) {
      const { g, f } = c, d = deckHere(c), pins = [{ x: .24, y: d.top + .12 }, { x: 1.23, y: d.top + .12 }, { x: 1.2, y: d.y + .08 }, { x: .27, y: d.y + .08 }];
      climb(c, p, turn,
        () => { const n = p >= 6 ? 3 : 2; for (let i = 0; i < n; i++) arc(c, pins[(turn + i * 2 + 1) % 4], pins[(turn + i) % 4], .8, 1); },
        () => { mites(c, { count: p >= 6 ? 3 : 2, icon: FX.web, hp: 9, cap: 8 }); },
        () => { floorFields(c, 'static', FX.zap, 3, turn, 2.6); infect(c, 5); },
        () => { for (const o of adds(g, f).slice(0, 4)) tether(g, 'shock', { a: f, b: o, life: 1.3, owner: f, follow: true }); fan(c, 2, FX.web, .32); },
        () => { heal(c, .015); leash(c, { life: 1, reach: .8 }); infect(c, 5); },
        () => { pins.forEach((q, i) => soon(c, i * .2, () => { arc(c, pins[(i + 1) % 4], q, .6, 1.2); arc(c, q, f, .6, .6); })); railSpark(c, { both: true }); });
    },
    ballHit(c) { if (volt(c, 3)) railSpark(c, { both: true }); },
  },
  // It has flippers too. It has yours.
  'The Apex Flipper': {
    every: tempo(3.5),
    init(c) { for (const s of [-1, 1]) plate(c, { dx: s * .13, dy: .08, len: .14, angle: s * -.4, hits: 6, tag: `arm${s}` }); },
    tick(c, dt, p) {
      const { g, f } = c;
      if (retreat(c, dt, p)) return;
      hold(c, dt, .5, .35, .24, .9);
      // Its arms swing up at a ball that comes near, just like the real thing.
      const b = ball(g), close = near(c) && b.y > f.y - .02 && dist(f, b) < .26;
      for (const w of g.walls) if (w.owner === f && w.tag?.startsWith('arm')) { const s = w.tag === 'arm1' ? 1 : -1; w.angle += ((close ? s * .45 : s * -.4) - w.angle) * Math.min(1, dt * 14); }
      if (close && every(c, 'flip', 1.1)) { setBall(g, { vx: b.vx + (b.x - f.x) * 2, vy: Math.abs(b.vy) * .4 + .7 }); fx(g, b.x, b.y, FX.arrow, .09, .35); }
      for (const s of [-1, 1]) if (every(c, `grow${s}`, 8) && !g.walls.some(w => w.owner === f && w.tag === `arm${s}`)) plate(c, { dx: s * .13, dy: .08, len: .14, angle: s * -.4, hits: 5, tag: `arm${s}` });
    },
    act(c, turn, p) {
      const { g, f } = c;
      climb(c, p, turn,
        () => { fan(c, p >= 6 ? 4 : 2, FX.white, .42); },
        () => { jam(g, p >= 6 ? 2.4 : 1.6); both(c, FX.white, .46, 2.6); },
        () => { slope(c, turn % 4 ? LEFTWARD : RIGHTWARD, 1.8); },
        () => { ring(c, .2, 1, .35); railSpark(c, { both: true }); },
        () => { decoy(c, { max: 1, life: 4 }); floorFields(c, 'chill', FX.ice, 3, turn); dash(c, spotHere(c, turn % 2 ? .15 : .85, .5), .6); },
        () => { for (let i = 0; i < 6; i++) soon(c, i * .2, () => aimed(c, { icon: FX.white, speed: .46, reticle: i === 0 })); radial(c, 10, FX.white, turn, f, .34); });
    },
  },
  // Rings inside rings, and all of them closing.
  'Obsidian Coils': {
    every: tempo(3.7),
    tick(c, dt, p) { const { f } = c; roam(c, dt, p >= 6 ? .26 : .17); if (every(c, 'coil', 7) || !f.mem.on) { f.mem.on = 1; ringOf(c, 2, .13, .8, FX.tile, 'inner', 4, .13); if (p >= 3) ringOf(c, 3, .21, -.6, FX.tile, 'outer', 3, .13); } train(c, p >= 5 ? 4 : 2, FX.ink, 24, .15); if (p >= 4) phase(c, 4, .8); },
    act(c, turn, p) {
      const { g, f } = c;
      climb(c, p, turn,
        () => { rolling(c, 'void', FX.hole, p >= 6 ? 7 : 5, { r: .085, life: 2.2 }); },
        () => { radial(c, p >= 6 ? 8 : 6, FX.ink, turn * .4, f, .3); },
        () => { const d = deckHere(c); for (const s of [-1, 1]) plate(c, { free: true, dx: MID + s * .3, dy: d.y, angle: DOWN + s * .5, len: .2, hits: 4, life: 5, tag: 'rail', icon: FX.tile }); wells(c, turn, .13); },
        () => { if (!leash(c, { life: 1, reach: .6, done: () => sling(g, { x: 1.47 - ball(g).x, y: ball(g).y - .3 }, .95) })) fan(c, 2, FX.shard); },
        () => { infect(c, 5); floorFields(c, 'chill', FX.ice, 3, turn); dash(c, spotHere(c, turn % 2 ? .15 : .85, .7), .5, { graze: true }); },
        () => { throb(c, .45, -.7); soon(c, .7, () => { throb(c, .45, 1); radial(c, 12, FX.ink, turn, f, .34); }); });
    },
  },
  // Three bells. There is an order. They will tell you once.
  'The Choir of Switches': {
    every: tempo(3.7),
    tick(c, dt, p) {
      const { g, f } = c;
      if (retreat(c, dt, p)) { for (const o of adds(g, f)) if (o.mem.tower) o.hp = 0; return; }
      hold(c, dt, .5, .15, .12, .7); stand(c);
      if (every(c, 'hang', 7) || !f.mem.up) { f.mem.up = 1; towers(c, 3, FX.bell, 40).forEach((o, i) => { o.mem.n = i; }); f.mem.next = 0; }
      // The next bell to ring glows. Right order hushes it; wrong order wakes it.
      const bells = adds(g, f).filter(o => o.mem.tower), next = bells.find(o => o.mem.n === f.mem.next);
      if (next && every(c, 'cue', .35)) fx(g, next.x, next.y, FX.gleam, .09, .4);
      if (live(g) && every(c, 'ear', .02)) for (const o of bells) if (dist(o, ball(g)) < .075 && g.time > (o.mem.rung ?? 0)) {
        o.mem.rung = g.time + .8; fx(g, o.x, o.y, FX.sound, .12, .5);
        if (o === next) { f.mem.next++; if (f.mem.next >= bells.length) { f.mem.next = 0; f.stunned = Math.max(f.stunned, 2.5); f.vulnerable = 4; fx(g, f.x, f.y, FX.flash, .2, .7); g.message = 'In order. The choir loses its place'; } }
        else { f.mem.next = 0; f.timer = Math.min(f.timer, .3); ring(c, .2, .8, .4, FX.sound); }
      }
    },
    act(c, turn, p) {
      const { g, f } = c, bells = () => adds(g, f).filter(o => o.mem.tower);
      climb(c, p, turn,
        () => { bells().forEach((o, i) => soon(c, i * .3, () => radial(c, p >= 6 ? 6 : 4, FX.sound, turn * .4 + i, o, .28))); if (!bells().length) fan(c, 3, FX.sound); },
        () => { const list = bells(); list.forEach((o, i) => { if (i) arc(c, o, list[i - 1], .8, .6); }); railSpark(c, { both: true }); },
        () => { heal(c, .02); floorFields(c, 'chill', FX.ice, 3, turn); },
        () => { for (const o of bells().slice(0, 2)) field(g, o, 'gravity', .15, 1.8, FX.suction); },
        () => { decoy(c, { max: 1, life: 4 }); phase(c, 3, 1); if (near(c)) sling(g, { x: ball(g).x + sideOf(turn) * .5, y: ball(g).y - .1 }, .7); mites(c, { count: 1, icon: FX.bell, hp: 9, cap: 7 }); },
        () => { for (let i = 0; i < 3; i++) soon(c, i * .5, () => { fx(g, f.x, f.y, FX.bell, .25, .4); radial(c, 9, FX.sound, i * .35, f, .34); }); slope(c, UPWARD, 1.3); });
    },
  },
  // Already round the next corner, setting something down.
  'Rift-Runner Prime': {
    every: tempo(3.1, 2.4),
    tick(c, dt, p) { const { g, f } = c; f.mem.go ??= 1; roam(c, dt, p >= 6 ? .8 : .58); if (every(c, 'streak', .12)) fx(g, f.x, f.y, FX.trail, .07, .35); phase(c, 2.6, .8); if (every(c, 'trap', p >= 6 ? 1.1 : 1.9)) field(g, { x: f.x, y: f.y }, p >= 4 && f.turn % 2 ? 'static' : 'void', .075, 3, p >= 4 && f.turn % 2 ? FX.zap : FX.hole, { pulse: 3 }); },
    act(c, turn, p) {
      const { g, f } = c;
      climb(c, p, turn,
        () => { fan(c, p >= 6 ? 4 : 2, FX.comet, .44); },
        () => { const old = { x: f.x, y: f.y }; f.hidden = .5; f.mem.s = lower(c)[0] + g.rng.next() * (lower(c)[1] - lower(c)[0]); fx(g, old.x, old.y, FX.flash, .16, .4); soon(c, .3, () => arc(c, old, f, .5, .4)); },
        () => { for (const u of [.2, .8]) tilt(g, spotHere(c, u, .5), .17, [UPWARD, LEFTWARD, RIGHTWARD][turn % 3], 2.2); },
        () => { both(c, FX.zap, .6, 2); if (near(c) && dist(f, ball(g)) < .3) sling(g, { x: ball(g).x, y: ball(g).y - .4 }, 1); },
        () => { decoy(c, { max: 2, life: 3, hp: 5 }); heal(c, .01); },
        () => { for (let i = 0; i < 4; i++) soon(c, i * .4, () => { f.mem.s = (f.mem.s ?? 0) + .5; f.hidden = .35; radial(c, 7, FX.comet, i, f, .36); }); });
    },
  },
  // Every lane runs through it.
  'Heart-of-the-Track': {
    every: tempo(3.8),
    init(c) { ringOf(c, 2, .14, .6, FX.band, 'rib', 5); },
    tick(c, dt, p) { const { f } = c; if (retreat(c, dt, p)) return; hold(c, dt, .5, .42, .04, .5); if (every(c, 'beat', p >= 6 ? 1 : 1.5)) { f.mem.lub = f.mem.lub ? 0 : 1; f.size = f.mem.lub ? .2 : .165; throb(c, f.mem.lub ? .27 : .36, f.mem.lub ? .55 : -.4); } if (every(c, 'rib', 9)) ringOf(c, 2, .14, .6, FX.band, 'rib', 5); },
    act(c, turn, p) {
      const { g, f } = c;
      climb(c, p, turn,
        () => { for (const u of [.08, .5, .92]) { const to = spotHere(c, u, .95); arc(c, to, f, .8, .35); } },
        () => { mites(c, { count: p >= 6 ? 3 : 2, icon: FX.heart, hp: 10, cap: 7 }); radial(c, 5, FX.glob, turn, f, .28); },
        () => { floorFields(c, 'chill', FX.ice, 4, turn); infect(c, 5); },
        () => { heal(c, .015); for (const o of adds(g, f).slice(0, 3)) tether(g, 'leech', { a: f, b: o, life: 2.4, owner: f, follow: true, onPass: () => heal(c, .01) }); fan(c, 3, FX.glob); },
        () => { infect(c, 5); leash(c, { life: 1.1, reach: .9 }); railSpark(c, { both: true }); },
        () => { slope(c, turn % 2 ? LEFTWARD : RIGHTWARD, 1.6); for (let i = 0; i < 3; i++) soon(c, i * .45, () => { throb(c, .42, i % 2 ? -.6 : .9); radial(c, 9, i % 2 ? FX.ice : FX.zap, i * .3, f, .33); }); });
    },
  },
  // Five fingers. Any one of them would do.
  'The Gilded Gauntlet': {
    every: tempo(3.6),
    init(c) { keepPlates(c, 4, i => ({ dx: (i - 1.5) * .07, dy: .12, len: .06, hits: 4, icon: FX.white }), 'knuckle'); },
    tick(c, dt, p) { if (retreat(c, dt, p)) return; hold(c, dt, .5, .2, .26, .7); if (every(c, 'fist', 8)) keepPlates(c, 4, i => ({ dx: (i - 1.5) * .07, dy: .12, len: .06, hits: 4, icon: FX.white }), 'knuckle'); },
    act(c, turn, p) {
      const { g, f } = c;
      climb(c, p, turn,
        // A slow sweep of the whole floor, drawn first.
        () => { const y = deckHere(c).bottom - .16, side = sideOf(turn), a = spotHere(c, side > 0 ? 0 : 1, .8), b = spotHere(c, side > 0 ? 1 : 0, .8); a.y = Math.min(a.y, y + .06); g.tethers.push({ a, b, life: .9, kind: 'aim', at: 0, owner: f }); dash(c, a, .3, { speed: 2.2, done: () => dash(c, b, .5, { speed: 1.5, done: () => { if (p >= 5) ring(c, .2, 1, .2); } }) }); },
        () => { for (let i = 0; i < (p >= 6 ? 5 : 3); i++) soon(c, i * .18, () => aimed(c, { icon: FX.coin, speed: .42, reticle: i === 0 })); },
        () => { bar(c, floorOf(g, f), 5, 3, FX.white); floorFields(c, 'slow', FX.field, 3, turn); },
        () => { leash(c, { life: 1, reach: .7, done: () => sling(g, { x: 1.47 - ball(g).x, y: ball(g).y - .35 }, 1.05) }); radial(c, 5, FX.coin, turn); },
        () => { decoy(c, { max: 1, life: 4 }); floorFields(c, 'void', FX.hole, 2, turn + 1); },
        () => { for (const u of [.1, .3, .5, .7, .9]) soon(c, u * 1.4, () => { const at = spotHere(c, u, .85); field(g, at, 'static', .08, .8, FX.ring); beam(c, { from: spotHere(c, u, 0), angle: DOWN, tele: .5, hold: .25 }); }); });
    },
  },
  // Which one is the picture, and which one is the set?
  'Null-Signal Hydra': {
    every: tempo(3.6),
    tick(c, dt, p) {
      const { g, f } = c;
      if (retreat(c, dt, p)) { for (const o of adds(g, f)) if (o.mem.pod) o.hidden = .36; return; }
      hold(c, dt, .5, .45, .1, .6);
      if (every(c, 'head', 5) || !f.mem.on) { f.mem.on = 1; while (adds(g, f).filter(o => o.mem.pod).length < (p >= 6 ? 4 : 3) && pod(c, FX.pixel, 26, 4)) { /* one more head */ } }
      adds(g, f).filter(o => o.mem.pod).forEach((o, i, all) => { const a = -DOWN + (i - (all.length - 1) / 2) * .8 + Math.sin(g.time * 1.3 + i) * .2, to = around(f, a, .22); o.x += (to.x - o.x) * .1; o.y += (to.y - o.y) * .1; o.vx = o.vy = 0; if (every(c, `neck${i}`, .8)) g.tethers.push({ a: f, b: o, life: .8, kind: 'web', at: 0, owner: f, follow: true }); });
      if (p >= 3) phase(c, 3.6, .7);
      weakSpot(c, 4, 3.4, .12, FX.pixel);
    },
    act(c, turn, p) {
      const { g, f } = c, heads = () => adds(g, f).filter(o => o.mem.pod);
      climb(c, p, turn,
        () => { const list = heads(); if (!list.length) fan(c, 3, FX.pixel); list.forEach((o, i) => soon(c, i * .3, () => aimed(c, { from: o, icon: FX.pixel, speed: .35, reticle: i === 0 }))); },
        () => { const [a, b] = [spotHere(c, .05, turn % 2 ? .3 : .8), spotHere(c, .95, turn % 2 ? .8 : .3)]; arc(c, b, a, 1, .8); },
        () => { for (const u of [.15, .85]) field(g, spotHere(c, u, .8), 'flip', .1, 3, FX.pixel); decoy(c, { max: 1, life: 4 }); },
        () => { infect(c, 5); mites(c, { count: 1, icon: FX.dead, hp: 9, cap: 8 }); railSpark(c, { both: true }); },
        () => { floorFields(c, 'static', FX.zap, 3, turn, 2); if (near(c)) sling(g, { x: ball(g).x + sideOf(turn) * .4, y: ball(g).y - .2 }, .75); },
        () => { heads().forEach((o, i) => { beam(c, { from: o, angle: towards(f, o) + Math.PI * (i % 2), tele: .9, hold: .35, bends: 1 }); radial(c, 5, FX.pixel, i, o, .3); }); jam(g, 1.8); });
    },
  },
  // Down is wherever it says.
  'Crown of Gravity': {
    every: tempo(3.7),
    init(c) { ringOf(c, 3, .15, .7, FX.crown, 'crown', 4, .12); },
    tick(c, dt, p) { if (retreat(c, dt, p)) return; hold(c, dt, .5, .3, .14, .6); if (p >= 4) phase(c, 3.8, .8); if (every(c, 'crown', 8)) ringOf(c, 3, .15, .7, FX.crown, 'crown', 4, .12); },
    act(c, turn, p) {
      const { g, f } = c;
      climb(c, p, turn,
        () => { for (let i = 0; i < (p >= 6 ? 4 : 2); i++) { const at = spotHere(c, (i + .5) / (p >= 6 ? 4 : 2), i % 2 ? .3 : .7); fx(g, at.x, at.y, FX.arrow, .08, .6); soon(c, .6, () => tilt(g, at, .15, turn * .8 + i * Math.PI / 2, 2.6)); } },
        () => { radial(c, p >= 6 ? 9 : 6, FX.star, turn * .3, f, .3); },
        () => { lean(c, [LEFTWARD, UPWARD, RIGHTWARD][(turn / 2) % 3], 1.8); },
        () => { throb(c, .4, -.6); soon(c, .6, () => throb(c, .34, .9)); heal(c, .012); },
        () => { decoy(c, { max: 1, life: 4 }); railSpark(c, { both: true }); if (near(c)) sling(g, around(f, towards(f, ball(g)) + 1.6, .4), .8); },
        () => { for (const u of [.2, .8]) field(g, spotHere(c, u, .5), 'gravity', .18, 2.4, FX.orbit); fan(c, 6, FX.star, .36); floorFields(c, 'chill', FX.ice, 3, turn); });
    },
  },
  // Everything you have played on, playing back.
  'The Infinite Table': {
    every: tempo(3.8),
    init(c) { ringOf(c, 3, .15, .5, FX.plate, 'cabinet', 6); },
    tick(c, dt, p) {
      const { f } = c;
      if (retreat(c, dt, p, .6)) return;
      // Its second stage plays on the move.
      if (f.mem.left) { if (every(c, 'float', 4)) dash(c, spotHere(c, [.15, .85, .5][f.turn % 3], .3), .4, { graze: true }); }
      hold(c, dt, .5, .28, f.mem.left ? .26 : .1, f.mem.left ? 1.1 : .6); if (p >= 6) phase(c, 4, .8); weakSpot(c, 4, 4, .13, FX.gleam);
      if (every(c, 'cabinet', 9)) ringOf(c, 3, .15, .5, FX.plate, 'cabinet', 5);
    },
    act(c, turn, p) {
      const { g, f } = c, show = turn % 3;
      climb(c, p, turn,
        () => { if (show === 0) ring(c, .22, 1, .6); fan(c, p >= 6 ? 4 : 2, show ? FX.ball : FX.white, .4); },
        () => { if (show === 1) mites(c, { count: 3, icon: FX.ball, hp: 11, cap: 8, speed: .7 }); else rolling(c, 'static', FX.zap, 6, { r: .06, life: 1 }); },
        () => { slope(c, [LEFTWARD, UPWARD, RIGHTWARD][show], 1.7); bar(c, floorOf(g, f), 4); },
        () => { infect(c, 5); railSpark(c, { both: true }); radial(c, 6, FX.star, turn * .3, f, .3); },
        () => { jam(g, 1.6); if (!suck(c, .32, .45, () => sling(g, spotHere(c, turn % 2 ? .05 : .95, 0), 1.05))) wells(c, turn); },
        () => { sweep(c, 8, turn, Math.PI / 4, .16, { tele: .65 }); both(c, FX.white, .5); soon(c, 1, () => { throb(c, .45, .9); radial(c, 14, FX.ball, turn, f, .36); }); });
    },
    ballHit(c) { if (volt(c, 5)) { railSpark(c, { both: true }); ring(c, .18, .9, .3); } },
  },
};

/** Running for the next bend, nothing much gets through. */
const slipping = (f: Foe, open: number) => f.mem.leaving ? .25 : open;
for (const name of ['The Grand Switchback', 'Relay Overlord', 'Cathedral of Curves', 'Mirror-Course Sovereign', 'Kill-Switch Architect', 'The Apex Flipper', 'The Choir of Switches', 'The Gilded Gauntlet', 'Crown of Gravity']) ARMOR[name] = (_g, f) => slipping(f, ['Relay Overlord', 'Mirror-Course Sovereign', 'The Choir of Switches'].includes(name) ? 1 : .85);
for (const [name, n] of [['Viaduct Leviathan', 4], ['Gravity-Sluice Kraken', 5], ['Volt-Weaver Matriarch', 4], ['Null-Signal Hydra', 4], ['The Infinite Table', 4]] as const) ARMOR[name] = (_g, f, _t, from) => slipping(f, throughGap(f, n, from, 1.4, .7));
ARMOR['The Dual-Key Warden'] = (g, f) => slipping(f, adds(g, f).some(o => o.mem.lock) ? .35 : 1.2);
ARMOR['Heart-of-the-Track'] = (_g, f) => slipping(f, f.mem.lub ? 1.2 : .7);
ARMOR['Loop-Breaker Titan'] = (_g, f) => slipping(f, f.dashes.length ? 1.2 : .75);
ARMOR['Plague-Rail Express'] = () => .75;
ARMOR['Obsidian Coils'] = () => .75;
ARMOR['The Endless Plunger'] = (g, f) => (f.mem.brake ?? 0) > g.time ? 1.5 : .85;
