/** World 1 bosses, P1..P8 as written in the design doc. `p` is the level. Later phases keep earlier pressure. */
import { FX } from './data';
import { LEFT, RIGHT, ball, dist, fx, later, live, segmentDistance, sockets, zone, type Foe, type Game, type Point } from './core';
import { aimed, blink, dash, decoy, decoysOf, field, heal, hex, keepPlates, mites, pick, plate, radial, randomAir, ring, sling, suck, tether, trail, type Brain, type Ctx } from './moves';

/** P2 alternates two actions; P1 only uses the first and P3+ overlaps both. */
function pair(p: number, turn: number, first: () => void, second: () => void): void {
  if (p === 1) first();
  else if (p === 2) (turn % 2 ? second : first)();
  else { first(); second(); }
}
const tempo = (base: number, fast = base * .72) => (p: number) => p >= 6 ? fast : base;
const sideLanes = (g: Game, kind: 'slow' | 'burn' | 'chill', icon: string) => { for (const x of [LEFT + .07, RIGHT - .07]) for (const y of [.3, .52]) field(g, { x, y }, kind, .075, 4, icon); };
const edges = (g: Game) => { const s = [...sockets(g)].sort((a, b) => a.x - b.x); return [s[0], s[s.length - 1]]; };
const farSocket = (g: Game, from: Point) => pick(g, sockets(g).filter(s => dist(s, from) > .35));
/** A dash with a drawn telegraph; bites whatever it ends next to. */
const lunge = (c: Ctx, to: Point, tele: number, done?: () => void) => dash(c, to, tele, { done: () => { fx(c.g, c.f.x, c.f.y, FX.tooth, .14, .4); done?.(); } });

/** Mirror Jester's loose figure-eight. */
function weave({ g, f }: Ctx, dt: number, speed = 1): void {
  f.mem.t = (f.mem.t ?? 0) + dt * speed;
  f.x = .75 + Math.sin(f.mem.t * .9) * .42; f.y = .28 + Math.sin(f.mem.t * 1.8) * .12;
  if (g.rng.next() < dt * 3) fx(g, f.x, f.y, FX.trail, .04, .3);
}
/** Straight flight that ricochets off the walls. */
function wallBounce({ g, f }: Ctx, dt: number, speed: number): void {
  if (!f.mem.vx) { f.mem.vx = g.rng.next() < .5 ? -1 : 1; f.mem.vy = 1; }
  f.x += f.mem.vx * speed * dt; f.y += f.mem.vy * speed * .45 * dt;
  if (f.x < LEFT + .09 || f.x > RIGHT - .09) { f.mem.vx *= -1; f.x = Math.max(LEFT + .09, Math.min(RIGHT - .09, f.x)); fx(g, f.x, f.y, FX.gleam, .09, .4); }
  if (f.y < .17 || f.y > .42) { f.mem.vy *= -1; f.y = Math.max(.17, Math.min(.42, f.y)); fx(g, f.x, f.y, FX.gleam, .09, .4); }
}
/** Invisibility that flickers on and off. */
const flicker = (f: Foe, g: Game, every: number, length: number) => { if ((f.mem.next ?? every) <= g.time) { f.mem.next = g.time + every; f.hidden = length; } };

export const BOSS_BRAINS: Record<string, Brain> = {
  'Brass Warden': {
    every: tempo(3.4, 2.4),
    init(c) {
      const passive = c.g.level === 1;
      keepPlates(c, 2, i => ({ dx: i ? .14 : -.14, dy: 0, angle: Math.PI / 2, len: .11, hits: passive ? 5 : 3, onBreak: () => { if (c.g.level >= 5 && c.g.foes.includes(c.f)) ring(c, .3, 1, .2); } }), 'ringed');
    },
    act(c, turn, p) {
      const { g, f } = c;
      const burst = () => {
        ring(c, p >= 8 ? .38 : .19);
        if (p >= 6) later(g, .4, () => ring(c, p >= 8 ? .38 : .26, .9, .3));
        if (p >= 8) for (const x of [LEFT + .15, RIGHT - .15]) later(g, .8, () => { zone(g, { x, y: .2, r: .16, kind: 'ring', life: .4, icon: FX.slash }); later(g, .4, () => { fx(g, x, .2, FX.slash, .2, .4); if (live(g) && dist(ball(g), { x, y: .2 }) < .16) c.damageBall(g); }); });
      };
      const counter = p >= 5 ? () => { fx(g, f.x, f.y, FX.double, .14); ring(c, .28, 1, .15); } : undefined;
      const front = () => keepPlates(c, 1, () => ({ dy: .14, len: .2, onBreak: counter, life: p >= 3 ? 999 : 4 }), 'front');
      if (p === 2) (turn % 2 ? front : burst)(); else { burst(); if (p >= 3) front(); }
      // P4: a temporary side barrier narrows the centre lane.
      if (p >= 4 && turn % 3 === 0) plate(c, { free: true, dx: turn % 2 ? .48 : 1.02, dy: .45, angle: Math.PI / 2, len: .18, hits: 5, life: 6, tag: 'barrier' });
      // P7: both wall plates active, leaving only narrow flanks.
      if (p >= 7) keepPlates(c, 2, i => ({ dx: i ? .24 : -.24, dy: .1, len: .2, onBreak: counter }), 'wall');
      if (p >= 8 && turn === 0) for (const [x, angle] of [[.27, -.8], [1.2, .8]]) plate(c, { free: true, dx: x, dy: .17, angle, len: .2, hits: 999, tag: 'corner' });
    },
    tick({ g, f }, _dt, p) { if (p >= 8 && (f.mem.slash = f.mem.slash ?? g.time + 2) <= g.time) { f.mem.slash = g.time + 1.6; fx(g, f.x, f.y, FX.slash, .24, .35); } },
  },

  'Gutter Leviathan': {
    every: tempo(3.8, 2.8),
    act(c, turn, p) {
      const { g, f } = c, tele = p >= 6 ? .75 : p === 1 ? 1.7 : 1.2;
      const gulp = () => suck(c, p >= 7 ? .55 : .42, .6);
      const run = (done?: () => void) => lunge(c, farSocket(g, f), tele, done);
      if (p >= 8) lunge(c, { x: f.x < .75 ? 1.2 : .28, y: .45 }, tele, () => suck(c, .65, .8, () => sling(g, { x: .75, y: 1 }, 1.1)));
      else if (p >= 5) suck(c, .55, .6, () => { const to = farSocket(g, f); sling(g, to, .8); lunge(c, to, .55, p >= 3 ? () => suck(c, .3) : undefined); });
      else if (p === 1) run();
      else if (p === 2) (turn % 2 ? gulp : () => run())();
      else run(gulp);
      if (p >= 5 && p < 8 && !live(g)) run(gulp);
      // P6: a second lane crossing the first.
      if (p >= 6) later(g, tele + .3, () => lunge(c, { x: 1.5 - f.x, y: f.y < .35 ? .52 : .18 }, .5));
      if (p >= 4 && turn % 2 === 0) for (const x of [LEFT + .09, RIGHT - .09]) field(g, { x, y: .5 }, 'burn', .075, 3.5, FX.warn);
      if (p >= 7) for (const x of [.45, 1.05]) field(g, { x, y: .68 }, 'gravity', .11, 2.2, FX.suction);
    },
  },

  'Static Conductor': {
    every: tempo(3.6, 2.5),
    act(c, turn, p) {
      const { g, f } = c;
      // P6: swap old wires out faster and run two at once. P8: three pairs.
      const wires = p >= 8 ? 3 : p >= 6 ? 2 : 1;
      const link = () => {
        g.tethers = g.tethers.filter(t => t.owner !== f);
        for (let i = 0; i < wires; i++) tether(g, 'shock', { life: p === 1 ? 4 : 3.2, owner: f });
        fx(g, f.x, f.y, FX.link, .12, .5);
      };
      pair(p, turn, link, () => hex(c));
      // P4: a linked pair of hazards in the clean upper lanes.
      if (p >= 4) { const two = hex(c, { where: 'upper', count: 2 }); if (two.length === 2) tether(g, 'web', { life: 3, a: two[0], b: two[1], owner: f }); }
      if (p >= 7) hex(c, { count: 2 });
      if (p >= 8) for (let i = 1; i < 4; i++) later(g, i * .7, () => hex(c, { life: 6 }));
      // P5: each shock pulse sets off hazards sitting next to a wire.
      if (p >= 5) later(g, 1.2, () => {
        for (const h of g.hexes) if (g.tethers.some(t => t.kind === 'shock' && segmentDistance(h, t.a, t.b) < .1)) { field(g, h, 'static', .085, .5, FX.zap); fx(g, h.x, h.y, FX.zap, .1); }
      });
    },
  },

  'Frostbell Matron': {
    every: tempo(3.2, 2.3),
    act(c, turn, p) {
      const { g, f } = c;
      const bolt = () => { fx(g, f.x, f.y, FX.bell, .1, .3); aimed(c, { count: p >= 7 ? 5 : p >= 6 ? 2 : 1, spread: .22, icon: FX.frost, slow: true }); };
      const pulse = () => { heal(c, p >= 7 ? .03 : .02); if (live(g)) field(g, ball(g), 'chill', .12, .9, FX.snail); };
      if (p >= 8) { radial(c, 10, FX.frost, turn * .3, f, .33, true); pulse(); later(g, 1.1, pulse); later(g, 1.6, () => radial(c, 10, FX.frost, turn * .3 + .3, f, .33, true)); }
      else if (p >= 5) { pulse(); later(g, .6, bolt); }
      else pair(p, turn, bolt, pulse);
      if (p >= 4 && turn % 2 === 0) sideLanes(g, 'chill', FX.frost);
      if (p >= 7) later(g, 1.4, () => heal(c, .02));
    },
  },

  'Spore Sovereign': {
    every: tempo(3.6, 2.5),
    act(c, turn, p) {
      const { g } = c, splits = p >= 6 ? 1 : 0;
      // P5: popping one of its pods splits sacs right there.
      const pop = p >= 5 ? (at: Point) => mites(c, { count: 2, at, splits, icon: FX.sac }) : undefined;
      const pod = () => hex(c, { count: p >= 8 ? 2 : 1, icon: FX.pod, onPop: pop });
      const sacs = () => mites(c, { count: p >= 8 ? 4 : 2, splits: p >= 8 ? 2 : splits, cap: p >= 7 ? 10 : 6, icon: FX.sac });
      pair(p, turn, pod, sacs);
      if (p >= 4 && turn % 2 === 0) for (const x of [.45, 1.05]) field(g, { x, y: .2 }, 'burn', .085, 2.2, FX.cloud);
    },
    tick(c, _dt, p) {
      const { g, f } = c;
      if (p >= 7 && (f.mem.regen ?? 0) <= g.time) { f.mem.regen = g.time + 2.5; if (g.foes.filter(o => o.mite).length < 5) mites(c, { count: 1, splits: 1, icon: FX.sac }); }
    },
  },

  'Mirror Jester': {
    every: tempo(3.2, 2.1),
    tick(c, dt, p) {
      weave(c, dt, p >= 6 ? 1.5 : p >= 3 ? 1.1 : .8);
      const { g, f } = c;
      if (p >= 6) flicker(f, g, 2.2, p >= 8 ? 1.4 : .7);
      // P5: it vanishes the moment the ball passes through a decoy.
      if (p >= 5 && live(g)) { const hit = decoysOf(g, f).find(d => dist(d, ball(g)) < .08); if (hit) { hit.hp = 0; blink(c); f.mem.t = g.rng.next() * 7; } }
    },
    act(c, turn, p) {
      const { g, f } = c;
      if (p === 1) return;
      if (p === 2) { if (turn % 2) decoy(c, { life: 3 }); return; }
      const max = p >= 8 ? 3 : p >= 7 ? 3 : p >= 4 ? 2 : 1;
      if (p === 3) { decoy(c, { at: { x: Math.min(RIGHT - .1, f.x + .18), y: f.y }, life: 1.6 }); return; }
      for (let i = decoysOf(g, f).length; i < max; i++) decoy(c, { max, at: { x: [.42, 1.08, .75][(turn + i) % 3], y: [.45, .34, .22][(turn + i) % 3] } });
      if (p >= 7) for (const d of decoysOf(g, f)) fx(g, d.x, d.y, FX.shimmer, .14, .4);
    },
  },

  'Cinder Kiln': {
    every: tempo(3.4, 2.4),
    act(c, turn, p) {
      const { g, f } = c;
      const burst = () => ring(c, p >= 8 ? .36 : .18, p >= 5 ? 1.2 : .9, p >= 6 ? .32 : .45, FX.fire);
      const lob = () => {
        if (p >= 6) for (const dx of [-.25, .25]) aimed(c, { icon: FX.ember, speed: .3, at: { x: ball(g).x + dx, y: ball(g).y } });
        else aimed(c, { icon: FX.ember, speed: .3 });
      };
      // P5: knock the ball out, then lob where it is being pushed.
      if (p >= 5) { burst(); later(g, .6, lob); } else pair(p, turn, burst, lob);
      if (p >= 4 && turn % 2 === 0) for (const x of [LEFT + .07, RIGHT - .07]) field(g, { x, y: .48 }, 'burn', .065, 3, FX.cinder);
      if (p >= 7) { later(g, 1.1, burst); later(g, 1.3, () => radial(c, 6, FX.ember, turn, f, .28)); }
      if (p >= 8) for (let i = 1; i <= 3; i++) later(g, 1.4 + i * .35, () => aimed(c, { count: 2, spread: .5, icon: FX.ember, speed: .34, reticle: false }));
    },
  },

  'Chalk Phantom': {
    every: tempo(3.4, 2.3),
    tick(c, dt, p) {
      const { g, f } = c;
      if (g.rng.next() < dt * 2) fx(g, f.x, f.y + .06, FX.field, .05, .6);
      if (p >= 7) flicker(f, g, p >= 8 ? 2.2 : 2.8, p >= 8 ? 1.2 : .7);
    },
    act(c, turn, p) {
      const { g, f } = c, r = p >= 6 ? .2 : .14;
      const chalk = () => field(g, live(g) ? ball(g) : randomAir(g), 'slow', r, p === 1 ? 2 : 3.5);
      const swap = () => { const old = { x: f.x, y: f.y }; blink(c, randomAir(g)); decoy(c, { at: old, life: 3, icon: FX.ghost }); };
      if (p >= 3) { swap(); field(g, { x: f.x, y: f.y }, 'slow', r, 3.5); chalk(); } else pair(p, turn, chalk, swap);
      // P4: chalk on the flipper return angles.
      if (p >= 4 && turn % 2 === 0) for (const x of [.42, 1.08]) field(g, { x, y: .64 }, 'slow', r * .75, 4);
      if (p >= 5) later(g, .4, () => { const spot = g.zones.find(z => z.kind === 'slow'); if (spot) { const trap = decoy(c, { max: 2, at: spot, life: 3, icon: FX.ghost }); if (trap) later(g, 1.2, () => { if (g.foes.includes(trap) && g.foes.includes(f)) { const a = { x: trap.x, y: trap.y }; trap.x = f.x; trap.y = f.y; blink(c, a); } }); } });
      if (p >= 8) for (const x of [.35, .75, 1.15]) for (const y of [.22, .46]) field(g, { x, y }, 'slow', .17, 2.6);
    },
  },

  'Rime Pendulum': {
    every: tempo(3.6, 2.5),
    tick({ g, f }) {
      const d = f.dashes[0];
      if (d && g.rng.next() < .03) fx(g, f.x, f.y, FX.frost, .06, .4);
    },
    act(c, turn, p) {
      const { g, f } = c, tele = p >= 6 ? .7 : p === 1 ? 1.7 : 1.15;
      const strike = () => { fx(g, f.x, f.y, FX.alarm, .15, .4); ring(c, .15, .8, .2, FX.alarm); };
      const run = (to: Point, t: number, done?: () => void) => {
        const from = { x: f.x, y: f.y };
        dash(c, to, t, { done: () => { if (p >= 3) trail(g, from, to, 'chill', FX.ice, p >= 7 ? 4 : 3); done?.(); } });
      };
      const chill = () => field(g, { x: f.x, y: f.y }, 'chill', .12, 3, FX.ice, { pulse: 4 });
      const target = () => p >= 5 && live(g) ? ball(g) : randomAir(g);
      if (p === 1) run(randomAir(g), tele);
      else if (p === 2) (turn % 2 ? chill : () => run(randomAir(g), tele))();
      else {
        // P5: a slowing field holds the ball inside the next telegraph.
        if (p >= 5 && live(g)) field(g, ball(g), 'chill', .13, 2.4, FX.ice);
        run(target(), tele, strike);
      }
      if (p >= 4 && turn % 2 === 0) for (const y of [.25, .46]) field(g, { x: .75, y }, 'chill', .11, 5, FX.ice);
      if (p >= 6) run({ x: 1.5 - f.x, y: f.y < .34 ? .5 : .18 }, .45);
      if (p >= 7) for (const [x, y] of [[.42, .25], [1.08, .48]]) field(g, { x, y }, 'chill', .15, 2.6, FX.ice);
      if (p >= 8) { run({ x: LEFT + .15, y: .18 }, .4, strike); run({ x: RIGHT - .15, y: .52 }, .35, strike); }
    },
  },

  'Ink Kraken': {
    every: tempo(3.6, 2.6),
    act(c, turn, p) {
      const { g, f } = c;
      const link = () => {
        g.tethers = g.tethers.filter(t => t.owner !== f);
        const life = p === 1 ? 5 : 3.6;
        if (p >= 8) { const [a, b] = edges(g); tether(g, 'ink', { life, a: { x: a.x, y: .25 }, b: { x: b.x, y: .48 }, owner: f }); tether(g, 'ink', { life, a: { x: a.x, y: .48 }, b: { x: b.x, y: .25 }, owner: f }); }
        else for (let i = 0; i < (p >= 7 ? 3 : p >= 6 ? 2 : 1); i++) {
          const [a, b] = edges(g);
          tether(g, 'ink', p === 3 || p === 4 ? { life, a: { x: a.x, y: .3 + .15 * (turn % 2) }, b: { x: b.x, y: .45 - .15 * (turn % 2) }, owner: f } : { life, owner: f });
        }
      };
      const pull = () => suck(c, p >= 7 ? .6 : .45, p >= 6 ? .4 : .7, p >= 5 ? () => {
        // P5: straight through its own tether.
        const t = g.tethers.find(x => x.kind === 'ink');
        sling(g, t ? { x: (t.a.x + t.b.x) / 2, y: (t.a.y + t.b.y) / 2 } : { x: .75, y: 1 }, 1);
        fx(g, f.x, f.y, FX.squid, .16);
      } : undefined);
      pair(p, turn, link, () => later(g, p >= 3 ? .3 : 0, pull));
      if (p >= 7) hex(c, { count: 2, icon: FX.ink });
    },
  },

  'Prism Weaver': {
    every: tempo(3.2, 2.2),
    tick(c, dt, p) {
      // P1: high, slow wall bounces. P3+ loops across the top, P6 faster arcs.
      wallBounce(c, dt, p >= 6 ? .36 : p >= 3 ? .24 : .16);
    },
    act(c, turn, p) {
      const { g, f } = c;
      if (p === 1) return;
      const pulse = () => {
        heal(c, p >= 7 ? .035 : .02);
        if (live(g)) { g.tethers.push({ a: f, b: ball(g), life: .35, kind: 'frost', at: g.time + 9 }); field(g, ball(g), 'chill', .13, 1, FX.snail); }
        // P5: keeps the ball up and away from the flippers.
        if (p >= 5 && live(g) && ball(g).y > .5) sling(g, { x: .75, y: .2 }, .55);
      };
      if (p === 2) { if (turn % 2) pulse(); return; }
      pulse();
      if (p >= 4 && turn % 2 === 0) sideLanes(g, 'chill', FX.snail);
      if (p >= 6) later(g, .7, pulse);
      if (p >= 7) { later(g, 1.4, () => heal(c, .03)); field(g, { x: .75, y: .5 }, 'chill', .2, 3, FX.snail); }
      // P8: alternate a room-wide speed debuff with an ally heal.
      if (p >= 8) { if (turn % 2) for (const x of [.35, .75, 1.15]) field(g, { x, y: .4 }, 'chill', .22, 2, FX.snail); else { heal(c, .05); radial(c, 8, FX.gleam, turn * .4, f, .3, true); } }
    },
  },

  'Hollow Plunger': {
    every: tempo(3.4, 2.4),
    act(c, turn, p) {
      const { g, f } = c, splits = p >= 6 ? 1 : 0;
      // P5: a broken plate spills extra mites.
      const spill = p >= 5 ? () => { if (g.foes.includes(f)) mites(c, { count: 3, splits: 1, cap: 10 }); } : undefined;
      const raise = () => {
        if (p >= 8) keepPlates(c, 2, i => ({ dx: i ? .17 : -.17, dy: .14, len: .22, hits: 6, onBreak: spill }), 'wall');
        else if (p >= 7) keepPlates(c, 2, i => ({ dx: i ? .17 : -.17, dy: .14, len: .2, onBreak: spill }), 'wall');
        else keepPlates(c, 1, () => ({ dy: .14, len: .2, angle: p >= 4 ? (turn % 2 ? .4 : -.4) : 0, onBreak: spill }), 'front');
      };
      // P6: plates come back every cycle instead of every other one.
      const armor = () => { if (p >= 6 || p <= 3 || turn % 2 === 0) raise(); };
      const swarm = () => { fx(g, f.x, f.y, FX.trail, .14, .4); mites(c, { count: p >= 8 ? 5 : p >= 7 ? 3 : 2, splits: p >= 8 ? 2 : splits, cap: p >= 7 ? 10 : 6 }); };
      pair(p, turn, armor, swarm);
      if (p >= 3 && turn % 2 === 0) ring(c, .16, .8, .5, FX.trail);
    },
  },
};
