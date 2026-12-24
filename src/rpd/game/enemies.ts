/** Regular enemies, as written in the design doc's rosters. World 2 enemies blend two archetypes. */
import { FX } from './data';
import { ARMOR } from './armor';
import { ball, clamp, dist, freeSockets, fx, live, shoot, sockets, LEFT, RIGHT, FLOOR, type Game, type Point } from './core';
import { aimed, blink, dash, decoy, field, heal, hex, laneEnd, mites, nudge, pick, plate, plates, sling, speedOf, suck, tether, type Brain, type Ctx } from './moves';

const predicted = (g: Game): Point => { const b = ball(g); return { x: clamp(b.x + b.vx * .6, LEFT, RIGHT), y: clamp(b.y + b.vy * .45, .12, .8) }; };
/** A figure-eight around the spawn point. */
function eight({ g, f }: Ctx, dt: number, w = .12, h = .05): void {
  f.mem.t = (f.mem.t ?? f.phase) + dt;
  f.x = clamp(f.x + Math.cos(f.mem.t * 1.5) * w * 1.5 * dt, LEFT + .05, RIGHT - .05);
  f.y = clamp(f.y + Math.cos(f.mem.t * 3) * h * 3 * dt, .12, FLOOR);
  if ((f.mem.trail = (f.mem.trail ?? 0) - dt) <= 0) { f.mem.trail = .25; fx(g, f.x, f.y, FX.hover, .03, .4); }
}
function zap({ g, f, damageBall }: Ctx, reach: number): void {
  fx(g, f.x, f.y, FX.zap, .08);
  if (!live(g) || dist(f, ball(g)) > reach) return;
  g.tethers.push({ a: { x: f.x, y: f.y }, b: ball(g), life: .2, kind: 'shock', at: g.time + 9, owner: f });
  damageBall(g);
}
const front = (at: { y: number } | undefined, y: number) => !!at && at.y > y + .02;

export const ENEMY_BRAINS: Record<string, Brain> = {
  'Tin Bumper': { ballHit(c) {
    const { g, f } = c, double = g.time - f.lastHit <= 1 && g.time - f.lastHit > .2;
    nudge(c, .8);
    if (double) { fx(g, f.x, f.y - .06, FX.double, .11, .5); f.hp -= 6; }
  } },
  'Chalk Goblin': {
    every: 2.5,
    act(c) { field(c.g, { x: c.f.x, y: c.f.y }, 'slow', .14, 2.3, FX.field, { follow: c.f, pulse: 3 }); },
    ballHit(c) { nudge(c, .55); },
  },
  'Gnat Drone': {
    every: 3.5,
    tick(c, dt) {
      const { g, f } = c;
      eight(c, dt);
      // Side-steps shots rising from below.
      if (g.shots.some(s => s.damage && s.vy < 0 && s.y > f.y && s.y - f.y < .15 && Math.abs(s.x - f.x) < .05) && (f.mem.dodge ?? 0) <= g.time) {
        f.mem.dodge = g.time + 1.5; f.x = clamp(f.x + (g.rng.next() < .5 ? -.12 : .12), LEFT + .05, RIGHT - .05); fx(g, f.x, f.y, FX.trail, .07);
      }
    },
    act(c) { zap(c, .3); },
  },
  'Hex Weaver': {
    every: 6,
    act(c) { for (const h of hex(c, { life: 12 })) fx(c.g, h.x, h.y, FX.web, .12, 1.2); },
    death({ g, f }) { g.hexes = g.hexes.filter(h => h.owner !== f); },
  },
  'Pebble Spitter': { every: 3.4, act(c) { aimed(c, { at: predicted(c.g), speed: .3, icon: FX.glob }); } },
  'Gulper Toad': { every: 4.5, act(c) { suck(c, .3, .6); } },
  'Coil Beetle': {
    init(c) { plate(c, { dy: .065, len: .11, hits: 4, icon: FX.plate }); },
    ballHit(c, ny) { if (ny < .5) for (const w of plates(c.g, c.f)) w.hits -= 2; nudge(c, .45); },
  },
  'Mite Pod': { death(c) { fx(c.g, c.f.x, c.f.y, FX.ring, .14); if (!c.f.mite) mites(c, { count: 2, hp: 8 }); } },
  'Mending Urn': { every: 5, act(c) { if (heal(c, .2)) fx(c.g, c.f.x, c.f.y, FX.mend, .12, .8); } },
  'Rail Hound': { every: 4, act(c) { dash(c, laneEnd(c.g, c.f), 1.2, { graze: true }); } },
  'Glass Wisp': { every: 4.5, act(c) { const old = { x: c.f.x, y: c.f.y }; blink(c); decoy(c, { at: old }); } },
  'Wire Tick': {
    tick({ g, f }) {
      if (g.tethers.some(t => t.owner === f && t.follow)) return;
      const anchor = [...sockets(g)].filter(s => dist(s, f) > .12).sort((a, b) => dist(a, f) - dist(b, f))[0];
      tether(g, 'shock', { life: 999, a: f, b: anchor, owner: f, follow: true });
    },
  },

  'Amp Turret': { ballHit(c) {
    const { g, f } = c;
    nudge(c, .8);
    f.mem.bounces = (f.mem.bounces ?? 0) + 1;
    fx(g, f.x, f.y, FX.ring, .06 + f.mem.bounces * .04, .3);
    if (f.mem.bounces >= 2) { f.mem.bounces = 0; aimed(c, { icon: FX.zap, speed: .3 }); }
  } },
  'Chitin Plate': {
    every: 3,
    init(c) { plate(c, { dy: .07, len: .13, hits: 4, sweep: .05 }); },
    act(c) { field(c.g, c.f, 'slow', .15, 2.8, FX.field, { follow: c.f }); if (!plates(c.g, c.f).length && c.f.turn % 3 === 2) plate(c, { dy: .07, len: .13, hits: 4, sweep: .05 }); },
    ballHit(c) { nudge(c, .65); },
  },
  'Haze Moth': {
    every: 4,
    tick(c, dt) { eight(c, dt, .16, .07); if (c.g.rng.next() < dt * 2) fx(c.g, c.f.x, c.f.y, FX.flash, .04, .25); },
    act(c) { decoy(c, { max: 2, at: { x: c.f.x, y: c.f.y }, life: 3.5, icon: FX.field }); blink(c, { x: clamp(c.f.x + (c.g.rng.next() - .5) * .4, LEFT + .1, RIGHT - .1), y: c.f.y }); },
  },
  'Canker Brood': {
    every: 5.5,
    act(c) { hex(c, { life: 10 }); },
    death(c) { if (!c.f.mite) mites(c, { count: 2, hp: 12 }); },
  },
  'Leech Coil': {
    tick(c) {
      const { g, f } = c;
      if (g.tethers.some(t => t.owner === f && t.follow)) return;
      const peg = [...sockets(g)].filter(s => dist(s, f) > .14).sort((a, b) => dist(a, f) - dist(b, f))[0];
      tether(g, 'leech', { life: 999, a: f, b: peg, owner: f, follow: true, onPass: () => suck(c, .8, .4, () => sling(g, { x: g.rng.next() < .5 ? .3 : 1.2, y: .9 }, 1)) });
    },
  },
  'Glacier Ram': {
    every: 4.2,
    act(c) { dash(c, laneEnd(c.g, c.f), 1.2); c.f.mem.ram = 1; },
    tick(c) {
      const { g, f } = c;
      if (!f.dashes.length) { f.mem.ram = 0; return; }
      for (const ally of g.foes) if (ally !== f && ally.hp < ally.maxHp && dist(ally, f) < .1 && (ally.mem.ramHeal ?? 0) <= g.time) {
        ally.mem.ramHeal = g.time + 2; ally.hp = Math.min(ally.maxHp, ally.hp + Math.ceil(ally.maxHp * .1)); fx(g, ally.x, ally.y, FX.heal, .09, .7);
      }
    },
    ballHit(c) { nudge(c, .8); },
  },
  'Kiln Beetle': {
    init(c) { plate(c, { dy: .065, len: .11, hits: 3, icon: FX.shieldPlate }); plate(c, { dx: -.065, dy: 0, angle: Math.PI / 2, len: .08, hits: 2, tag: 'side', icon: FX.shieldPlate }); plate(c, { dx: .065, dy: 0, angle: Math.PI / 2, len: .08, hits: 2, tag: 'side', icon: FX.shieldPlate }); },
    ballHit(c, ny) {
      const { g, f } = c;
      if (ny > .5) nudge(c, 1.1);
      else { nudge(c, .5); const w = g.walls.find(x => x.owner === f); if (w) w.hits = 0; }
    },
  },
  'Spool Runner': {
    every: 3.8,
    act(c) {
      const { g, f } = c, from = [...sockets(g)].sort((a, b) => dist(a, f) - dist(b, f))[0];
      dash(c, pick(g, sockets(g).filter(s => dist(s, f) > .3)), 1.1, { done: () => tether(g, 'shock', { life: 2.5, a: from, b: { x: f.x, y: f.y } }) });
    },
    tick({ g, f }) {
      const d = f.dashes[0];
      if (d?.wire && !g.tethers.some(t => t.owner === f)) g.tethers.push({ a: d.wire, b: f, life: .15, kind: 'shock', at: 0, owner: f });
    },
  },
  'Frost Gnat': {
    every: 4,
    tick(c, dt) { eight(c, dt); },
    act(c) {
      const { g, f } = c, ally = g.foes.filter(o => o !== f && o.hp < o.maxHp && !o.def.flies).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
      if (!ally) return;
      shoot(g.bullets, { from: f, x: f.x, y: f.y, vx: 0, vy: 0, icon: FX.frost, r: .016, life: 3, slow: .5, soft: true, onTick: s => { const d = dist(s, ally) || 1; s.vx = (ally.x - s.x) / d * .35 * speedOf(g); s.vy = (ally.y - s.y) / d * .35 * speedOf(g); if (d < .04) { s.life = 0; ally.hp = Math.min(ally.maxHp, ally.hp + Math.ceil(ally.maxHp * .08)); fx(g, ally.x, ally.y, FX.heal, .09, .7); } } });
    },
  },
  'Vile Maw': { every: 4.5, act(c) {
    const { g } = c;
    const free = freeSockets(g), to = free.length ? pick(g, free) : { x: .75, y: .5 };
    suck(c, .34, .5, () => { sling(g, to, .95); hex(c, { near: to }); });
  } },
  'Gloom Spitter': { every: 3.6, act(c) {
    aimed(c, { at: predicted(c.g), speed: .28, icon: FX.ink, onEnd: s => field(c.g, { x: s.x, y: clamp(s.y, .12, .85) }, 'void', .08, 3, FX.field) });
  } },
  'Shard Mimic': {
    every: 6,
    death(c) {
      if (c.f.mite || c.f.decoy) return;
      fx(c.g, c.f.x, c.f.y, FX.ring, .16);
      mites(c, { count: 1, hp: Math.ceil(c.f.maxHp * .4), icon: c.f.def.icon });
      const fake = decoy(c, { max: 1, hp: Math.ceil(c.f.maxHp * .4) });
      if (fake) fake.mem.flicker = 1;
    },
  },
};

// Raised front plates halve Kinetic hits from below; Arc and Void shred them.
ARMOR['Coil Beetle'] = (g, foe, type, from) => {
  const shield = g.walls.find(w => w.owner === foe);
  if (!shield || !front(from, foe.y)) return 1;
  if (type === 'Arc' || type === 'Void') { shield.hits -= 2; return 1; }
  return type === 'Kinetic' ? .5 : 1;
};
