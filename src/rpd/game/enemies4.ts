/** World 4 enemies: warped gravity. Four archetypes each, from the v0.72 patch, with Fire played as Frost. */
import { FX } from './data';
import { LEFT, RIGHT, ball, clamp, dist, fx, live, placedParts, setBall, shoot, type Foe, type Game, type Point } from './core';
import { ARMOR } from './armor';
import { aimed, blink, dash, decoy, decoysOf, field, heal, mites, nudge, plate, plates, radial, ring, sling, speedOf, suck, tether, type Brain, type Ctx } from './moves';
import { allies, around, leash, towards, ward } from './relay';
import { drift } from './enemies3';
import { DOWN, fallAt } from './gravity';
import { LEFTWARD, RIGHTWARD, UPWARD, arc, crawl, every, infect, lean, orbit, phase, railSpark, ride, soon, throb, tilt, volt } from './warp';

const MID: Point = { x: .735, y: .34 };
const TIPS: Point[] = [{ x: .735, y: .19 }, { x: 1.1, y: .29 }, { x: .98, y: .5 }, { x: .49, y: .5 }, { x: .37, y: .29 }];
/** A shot that bends round a point as it flies. */
const curve = ({ g, f }: Ctx, angle: number, turn: number, icon: string, speed = .34, from: Point = f) => {
  const v = speed * speedOf(g);
  shoot(g.bullets, { from: f, x: from.x, y: from.y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v, icon, r: .02, life: 3.2, spin: true, onTick: (s, dt) => { const c = Math.cos(turn * dt), n = Math.sin(turn * dt); [s.vx, s.vy] = [s.vx * c - s.vy * n, s.vx * n + s.vy * c]; } });
};
const twin = (c: Ctx, dx = .14) => { if (c.f.mem.twin) return; const mate = c.spawn(c.f.def, c.f.x + dx, c.f.y); mate.mem.twin = 1; mate.hp = mate.maxHp = Math.ceil(c.f.maxHp * .7); };
const facingBall = (g: Game, f: Foe) => towards(f, ball(g));

export const ENEMY4_BRAINS: Record<string, Brain> = {
  // Hops the five points of a star, two at a time. The corner it leaves keeps pulling for a moment.
  'Star-Skipper': {
    every: 2.9,
    act(c) {
      const { g, f } = c, from = { x: f.x, y: f.y };
      f.mem.tip = ((f.mem.tip ?? Math.floor(g.rng.next() * 5)) + 2) % 5;
      dash(c, TIPS[f.mem.tip], .5, { graze: true, done: () => fx(g, f.x, f.y, FX.star, .12, .4) });
      tilt(g, from, .16, towards(MID, from), 2.2);
      if (f.turn % 3 === 2) decoy(c, { max: 1, at: from, hp: 1, life: 2, icon: FX.star });
    },
    ballHit(c) { nudge(c, .5); },
  },
  // Lub, dub: a shove out, then a tug in.
  'Ventricle Guard': {
    init(c) { for (let i = 0; i < 2; i++) plate(c, { orbit: .085, spin: .7, angle: i * Math.PI, len: .1, dy: 0, hits: 4 }); },
    tick(c) {
      if (!every(c, 'beat', 1.5)) return;
      const { f } = c, out = (f.mem.lub = f.mem.lub ? 0 : 1);
      f.size = out ? .115 : .085; throb(c, out ? .24 : .3, out ? .75 : -.5);
      if (!out) field(c.g, f, 'chill', .12, 1.2, FX.ice);
    },
    ballHit(c) { nudge(c, .7); },
  },
  // Walks the walls, strings a line across the bend behind it, and climbs aboard anything that brushes past.
  'Bend-Crawler': {
    tick(c, dt) {
      const { g, f } = c;
      if (ride(c, dt, { time: 4, weight: 1.1, off: () => { f.mem.k = undefined as unknown as number; } })) return;
      crawl(c, dt, .16);
      if (every(c, 'web', 4.5)) { const old = { x: f.mem.wx ?? f.x, y: f.mem.wy ?? f.y }; if (dist(old, f) > .12) tether(g, 'web', { a: old, b: { x: f.x, y: f.y }, life: 4, owner: f }); f.mem.wx = f.x; f.mem.wy = f.y; }
      if (every(c, 'shell', 6)) ward(g, f, 1);
    },
  },
  // Orbits through the walls of the world, and throws shards that go round with it.
  'Gyro-Wisp': {
    every: 3,
    tick(c, dt) { orbit(c, dt, MID, .36, c.f.phase > 3 ? 1.1 : -1.1); phase(c, 2.2, 1.1); },
    act(c) { const way = c.f.phase > 3 ? 1 : -1; for (const k of [0, .5]) curve(c, towards(MID, c.f) + Math.PI / 2 * way + k, way * 1.5, FX.ice); },
  },
  // Drinks every bump and spits it down the wall a beat later.
  'Arc-Nail': {
    every: 5,
    act(c) { const at = placedParts(c.g).map(p => ({ x: p.x * 1.5, y: p.y })).sort((a, b) => dist(a, c.f) - dist(b, c.f))[0]; if (at && dist(at, c.f) < .45) arc(c, at, c.f, .8, .5); },
    ballHit(c) { nudge(c, .8); volt(c, 9); soon(c, .7, () => railSpark(c, { both: true, speed: .34 })); },
  },
  // There, then not there. What it leaves behind looks just as solid.
  'Hollow Prism': {
    tick(c, dt) { drift(c, dt, .1, .04); phase(c, 2.3, 1.3, ghost => { if (ghost) decoy(c, { max: 1, at: { x: clamp(1.47 - c.f.x, LEFT + .08, RIGHT - .08), y: c.f.y }, hp: 1, life: 1.4 }); else field(c.g, c.f, 'flip', .1, 1.6, FX.prism); }); },
    ballHit(c) { radial(c, 4, FX.shard, c.g.rng.next() * 1.5, c.f, .3); },
  },
  // Slow, wet and draining: Charms close to it stop working while it passes.
  'Siphon Slug': {
    tick(c, dt) {
      const { g, f } = c;
      f.x = clamp(f.x + Math.cos(f.phase) * .035 * dt * (f.mem.turned ? -1 : 1), LEFT + .06, RIGHT - .06); if (f.x < LEFT + .07 || f.x > RIGHT - .07) f.mem.turned = f.mem.turned ? 0 : 1;
      if (every(c, 'slime', .9)) field(g, { x: f.x, y: f.y }, 'slow', .07, 5, FX.glob);
      for (const p of placedParts(g)) if (dist({ x: p.x * 1.5, y: p.y }, f) < .17) { p.at = g.time; p.muted = true; if (every(c, 'sip', 1)) { f.hp = Math.min(f.maxHp, f.hp + 2); fx(g, f.x, f.y - .05, FX.heal, .05, .4); } }
    },
    ballHit(c) { const b = ball(c.g); setBall(c.g, { vx: b.vx * .5, vy: b.vy * .5 }); },
  },
  // Hangs on the seam. Slam it hard enough and up becomes down.
  'Plumb-Bob': {
    every: 4.4,
    init(c) { c.f.mem.home = c.f.x; },
    tick({ g, f }) { f.x = clamp((f.mem.home ?? f.x) + Math.sin(g.time * 1.3 + f.phase) * .07, LEFT + .06, RIGHT - .06); },
    act(c) { c.f.turn % 2 ? aimed(c, { icon: FX.bolt, speed: .34 }) : ring(c, .17, .8, .7); },
    ballHit(c) { const b = ball(c.g); if (Math.hypot(b.vx, b.vy) > .55) tilt(c.g, c.f, .24, UPWARD, 1.7); nudge(c, .6); },
  },
  // Clings, charges, bites, then hops to a friend.
  'Static Leech': {
    init(c) { twin(c); },
    tick(c, dt) {
      const { g, f } = c;
      if (ride(c, dt, { time: 2.6, weight: .5, grip: 2, off: shaken => { if (shaken || !live(g)) return; c.damageBall(g); fx(g, f.x, f.y, FX.zap, .14, .4); const [pal] = allies(g, f); if (pal) { blink(c, { x: pal.x + .08, y: pal.y }); heal(c, .12, false, false); } } })) { if (every(c, 'buzz', .4)) fx(g, f.x, f.y, FX.zap, .05, .25); return; }
      drift(c, dt, .16, .05);
      if (every(c, 'hop', 3.2) && live(g) && dist(f, ball(g)) < .4) dash(c, ball(g), .5, { graze: true });
    },
  },
  // Goes thin just before a shot that comes straight at it. Bank one in instead.
  'Ghost-Gear': {
    tick(c, dt) {
      const { g, f } = c, b = ball(g), d = dist(f, b), v = Math.hypot(b.vx, b.vy) || 1;
      drift(c, dt, .12, .04);
      const straight = d < .32 && ((f.x - b.x) * b.vx + (f.y - b.y) * b.vy) / d / v > .93 && Math.abs(b.vx) < Math.abs(b.vy) * .45;
      if (live(g) && straight && (f.mem.tired ?? 0) < g.time) { f.hidden = .55; f.mem.tired = g.time + 1.6; fx(g, f.x, f.y, FX.shimmer, .1, .4); }
      if (every(c, 'spin', 5)) plate(c, { orbit: .08, spin: 2, len: .07, dy: 0, hits: 2, life: 3, icon: FX.gear });
    },
    ballHit(c) { const b = ball(c.g), a = facingBall(c.g, c.f) + .7; setBall(c.g, { vx: Math.cos(a) * .85, vy: Math.sin(a) * .85 }); fx(c.g, b.x, b.y, FX.gear, .08, .3); },
  },
  // Every beat nudges its friends along and bends whatever you fired past it.
  'Pulse Heart': {
    every: 3.6,
    act(c) {
      const { g, f } = c;
      heal(c, .08, false, false);
      for (const o of allies(g, f)) { o.timer -= .5; o.vx += (g.rng.next() - .5) * .3; }
      for (const s of g.shots) if (dist(s, f) < .4) { const a = towards(f, s), v = Math.hypot(s.vx, s.vy); s.vx = Math.cos(a) * v; s.vy = Math.sin(a) * v; }
      field(g, f, 'chill', .19, 1.6, FX.ice, { pulse: 5 });
      if (f.turn % 3 === 2) mites(c, { count: 1, icon: FX.heart, cap: 4, hp: 7 });
    },
    ballHit(c) { throb(c, .2, .5); },
  },
  // Skates the rail and sheds sparks into the middle.
  'Rail Spark': {
    every: 2.6,
    init(c) { twin(c); },
    tick(c, dt) { crawl(c, dt, .5, .05); if (every(c, 'glow', .12)) fx(c.g, c.f.x, c.f.y, FX.zap, .035, .3); },
    act(c) { aimed(c, { at: { x: MID.x + (c.g.rng.next() - .5) * .3, y: .45 }, icon: FX.zap, speed: .3, reticle: false }); },
    ballHit(c) { c.f.mem.way = -(c.f.mem.way ?? 1); nudge(c, .5); },
  },
  // Waits in the tightest corner it can find, then jumps on anything slow.
  'Corner Mite': {
    init(c) { twin(c, .1); },
    tick(c, dt) {
      const { g, f } = c;
      if (ride(c, dt, { time: 3, weight: .6, grip: 2 })) return;
      const nook = [{ x: .24, y: .52 }, { x: 1.23, y: .52 }, { x: .24, y: .17 }, { x: 1.23, y: .17 }][Math.floor(f.phase) % 4], b = ball(g);
      if (!f.dashes.length) { f.vx += (nook.x - f.x) * 1.5 * dt; f.vy += (nook.y - f.y) * 1.5 * dt; }
      if (live(g) && every(c, 'leap', 2) && Math.hypot(b.vx, b.vy) < .55 && dist(f, b) < .5) { const from = { x: f.x, y: f.y }; dash(c, b, .35, { graze: true }); tether(g, 'web', { a: from, b: f, life: 1.6, owner: f, follow: true }); }
    },
  },
  // A moon that is a wall, then a hole.
  'Eclipse Disc': {
    tick(c, dt) {
      const { g, f } = c;
      orbit(c, dt, { x: .735, y: .3 }, .27, .6, .45);
      phase(c, 2.6, 1.8, ghost => { if (!ghost) field(g, f, 'gravity', .2, 2.5, FX.orbit, { follow: f }); else field(g, f, 'chill', .16, 1.8, FX.ice, { follow: f }); });
    },
    ballHit(c) { nudge(c, .6); },
  },
  // Safe to hit while it is dull. Not while it glows.
  'Fuse-Moth': {
    every: 4,
    tick(c, dt) { drift(c, dt, .2, .07); const { g, f } = c; f.mem.lit = (g.time + f.phase) % 5 > 2.8 ? 1 : 0; if (f.mem.lit && every(c, 'glint', .2)) fx(g, f.x, f.y, FX.zap, .06, .25); },
    act(c) { if (!c.f.mem.lit) decoy(c, { max: 1, life: 3 }); else aimed(c, { icon: FX.spore, speed: .3 }); },
    ballHit(c) { const { f } = c; if (!f.mem.lit) { nudge(c, .5); return; } ring(c, .17, .9, .25, FX.zap); for (const a of [0, 2.1, 4.2]) arc(c, around(f, a + f.phase, .22), f, .3, .3); },
  },
  // Shut, it is a rock. Open, it reels things in and spits them out.
  'Anchor Clam': {
    tick(c) {
      const { g, f } = c, open = (g.time + f.phase) % 6 > 3.2;
      if (open === !!f.mem.open) return;
      f.mem.open = open ? 1 : 0; f.size = open ? .12 : .09; fx(g, f.x, f.y, open ? FX.suction : FX.plate, .12, .4);
      if (!open) return;
      if (!suck(c, .3, .5, () => sling(g, { x: .735, y: .15 }, .95))) leash(c, { life: 1.2, reach: .6 });
      soon(c, 1.4, () => { if (f.mem.open) aimed(c, { count: 2, spread: .3, icon: FX.pin, speed: .36 }); });
    },
    ballHit(c) { nudge(c, .8); },
  },
  // Two knots on one string. Only one of them is ever real.
  'Mirage Knot': {
    tick(c) {
      const { g, f } = c, [fake] = decoysOf(g, f);
      if (!fake) { if (every(c, 'tie', 2.4)) { const made = decoy(c, { max: 1, at: { x: clamp(f.x + (f.x < .735 ? .38 : -.38), LEFT + .1, RIGHT - .1), y: clamp(f.y + .1, .18, .5) }, hp: 6 }); if (made) tether(g, 'web', { a: f, b: made, life: 999, owner: made, follow: true }); } return; }
      if (!every(c, 'swap', 2.6)) return;
      [f.x, fake.x] = [fake.x, f.x]; [f.y, fake.y] = [fake.y, f.y];
      for (const o of [f, fake]) fx(g, o.x, o.y, FX.shimmer, .09, .35);
      heal(c, .06, false, false);
    },
  },
  // Lands on your Charms and scrambles them.
  'Coil-Tick': {
    init(c) { twin(c); },
    tick(c, dt) {
      const { g, f } = c;
      if (f.mem.sat && f.mem.sat > g.time) { f.vx = f.vy = 0; return; }
      const parts = placedParts(g).filter(p => !p.sick).map(p => ({ x: p.x * 1.5, y: p.y })).sort((a, b) => dist(a, f) - dist(b, f)), to = parts[f.mem.twin ? Math.min(1, parts.length - 1) : 0];
      if (!to) { drift(c, dt, .18, .06); return; }
      const d = dist(to, f) || 1; f.vx += (to.x - f.x) / d * .7 * dt; f.vy += (to.y - f.y) / d * .7 * dt;
      if (d < .06 && (f.mem.fed ?? 0) < g.time) { infect(c, 4.5, to); f.mem.sat = g.time + 2.5; f.mem.fed = g.time + 7; }
    },
    ballHit(c) { c.f.mem.sat = 0; nudge(c, .4); },
  },
  // It looks at a wall, and that wall is the floor now.
  'Tilt Totem': {
    every: 6,
    init(c) { plate(c, { dy: .08, len: .14, hits: 4 }); },
    act(c) { const { f } = c; lean(c, [LEFTWARD, RIGHTWARD, DOWN][f.turn % 3], 2.4, 1); soon(c, 1.2, () => aimed(c, { count: 2, spread: .4, icon: FX.cinder, speed: .3, reticle: false })); field(c.g, f, 'slow', .13, 3, FX.field); if (!plates(c.g, f).length) plate(c, { dy: .08, len: .14, hits: 3 }); },
    ballHit(c) { nudge(c, .7); },
  },
  // Hard and still, then thin and quick. Hit it on the beat.
  'Phase Beetle': {
    tick(c, dt) { const { g, f } = c; drift(c, dt, .06, .02); phase(c, 1.7, 1.1, ghost => { if (ghost) dash(c, { x: live(g) ? ball(g).x : g.rng.next() * .9 + .3, y: .2 + g.rng.next() * .3 }, .25, { graze: true, speed: 1.6 }); }); if (f.mem.ghostly) f.hidden = Math.max(f.hidden, .36); },
    ballHit(c) { nudge(c, .9); },
  },
  // Three bumps and it opens.
  'Voltaic Bloom': {
    every: 5,
    act(c) { heal(c, .07, false, false); field(c.g, around(c.f, c.g.rng.next() * 6.3, .2), 'static', .08, 3, FX.zap, { pulse: 3 }); },
    ballHit(c) { nudge(c, .6); const { g, f } = c; if (!volt(c, 3)) return; f.size = .13; soon(c, 1, () => { f.size = undefined; }); for (const at of [{ x: .26, y: .5 }, { x: 1.21, y: .5 }, { x: f.x, y: f.y }]) mites(c, { count: 1, at, icon: FX.spore, hp: 8, cap: 6 }); fx(g, f.x, f.y, FX.vine, .18, .5); },
    death(c) { mites(c, { count: 2, icon: FX.spore, hp: 6, cap: 6 }); },
  },
  // Laps the room, and turns on you the moment the ground does.
  'Loop Hound': {
    every: 4.8,
    tick(c, dt) {
      const { g, f } = c;
      orbit(c, dt, MID, .44, 1.7, .5);
      if (every(c, 'frost', .5)) field(g, { x: f.x, y: f.y }, 'chill', .05, 1.4, FX.frost);
      if (live(g) && fallAt(g, ball(g)) !== undefined && !f.dashes.length && every(c, 'snap', 2.6)) dash(c, ball(g), .45, { speed: 1.6 });
    },
    act(c) { if (c.f.turn % 2) leash(c, { life: .9, reach: .5 }); else tilt(c.g, ball(c.g), .17, facingBall(c.g, c.f) + Math.PI, 1.8); },
    ballHit(c) { nudge(c, .5); },
  },
  // Pops softly. Then there are two, and one is on the wall.
  'Clot Bubble': {
    every: 4.6,
    tick(c, dt) { const { g, f } = c; if (f.mem.half) { if (ride(c, dt, { time: 2.4, weight: 1, grip: 2 })) return; crawl(c, dt, .07); return; } drift(c, dt, .05, .02); if (f.hp > f.maxHp * .5) return; f.mem.half = 1; f.size = .07; const o = c.spawn(f.def, f.x + .1, f.y); Object.assign(o, { hp: f.hp, maxHp: f.hp, size: .07 }); o.mem.half = 1; f.maxHp = Math.max(1, f.hp); fx(g, f.x, f.y, FX.sac, .14, .4); },
    act(c) { field(c.g, c.f, 'slow', .1, 3, FX.glob); },
  },
  // A cold draught hangs under it. Things float up there for a beat.
  'Drift Lantern': {
    every: 4.2,
    tick(c, dt) { drift(c, dt, .09, .05); phase(c, 3.4, 1.2); },
    act(c) { tilt(c.g, { x: c.f.x, y: c.f.y + .12 }, .17, UPWARD, 1.5); fx(c.g, c.f.x, c.f.y + .12, FX.ice, .12, .8); if (c.f.turn % 2) heal(c, .08, false, false); },
  },
};

ARMOR['Anchor Clam'] = (_g, f) => f.mem.open ? 1.35 : .25;
ARMOR['Phase Beetle'] = (_g, f) => f.mem.flicker ? 1.5 : .6;
ARMOR['Bend-Crawler'] = (_g, f) => f.mem.riding ? 1.4 : .8;
ARMOR['Siphon Slug'] = () => .75;
