/** World 3 bosses, P1..P8 as written in the World 3 addendum. Five to seven archetypes each; `p` is the level.
 *  P1 one lead move, P2 two in turn, P3 both at once, P4 the arena closes in, P5 moves feed each other, P6 faster,
 *  P7 nearly everything, P8 the signature with every archetype live. */
import { FX } from './data';
import { ARMOR } from './armor';
import { LEFT, RIGHT, FLOOR, ball, clamp, dist, fx, later, live, setBall, sockets, type Foe, type Game, type Point } from './core';
import { aimed, blink, dash, decoy, decoysOf, field, heal, hex, keepPlates, mites, pick, plate, radial, randomAir, ring, sling, suck, tether, type Brain, type Ctx } from './moves';
import { adds, alive, around, beam, glide, leash, orbiters, pod, scan, sweep, throughGap, towards, ward, weakSpot, wedge } from './relay';

const MID = .735;
export function pair(p: number, turn: number, first: () => void, second: () => void): void {
  if (p === 1) first();
  else if (p === 2) (turn % 2 ? second : first)();
  else { first(); second(); }
}
export const tempo = (base: number, fast = base * .82) => (p: number) => p >= 6 ? fast : base;
/** Later, if the boss is still standing. */
const soon = ({ g, f }: Ctx, t: number, run: () => void) => later(g, t, () => { if (alive(g, f)) run(); });
const every = ({ g, f }: Ctx, key: string, secs: number): boolean => { if ((f.mem[key] ?? g.time + secs * .5) > g.time) { f.mem[key] ??= g.time + secs * .5; return false; } f.mem[key] = g.time + secs; return true; };
export const farSocket = (g: Game, from: Point) => { const far = sockets(g).filter(s => dist(s, from) > .3); return pick(g, far.length ? far : sockets(g)); };
/** Two shots down two lanes. */
export const lanes = (c: Ctx, icon: string, speed = .36, apart = .2, from?: Point) => { const b = ball(c.g); for (const dx of [-apart, apart]) aimed(c, { icon, speed, from, at: { x: b.x + dx, y: b.y } }); };
export const sideOf = (turn: number) => turn % 2 ? 1 : -1;
/** A short-lived rail that forces a bank shot. */
export const rail = (c: Ctx, x: number, y: number, angle: number, len = .17, life = 4, icon: string = FX.plate) => plate(c, { free: true, dx: x, dy: y, angle, len, hits: 4, life, tag: 'rail', icon });
const mirrored = (at: Point): Point => ({ x: 2 * MID - at.x, y: at.y });

export const BOSS3_BRAINS: Record<string, Brain> = {
  /* ================================================ Clockwork Vault */
  // Armored core, Bumper arms, Tether tugs, Launcher springs, Field wedges.
  'The Grand Escapement': {
    every: tempo(3.6),
    init(c) { this.tick!(c, 0, c.g.level); },
    tick(c, _dt, p) {
      // Three quarter-turn shutters round the core leave one notch open.
      if (every(c, 'shut', p >= 6 ? 6 : 8) || !c.f.mem.built) { c.f.mem.built = 1; keepPlates(c, 3, i => ({ orbit: .13, spin: p >= 6 ? 1.1 : .55, angle: i * Math.PI / 2, len: .15, dy: 0, hits: 4, icon: FX.gear }), 'core'); }
      if (every(c, 'tick', p >= 6 ? .75 : 1.5)) fx(c.g, c.f.x, c.f.y, FX.clock, .1, .25);
    },
    act(c, turn, p) {
      const { g, f } = c;
      const arms = () => { ring(c, p >= 8 ? .26 : .2, 1, p >= 6 ? .4 : .7, FX.gear); };
      const springs = () => radial(c, p >= 8 ? 10 : 6, FX.bolt, g.rng.next(), f, .32);
      const tug = () => leash(c, { to: { x: ball(g).x < MID ? LEFT : RIGHT, y: .4 }, life: 1.1 });
      if (p === 1) { fx(g, f.x, f.y, FX.dial, .16, 1); aimed(c, { icon: FX.bolt, speed: .26 }); return; }
      if (p === 2 && turn % 2) { keepPlates(c, 3, i => ({ orbit: .13, spin: .55, angle: i * Math.PI / 2, len: .15, dy: 0, hits: 4, icon: FX.gear }), 'core'); return; }
      // P5: the tug runs into the arms, and the arms trip the springs.
      if (p >= 5 && turn % 2 === 0) { if (!leash(c, { life: 1.1, done: () => { arms(); soon(c, .5, springs); } })) arms(); }
      else { arms(); if (p >= 3) tug(); }
      if (p >= 4 && turn % 2 === 0) wedge(g, sideOf(turn / 2), 'slow', FX.clock);
      if (p >= 6) for (let i = 0; i < (p >= 8 ? 3 : 2); i++) soon(c, .75 * (i + 1), () => lanes(c, FX.bolt));
      // P7: every other lane drags, and a fourth shutter closes over the notch for a while.
      if (p >= 7) { for (const x of turn % 2 ? [.4, .85] : [.62, 1.07]) field(g, { x, y: .5 }, 'slow', .1, 2.4, FX.clock); if (turn % 3 === 0) plate(c, { orbit: .13, spin: 1.1, angle: Math.PI * 1.5, len: .15, dy: 0, hits: 4, life: 2, tag: 'notch', icon: FX.gear }); }
      if (p >= 8) { for (let i = 0; i < 5; i++) soon(c, i * .3, () => field(g, { x: .3 + (turn % 2 ? 4 - i : i) * .22, y: .52 }, 'slow', .09, .9, FX.clock)); soon(c, 1.3, tug); soon(c, 1.7, springs); }
    },
  },

  // Armored ring of four pins, Spawner pins, Slinger tumblers, Support mends, Trickster swaps, Tether links.
  'Master Vault-Keeper': {
    every: tempo(3.6),
    tick(c, _dt, p) { weakSpot(c, 4, p >= 6 ? 2.2 : p >= 5 ? 3.2 : 5, .12, FX.pin); if (p >= 8 && every(c, 'bluff', 1.4)) { const a = around(c.f, c.g.rng.next() * 6.3, .12); fx(c.g, a.x, a.y, FX.pin, .05, .6); } },
    act(c, turn, p) {
      const { g, f } = c, pins = () => adds(g, f).length;
      const shield = () => keepPlates(c, p >= 7 ? 3 : 2, i => ({ orbit: .135, spin: p >= 6 ? 1.3 : .7, angle: i * Math.PI * 2 / (p >= 7 ? 3 : 2), len: .14, dy: 0, hits: 4 }), 'ring');
      const drop = () => mites(c, { count: p >= 6 ? 3 : 2, hp: 12, icon: FX.pin, cap: 7, speed: .3 });
      const tumble = () => aimed(c, { count: p >= 6 ? 4 : 2, spread: .3, icon: FX.gear, speed: .28 });
      pair(p, turn, shield, drop);
      if (p >= 3) soon(c, .6, tumble);
      if (p >= 4 && turn % 2 === 0) { hex(c, { count: 2, where: 'side', life: 7, icon: FX.pin }); }
      // P5: whatever pins you leave alone are wired up and mended.
      if (p >= 5) { const left = adds(g, f).slice(0, p >= 7 ? 4 : 2); for (const o of left) { o.hp = o.maxHp; tether(g, p >= 7 ? 'shock' : 'repair', { a: f, b: o, life: 2.4, owner: f, follow: true }); } if (pins()) heal(c, .015); }
      if (p >= 6) soon(c, 1.1, tumble);
      if (p >= 8) { soon(c, 1.2, () => { drop(); for (const o of adds(g, f)) ward(g, o, 1); }); const [a, b] = [farSocket(g, f), farSocket(g, f)]; tether(g, 'shock', { a, b, life: 2, owner: f }); soon(c, 1.7, () => aimed(c, { count: 6, spread: .26, icon: FX.gear, speed: .3, reticle: false })); }
    },
  },

  // Flier stalks, Dasher lunges, Tether webs, Slinger needles, Field pockets, Bumper thorax.
  'Chrono-Spider': {
    every: tempo(3.4),
    tick(c, dt, p) { glide(c, dt, p === 1 ? .5 : .8, .2, .38, .03); },
    act(c, turn, p) {
      const { g, f } = c, tele = p >= 6 ? .7 : p === 2 ? 1.4 : 1.1;
      const web = (a: Point, b: Point) => { tether(g, 'frost', { a, b, life: p >= 7 ? 5 : 3.6, owner: f }); };
      const needles = () => aimed(c, { count: p >= 6 ? 3 : 1, spread: .16, icon: FX.bolt, speed: .42 });
      if (p === 1 || p === 2 && turn % 2 === 0) { fx(g, f.x, f.y + .08, FX.warn, .06, .8); soon(c, .8, needles); return; }
      const corner = (i: number): Point => ({ x: i % 2 ? RIGHT - .14 : LEFT + .14, y: i % 4 < 2 ? .48 : .2 });
      const leap = (to: Point, wait: number) => { const from = { x: f.x, y: f.y }; dash(c, to, wait, { done: () => { if (p >= 3) web(from, { x: f.x, y: f.y }); } }); };
      leap({ x: ball(g).x, y: clamp(ball(g).y - .1, .16, .52) }, tele);
      if (p >= 3) leap(corner(turn), .35);
      // P4: two corners strung shut, so the way through is a bank shot.
      if (p >= 4 && turn % 2 === 0) for (const s of [-1, 1]) web({ x: MID + s * .55, y: .36 }, { x: MID + s * .33, y: .56 });
      // P5: needles run down the strands while the ball is stuck in the middle of them.
      if (p >= 5) { field(g, live(g) ? ball(g) : randomAir(g), 'slow', .13, 2, FX.web); for (const t of g.tethers.filter(o => o.owner === f && o.kind === 'frost').slice(0, p >= 8 ? 4 : 2)) soon(c, .9, () => aimed(c, { from: t.a, at: t.b, icon: FX.bolt, speed: .5, reticle: false })); }
      else if (p >= 4) needles();
      if (p >= 6) { leap(corner(turn + 1), .3); soon(c, 1.4, needles); }
      if (p >= 7) { for (const y of [.26, .46]) web({ x: LEFT + .08, y: turn % 2 ? y : .72 - y }, { x: RIGHT - .08, y: turn % 2 ? .72 - y : y }); soon(c, 1.9, () => ring(c, .19, 1.1, .4)); }
      if (p >= 8) { leap(corner(turn + 2), .25); soon(c, 1, () => sweep(c, 4, Math.PI * .25, Math.PI / 6, .2, { tele: .6 })); soon(c, 2.4, () => ring(c, .22, 1.1, .35)); }
    },
  },

  // Bumper bell, Support chime waves, Field bands, Launcher bolts, Spawner chimes.
  'The Brass Carillon': {
    every: tempo(3.6),
    act(c, turn, p) {
      const { g, f } = c;
      const toll = () => { fx(g, f.x, f.y, FX.sound, .14, .5); ring(c, p >= 8 ? .27 : .21, 1, p >= 6 ? .5 : .8, FX.sound); };
      const chimes = () => mites(c, { count: 2, hp: 12, icon: FX.bell, cap: p >= 7 ? 8 : 5, speed: .35 });
      const wave = () => { for (const o of adds(g, f)) { ward(g, o, 1); if (p >= 5) aimed(c, { from: o, icon: FX.sound, speed: .32, reticle: false }); } };
      pair(p, turn, toll, chimes);
      if (p >= 3) soon(c, .9, wave);
      // P4: a loud lane and a muted one, swapping sides each time.
      if (p >= 4 && turn % 2 === 0) { const loud = sideOf(turn / 2); wedge(g, loud, 'haste', FX.sound, 5); wedge(g, -loud, 'slow', FX.bell, 5); }
      if (p >= 6) for (const [i, x] of [LEFT + .12, RIGHT - .12].entries()) for (let k = 0; k < 2; k++) soon(c, .6 + i * .5 + k * .22, () => aimed(c, { from: { x, y: .24 }, count: 2, spread: .3, icon: FX.sound, speed: .36, reticle: !k }));
      if (p >= 7) { chimes(); heal(c, .015); }
      if (p >= 8) { for (const t of [.9, 1.8]) soon(c, t, toll); soon(c, 1.3, () => radial(c, 10, FX.sound, turn * .3)); const mates = adds(g, f).slice(0, 3); mates.forEach((o, i) => tether(g, 'repair', { a: o, b: mates[(i + 1) % mates.length] ?? f, life: 2.5, owner: f, follow: true })); }
    },
  },

  /* =================================================== Mirror Prism */
  // Flier crown, Trickster copies, Slinger shards, Launcher beams, Field panes, Support crystals.
  'Prism Sovereign': {
    every: tempo(3.5),
    tick(c, dt, p) { glide(c, dt, p >= 6 ? 1.1 : .65); for (const d of decoysOf(c.g, c.f)) { const m = mirrored(c.f); d.x += (m.x - d.x) * Math.min(1, dt * 2) * (d.mem.free ? 0 : 1); } },
    act(c, turn, p) {
      const { g, f } = c, most = p >= 8 ? 3 : p >= 6 ? 2 : 1;
      const copy = () => { const d = decoy(c, { max: most, at: mirrored(f), life: 7, icon: FX.prism }); if (d && decoysOf(g, f).length > 1) { d.mem.free = 1; d.x = MID; d.y = .38; } return d; };
      const shards = () => { for (const from of [f, ...decoysOf(g, f)]) aimed(c, { from, at: { x: from.x, y: 1 }, count: p >= 6 ? 3 : 1, spread: .3, icon: FX.shard, speed: .34, reticle: false }); };
      const crystal = (i: number): Point => ({ x: i % 2 ? RIGHT - .2 : LEFT + .2, y: .36 });
      if (p === 1 || p === 2 && turn % 2 === 0) { beam(c, { tele: 1.2 }); return; }
      copy();
      if (p >= 3) soon(c, .5, shards); else return;
      if (p >= 4 && turn % 2 === 0) for (const s of [-1, 1]) field(g, { x: MID + s * .36, y: .44 }, 'flip', .1, 4, FX.shard);
      // P5: real and copy trade places, then the beam bends off the linked crystals.
      if (p >= 5) { const [d] = decoysOf(g, f); if (d) { const at = { x: d.x, y: d.y }; d.x = f.x; d.y = f.y; blink(c, at); } tether(g, 'repair', { a: crystal(0), b: crystal(1), life: 2.6, owner: f }); soon(c, .4, () => beam(c, { from: crystal(turn), to: ball(g), bends: 1, tele: .8 })); heal(c, .01); }
      if (p >= 6) { copy(); soon(c, 1.3, shards); soon(c, 1.5, () => beam(c, { bends: 1, tele: .7 })); }
      if (p >= 7) for (const s of [-1, 1]) rail(c, MID + s * .22, .5, s * .7, .15, 3, FX.pane);
      if (p >= 8) { copy(); soon(c, 1.8, () => { for (const from of [f, ...decoysOf(g, f)]) beam(c, { from, tele: .75, bends: from === f ? 1 : 0 }); }); soon(c, 2.2, () => aimed(c, { count: 6, spread: .24, icon: FX.shard, reticle: false })); }
    },
  },

  // Flier queen, Swarm moths, Trickster swaps, Support tint, Field seams, Spawner.
  'The Kaleido-Queen': {
    every: tempo(3.4),
    tick(c, dt, p) {
      const { g, f } = c;
      glide(c, dt, .6, .23, .12);
      // Moths fly as mirror images across the centre line.
      const list = adds(g, f);
      for (let i = 0; i + 1 < list.length; i += 2) { const a = list[i], b = list[i + 1]; b.x += (2 * MID - a.x - b.x) * Math.min(1, dt * 6); b.y += (a.y - b.y) * Math.min(1, dt * 6); }
      // P7: the cloud closes in front of her.
      if (p >= 7) for (const m of list) { m.vx += (f.x - m.x) * dt * .5; m.vy += (f.y + .13 - m.y) * dt * .8; }
    },
    act(c, turn, p) {
      const { g, f } = c;
      const flap = () => { fx(g, f.x, f.y, FX.wing, .2, .7); soon(c, p >= 6 ? .5 : .9, () => { fx(g, f.x, f.y, FX.trail, .25, .4); radial(c, p >= 6 ? 8 : 5, FX.shard, turn * .4, f, .28); }); };
      const brood = () => mites(c, { count: p >= 6 ? 6 : 2, hp: 9, icon: FX.moth, cap: p >= 7 ? 10 : 8, speed: .6 });
      pair(p, turn, flap, brood);
      if (p >= 3) for (const m of adds(g, f).slice(0, 2)) ward(g, m, 1);
      if (p >= 4 && turn % 2 === 0) for (const y of [.3, .5]) field(g, { x: MID, y }, 'flip', .1, 5, FX.moth);
      // P5: pairs swap through the seam. Any you have not touched come out faster.
      if (p >= 5) { const list = adds(g, f); for (let i = 0; i + 1 < list.length; i += 2) { const a = list[i], b = list[i + 1]; [a.y, b.y] = [b.y, a.y]; for (const m of [a, b]) if (m.hp === m.maxHp) { m.vx *= 1.8; m.vy *= 1.8; fx(g, m.x, m.y, FX.trail, .07, .4); } } if (list.length) for (const m of pickSome(g, list, 2)) aimed(c, { from: m, icon: FX.shard, speed: .32, reticle: false }); }
      if (p >= 6) soon(c, 1.2, flap);
      if (p >= 7) { decoy(c, { max: 2, at: mirrored({ x: f.x + .28, y: f.y }), life: 5 }); heal(c, .015); }
      if (p >= 8) { for (let i = 0; i < 4; i++) soon(c, i * .5, () => { const at = around({ x: MID, y: .4 }, g.time + i * 1.57, .27); field(g, at, 'flip', .09, 1.6, FX.shimmer); }); soon(c, 1.4, () => { brood(); for (const m of adds(g, f)) ward(g, m, 1); }); soon(c, 1.8, () => { const [d] = decoysOf(g, f); if (d) { const at = { x: d.x, y: d.y }; d.x = f.x; d.y = f.y; blink(c, at); } }); }
    },
  },

  // Armored panes, Bumper pulse, Slinger splinters, Launcher beams, Tether threads.
  'Shattered Rose Window': {
    every: tempo(3.6),
    tick(c, _dt, p) { weakSpot(c, 6, p >= 6 ? 2.4 : 4, .1, FX.gleam); if (p >= 6 && every(c, 'second', .15)) { const a = around(c.f, Math.PI / 2 + ((c.f.mem.weak ?? 0) + 3) * Math.PI / 3, .1); fx(c.g, a.x, a.y, FX.gleam, .045, .22); } },
    // P3: every solid hit knocks splinters loose.
    ballHit(c, _ny, p) { if (p >= 3 && every(c, 'chip', .5)) aimed(c, { at: { x: c.f.x + (c.g.rng.next() - .5) * .5, y: 1 }, count: p >= 6 ? 4 : 2, spread: .35, icon: FX.shard, speed: .32, reticle: false }); },
    act(c, turn, p) {
      const { g, f } = c;
      const frame = () => keepPlates(c, p >= 8 ? 4 : 2, i => ({ orbit: .14, spin: p >= 6 ? 1.2 : .6, angle: i * Math.PI * 2 / (p >= 8 ? 4 : 2), len: .13, dy: 0, hits: 3, glass: true, icon: FX.pane, onBreak: p >= 3 ? () => aimed(c, { at: { x: f.x, y: 1 }, count: 3, spread: .4, icon: FX.shard, speed: .32, reticle: false }) : undefined }), 'frame');
      const pulse = () => ring(c, p >= 8 ? .24 : .2, .8, p >= 6 ? .45 : .8, FX.pane);
      const pane = (i: number) => around(f, Math.PI / 2 + i * Math.PI / 3, .11);
      pair(p, turn, frame, pulse);
      if (p === 1) aimed(c, { icon: FX.shard, speed: .25 });
      // P4: fallen edges stand on the floor and narrow the middle.
      if (p >= 4 && turn % 2 === 0) for (const s of [-1, 1]) rail(c, MID + s * (p >= 7 ? .22 : .29), .52, Math.PI / 2 - s * .35, .16, 5, FX.pane);
      // P5: light runs between two panes, then the far one fires.
      if (p >= 5) { const a = turn % 6, b = (a + 3) % 6; tether(g, 'aim', { a: pane(a), b: pane(b), life: .8, owner: f }); soon(c, .6, () => beam(c, { from: pane(b), tele: .8 })); }
      if (p >= 6) soon(c, 1, () => sweep(c, p >= 8 ? 6 : 3, Math.PI * .3, Math.PI * .4 / (p >= 8 ? 5 : 2), .3));
      if (p >= 7) for (const s of [-1, 1]) tether(g, 'shock', { a: { x: MID + s * .5, y: .3 }, b: { x: MID + s * .3, y: .5 }, life: 2, owner: f });
      if (p >= 8) { soon(c, 1.5, () => aimed(c, { at: { x: f.x, y: 1 }, count: 9, spread: .2, icon: FX.shard, speed: .34, reticle: false })); soon(c, 2, pulse); }
    },
  },

  // Trickster reflections, Tether threads, Field mirrors, Dasher swaps, Support mends copies, Slinger darts.
  'Mirage Weaver': {
    every: tempo(3.4),
    tick(c, dt) { const { g, f } = c; if (!f.dashes.length) { f.x += Math.sin(g.time * .7) * .05 * dt; f.y += (.26 - f.y) * dt * .4; } for (const d of decoysOf(g, f)) { d.x += Math.cos(g.time * .6 + d.phase) * .05 * dt; } },
    // P7: the real one tears the whole web open.
    ballHit(c, _ny, p) { const { g, f } = c; if (p < 7) return; const web = g.tethers.filter(t => t.owner === f && t.kind === 'mirror'); if (web.length < 2) return; for (const t of web) t.life = 0; f.vulnerable = 2.5; f.timer = Math.max(f.timer, 2.5); fx(g, f.x, f.y, FX.flash, .3, .7, 'The web shatters'); },
    act(c, turn, p) {
      const { g, f } = c, most = p >= 6 ? 3 : 1;
      const reflect = () => { for (let i = 0; i < most; i++) decoy(c, { max: most, at: { x: clamp(f.x + [-.5, -.25, .25][i] * (f.x > MID ? 1 : -1), LEFT + .1, RIGHT - .1), y: .2 + (i % 2) * .16 }, life: 8, hp: 14 }); };
      const swap = () => { const list = decoysOf(g, f), d = list[Math.floor(g.rng.next() * list.length)]; if (!d) return; const at = { x: d.x, y: d.y }; d.x = f.x; d.y = f.y; blink(c, at); };
      const darts = (from: Point = f) => aimed(c, { from, count: p >= 6 ? 3 : 1, spread: .2, icon: FX.shard, speed: .32 });
      const threads = () => { for (const d of decoysOf(g, f)) tether(g, 'mirror', { a: f, b: d, life: 3.2, owner: f, follow: true }); };
      reflect();
      if (p === 1) { soon(c, .8, () => fx(g, f.x, f.y, FX.shimmer, .16, .8)); darts(); return; }
      if (p === 2) { if (turn % 2) darts(); else swap(); return; }
      swap(); threads(); darts();
      if (p >= 4 && turn % 2 === 0) for (const y of [.26, .48]) for (const x of [LEFT + .08, RIGHT - .08]) field(g, { x, y }, 'flip', .08, 4.5, FX.mirror);
      if (p >= 5) { const [d] = decoysOf(g, f); if (d) { const here = { x: f.x, y: f.y }; dash(c, d, p >= 6 ? .6 : .9, { done: () => { if (alive(g, d)) { d.x = here.x; d.y = here.y; d.hp = d.maxHp; fx(g, d.x, d.y, FX.heal, .09, .6); } } }); } }
      if (p >= 6) soon(c, 1.3, () => { swap(); dash(c, { x: 2 * MID - f.x, y: clamp(f.y + .14, .16, .5) }, .5); });
      if (p >= 7) { const list = [f, ...decoysOf(g, f)]; list.forEach((a, i) => tether(g, 'mirror', { a, b: list[(i + 1) % list.length] === a ? farSocket(g, f) : list[(i + 1) % list.length], life: 3.4, owner: f, follow: true })); }
      if (p >= 8) { soon(c, 1, () => { for (const d of [f, ...decoysOf(g, f)]) darts(d); }); soon(c, 1.9, () => { dash(c, { x: LEFT + .15, y: .2 }, .4); dash(c, { x: RIGHT - .15, y: .48 }, .25); heal(c, .02); }); }
    },
  },

  /* ===================================================== Deep Relay */
  // Armored shutters, Spawner drones, Launcher scans, Tether feeds, Field heat, Support wiring.
  'The Mainframe Leviathan': {
    every: tempo(3.6),
    tick(c, _dt, p) {
      const { g, f } = c;
      // One vent opens at a time; the bar over it turns green.
      weakSpot(c, 3, p >= 6 ? 2.4 : 4.2, .12, FX.pixel);
      if (p >= 4) for (const o of adds(g, f)) o.y += (.32 - o.y) * .01;
    },
    act(c, turn, p) {
      const { g, f } = c;
      const shutter = () => keepPlates(c, p >= 8 ? 3 : 2, i => ({ dx: (i - (p >= 8 ? 1 : .5)) * .15, dy: .14, len: .12, hits: 4, sweep: p >= 6 ? .06 : .03, icon: FX.shieldPlate }), 'shutter');
      const drones = () => mites(c, { count: 2, hp: 13, icon: FX.packet, cap: p >= 7 ? 7 : 5, speed: .35 });
      const line = () => scan(c, clamp(live(g) ? ball(g).y : .45, .3, .66), p >= 6 ? .8 : 1.1);
      pair(p, turn, shutter, drones);
      if (p === 1) aimed(c, { icon: FX.pixel, speed: .26 });
      if (p >= 3) soon(c, .8, line);
      if (p >= 4 && turn % 2 === 0) for (const x of p >= 7 ? [.38, .735, 1.09] : [.45, 1.02]) field(g, { x, y: .62 }, 'slow', .1, 4, FX.heat, { pulse: 3 });
      // P5: drones still flying are wired in, and each one charges a beam.
      if (p >= 5) { const fed = adds(g, f).slice(0, 2); for (const o of fed) { tether(g, 'repair', { a: f, b: o, life: 1.6, owner: f, follow: true }); soon(c, 1.4, () => { if (alive(g, o)) beam(c, { from: o, tele: .7 }); }); if (p >= 7) ward(g, o, 1); } }
      if (p >= 6) { drones(); soon(c, 1.5, line); }
      if (p >= 8) { heal(c, .015); soon(c, 2, () => { line(); sweep(c, 4, Math.PI * .3, Math.PI * .13, .22); }); for (let i = 0; i < 3; i++) soon(c, i * .4, () => field(g, { x: .4 + i * .34, y: .42 }, 'burn', .06, 1.3, FX.heat)); }
    },
  },

  // Tether cords, Dasher snaps, Slinger sparks, Swarm sparks, Bumper plugs, Armored heads, Trickster live head.
  'Bus-Wire Hydra': {
    every: tempo(3.4, 2.9),
    init(c) {
      const { g, f } = c, heads = g.level === 1 ? 0 : 2;
      f.mem.homeX = MID; f.mem.homeY = .2;
      for (let i = 0; i < heads; i++) { const h = c.spawn(f.def, MID + (i ? .3 : -.3), .24); const hp = Math.round(f.maxHp * .22); Object.assign(h, { mite: true, owner: f, hp, maxHp: hp, icon: FX.plug, size: .11, mem: { head: i + 1 } }); }
    },
    tick(c, dt, p) {
      const { g, f } = c, heads = adds(g, f).filter(o => o.mem.head);
      // Every head hangs from the same trunk by its cord.
      for (const h of [f, ...heads]) if (!g.tethers.some(t => t.owner === f && t.b === h)) g.tethers.push({ a: { x: MID, y: .1 }, b: h, life: 999, kind: 'web', at: 0, owner: f, follow: true });
      for (const h of heads) { h.x += (MID + (h.mem.head > 1 ? .32 : -.32) + Math.sin(g.time + h.phase) * .06 - h.x) * dt * 1.2; h.y += (.27 + Math.cos(g.time * 1.3 + h.phase) * .05 - h.y) * dt * 1.2; }
      if (!f.dashes.length) { f.x += (MID + Math.sin(g.time * .8) * .08 - f.x) * dt; f.y += (.24 - f.y) * dt; }
      // P5: only one head is live at a time. The others are plugged shut.
      if (p >= 5 && every(c, 'live', p >= 6 ? 3 : 4.5)) { const all = [f, ...heads], open = all[Math.floor(g.rng.next() * all.length)]; for (const h of all) if (h !== open) ward(g, h, p >= 7 ? 3 : 2); else { h.ward = 0; fx(g, h.x, h.y, FX.zap, .16, .8); } }
    },
    ballHit(c) { const b = ball(c.g), a = towards(c.f, b); setBall(c.g, { vx: b.vx + Math.cos(a) * .35, vy: b.vy + Math.sin(a) * .35 }); },
    act(c, turn, p) {
      const { g, f } = c, heads = () => [f, ...adds(g, f).filter(o => o.mem.head)];
      const snap = (tele = p >= 6 ? .6 : p === 1 ? 1.6 : 1.1) => { const from = { x: f.x, y: f.y }; dash(c, { x: live(g) ? ball(g).x : MID, y: clamp(live(g) ? ball(g).y : .45, .2, .54) }, tele, { done: () => { if (p >= 3 || p === 1) aimed(c, { at: from, count: p >= 6 ? 3 : 1, spread: .25, icon: FX.zap, speed: .4, reticle: false }); } }); };
      const block = () => { const h = heads()[1] ?? f; plate({ ...c, f: h }, { dy: .1, len: .15, hits: 3, life: 3, tag: 'block', icon: FX.plug }); };
      pair(p, turn, () => snap(), block);
      if (p >= 4 && turn % 2 === 0) { const s = sideOf(turn / 2); tether(g, 'shock', { a: { x: MID + s * .55, y: .34 }, b: { x: MID + s * .2, y: .58 }, life: 3.2, owner: f }); if (p >= 7) tether(g, 'shock', { a: { x: MID - s * .5, y: .42 }, b: { x: MID + s * .1, y: .3 }, life: 2.6, owner: f }); }
      if (p >= 5) for (const h of heads().slice(0, p >= 7 ? 3 : 1)) mites(c, { count: 1, at: h, hp: 6, icon: FX.zap, cap: p >= 7 ? 9 : 6, speed: .7 });
      if (p >= 6) heads().slice(1).forEach((h, i) => soon(c, .5 * (i + 1), () => { if (alive(g, h)) aimed(c, { from: h, count: 3, spread: .25, icon: FX.zap, speed: .4 }); }));
      if (p >= 8) { soon(c, 1.1, () => { leash(c, { life: .9 }); snap(.8); }); soon(c, 1.6, () => { for (const h of heads()) aimed(c, { from: h, count: 4, spread: .3, icon: FX.zap, speed: .38, reticle: false }); }); block(); }
    },
  },

  // Trickster blinks, Field dead pixels, Flier drift, Launcher scanlines, Slinger bolts.
  'Dead-Pixel Warden': {
    every: tempo(3.4, 3),
    tick(c, dt, p) { if (p < 4) glide(c, dt, .55); else if (!c.f.dashes.length) { c.f.x += Math.sin(c.g.time * 1.1) * .08 * dt; c.f.y += Math.cos(c.g.time * .9) * .05 * dt; } },
    act(c, turn, p) {
      const { g, f } = c;
      const cell = (col: number, row: number): Point => ({ x: .285 + col * .18, y: .22 + row * .135 });
      const dead = (at: Point, life = p >= 6 ? 3.4 : 2.6, r = p >= 6 ? .075 : .06) => { fx(g, at.x, at.y, FX.dead, r * 1.6, .35); field(g, at, 'static', r, life, FX.dead); };
      const jump = () => { const was = { x: f.x, y: f.y }; blink(c, randomAir(g)); if (p >= 3) dead(was); };
      const bolt = () => aimed(c, { count: p >= 6 ? 3 : 1, spread: .24, icon: FX.pixel, speed: .38 });
      if (p === 1) { const at = live(g) ? { x: ball(g).x, y: clamp(ball(g).y, .2, .6) } : randomAir(g); fx(g, at.x, at.y, FX.warn, .07, 1.1); soon(c, 1.1, () => dead(at, 2)); return; }
      pair(p, turn, jump, bolt);
      // P4: a corner of the picture goes out and stays out.
      if (p >= 4 && turn % 2 === 0) { const s = turn % 4 ? 5 : 0; for (const [a, b] of [[0, 1], [0, 2], [1, 2]]) dead(cell(s ? s - a : a, b), 5, .06); }
      // P5: a copy sits in the gap, and the scanline runs along the clear row.
      if (p >= 5) { decoy(c, { max: 1, at: cell(1 + Math.floor(g.rng.next() * 4), 1), life: 3 }); soon(c, .5, () => scan(c, .22 + .135 * (turn % 4), .9)); }
      if (p >= 6) soon(c, 1.1, jump);
      // P7: a checkerboard, changing colour each time.
      if (p >= 7) for (let col = 0; col < 6; col++) for (let row = 0; row < 3; row++) if ((col + row + turn) % 2 === 0 && (col * 7 + row * 5 + turn) % 3 === 1) { const at = cell(col, row); if (dist(at, ball(g)) > .13) dead(at, 1.9, .055); }
      if (p >= 8) { for (const t of [1.4, 1.9]) soon(c, t, jump); soon(c, 1.6, () => { scan(c, .58, .8); aimed(c, { count: 7, spread: .22, icon: FX.pixel, reticle: false }); }); }
    },
  },

  // Bumper core, Armored shell, Field charge and wall arcs, Launcher discharge, Dasher slams, Tether pulls.
  'Capacitor Overlord': {
    every: tempo(3.6),
    tick({ g, f }, _dt, p) { const n = f.mem.charge ?? 0; if (p >= 3 && n && (f.mem.glow ?? 0) <= g.time) { f.mem.glow = g.time + .4; field(g, f, 'slow', .1 + .025 * n, .45, FX.zap, { follow: f }); } },
    // Every bump stores a charge; a full core lets go.
    ballHit(c, _ny, p) {
      const { g, f } = c;
      ring(c, .14, .8, .3, FX.zap);
      if (p < 3) return;
      f.mem.charge = (f.mem.charge ?? 0) + 1; fx(g, f.x, f.y, FX.zap, .1 + .03 * f.mem.charge, .5);
      if (f.mem.charge >= 4) { f.mem.charge = 0; const n = p >= 6 ? 4 : 2, a = g.rng.next() * 3; for (let i = 0; i < n; i++) beam(c, { angle: a + i * Math.PI * 2 / n, tele: .8 }); }
    },
    act(c, turn, p) {
      const { g, f } = c;
      const pulse = () => ring(c, p >= 8 ? .25 : .19, 1, p >= 6 ? .45 : .8, FX.zap);
      const shell = () => keepPlates(c, p >= 8 ? 3 : 2, i => ({ orbit: .14, spin: p >= 6 ? 1.6 : .9, angle: i * Math.PI * 2 / (p >= 8 ? 3 : 2), len: .13, dy: 0, hits: 4 }), 'shell');
      const discharge = () => { const n = p >= 6 ? 2 : 1, a = towards(f, ball(g)); for (let i = 0; i < n; i++) beam(c, { angle: a + (i ? Math.PI : 0), tele: .8 }); };
      pair(p, turn, pulse, shell);
      // P4: two walls go live, so the play is through the middle.
      if (p >= 4 && turn % 2 === 0) for (const s of [-1, 1]) tether(g, 'shock', { a: { x: MID + s * .53, y: .3 }, b: { x: MID + s * .53, y: .58 }, life: p >= 7 ? 4.5 : 3, owner: f });
      if (p >= 5) { if (!leash(c, { life: 1, done: () => { pulse(); soon(c, .5, discharge); } })) discharge(); }
      if (p >= 6) soon(c, 1.4, () => dash(c, { x: 2 * MID - f.x + (g.rng.next() - .5) * .2, y: .2 + g.rng.next() * .3 }, .6));
      if (p >= 7) soon(c, 1.8, discharge);
      if (p >= 8) { soon(c, 2.2, () => sweep(c, 5, g.time, Math.PI * .4, .18, { tele: .65 })); soon(c, 2.4, pulse); }
    },
  },

  /* ================================================== Astral Arcade */
  // Bumper body, Dasher ricochets, Field gravity, Tether wake, Launcher comets, Trickster blinks.
  'Eclipse Pinball': {
    every: tempo(3.4, 2.9),
    tick(c, dt, p) {
      const { g, f } = c;
      if (!f.dashes.length) { f.mem.a = (f.mem.a ?? 0) + dt * (p >= 6 ? 1.1 : .7); const to = { x: MID + Math.cos(f.mem.a) * .36, y: .34 + Math.sin(f.mem.a) * .15 }; f.x += (to.x - f.x) * Math.min(1, dt * 2.5); f.y += (to.y - f.y) * Math.min(1, dt * 2.5); }
      if (p >= 3 && every(c, 'pull', .5)) field(g, f, 'gravity', p >= 7 ? .2 : .15, .55, FX.orbit, { follow: f });
    },
    act(c, turn, p) {
      const { g, f } = c;
      if (p === 1 || p === 2 && turn % 2 === 0) { ring(c, .16, .8, .8); return; }
      const wall = (i: number): Point => ({ x: i % 2 ? RIGHT - .1 : LEFT + .1, y: .18 + (i * 7 % 5) * .08 });
      const tangent = () => { const a = towards({ x: MID, y: .34 }, f) + Math.PI / 2; aimed(c, { at: around(f, a, .5), count: p >= 8 ? 5 : 2, spread: .2, icon: FX.comet, speed: .42, reticle: false }); };
      for (let i = 0; i < (p >= 8 ? 4 : p >= 6 ? 3 : 1); i++) dash(c, wall(turn + i), i ? .22 : p >= 6 ? .7 : 1.1, { speed: p >= 7 ? 1.9 : 1.5, done: () => fx(g, f.x, f.y, FX.ring, .12, .3) });
      if (p >= 4 && turn % 2 === 0) hex(c, { count: 2, where: 'side', life: 6, icon: FX.orbit });
      // P5: its wake catches the ball just as the comets cross.
      if (p >= 5) { leash(c, { life: 1.2, reach: .7 }); soon(c, .7, tangent); }
      if (p >= 6) soon(c, 2, () => { blink(c, { x: MID, y: .36 }, .6); });
      if (p >= 7) soon(c, 1.4, () => ring(c, .19, 1.2, .4));
      if (p >= 8) { for (const t of [1.1, 1.7]) soon(c, t, () => { blink(c, randomAir(g), .35); tangent(); }); }
    },
  },

  // Flier saucer, Spawner pods, Support channel, Launcher beams, Slinger pings, Tether star-lines.
  'Constellation Mothership': {
    every: tempo(3.5),
    init(c) { for (let i = 0; i < 2; i++) pod(c, '1F6F0', Math.round(c.f.maxHp * .07), 2); },
    tick(c, dt, p) {
      const { g, f } = c;
      glide(c, dt, p >= 2 ? .8 : .4, p >= 8 ? .27 : .2);
      const pods = orbiters(g, f, .19, p >= 6 ? 1.1 : .5, .6);
      for (const o of pods) if (p >= 3 && !g.tethers.some(t => t.owner === f && t.b === o)) g.tethers.push({ a: f, b: o, life: 999, kind: 'web', at: 0, owner: f, follow: true });
      for (const t of g.tethers) if (t.owner === f && t.life > 900 && !g.foes.includes(t.b as Foe)) t.life = 0;
      // P7: the constellation closes over the core until a pod falls.
      if (p >= 7 && pods.length >= 3 && every(c, 'cover', 1)) ward(g, f, 1);
    },
    act(c, turn, p) {
      const { g, f } = c, cap = p === 1 ? 2 : 4, pods = () => adds(g, f).filter(o => o.mem.pod);
      const wake = () => { pod(c, '1F6F0', Math.round(f.maxHp * .07), cap); if (p >= 8) pod(c, '1F6F0', Math.round(f.maxHp * .07), cap); };
      const pings = () => { for (const o of pods()) aimed(c, { from: o, icon: FX.star, speed: .3, reticle: false }); };
      if (p === 1 || p === 2 && turn % 2 === 0) { aimed(c, { icon: FX.star, speed: .28 }); return; }
      wake();
      if (p >= 3) soon(c, .6, pings);
      // P4: a line of stars turns slowly through the middle.
      if (p >= 4) { const n = p >= 6 ? 5 : 3; for (let i = 0; i < n; i++) soon(c, i * (p >= 6 ? .35 : .5), () => { const a = turn * .6 + i * .32, at = { x: MID, y: .44 }; const [s, t] = [around(at, a, .3), around(at, a + Math.PI, .3)]; g.tethers.push({ a: s, b: t, life: .5, kind: 'aim', at: 0, owner: f }); later(g, .5, () => { if (alive(g, f)) g.tethers.push({ a: s, b: t, life: .3, kind: 'shock', at: 0, owner: f }); }); }); }
      // P5: living pods feed the saucer's twin beams.
      if (p >= 5) { const n = Math.min(2, pods().length); if (n) { heal(c, .008 * pods().length); for (let i = 0; i < n; i++) soon(c, 1, () => beam(c, { from: { x: f.x + (i ? .07 : -.07), y: f.y }, angle: Math.PI / 2 + (i ? -.15 : .15), tele: .8 })); } }
      if (p >= 6) soon(c, 1.3, pings);
      if (p >= 8) { soon(c, 1.6, () => sweep(c, 5, Math.PI * .25, Math.PI * .125, .25)); dash(c, { x: ball(g).x, y: .42 }, .9); }
    },
  },

  // Field well, Tether streams, Armored rim, Slinger and Launcher comets, Trickster collapse, Spawner mites.
  'Singularity Core': {
    every: tempo(3.6),
    init(c) { if (c.g.shape !== 'triangle') { c.f.x = MID; c.f.y = .3; } },
    tick(c, _dt, p) { const { g, f } = c; if (f.hidden <= 0 && every(c, 'well', .5)) field(g, f, 'gravity', p >= 7 ? .3 : p >= 4 ? .26 : .19, .55, FX.suction, { follow: f }); },
    act(c, turn, p) {
      const { g, f } = c;
      const inhale = () => suck(c, p >= 4 ? .32 : .26, .4, () => sling(g, { x: ball(g).x < MID ? LEFT + .1 : RIGHT - .1, y: .5 }, .95));
      const dust = () => mites(c, { count: p >= 7 ? 4 : 2, hp: 8, icon: FX.star, cap: p >= 7 ? 10 : 6, speed: .35 });
      const comets = (n = 5) => { radial(c, n, FX.comet, g.rng.next() * 2, f, .36); if (p >= 6) { const a = towards(f, ball(g)); for (const d of [-.25, .25]) beam(c, { angle: a + d, tele: .8 }); } };
      if (p === 1) { fx(g, f.x, f.y, FX.suction, .25, .8); aimed(c, { icon: FX.star, speed: .24 }); return; }
      pair(p, turn, inhale, dust);
      if (p >= 3) { keepPlates(c, p >= 6 ? 3 : 2, i => ({ orbit: .145, spin: 1, angle: i * Math.PI * 2 / (p >= 6 ? 3 : 2), len: .13, dy: 0, hits: p >= 6 ? 5 : 3 }), 'rim'); for (const m of adds(g, f).slice(0, 2)) { tether(g, 'leech', { a: f, b: m, life: 1.8, owner: f, follow: true }); m.vx += (f.x - m.x) * .8; m.vy += (f.y - m.y) * .8; } }
      if (p >= 4 && turn % 2 === 0) for (const s of [-1, 1]) field(g, { x: MID + s * .4, y: .42 }, 'gravity', .12, 3, FX.suction);
      // P5: it folds up to nothing, then comes back throwing.
      if (p >= 5) soon(c, .9, () => { blink(c, f, .9); soon(c, .95, () => { fx(g, f.x, f.y, FX.ring, .3, .4); comets(p >= 7 ? 8 : 5); }); });
      if (p >= 6) leash(c, { life: .9 });
      if (p >= 8) { soon(c, 2.2, () => { dust(); comets(10); }); soon(c, 1.5, () => lanes(c, FX.comet)); }
    },
  },

  // Flier angel, Dasher dives, Bumper digits, Support charge, Trickster flips, Launcher sweeps.
  'High-Score Seraph': {
    every: tempo(3.3, 2.6),
    tick(c, dt, p) {
      const { g, f } = c;
      glide(c, dt, p >= 6 ? 1.2 : .8, .17, .4, .02);
      for (const o of orbiters(g, f, .15, p >= 8 ? 2.2 : 1.2)) o.icon = FX.digit;
      // The bonus lane pays while it is lit. P5: it turns on you halfway.
      if (every(c, 'bonus', p >= 6 ? 3.4 : 5)) {
        const at = { x: .34 + Math.floor(g.rng.next() * 5) * .2, y: .5 }, life = p >= 6 ? 1.6 : 2.6;
        field(g, at, 'haste', .085, life, FX.crown); f.mem.bx = at.x; f.mem.by = at.y; f.mem.paid = g.time + life;
        if (p >= 5) later(g, life, () => { if (alive(g, f)) field(g, at, 'burn', .08, 1.4, FX.digit); });
      }
      if ((f.mem.paid ?? 0) > g.time && live(g) && dist(ball(g), { x: f.mem.bx, y: f.mem.by }) < .085) { f.mem.paid = 0; g.score += 300; f.vulnerable = Math.max(f.vulnerable, 2); fx(g, f.mem.bx, f.mem.by, FX.crown, .16, .7, 'Bonus'); }
    },
    act(c, turn, p) {
      const { g, f } = c;
      if (p === 1 || p === 2 && turn % 2 === 0) { aimed(c, { at: { x: f.x, y: 1 }, icon: FX.star, speed: .3 }); return; }
      const dive = (tele: number) => { dash(c, { x: live(g) ? ball(g).x : f.x, y: FLOOR - .05 }, tele, { speed: 1.6 }); dash(c, { x: .4 + g.rng.next() * .65, y: .18 }, .25, { speed: 1.6 }); };
      dive(p >= 6 ? .6 : 1.1);
      if (p >= 3) while (pod(c, FX.digit, Math.round(f.maxHp * .03), p >= 8 ? 4 : 2)) { /* fill the ring */ }
      // P4: target gates along the walls. They pay, and they are in the way.
      if (p >= 4 && turn % 2 === 0) for (const s of [-1, 1]) { const gate = rail(c, MID + s * .42, .4, Math.PI / 2 - s * .4, .14, 5, FX.reticle); gate.hits = 1; gate.onBreak = () => { g.score += 200; fx(g, gate.ox, gate.oy, FX.crown, .1, .6); }; }
      if (p >= 5) { tether(g, 'web', { a: f, b: { x: MID, y: .1 }, life: .8, owner: f }); soon(c, 1.8, () => sweep(c, p >= 7 ? 5 : 3, Math.PI * .3, Math.PI * .4 / (p >= 7 ? 4 : 2), p >= 6 ? .22 : .32)); heal(c, .008); }
      if (p >= 6) dive(.4);
      if (p >= 7) soon(c, 1, () => lanes(c, FX.star, .44));
      if (p >= 8) { soon(c, 1.5, () => { blink(c, randomAir(g)); aimed(c, { count: 5, spread: .22, icon: FX.digit, reticle: false }); }); soon(c, 2.3, () => blink(c, { x: MID, y: .17 })); }
    },
  },
};
function pickSome<T>(g: Game, list: readonly T[], n: number): T[] { return [...list].sort(() => g.rng.next() - .5).slice(0, n); }

// Hits through the open pin, pane or vent land hard; the rest of the shell shrugs.
for (const [name, n] of [['Master Vault-Keeper', 4], ['Shattered Rose Window', 6], ['The Mainframe Leviathan', 3]] as const) ARMOR[name] = (_g, foe, _type, from) => throughGap(foe, n, from);
