/** World 3 enemies, the Shattered Relay. Three or four archetypes each, as written in the World 3 addendum. */
import { FX } from './data';
import { LEFT, RIGHT, TOP, FLOOR, ball, clamp, dist, fx, knock, later, live, setBall, sockets, type Foe, type Game } from './core';
import { ARMOR } from './armor';
import { aimed, blink, dash, decoy, field, heal, laneEnd, mites, nudge, pick, plate, plates, ring, sling, suck, tether, trail, type Brain, type Ctx } from './moves';
import { adds, alive, allies, around, beam, bond, flipped, leash, towards, ward } from './relay';

export const drift = ({ g, f }: Ctx, dt: number, w = .13, h = .05) => {
  if (f.dashes.length) return;
  f.mem.t = (f.mem.t ?? f.phase) + dt;
  f.x = clamp(f.x + Math.cos(f.mem.t * 1.4) * w * 1.4 * dt, LEFT + .05, RIGHT - .05); f.y = clamp(f.y + Math.cos(f.mem.t * 2.8) * h * 2.8 * dt, TOP + .035, FLOOR);
  if ((f.mem.dust = (f.mem.dust ?? 0) - dt) <= 0) { f.mem.dust = .3; fx(g, f.x, f.y, FX.hover, .03, .35); }
};
const farSocket = (g: Game, f: Foe) => { const far = sockets(g).filter(s => dist(s, f) > .3); return pick(g, far.length ? far : sockets(g)); };
/** Counts bounces of the ball, whatever it bounced off. */
export const bounced = ({ g, f }: Ctx) => { const n = g.ballState.bounces ?? 0, was = f.mem.bounces ?? n; f.mem.bounces = n; return n > was; };

export const ENEMY3_BRAINS: Record<string, Brain> = {
  /* ------------------------------------------------ Clockwork Vault */
  'Pendulum Blade': {
    init(c) { c.f.mem.cx = c.f.x; plate(c, { dy: .066, len: .1, hits: 3, icon: FX.plate }); },
    tick(c, dt) {
      const { g, f } = c, beat = 1.5;
      if (f.vx * f.vx + f.vy * f.vy > .02) { f.mem.cx += f.vx * dt; return; }
      f.mem.t = (f.mem.t ?? 0) + dt;
      const a = Math.sin(f.mem.t * Math.PI / beat), side = Math.cos(f.mem.t * Math.PI / beat) > 0 ? 1 : -1;
      f.x = clamp(f.mem.cx + a * .2, LEFT + .05, RIGHT - .05); f.y += (.24 + (1 - a * a) * .07 - f.y) * Math.min(1, dt * 3);
      if (side === f.mem.side || f.mem.side === undefined) { f.mem.side = side; return; }
      // Top of the swing: a tick, and a shard shaken loose.
      f.mem.side = side; fx(g, f.x, f.y - .05, FX.clock, .06, .3); fx(g, f.x, f.y, FX.slash, .1, .3);
      aimed(c, { at: { x: f.x, y: 1 }, speed: .26, icon: FX.shard, reticle: false });
    },
    ballHit(c) { nudge(c, .5); },
  },
  'Ratchet Cog': {
    every: 4.4,
    init(c) { for (let i = 0; i < 2; i++) plate(c, { orbit: .075, spin: 1.1, angle: i * Math.PI, len: .07, dy: 0, hits: 3, icon: FX.gear }); },
    act(c) { const { g, f } = c, b = ball(g), wall = { x: b.x < .735 ? LEFT : RIGHT, y: clamp(f.y, .2, .55) }; if (live(g) && dist(f, b) < .45) leash(c, { to: wall, life: 1.2 }); },
    // Teeth throw the ball off at a square angle, never straight back.
    ballHit(c) { const { g, f } = c, b = ball(g), a = towards(f, b), step = Math.PI / 4, turn = Math.round(a / step) * step + (f.mem.way = -(f.mem.way ?? 1)) * .35; setBall(g, { vx: Math.cos(turn) * .95, vy: Math.sin(turn) * .95 }); fx(g, (b.x + f.x) / 2, (b.y + f.y) / 2, FX.zap, .08, .3); },
  },
  'Escapement Beetle': {
    init(c) { if (c.f.mem.twin) return; const mate = c.spawn(c.f.def, c.f.x + .12, c.f.y); mate.mem.twin = 1; mate.hp = mate.maxHp = Math.ceil(c.f.maxHp * .7); },
    tick(c, dt) {
      const { g, f } = c;
      drift(c, dt);
      if (flipped(c) && live(g) && !f.dashes.length) dash(c, { x: f.x + clamp(ball(g).x - f.x, -.22, .22), y: f.y + clamp(ball(g).y - f.y, -.12, .12) }, .4, { graze: true });
    },
  },
  'Vault Tumbler': {
    every: 5,
    init(c) { plate(c, { orbit: .085, spin: .5, len: .12, dy: 0, hits: 4, icon: FX.plate }); },
    act(c) { const { g, f } = c; field(g, f, 'void', .15, 2.4, FX.pin, { follow: f }); mites(c, { count: 2, hp: 8, icon: FX.pin, cap: 6 }); },
    ballHit(c) { nudge(c, .4); },
  },
  'Mainspring Turret': { ballHit(c) {
    const { g, f } = c;
    nudge(c, .85);
    f.mem.wind = (f.mem.wind ?? 0) + 1;
    fx(g, f.x, f.y, FX.suction, .08 + f.mem.wind * .03, .4);
    if (f.mem.wind < 2) return;
    f.mem.wind = 0; later(g, .5, () => { if (alive(g, f)) aimed(c, { icon: FX.bolt, speed: .5 }); });
  } },
  'Chime Acolyte': {
    every: 5,
    act(c) {
      const { g, f } = c, [a, b] = allies(g, f);
      field(g, f, 'haste', .13, 2.2, FX.sound, { follow: f, pulse: 4 });
      for (const o of [a, b]) if (o) o.timer -= .8;
      if (!a || !b || a.bond || b.bond) return;
      bond(a, b); tether(g, 'web', { a, b, life: 999, owner: f });
    },
    // One good bump and the thread goes slack.
    ballHit(c) { const { g, f } = c; for (const t of g.tethers) if (t.owner === f) t.life = 0; for (const o of g.foes) o.bond = undefined; nudge(c, .5); },
    death({ g }) { for (const o of g.foes) o.bond = undefined; },
  },

  /* --------------------------------------------------- Mirror Prism */
  'Shard Wisp': {
    every: 3.4,
    init(c) { c.f.mem.lane = c.f.x < .735 ? -1 : 1; },
    tick(c, dt) { drift(c, dt, .07); },
    act(c) { const { g, f } = c; f.mem.lane = -(f.mem.lane ?? 1); blink(c, { x: .735 + f.mem.lane * .3, y: .2 + g.rng.next() * .22 }); if (f.turn % 2) dash(c, { x: f.x - f.mem.lane * .2, y: f.y + .15 }, .7, { graze: true }); },
    ballHit(c) { decoy(c, { max: 1, at: { x: 1.47 - c.f.x, y: c.f.y }, hp: 1, life: 1, icon: FX.shard }); },
  },
  'Kaleido-Moth': {
    every: 4.6,
    tick(c, dt) { drift(c, dt, .18, .06); },
    act(c) {
      const { g, f } = c;
      field(g, { x: f.x, y: f.y + .17 }, 'flip', .11, 3, FX.moth);
      if (f.turn % 2) heal(c, .1, false, false); else decoy(c, { max: 1, at: { x: 1.47 - f.x, y: f.y }, life: 3 });
    },
  },
  'Stained Sentinel': {
    every: 4.2,
    init(c) { plate(c, { dy: .075, len: .17, hits: 4, glass: true, icon: FX.pane, onBreak: () => fx(c.g, c.f.x, c.f.y, FX.web, .14, .8) }); },
    act(c) { const { g, f } = c; if (plates(g, f).length) aimed(c, { icon: FX.shard, speed: .3 }); },
    ballHit(c) { nudge(c, .7); },
  },
  'Refraction Slime': {
    tick(c) {
      const { g, f } = c, mate = f.chain?.[0];
      if (!f.mem.split && f.hp <= f.maxHp * .6) {
        f.mem.split = 1; f.size = .075;
        const hp = Math.max(4, Math.ceil(f.hp * .6)), other = c.spawn(f.def, clamp(f.x + .18, LEFT + .06, RIGHT - .06), f.y);
        Object.assign(other, { hp, size: .075, chain: [f] }); other.maxHp = f.maxHp = Math.max(hp, f.hp); other.mem.split = 1; f.chain = [other]; f.mem.lead = 1;
        for (const o of [f, other]) fx(g, o.x, o.y, FX.ring, .1);
        return;
      }
      if (!f.mem.lead || !mate || !alive(g, mate) || !bounced(c)) return;
      [f.x, mate.x] = [mate.x, f.x]; [f.y, mate.y] = [mate.y, f.y];
      fx(g, f.x, f.y, FX.trail, .07, .25); fx(g, mate.x, mate.y, FX.trail, .07, .25);
    },
  },
  'Lens Seeker': {
    every: 3.8,
    act(c) { const { g, f } = c; if (f.turn % 3 === 2) { blink(c); return; } beam(c, { to: { x: ball(g).x, y: Math.min(.8, ball(g).y) }, bends: 1, tele: 1 }); },
  },
  'Glass Bell': { ballHit(c) {
    const { g, f } = c;
    nudge(c, .8);
    fx(g, f.x, f.y, FX.sound, .12, .4);
    field(g, { x: f.x, y: f.y }, 'haste', .16, 3, FX.bell, { follow: f, pulse: 5 });
    heal(c, .06, false, false);
  } },

  /* ----------------------------------------------------- Deep Relay */
  'CRT Gremlin': {
    every: 3.6,
    // A burst of static on its face, then the bolt.
    act(c) { const { g, f } = c; f.icon = '2B1B'; fx(g, f.x, f.y, FX.pixel, .09, .5); if (f.turn % 3 === 2) decoy(c, { max: 1, life: 2.5 }); later(g, .55, () => { f.icon = undefined; if (alive(g, f)) aimed(c, { icon: FX.pixel, speed: .4 }); }); },
    ballHit(c) { nudge(c, .75); },
  },
  'Cable Serpent': {
    every: 3.8,
    init(c) { const tail = c.spawn(c.f.def, c.f.x, c.f.y); Object.assign(tail, { mite: true, hp: 10, maxHp: 10, icon: FX.link, owner: c.f, mem: { tail: 1 } }); c.f.chain = [tail]; tether(c.g, 'ink', { a: c.f, b: tail, life: 999, owner: c.f, follow: true }); },
    tick({ g, f }, dt) {
      const tail = f.chain?.[0];
      if (!tail || !alive(g, tail)) { if (tail) { f.chain = []; for (const t of g.tethers) if (t.owner === f && t.kind === 'ink') t.life = 0; } return; }
      const d = dist(tail, f) || 1; if (d > .13) { tail.x += (f.x - tail.x) / d * (d - .13) * Math.min(1, dt * 9); tail.y += (f.y - tail.y) / d * (d - .13) * Math.min(1, dt * 9); }
    },
    act(c) { dash(c, farSocket(c.g, c.f), 1, { done: () => leash(c, { life: .7, reach: .35 }) }); },
  },
  'Heat-Sink Brute': {
    init(c) { plate(c, { dx: -.075, dy: 0, angle: Math.PI / 2, len: .1, hits: 3, icon: FX.plate }); plate(c, { dx: .075, dy: 0, angle: Math.PI / 2, len: .1, hits: 3, icon: FX.plate }); },
    ballHit(c) {
      const { g, f } = c;
      nudge(c, .7);
      f.mem.hot = g.time < (f.mem.cool ?? 0) ? (f.mem.hot ?? 0) + 1 : 1; f.mem.cool = g.time + 4;
      fx(g, f.x, f.y, FX.heat, .06 + .02 * f.mem.hot, .5);
      if (f.mem.hot >= 2) { f.mem.hot = 0; field(g, f, 'slow', .22, 3.2, FX.heat, { follow: f, pulse: 3 }); }
    },
  },
  'Packet Drone': {
    every: 4.4,
    tick(c, dt) { drift(c, dt, .2, .04); },
    act(c) { const { f } = c; if (f.turn % 2) { mites(c, { count: 2, hp: 6, icon: FX.packet, cap: 6, speed: .15 }); for (const m of adds(c.g, f)) m.vy += .25; } else aimed(c, { icon: FX.packet, speed: .3 }); },
  },
  'Fuse Imp': {
    every: 3.2,
    act(c) { const { g, f } = c, to = laneEnd(g, f), mid = { x: (f.x + to.x) / 2, y: f.y + (f.turn % 2 ? .14 : -.14) }; dash(c, mid, .7, { graze: true }); dash(c, to, .12, { graze: true }); },
    tick(c) {
      const { g, f } = c;
      // Backed against a wall with the ball close: it goes off.
      const cornered = f.x < LEFT + .1 || f.x > RIGHT - .1 || f.y < .16;
      if (cornered && live(g) && dist(f, ball(g)) < .17 && (f.mem.pop ?? 0) <= g.time && !f.dashes.length) { f.mem.pop = g.time + 4; ring(c, .15, .8, .45, FX.zap); later(g, .5, () => { if (alive(g, f)) blink(c); }); }
    },
    death(c) { if (!c.f.mite) mites(c, { count: 2, hp: 5, icon: FX.zap, speed: .7 }); },
  },
  'Patch Node': {
    every: 4.8,
    act(c) {
      const { g, f } = c, held = g.tethers.filter(t => t.owner === f && t.kind === 'repair');
      if (held.length) { for (const t of held) ward(g, t.b as Foe, 1); return; }
      const mates = allies(g, f).slice(0, 2);
      if (!mates.length) { mites(c, { count: 1, hp: 10, icon: FX.data, cap: 4 }); return; }
      for (const o of mates) {
        ward(g, o, 2); tether(g, 'repair', { a: f, b: o, life: 999, owner: f, follow: true });
        // Run the ball through the cable to cut it.
        const cable = g.tethers.at(-1)!; cable.onPass = () => { cable.life = 0; o.ward = 0; fx(g, o.x, o.y, FX.zap, .1, .4); };
      }
    },
    death({ g }) { for (const o of g.foes) o.ward = 0; },
  },

  /* --------------------------------------------------- Astral Arcade */
  'Comet Skater': {
    every: 3.4,
    tick(c, dt) { drift(c, dt, .08); },
    act(c) { const { g, f } = c, from = { x: f.x, y: f.y }; dash(c, { x: 1.47 - f.x + (g.rng.next() - .5) * .15, y: f.y < .33 ? .52 : .17 }, 1, { speed: 1.7, graze: true, done: () => { trail(g, from, { x: f.x, y: f.y }, 'burn', FX.ember, 1.3, .035); aimed(c, { icon: FX.star, speed: .3 }); } }); },
  },
  'Orbit Bumper': {
    every: 5.5,
    tick({ g, f }, dt) {
      if (!live(g)) return;
      // Its pull goes sideways, so a passing ball curves round it instead of falling in.
      const b = ball(g), d = dist(f, b) || 1;
      if (d > .27) return;
      const nx = (b.x - f.x) / d, ny = (b.y - f.y) / d, way = b.vx * -ny + b.vy * nx >= 0 ? 1 : -1, v = Math.hypot(b.vx, b.vy);
      const vx = b.vx + (-ny * way * 1.1 - nx * 1.3) * dt, vy = b.vy + (nx * way * 1.1 - ny * 1.3) * dt, k = v / (Math.hypot(vx, vy) || 1);
      setBall(g, { vx: vx * k, vy: vy * k });
      if ((f.mem.ring ?? 0) <= g.time) { f.mem.ring = g.time + .5; const p = around(f, g.time * 3, .16); fx(g, p.x, p.y, FX.hover, .04, .5); }
    },
    act(c) { heal(c, .08, false, false); },
    ballHit(c) { nudge(c, .85); },
  },
  'Satellite Pod': {
    every: 4,
    tick(c, dt) {
      const { f } = c, home = { x: f.phase < 3 ? LEFT + .16 : RIGHT - .16, y: .2 };
      f.x += (home.x - f.x) * dt * .6; f.y += (home.y + Math.sin(c.g.time + f.phase) * .04 - f.y) * dt * .8;
    },
    act(c) { const { g, f } = c; if (!live(g)) return; tether(g, 'aim', { a: f, b: ball(g), life: .9, owner: f }); later(g, .9, () => { if (alive(g, f)) aimed(c, { icon: FX.star, speed: .5 }); }); },
  },
  'Stardust Mite': {
    every: 3,
    act(c) { if (!c.f.mem.apart) dash(c, laneEnd(c.g, c.f), .8, { graze: true }); },
    ballHit(c) {
      const { g, f } = c;
      if (f.mem.apart || f.hp <= 0) return;
      // Three motes fly out. Leave any of them alone and it pulls itself together.
      f.mem.apart = g.time + 4.5; f.hidden = 99; f.dashes = [];
      mites(c, { count: 3, hp: 5, icon: FX.star, speed: .9, cap: 12 });
      fx(g, f.x, f.y, FX.flash, .16);
    },
    tick({ g, f }) {
      if (!f.mem.apart) return;
      const left = adds(g, f);
      if (!left.length) { f.mem.apart = 0; f.hidden = 0; f.hp = 0; return; }
      if (g.time < f.mem.apart) { for (const m of left) knock(m, (f.x - m.x) * .01, (f.y - m.y) * .01); return; }
      g.foes = g.foes.filter(o => !left.includes(o));
      Object.assign(f, { x: left[0].x, y: left[0].y, hidden: 0 }); f.mem.apart = 0; fx(g, f.x, f.y, FX.flash, .12);
    },
  },
  'Void Well': {
    every: 4.6,
    init(c) { for (let i = 0; i < 2; i++) plate(c, { orbit: .09, spin: .7, angle: i * Math.PI, len: .09, dy: 0, hits: 3 }); },
    act(c) { const { g, f } = c; field(g, f, 'gravity', .24, 1.6, FX.suction, { follow: f }); later(g, 1.1, () => { if (alive(g, f)) suck(c, .2, .35, () => sling(g, { x: ball(g).x < .735 ? RIGHT : LEFT, y: f.y + .05 }, 1)); }); },
  },
  'Token Mimic': {
    init(c) { c.f.mem.shy = 1; },
    every: 3.2,
    tick(c) {
      const { g, f } = c;
      if (!f.mem.shy) return;
      f.vx = f.vy = 0;
      if ((f.mem.glint ?? 0) <= g.time) { f.mem.glint = g.time + 1.2; fx(g, f.x + .02, f.y - .02, FX.flash, .04, .3); }
      if (live(g) && dist(f, ball(g)) < .15) { f.mem.shy = 0; f.icon = FX.sprung; ring(c, .17, 1.1, .2); }
    },
    act(c) { const { f } = c; if (f.mem.shy) return; aimed(c, { icon: FX.coin, speed: .4 }); if (f.turn % 4 === 3) { f.mem.shy = 1; f.icon = undefined; blink(c); } },
    ballHit(c) { c.f.mem.shy = 0; c.f.icon = FX.sprung; nudge(c, .9); },
  },
};

// A whole pane turns most of a blow aside; Kinetic is what cracks it.
ARMOR['Stained Sentinel'] = (g, foe, type, from) => { const [w] = g.walls.filter(o => o.owner === foe); if (!w || !from || from.y < foe.y) return 1; if (type === 'Kinetic') w.hits--; return .5; };
