/** World 2 bosses, P1..P8 as written in the design doc. Four archetypes each. */
import { FX } from './data';
import { LEFT, RIGHT, ball, clamp, dist, fx, later, live, sockets, type Foe, type Game, type Point } from './core';
import { aimed, blink, dash, decoy, decoysOf, field, heal, hex, keepPlates, mites, pick, plate, plates, randomAir, ring, sling, suck, tether, trail, type Brain, type Ctx } from './moves';

function pair(p: number, turn: number, first: () => void, second: () => void): void {
  if (p === 1) first();
  else if (p === 2) (turn % 2 ? second : first)();
  else { first(); second(); }
}
const tempo = (base: number, fast = base * .72) => (p: number) => p >= 6 ? fast : base;
const farSocket = (g: Game, from: Point) => pick(g, sockets(g).filter(s => dist(s, from) > .3));
const flicker = (f: Foe, g: Game, every: number, length: number) => { if ((f.mem.next ?? every) <= g.time) { f.mem.next = g.time + every; f.hidden = length; } };
const flight = ({ g, f }: Ctx, dt: number, speed: number, high = .26) => {
  f.mem.t = (f.mem.t ?? 0) + dt * speed;
  f.x = .75 + Math.sin(f.mem.t * .8) * .4; f.y = high + Math.sin(f.mem.t * 1.6) * .08;
  if (g.rng.next() < dt) fx(g, f.x, f.y, FX.flash, .04, .3);
};
/** Dash that leaves something along its path. */
const run = (c: Ctx, to: Point, tele: number, done?: (from: Point, to: Point) => void) => {
  const from = { x: c.f.x, y: c.f.y };
  dash(c, to, tele, { done: done && (() => done(from, { x: c.f.x, y: c.f.y })) });
};

// Socket Wyrm: each worm is a head plus trailing bumper segments that follow its path.
const SEGMENT_ICONS = [FX.ring, FX.zap, FX.ink, FX.ring, FX.zap];
const segmentBurst = (c: Ctx, seg: Foe, i: number) => {
  const inner = { ...c, f: seg };
  if (i % 3 === 0) ring(inner, .13, .8, .4);
  else if (i % 3 === 1) ring(inner, .1, 1.2, .25, FX.zap);
  else aimed(inner, { icon: FX.ink, speed: .3 });
};
function follow(c: Ctx, dt: number, p: number): void {
  const { g, f } = c, chain = f.chain ?? [];
  let lead: Foe = f;
  chain.forEach((seg, i) => {
    if (!g.foes.includes(seg)) return;
    const d = dist(seg, lead), gap = .095;
    // Parked segments at P4+ sit out on outer sockets instead of trailing.
    const parked = p >= 4 && p < 8 && i >= chain.length - 2;
    if (parked) { const s = [...sockets(g)].sort((a, b) => Math.abs(b.x - .75) - Math.abs(a.x - .75))[i % 4]; seg.x += (s.x - seg.x) * dt * 2; seg.y += (s.y - seg.y) * dt * 2; }
    else if (d > gap) { seg.x += (lead.x - seg.x) / d * (d - gap); seg.y += (lead.y - seg.y) / d * (d - gap); }
    lead = seg;
  });
  // Breaking a middle segment splits the worm; the next piece back becomes a new head.
  const gone = chain.findIndex(s => !g.foes.includes(s));
  if (gone >= 0) {
    const tail = chain.slice(gone + 1).filter(s => g.foes.includes(s));
    f.chain = chain.slice(0, gone);
    if (tail.length) {
      const [head, ...rest] = tail;
      Object.assign(head, { chain: rest, size: .13, icon: f.def.icon, timer: 1, mem: { head: 1 } });
      fx(g, head.x, head.y, FX.ring, .2);
      if (p >= 5) tether(g, 'shock', { life: 6, a: f.chain.at(-1) ?? f, b: rest.at(-1) ?? head, follow: true, owner: head });
    }
  }
}

export const BOSS2_BRAINS: Record<string, Brain> = {
  'Socket Wyrm': {
    every: tempo(3.4, 2.3),
    init(c) {
      const { g, f } = c;
      if (f.mem.segment) return;
      f.mem.head = 1; f.size = .13;
      f.hp = f.maxHp = Math.round(f.maxHp * .4);
      f.chain = SEGMENT_ICONS.map((icon, i) => {
        const seg = c.spawn(f.def, f.x, f.y);
        const hp = Math.round(f.maxHp * .3);
        Object.assign(seg, { boss: true, hp, maxHp: hp, size: .09, icon, mem: { segment: i + 1 }, x: f.x - .09 * (i + 1), y: f.y });
        return seg;
      });
      void g;
    },
    tick(c, dt, p) { if (c.f.mem.head) follow(c, dt, p); },
    // Losing a head promotes the next segment.
    death({ g, f }) {
      const tail = (f.chain ?? []).filter(s => g.foes.includes(s) && s.hp > 0);
      if (!f.mem.head || !tail.length) return;
      const [head, ...rest] = tail;
      Object.assign(head, { chain: rest, size: .13, icon: f.def.icon, timer: 1, mem: { head: 1 } });
    },
    act(c, turn, p) {
      const { g, f } = c;
      if (!f.mem.head) return;
      const head = () => run(c, farSocket(g, f), p >= 6 ? .6 : p === 1 ? 1.6 : 1.1, p >= 3 ? (a, b) => tether(g, 'shock', { life: 2.2, a, b }) : undefined);
      const bursts = () => (f.chain ?? []).forEach((s, i) => later(g, i * (p >= 6 ? .12 : .3), () => { if (g.foes.includes(s)) segmentBurst(c, s, i); }));
      pair(p, turn, head, bursts);
      if (p >= 7) later(g, 1.2, () => run(c, farSocket(g, f), .5, (a, b) => tether(g, 'shock', { life: 2, a, b })));
      if (p >= 8) { for (let i = 1; i <= 2; i++) run(c, pick(g, sockets(g)), .3); tether(g, 'shock', { life: 3 }); later(g, 1, () => (f.chain ?? []).forEach((s, i) => { if (g.foes.includes(s)) segmentBurst(c, s, i); })); }
    },
  },

  'Prism Cathedral': {
    every: tempo(3.4, 2.4),
    init(c) { keepPlates(c, c.g.level >= 8 ? 3 : 1, i => ({ orbit: .14, spin: c.g.level >= 6 ? 1.9 : 1, angle: i * 2.1, len: .13, dy: 0, icon: FX.pane }), 'pane'); },
    tick(c, dt, p) {
      flight(c, dt, p >= 3 ? 1 : .6);
      if (p >= 8) flicker(c.f, c.g, 3, 1.3);
    },
    act(c, turn, p) {
      const { g, f } = c;
      const mirror = () => { blink(c, randomAir(g)); decoy(c, { max: p >= 7 ? 3 : p >= 6 ? 2 : 1, life: 4, icon: FX.mirror }); if (p >= 6) decoy(c, { max: p >= 7 ? 3 : 2, life: 4, icon: FX.mirror }); };
      const drop = () => hex(c, { count: p >= 4 ? 2 : 1, where: p >= 4 ? 'upper' : undefined, life: 7 });
      pair(p, turn, mirror, drop);
      // P5: a shattered pane swaps a decoy into the fresh Hex lane.
      const shatter = p >= 5 ? () => { const [h] = hex(c, { life: 7 }); if (h) { const d = decoy(c, { max: 3, at: { x: f.x, y: f.y }, life: 4, icon: FX.mirror }); if (d) blink(c, h); } } : undefined;
      if (turn % 2 === 0) keepPlates(c, p >= 8 ? 3 : p >= 7 ? 2 : 1, i => ({ orbit: .14, spin: p >= 6 ? 1.9 : 1, angle: i * 2.1, len: .13, dy: 0, icon: FX.pane, onBreak: shatter }), 'pane');
      if (turn === 0) for (const w of plates(g, f, 'pane')) w.onBreak = shatter && (() => shatter());
      if (p >= 8) for (let i = decoysOf(g, f).length; i < 3; i++) decoy(c, { max: 3, at: { x: .4 + i * .35, y: .2 + (i % 2) * .16 }, icon: f.def.icon });
    },
  },

  'Blight Furnace': {
    every: tempo(3.6, 2.5),
    act(c, turn, p) {
      const { g, f } = c;
      const heat = () => ring(c, .19, 1, p >= 6 ? .3 : .5, FX.fire);
      const lob = () => { if (p >= 6) for (const dx of [-.22, .22]) aimed(c, { icon: FX.ember, speed: .3, at: { x: ball(g).x + dx, y: ball(g).y } }); else aimed(c, { icon: FX.ember, speed: .3 }); };
      const brood = (splits: number, count = 2) => mites(c, { count, splits, icon: FX.sac, cap: 10 });
      const inhale = () => suck(c, .45, .6, p >= 5 ? () => {
        const at = { x: f.x < .75 ? 1.1 : .4, y: .45 };
        brood(1); sling(g, at); later(g, .25, () => aimed(c, { icon: FX.ember, speed: .34, at }));
      } : undefined);
      if (p === 1) heat();
      else if (p === 2) (turn % 2 ? lob : inhale)();
      else if (p >= 5) { inhale(); if (turn % 2) heat(); else lob(); }
      else { heat(); lob(); }
      if (p >= 4 && turn % 2 === 0) for (const dx of [-.24, .24]) field(g, { x: clamp(f.x + dx, LEFT + .06, RIGHT - .06), y: f.y + .2 }, 'burn', .065, 3, FX.cinder);
      if (p >= 7) { later(g, 1, heat); later(g, 1.3, () => aimed(c, { icon: FX.ember })); if (turn % 2 === 0) brood(2); }
      if (p >= 8) { later(g, .9, () => aimed(c, { count: 6, spread: .26, icon: FX.ember, reticle: false })); brood(1, 3); later(g, 1.5, () => brood(1, 3)); }
    },
  },

  'Rime Conductor': {
    every: tempo(3.4, 2.4),
    act(c, turn, p) {
      const { g, f } = c;
      const links = () => {
        g.tethers = g.tethers.filter(t => t.owner !== f);
        const n = p >= 6 ? 2 : 1;
        for (let i = 0; i < n; i++) tether(g, i % 2 ? 'frost' : turn % 2 ? 'shock' : 'frost', { life: p === 1 ? 5 : 3.4, owner: f });
        // P8: alternating fast Arc lanes and slowing Frost lanes.
        if (p >= 8) for (const [y, kind] of [[.24, 'shock'], [.5, 'frost']] as const) tether(g, kind, { life: 2.6, a: { x: LEFT + .1, y: turn % 2 ? y : .74 - y }, b: { x: RIGHT - .1, y: turn % 2 ? y : .74 - y }, owner: f });
      };
      const bolt = () => aimed(c, { count: p >= 7 ? 5 : p >= 3 ? 3 : 1, spread: p >= 7 ? .14 : .28, icon: FX.frost, slow: true });
      const slowField = () => field(g, live(g) ? ball(g) : randomAir(g), 'chill', .14, 2.6, FX.frost, { pulse: 3 });
      if (p === 1) links();
      else if (p === 2) (turn % 2 ? slowField : bolt)();
      else if (p >= 5) { slowField(); links(); later(g, .5, bolt); }
      else { links(); bolt(); }
      if (p >= 4 && turn % 2 === 0) for (const x of [.42, 1.08]) field(g, { x, y: .64 }, 'chill', .11, 4, FX.frost);
      if (p >= 6) heal(c, .02);
      if (p >= 7) { later(g, 1.2, () => heal(c, .02)); for (const x of [.55, .95]) field(g, { x, y: .42 }, 'chill', .15, 2.4, FX.frost); }
      if (p >= 8) for (let i = 1; i <= 2; i++) later(g, i * .8, () => heal(c, .025));
    },
  },

  'Iron Centipede': {
    every: tempo(3.6, 2.5),
    init(c) { this.act!(c, -1, c.g.level); },
    tick(c, dt, p) {
      if (p >= 7) for (const o of c.g.foes) if (o.mite && o.owner === c.f) { o.vx += Math.sin(c.g.time * 2 + o.phase) * dt * .5; }
    },
    act(c, turn, p) {
      const { g, f } = c;
      // P5: a cracked plate sheds armored swarmers inside a static field.
      const shed = p >= 5 ? () => { if (!g.foes.includes(f)) return; field(g, { x: f.x, y: f.y + .1 }, 'static', .12, 2.5, FX.zap, { pulse: 4 }); mites(c, { count: 2, hp: 14, icon: FX.shieldPlate, cap: 9 }); } : undefined;
      keepPlates(c, 1, () => ({ dy: .13, len: .2, hits: 4, icon: FX.shieldPlate, onBreak: shed }), 'front');
      if (turn < 0) return;
      const charge = () => run(c, { x: f.x < .75 ? RIGHT - .14 : LEFT + .14, y: clamp(f.y + (g.rng.next() - .5) * .25, .16, .48) }, p >= 6 ? .7 : p === 1 ? 1.6 : 1.1, p >= 3 ? (a, b) => {
        trail(g, a, b, 'static', FX.zap, 2.2, .055);
        if (p >= 6) trail(g, { x: a.x, y: a.y + .17 }, { x: b.x, y: b.y + .17 }, 'static', FX.zap, 2.2, .055);
      } : undefined);
      const drop = () => field(g, live(g) ? ball(g) : randomAir(g), 'static', .1, 2.6, FX.zap, { pulse: 4 });
      pair(p, turn, charge, drop);
      if (p >= 4 && turn % 2 === 0) for (const y of [.36, .55]) field(g, { x: .75, y }, 'static', .09, 3.5, FX.zap, { pulse: 2.5 });
      if (p >= 7) { mites(c, { count: 2, hp: 14, icon: FX.shieldPlate, cap: 7, speed: .2 }); keepPlates(c, 2, () => ({ dx: .18, dy: 0, angle: Math.PI / 2, len: .12, icon: FX.shieldPlate, onBreak: shed }), 'side'); }
      // P8: two plates break off into parallel rail-dashing segments.
      if (p >= 8) for (const y of [.22, .5]) {
        const x = turn % 2 ? LEFT + .1 : RIGHT - .1, to = turn % 2 ? RIGHT - .1 : LEFT + .1;
        later(g, .8, () => { const seg = plate(c, { free: true, dx: x, dy: y, len: .14, hits: 2, life: 1.6, tag: 'rail', icon: FX.shieldPlate, angle: Math.PI / 2 }); seg.spin = 0; let steps = 0; const move = () => { if (!g.walls.includes(seg)) return; seg.ox += (to - x) / 20; field(g, { x: seg.ox, y }, 'static', .045, 1.5, FX.zap); if (++steps < 20) later(g, .06, move); }; move(); });
      }
    },
  },

  'Hollow Belltower': {
    every: tempo(3.4, 2.3),
    tick(c, dt, p) {
      flight(c, dt, p === 1 ? .5 : .75, .22);
      if (p >= 8) flicker(c.f, c.g, 3.2, 1.2);
    },
    act(c, turn, p) {
      const { g, f } = c;
      const chime = (from: Point = f, count = p >= 6 ? 3 : 1) => { fx(g, from.x, from.y, FX.bell, .09, .35); aimed(c, { from, count, spread: .2, icon: FX.bell, speed: .34 }); };
      const echo = () => decoy(c, { max: p >= 7 ? 3 : p >= 4 ? 2 : 1, life: 5, at: { x: .35 + g.rng.next() * .8, y: .14 + g.rng.next() * .1 }, icon: FX.ghost });
      const pull = () => suck(c, .4, .5, p >= 5 ? () => {
        const d = decoysOf(g, f)[0] ?? echo();
        const at = { x: .75, y: .5 };
        sling(g, at, .8); if (d) later(g, .2, () => aimed(c, { from: d, count: 3, spread: .2, icon: FX.bell, at, speed: .36 }));
      } : undefined);
      if (p === 1) chime();
      else if (p === 2) (turn % 2 ? pull : () => chime())();
      else { blink(c, randomAir(g)); echo(); chime(); if (p >= 5 && turn % 2) later(g, .5, pull); }
      if (p >= 4) echo();
      // P7: every echo fires in sync.
      if (p >= 7) later(g, .9, () => { for (const d of decoysOf(g, f)) chime(d, 1); chime(f, 1); });
      if (p >= 8) { later(g, 1.5, () => { for (const d of decoysOf(g, f)) chime(d, 3); }); field(g, { x: .75, y: .4 }, 'gravity', .24, 2.5, FX.suction); }
    },
  },

  'Mire Engine': {
    every: tempo(3.6, 2.5),
    act(c, turn, p) {
      const { g, f } = c;
      const slam = () => ring(c, p >= 8 ? .28 : .19, 1, p >= 6 ? .3 : .6);
      const wire = () => {
        // P5: passing through a repair tether feeds allies and seeds a Hex.
        const onPass = p >= 5 ? () => { heal(c, .02); hex(c, { life: 6 }); } : undefined;
        for (let i = 0; i < (p >= 6 ? 2 : 1); i++) tether(g, 'repair', { life: 3.5, owner: f, onPass });
      };
      const drop = () => hex(c, { where: p >= 4 ? 'upper' : undefined, count: p >= 4 ? 2 : 1 });
      if (p === 1) slam();
      else if (p === 2) (turn % 2 ? drop : wire)();
      else { heal(c, .02); wire(); if (turn % 2 === 0) slam(); else drop(); }
      if (p >= 4 && turn % 2 === 0) drop();
      if (p >= 7) { heal(c, .02); later(g, 1.2, () => heal(c, .02)); const linked = hex(c, { count: 2 }); if (linked.length === 2) tether(g, 'repair', { life: 3, a: linked[0], b: linked[1], owner: f }); }
      if (p >= 8) { const flood = hex(c, { count: 3, life: 6 }); flood.forEach((h, i) => tether(g, 'web', { life: 3, a: h, b: flood[(i + 1) % flood.length], owner: f })); slam(); later(g, 1.4, slam); for (let i = 1; i < 4; i++) later(g, i * .6, () => heal(c, .02)); }
    },
  },

  'Static Matriarch': {
    every: tempo(3.4, 2.3),
    tick(c, dt) { if (!c.f.dashes.length) { c.f.y += (.22 - c.f.y) * dt * .6; c.f.x += Math.sin(c.g.time) * .06 * dt; } },
    act(c, turn, p) {
      const { g, f } = c, splits = p >= 6 ? 1 : 0;
      const tele = p >= 6 ? .65 : p === 1 ? 1.7 : 1.1;
      const swarm = (at: Point, count = 2) => mites(c, { count, at, splits, icon: FX.zap, speed: .8, cap: 10 });
      // P5: a popped pod bursts swarmers along her dash line.
      const pop = p >= 5 ? (at: Point) => { swarm(at); swarm({ x: (at.x + f.x) / 2, y: (at.y + f.y) / 2 }); } : undefined;
      const sting = () => {
        const to = farSocket(g, f);
        g.tethers.push({ a: f, b: to, life: tele, kind: 'aim', at: 99999 });
        if (p >= 3) swarm(f);
        run(c, to, tele);
      };
      const pod = () => hex(c, { count: p >= 4 ? 2 : 1, icon: FX.egg, onPop: pop });
      pair(p, turn, sting, pod);
      if (p >= 7) later(g, tele + .4, () => run(c, randomAir(g), .4));
      // P8: chained dashes while the sacs burst.
      if (p >= 8) { later(g, tele + .9, () => run(c, farSocket(g, f), .35)); later(g, tele + 1.4, () => { run(c, farSocket(g, f), .3); for (const h of g.hexes.filter(x => x.icon === FX.egg).slice(0, 2)) mites(c, { count: 3, at: h, splits: 2, icon: FX.zap, speed: .8, cap: 12 }); }); }
    },
  },

  'Mirror Golem': {
    every: tempo(3.6, 2.5),
    init(c) { plate(c, { dy: .13, len: .2, hits: 4, tag: 'front', icon: FX.plate }); },
    tick(c) { if (c.g.level >= 7) for (const w of plates(c.g, c.f, 'orbit')) w.flicker = true; },
    act(c, turn, p) {
      const { g, f } = c;
      const burst = () => ring(c, .19, 1, p >= 6 ? .3 : .6);
      // P5: hitting a decoy shield moves the monolith and snaps a wire across the ball.
      const shieldDecoy = () => {
        const d = decoy(c, { max: p >= 6 ? 2 : 1, at: { x: .35 + g.rng.next() * .8, y: .38 + (p >= 4 ? .12 : 0) }, life: 5, hp: 8, icon: FX.mirror });
        if (d && p >= 5) d.mem.snap = 1;
      };
      const rotate = () => { for (const w of plates(g, f, 'front')) { w.angle += .7; w.oy = .13; } };
      keepPlates(c, p >= 7 ? 0 : 1, () => ({ dy: .13, len: .2, hits: 4, angle: p >= 2 && turn % 2 ? .6 : 0 }), 'front');
      if (p === 1) burst();
      else if (p === 2) (turn % 2 ? shieldDecoy : rotate)();
      else { burst(); shieldDecoy(); }
      if (p >= 3) {
        g.tethers = g.tethers.filter(t => t.owner !== f);
        const w = g.walls.find(x => x.owner === f);
        for (let i = 0; i < (p >= 6 ? 2 : 1); i++) tether(g, 'mirror', { life: 3, a: w ? { x: (w.x1 + w.x2) / 2, y: (w.y1 + w.y2) / 2 } : f, b: farSocket(g, f), owner: f });
      }
      if (p >= 7) keepPlates(c, 3, i => ({ orbit: .15, spin: 1.3, angle: i * 2.1, len: .13, dy: 0, hits: 6 }), 'orbit');
      if (p >= 8) { flickerNow(f); tether(g, 'mirror', { life: 3, a: { x: LEFT + .1, y: .42 }, b: { x: RIGHT - .1, y: .42 }, owner: f }); later(g, 1.3, burst); }
    },
  },

  'Frost Maw': {
    every: tempo(3.6, 2.5),
    tick(c, _dt, p) {
      const { g, f } = c;
      // Icy gill vents radiate a slowing aura.
      if ((f.mem.aura ?? 0) <= g.time) { f.mem.aura = g.time + .5; field(g, f, 'chill', p >= 6 ? .2 : .13, .55, FX.frost, { follow: f }); }
    },
    act(c, turn, p) {
      const { g, f } = c;
      const lunge = (tele = p >= 6 ? .7 : p === 1 ? 1.7 : 1.15) => run(c, { x: f.x < .75 ? 1.15 : .35, y: clamp(live(g) && p >= 5 ? ball(g).y : .18 + g.rng.next() * .3, .16, .52) }, tele, p >= 3 ? (a, b) => trail(g, a, b, 'chill', FX.frost, 3, p >= 6 ? .095 : .07) : undefined);
      const gulp = () => { heal(c, p >= 7 ? .03 : .015); suck(c, p >= 4 ? .55 : .42, p >= 7 ? .4 : .6, p >= 5 ? () => { sling(g, { x: 1.5 - f.x, y: .35 }, .9); lunge(.5); } : undefined); };
      if (p === 1) lunge();
      else if (p === 2) (turn % 2 ? gulp : () => lunge())();
      else if (p >= 5) { if (live(g)) field(g, ball(g), 'chill', .14, 1.5, FX.frost); later(g, .5, gulp); later(g, 1.6, () => lunge()); }
      else { lunge(); later(g, 1.5, gulp); }
      if (p >= 4 && turn % 2 === 0) for (const x of [.42, 1.08]) field(g, { x, y: .64 }, 'chill', .11, 4, FX.frost);
      if (p >= 6) later(g, .9, () => run(c, { x: 1.5 - f.x, y: .5 }, .45, (a, b) => trail(g, a, b, 'chill', FX.frost, 2.5)));
      if (p >= 7) { heal(c, .02); later(g, 2.2, gulp); }
      if (p >= 8) { later(g, 2.6, () => lunge(.35)); later(g, 3, () => { heal(c, .03); suck(c, .6, .3, () => sling(g, { x: .75, y: 1 }, 1.1)); }); }
    },
  },

  'Spore Relay': {
    every: tempo(3.4, 2.3),
    init(c) { plate(c, { dy: .13, len: .18, hits: 4, tag: 'front' }); },
    act(c, turn, p) {
      const { g, f } = c;
      keepPlates(c, 1, () => ({ dy: .13, len: .18, hits: 4 }), 'front');
      const orb = (from: Point = f, lanes = p >= 6 ? 2 : 1) => { if (lanes > 1) for (const dx of [-.2, .2]) aimed(c, { from, icon: FX.ember, speed: .3, at: { x: ball(g).x + dx, y: ball(g).y } }); else aimed(c, { from, icon: FX.ember, speed: .3 }); };
      const pod = () => hex(c, { where: p >= 4 ? 'side' : undefined, count: p >= 4 ? 2 : 1 });
      const dish = () => decoy(c, { max: p >= 4 ? 2 : 1, at: { x: g.rng.next() < .5 ? .28 : 1.2, y: .2 + g.rng.next() * .2 }, life: 6, icon: FX.mirror });
      // P3: swap places with a relay dish.
      const swap = () => { const d = decoysOf(g, f)[0] ?? dish(); if (d) { const here = { x: f.x, y: f.y }; blink(c, { x: d.x, y: d.y }); d.x = here.x; d.y = here.y; } };
      if (p === 1) orb();
      else if (p === 2) (turn % 2 ? pod : () => orb())();
      else { swap(); orb(); if (turn % 2) pod(); }
      if (p >= 4) dish();
      // P5: a decoy puffs, then the real dish fires from the other flank.
      if (p >= 5) { const d = decoysOf(g, f)[0]; if (d) { fx(g, d.x, d.y, FX.cloud, .14, .5); later(g, .55, () => { if (!g.foes.includes(f)) return; blink(c, { x: d.x < .75 ? 1.15 : .35, y: f.y }); orb(f, 2); }); } }
      if (p >= 7) keepPlates(c, 2, i => ({ orbit: .15, spin: 1.6, angle: i * Math.PI, len: .12, dy: 0 }), 'orbit');
      // P8: rapid teleports with volley fans and active hazards.
      if (p >= 8) for (let i = 1; i <= 3; i++) later(g, i * .7, () => { if (!g.foes.includes(f)) return; blink(c, randomAir(g)); aimed(c, { count: 4, spread: .24, icon: FX.ember, reticle: false }); if (i === 2) pod(); });
    },
  },

  'Vault Pendulum': {
    every: tempo(3.6, 2.5),
    act(c, turn, p) {
      const { g, f } = c;
      const slam = () => ring(c, p >= 8 ? .3 : .19, 1.2, p >= 6 ? .3 : .6);
      const armor = () => keepPlates(c, 1, () => ({ dy: .13, len: .2, hits: 4 }), 'front');
      const well = (r = p >= 6 ? .2 : .14) => field(g, { x: f.x, y: f.y + .2 }, 'void', r, 2.8, FX.suction, { pulse: 2 });
      const inhale = () => suck(c, .42, .6, p >= 5 ? () => {
        const w = g.walls.find(x => x.owner === f);
        sling(g, w ? { x: (w.x1 + w.x2) / 2, y: (w.y1 + w.y2) / 2 } : { x: .75, y: 1 }, 1);
        fx(g, f.x, f.y, FX.hole, .14);
      } : undefined);
      if (p === 1) slam();
      else if (p === 2) (turn % 2 ? () => well() : armor)();
      else { keepPlates(c, 1, () => ({ dx: .17, dy: .02, angle: Math.PI / 2, len: .16, hits: 4 }), 'side'); armor(); if (p >= 5) { well(); later(g, .5, inhale); } else inhale(); if (turn % 2 === 0) slam(); }
      // P4: squeeze the board toward a tight centre channel.
      if (p >= 4 && turn % 2 === 0) for (const x of [.33, 1.17]) { field(g, { x, y: .46 }, 'gravity', .11, 3, FX.suction); plate(c, { free: true, dx: x < .75 ? .48 : 1.02, dy: .5, angle: Math.PI / 2, len: .12, hits: 4, life: 3.5, tag: 'squeeze' }); }
      if (p >= 7) { keepPlates(c, 2, i => ({ dx: i ? -.17 : .17, dy: .02, angle: Math.PI / 2, len: .16, hits: 4 }), 'side'); for (const x of [.6, .9]) field(g, { x, y: .42 }, 'gravity', .16, 2.2, FX.suction); }
      if (p >= 8) { later(g, 1, slam); later(g, 1.3, inhale); later(g, 2, slam); for (const w of g.walls) if (w.owner === f) w.hits = Math.max(w.hits, 6); }
    },
  },
};
function flickerNow(f: Foe): void { f.hidden = 1; }
