/** World 5 enemies: long courses. Five or six archetypes each, from the v0.72 patch, with Fire played as Frost. */
import { FX } from './data';
import { ball, dist, dragBall, fx, live, placedParts, setBall, type Foe } from './core';
import { ARMOR } from './armor';
import { aimed, blink, dash, decoy, decoysOf, field, heal, mites, nudge, plate, plates, radial, ring, sling, tether, type Brain, type Ctx } from './moves';
import { allies, around, leash, towards, ward } from './relay';
import { drift } from './enemies3';
import { DOWN } from './gravity';
import { UPWARD, arc, crawl, every, infect, orbit, phase, railSpark, ride, soon, throb, tilt, volt } from './warp';
import { deckHere, floorOf, hold, hurry, near, race, rolling, runner, spotHere, wayOut } from './track';
import { alongCourse, courseAt } from './shape';
import { grip } from './balls';

/** A few of a kind, a little weaker than one alone. */
const pack = (c: Ctx, n: number, gap = .1) => { if (c.f.mem.twin) return; for (let i = 1; i <= n; i++) { const m = c.spawn(c.f.def, c.f.x + i * gap * (i % 2 ? 1 : -1), c.f.y); m.mem.twin = i; m.hp = m.maxHp = Math.ceil(c.f.maxHp * .7); } };
const ballS = ({ g }: Ctx) => courseAt(g.shape, ball(g));
const facing = ({ g, f }: Ctx) => towards(f, ball(g));
const slow = ({ g }: Ctx, by: number) => dragBall(g, by * grip(g));

export const ENEMY5_BRAINS: Record<string, Brain> = {
  // Slides down the bends, thin at every corner, and bites at whatever speed you had.
  'Switchback Viper': {
    every: 3.4,
    tick(c, dt) {
      const { g, f } = c, way = wayOut(g, floorOf(g, f));
      race(c, dt, .24);
      if (dist(way, f) < .2) f.hidden = Math.max(f.hidden, .36);
      if (every(c, 'tail', .5)) { const old = { x: f.mem.tx ?? f.x, y: f.mem.ty ?? f.y }; if (dist(old, f) < .3) tether(g, 'web', { a: old, b: { x: f.x, y: f.y }, life: 1.2, owner: f }); f.mem.tx = f.x; f.mem.ty = f.y; }
      if (near(c) && dist(f, ball(g)) < .12 && every(c, 'nip', 1.2)) { slow(c, .35); fx(g, f.x, f.y, FX.tooth, .08, .35); }
    },
    act(c) { if (near(c)) aimed(c, { count: 2, spread: .3, icon: FX.glob, speed: .32 }); },
  },
  // Runs the rails between the small flippers, and spends the charge it picks up.
  'Track-Weasel': {
    tick(c, dt) {
      const { g, f } = c;
      crawl(c, dt, .55, .055);
      if (every(c, 'charge', .7) && volt(c, 5)) railSpark(c, { both: true, speed: .4 });
      if (every(c, 'feint', 5)) { f.mem.way = -(f.mem.way ?? 1); decoy(c, { max: 1, hp: 1, life: 1.6 }); tilt(g, f, .13, UPWARD, 1.4); }
    },
    ballHit(c) { nudge(c, .8); volt(c, 9, 2); },
  },
  // Wedged in, claws out. Everything behind it is safer, and everything it soaks up goes upstream.
  'Relay Crab': {
    every: 4.4,
    init(c) { for (const s of [-1, 1]) plate(c, { dx: s * .075, dy: .05, len: .08, angle: s * .5, hits: 4, tag: 'claw' }); },
    act(c) { const { g, f } = c, [pal] = allies(g, f); if (pal && dist(pal, f) < .7) { ward(g, pal, 1); tether(g, 'repair', { a: f, b: pal, life: 1.4, owner: f, follow: true, onPass: () => heal(c, .03) }); } runner(c, -1, FX.zap, .36, 2.2); if (!plates(g, f, 'claw').length) plate(c, { dy: .07, len: .12, hits: 3, tag: 'claw' }); },
    ballHit(c) { nudge(c, .8); if (volt(c, 3)) railSpark(c, { both: true }); },
  },
  // Nobody there. Then somebody is, right behind you.
  'Hairpin Wraith': {
    every: 4.6,
    tick(c) { const { f } = c; if (!(f.mem.out && f.mem.out > c.g.time)) f.hidden = Math.max(f.hidden, .36); },
    act(c) {
      const { g, f } = c, b = ball(g), v = Math.hypot(b.vx, b.vy) || 1;
      f.mem.out = g.time + 2.3; f.hidden = 0;
      if (near(c)) blink(c, { x: b.x - b.vx / v * .2, y: b.y - b.vy / v * .16 });
      fx(g, f.x, f.y, FX.shimmer, .16, .6);
      soon(c, .7, () => { decoy(c, { max: 2, at: around(f, facing(c) + 2.4, .16), hp: 1, life: 3, icon: FX.ice }); field(g, f, 'chill', .12, 2.4, FX.ice); aimed(c, { icon: FX.ghost, speed: .34 }); });
    },
  },
  // Rides the rail, then rides you, if you are carrying anything worth having.
  'Conduit Eel': {
    init(c) { pack(c, 1); },
    tick(c, dt) {
      const { g, f } = c;
      if (ride(c, dt, { time: 2.2, weight: .5, grip: 2, off: shaken => { f.mem.k = undefined as unknown as number; if (!shaken && live(g)) { railSpark(c, { both: true }); } } })) { if (every(c, 'hum', .35)) fx(g, f.x, f.y, FX.zap, .05, .25); return; }
      crawl(c, dt, .3, .05);
      if (near(c) && dist(f, ball(g)) < .3 && every(c, 'lunge', 2.6)) { tether(g, 'web', { a: { x: f.x, y: f.y }, b: f, life: 1.2, owner: f, follow: true }); dash(c, ball(g), .4, { graze: true }); }
    },
  },
  // Up on the ledge. It leans, and the whole chute leans with it.
  'Gutter Gargoyle': {
    every: 4.8,
    tick(c, dt) { hold(c, dt, c.f.phase / 6, .06, .05, .5); },
    act(c) { const { g, f } = c, side = f.turn % 2 ? 1 : -1; fx(g, f.x, f.y + .1, FX.arrow, .1, .8); soon(c, .7, () => { tilt(g, { x: f.x, y: f.y + .2 }, .24, DOWN + side * 1.1, 1.9); if (near(c)) aimed(c, { icon: FX.shard, speed: .36 }); }); field(g, { x: f.x, y: f.y + .22 }, 'slow', .09, 2.5, FX.field); },
    ballHit(c) { nudge(c, .7); },
  },
  // Full tilt down the straight. If it gets under you, it keeps what it scooped.
  'Siphon Chariot': {
    tick(c, dt) {
      const { g, f } = c, fast = (g.time + f.phase) % 4 > 1.6;
      race(c, dt, fast ? .52 : .07);
      if (fast && every(c, 'steam', .3)) field(g, { x: f.x, y: f.y + .03 }, 'chill', .05, 1.6, FX.frost);
      if (!fast && every(c, 'spit', 2.8) && near(c)) aimed(c, { icon: FX.ice, speed: .36 });
      if (near(c) && dist(f, ball(g)) < .1 && every(c, 'scoop', 1.4)) { slow(c, .4); f.hp = Math.min(f.maxHp, f.hp + 3); fx(g, f.x, f.y - .06, FX.heal, .06, .4); }
    },
    ballHit(c) { nudge(c, .9); },
  },
  // Go by and it rings. What was solid is not, and what was not is.
  'Bend-Bell': {
    tick(c) {
      const { g, f } = c, close = near(c) && dist(f, ball(g)) < .24;
      if (close && !f.mem.close && g.time > (f.mem.rung ?? 0)) {
        f.mem.rung = g.time + 2.2; ring(c, .15, .5, .35, FX.sound);
        for (const o of g.foes) if (o !== f && dist(o, f) < .7) { if (o.hidden > 0) o.hidden = 0; else { o.hidden = 1.3; ward(g, o, 1); } fx(g, o.x, o.y, FX.bell, .06, .5); }
        for (const w of g.walls) if (w.hits < 99 && w.owner !== f) w.flicker = !w.flicker;
        field(g, f, 'chill', .16, 1.8, FX.sound);
      }
      f.mem.close = close ? 1 : 0; phase(c, 4.5, .9);
    },
    ballHit(c) { nudge(c, .7); if (volt(c, 3)) { heal(c, .1, false, false); railSpark(c, { both: true }); } },
  },
  // Strings its nets where you were going to go fast.
  'Spool Spider': {
    every: 3.8,
    tick(c, dt) { drift(c, dt, .16, .06); if (near(c)) for (const t of c.g.tethers) if (t.owner === c.f && t.kind === 'ink' && every(c, 'reel', .5)) slow(c, .02); },
    act(c) {
      const { g, f } = c, d = deckHere(c), lean = f.turn % 2 ? .16 : -.16;
      tether(g, 'frost', { a: { x: f.x - lean, y: d.top + .06 }, b: { x: f.x + lean, y: d.bottom - .05 }, life: 4.5, owner: f });
      if (f.turn % 3 === 2) mites(c, { count: 2, icon: FX.web, hp: 6, cap: 6 });
      if (f.turn % 2 && near(c)) aimed(c, { icon: FX.web, speed: .3, slow: true });
    },
    ballHit(c) { infect(c, 4); },
  },
  // Always one bend ahead. Corner it and it is somewhere else.
  'Pulse Runner': {
    init(c) { pack(c, 1); },
    tick(c, dt) {
      const { g, f } = c;
      f.mem.go = near(c) ? (ballS(c) < courseAt(g.shape, f) ? 1 : -1) : f.mem.go; race(c, dt, near(c) ? .5 : .16);
      if (every(c, 'step', .22)) fx(g, f.x, f.y, FX.zap, .035, .3);
      if (near(c) && dist(f, ball(g)) < .13 && every(c, 'slip', 3)) { f.hidden = .8; f.mem.s = courseAt(g.shape, spotHere(c, g.rng.next(), .8)); decoy(c, { max: 1, at: { x: f.x, y: f.y }, hp: 1, life: 1.2 }); }
      if (every(c, 'spark', 3.4)) runner(c, f.mem.go > 0 ? -1 : 1, FX.zap, .3, 1.6);
    },
  },
  // Coats the corners. Slick for a while, then sticky, then not there.
  'Curve-Slime': {
    every: 3,
    tick(c, dt) { crawl(c, dt, .08, .055); phase(c, 3.2, 1.2); },
    act(c) { const { g, f } = c, sticky = f.turn % 2; field(g, { x: f.x, y: f.y }, sticky ? 'slow' : 'haste', .1, 5, sticky ? FX.glob : FX.ice); if (f.turn % 3 === 2) mites(c, { count: 1, icon: FX.glob, hp: 7, cap: 5 }); if (f.turn % 4 === 3) infect(c, 4.5, f); },
    ballHit(c) { const b = ball(c.g); setBall(c.g, { vx: -b.vx * .4, vy: b.vy * .8 }); nudge(c, .35); },
  },
  // Sees you, says so, and everyone else is awake.
  'Signal Crow': {
    every: 3.6,
    act(c) {
      const { g, f } = c;
      dash(c, spotHere(c, [.1, .9, .5][f.turn % 3], .1), .4, { graze: true, speed: 1.5 });
      if (!near(c)) return;
      fx(g, f.x, f.y - .06, FX.sound, .1, .7);
      for (const o of allies(g, f).slice(0, 4)) { o.timer = Math.min(o.timer, .5); g.tethers.push({ a: { x: f.x, y: f.y }, b: { x: o.x, y: o.y }, life: .35, kind: 'web', at: 0 }); }
      soon(c, .8, () => aimed(c, { icon: FX.wing, speed: .4 })); if (f.turn % 3 === 2) { railSpark(c, { both: true }); decoy(c, { max: 1, life: 2.5 }); }
    },
  },
  // It was a hot wheel once. Now it rolls on ice.
  'Rime Roller': {
    init(c) { c.f.size = .115; },
    tick(c, dt) { const { g, f } = c, turned = race(c, dt, .3); if (every(c, 'rut', .45)) field(g, { x: f.x, y: f.y + .045 }, 'chill', .05, 1.8, FX.frost); if (turned) { ring(c, .16, .8, .2, FX.plate); tilt(g, f, .16, DOWN + (f.mem.go > 0 ? -1 : 1) * .9, 1.2); if (near(c)) aimed(c, { icon: FX.ice, speed: .34, count: 2, spread: .4 }); } },
    ballHit(c) { nudge(c, 1); c.f.mem.go = -(c.f.mem.go ?? 1); },
  },
  // Your own curve, drawn on the other side of the room.
  'Mirror Leach': {
    tick(c, dt) {
      const { g, f } = c, b = ball(g);
      if (!near(c)) { drift(c, dt); return; }
      const d = deckHere(c), to = { x: 1.47 - b.x, y: Math.min(d.bottom - .1, Math.max(d.top + .08, b.y)) };
      f.x += (to.x - f.x) * Math.min(1, dt * 2.4); f.y += (to.y - f.y) * Math.min(1, dt * 2.4);
      if (every(c, 'cord', 3.2)) { tether(g, 'leech', { a: f, b: ball(g), life: .9, owner: f }); slow(c, .15); heal(c, .05); }
      if (every(c, 'flip', 5)) { field(g, { x: .735, y: d.y }, 'flip', .09, 2.4, FX.mirror); f.hidden = .7; }
    },
    ballHit(c) { c.f.hidden = .5; nudge(c, .4); },
  },
  // Light one and the rest go off down the line.
  'Fuse-Beetle': {
    init(c) { pack(c, 2, .09); },
    tick(c, dt) { race(c, dt, .18); },
    ballHit(c) {
      const { g, f } = c; nudge(c, .5);
      const line = [f, ...g.foes.filter(o => o !== f && o.def === f.def && dist(o, f) < .8).sort((a, b) => dist(a, f) - dist(b, f))].slice(0, 5);
      line.forEach((o: Foe, i) => soon(c, .35 + i * .3, () => { if (!g.foes.includes(o)) return; fx(g, o.x, o.y, FX.zap, .16, .4); radial(c, 4, FX.zap, i * .4, o, .32); }));
    },
  },
  // It is the valve. Hit the switch beside it and it stands aside.
  'Valve Golem': {
    every: 5,
    init(c) { const { f } = c; f.size = .12; plate(c, { dy: .085, len: .2, hits: 6, tag: 'valve' }); },
    tick(c) {
      const { g, f } = c;
      if ((f.mem.open ?? 0) > g.time) return;
      if (!f.mem.sx) { const at = spotHere(c, f.x < .735 ? .85 : .15, .3); f.mem.sx = at.x; f.mem.sy = at.y; }
      const at = { x: f.mem.sx, y: f.mem.sy };
      if (every(c, 'show', .4)) { fx(g, at.x, at.y, FX.dial, .07, .45); }
      if (live(g) && dist(ball(g), at) < .06) { f.mem.open = g.time + 4.5; f.mem.sx = 0; f.stunned = Math.max(f.stunned, 2); for (const w of plates(g, f, 'valve')) w.life = 0; fx(g, f.x, f.y, FX.flash, .16, .6); g.message = 'The valve swings open'; }
    },
    act(c) { const { g, f } = c; if ((f.mem.open ?? 0) > g.time) return; throb(c, .28, -.5); field(g, f, 'chill', .16, 2, FX.ice); for (const o of allies(g, f).slice(0, 1)) ward(g, o, 1); if (!plates(g, f, 'valve').length) plate(c, { dy: .085, len: .2, hits: 5, tag: 'valve' }); },
    ballHit(c) { nudge(c, .8); },
  },
  // Its wings make weather: over the top you go.
  'Draft Moth': {
    every: 3.8,
    tick(c, dt) { drift(c, dt, .2, .06); phase(c, 3, .9); },
    act(c) { const { g, f } = c, at = { x: f.x, y: Math.min(f.y + .1, deckHere(c).bottom - .06) }; fx(g, at.x, at.y, FX.trail, .12, .6); tilt(g, at, .16, UPWARD, 1.5); if (f.turn % 2) heal(c, .07, false, false); else decoy(c, { max: 1, life: 2.4 }); },
  },
  // Chews through your wiring, and the ends spit.
  'Cable Rat': {
    init(c) { pack(c, 2, .08); },
    tick(c, dt) {
      const { g, f } = c;
      if (f.mem.sat && f.mem.sat > g.time) { if (every(c, 'spit', .8)) radial(c, 2, FX.zap, g.rng.next() * 6, f, .3); f.vx = f.vy = 0; return; }
      const [to] = placedParts(g).filter(p => !p.sick).map(p => ({ x: p.x * 1.5, y: p.y })).filter(p => floorOf(g, p) === floorOf(g, f)).sort((a, b) => dist(a, f) - dist(b, f));
      if (!to || f.mem.twin === 2) { race(c, dt, .3); return; }
      const d = dist(to, f) || 1; f.vx += (to.x - f.x) / d * .8 * dt; f.vy += (to.y - f.y) / d * .8 * dt;
      if (d < .07 && (f.mem.fed ?? 0) < g.time) { infect(c, 4, to); f.mem.sat = g.time + 1.8; f.mem.fed = g.time + 7; }
    },
    ballHit(c) { c.f.mem.sat = 0; if (c.g.rng.next() < .5) dash(c, spotHere(c, c.g.rng.next(), .8), .1, { graze: true, speed: 1.8 }); },
  },
  // One long swing. It glows first, always.
  'Pendulum Knight': {
    every: 3.4,
    init(c) { plate(c, { dy: 0, dx: .07, len: .11, angle: DOWN, hits: 5, tag: 'shield' }); },
    tick(c, dt) { hold(c, dt, .5, .75, .16, 1); },
    act(c) {
      const { g, f } = c, side = ball(g).x < f.x ? -1 : 1, a = { x: f.x + side * .27, y: f.y - .1 }, b = { x: f.x - side * .05, y: f.y + .06 };
      arc(c, a, b, .8, .25); fx(g, f.x, f.y, FX.slash, .13, .8);
      soon(c, .8, () => { dash(c, { x: f.x + side * .2, y: f.y - .04 }, 0, { speed: 2 }); if (near(c) && dist(f, ball(g)) < .28) sling(g, { x: ball(g).x + side, y: ball(g).y - .5 }, 1); if (f.turn % 2) railSpark(c, { way: side > 0 ? 1 : -1 }); });
    },
    ballHit(c) { nudge(c, .8); },
  },
  // Down in the corner, breathing in.
  'Drain-Dweller': {
    every: 5,
    tick(c, dt) { const { g, f } = c; hold(c, dt, f.phase > 3 ? .06 : .94, .8, .02, .4); const b = ball(g), d = dist(f, b); if (near(c) && d < .34 && d > .05) setBall(g, { vx: b.vx + (f.x - b.x) / d * .55 * grip(g) * dt, vy: b.vy + (f.y - b.y) / d * .55 * grip(g) * dt }); if (every(c, 'murk', 2.6)) field(g, f, 'void', .15, 2.4, FX.hole); if (d < .1 && near(c)) slow(c, 1.5 * dt); },
    act(c) { if (c.f.turn % 2) leash(c, { life: 1, reach: .5 }); else ward(c.g, c.f, 1); },
    ballHit(c) { nudge(c, .9); },
  },
  // Three in a row, and the one in front paints the line.
  'Beacon Wasp': {
    init(c) { pack(c, 2, .09); },
    every: 3.6,
    tick(c, dt) { race(c, dt, .26); c.f.y += Math.sin(c.g.time * 5 + c.f.phase) * .0012; },
    act(c) { const { g, f } = c; if (!near(c)) return; const b = { x: ball(g).x, y: ball(g).y }; g.tethers.push({ a: { x: f.x, y: f.y }, b, life: .6, kind: 'aim', at: 0, owner: f }); soon(c, .6, () => aimed(c, { at: b, icon: FX.zap, speed: .5, reticle: false })); if (f.turn % 3 === 2) heal(c, .1, false, false); },
  },
  // Two of it, one down each branch. One of them is real.
  'Split-Runner': {
    every: 4,
    tick(c, dt) { const { g, f } = c; race(c, dt, .3); for (const o of decoysOf(g, f)) { const to = alongCourse(g.shape, (f.mem.s ?? 0) + .3); o.x += (1.47 - f.x - o.x) * .05; o.y += (to.y - o.y) * .05; } },
    act(c) { const { g, f } = c; decoy(c, { max: 1, hp: 5, life: 6, at: { x: 1.47 - f.x, y: f.y } }); const [fake] = decoysOf(g, f); if (fake && f.turn % 2) { [f.x, fake.x] = [fake.x, f.x]; [f.y, fake.y] = [fake.y, f.y]; f.mem.s = undefined as unknown as number; f.hidden = .4; fx(g, fake.x, fake.y, FX.shimmer, .1, .4); } if (near(c)) for (const o of [f, ...decoysOf(g, f)]) aimed(c, { from: o, icon: FX.shard, speed: .32, reticle: false }); },
    death(c) { mites(c, { count: 2, icon: FX.shard, hp: 6, cap: 6 }); },
  },
  // Tucked in the tightest bend, breathing cold, until somebody tips it over.
  'Floe Turtle': {
    every: 5,
    init(c) { c.f.size = .12; },
    tick(c) { const { g, f } = c; if ((f.mem.over ?? 0) > g.time) return; if (every(c, 'cold', 1.6)) { field(g, f, 'chill', .2, 1.4, FX.ice, { pulse: 4 }); if (f.turn % 2) throb(c, .22, .35); } },
    act(c) { if ((c.f.mem.over ?? 0) > c.g.time) return; aimed(c, { count: 3, spread: .5, icon: FX.ice, speed: .28 }); tilt(c.g, c.f, .2, UPWARD, 1); },
    ballHit(c, ny) { const { g, f } = c, b = ball(g); nudge(c, .7); if (Math.abs(ny) < .75 && Math.abs(b.x - f.x) > .03 && !((f.mem.over ?? 0) > g.time)) { f.mem.over = g.time + 3.5; fx(g, f.x, f.y, FX.flash, .14, .5); } },
  },
  // Barely hanging on. It would rather go round you.
  'Latch-Star': {
    tick(c, dt) {
      const { g, f } = c;
      if ((f.mem.round ?? 0) > g.time && live(g)) { const b = ball(g); f.mem.a = (f.mem.a ?? 0) + 5 * dt; f.x = b.x + Math.cos(f.mem.a) * .11; f.y = b.y + Math.sin(f.mem.a) * .11; f.hidden = Math.max(f.hidden, .36); setBall(g, { vx: b.vx + Math.cos(f.mem.a) * .5 * grip(g) * dt, vy: b.vy + Math.sin(f.mem.a) * .5 * grip(g) * dt }); if (every(c, 'drip', .8)) radial(c, 1, FX.star, f.mem.a, f, .3); return; }
      if (f.mem.round) { f.mem.round = 0; f.mem.rest = g.time + 4; dash(c, spotHere(c, f.phase > 3 ? .1 : .9, .15), .1, { graze: true }); }
      if (near(c) && dist(f, ball(g)) < .2 && g.time > (f.mem.rest ?? 0)) { f.mem.round = g.time + 2.4; fx(g, f.x, f.y, FX.star, .12, .4); }
      phase(c, 4, .8);
    },
    ballHit(c) { nudge(c, .8); if (volt(c, 3)) railSpark(c, { both: true }); },
  },
  // Splash.
  'Static Toad': {
    every: 2.9,
    act(c) { const { g, f } = c, u = [.12, .5, .88, .35][f.turn % 4]; if (f.turn % 4 === 3) decoy(c, { max: 1, hp: 1, life: 2 }); dash(c, spotHere(c, u, .85), .5, { graze: true, speed: 1.1, done: () => { ring(c, .13, .7, .15, FX.zap); field(g, { x: f.x, y: f.y + .03 }, 'static', .09, 1.8, FX.zap, { pulse: 4 }); } }); if (near(c) && f.turn % 2) aimed(c, { icon: FX.glob, speed: .32, slow: true }); },
    ballHit(c) { nudge(c, 1); },
  },
  // Paddles down the bend with a string of trouble behind it.
  'Drift-Skiff': {
    every: 4.4,
    init(c) { mites(c, { count: 2, icon: FX.ice, hp: 8, cap: 6 }); },
    tick(c, dt) { const { g, f } = c; race(c, dt, .16); g.foes.filter(o => o.mite && o.owner === f).forEach((o, i) => { const to = alongCourse(g.shape, (f.mem.s ?? 0) - (f.mem.go ?? 1) * .13 * (i + 1)); o.x += (to.x - o.x) * .03; o.y += (to.y - o.y) * .03; o.vx = o.vy = 0; if (every(c, `line${i}`, 1.6)) g.tethers.push({ a: f, b: o, life: 1.6, kind: 'web', at: 0, owner: f, follow: true }); }); },
    act(c) { heal(c, .08, false, false); if (near(c)) aimed(c, { icon: FX.ice, speed: .34 }); field(c.g, c.f, 'chill', .11, 2.4, FX.ice); },
  },
  // A wall. A door. A wall.
  'Coil-Warden': {
    init(c) { for (let i = 0; i < 2; i++) plate(c, { orbit: .08, spin: .9, angle: i * Math.PI, len: .1, dy: 0, hits: 5, tag: 'coil' }); },
    tick(c) {
      const { g, f } = c;
      phase(c, 2.2, 1.4, ghost => { for (const w of plates(g, f, 'coil')) w.flicker = ghost; if (!ghost) { throb(c, .22, .5); if (near(c)) arc(c, ball(g), f, .7, .3); } else tilt(g, f, .2, towards(f, wayOut(g, floorOf(g, f))), 1.3); });
      if (every(c, 'link', 5)) { const [pal] = allies(g, f); if (pal && dist(pal, f) < .6) tether(g, 'shock', { a: f, b: pal, life: 1.4, owner: f, follow: true }); }
    },
    ballHit(c) { nudge(c, .8); if (volt(c, 3)) railSpark(c, { both: true }); },
  },
  // Ping. Ping. There you are.
  'Echo-Bat': {
    init(c) { pack(c, 2, .1); },
    every: 3.2,
    tick(c, dt) { const { f } = c, d = deckHere(c); orbit(c, dt, { x: .735, y: d.y - .03 }, .4, f.phase > 3 ? 1 : -1, .28); phase(c, 1.8, 1.2); },
    act(c) { const { g, f } = c; if (!near(c)) return; fx(g, f.x, f.y, FX.sound, .12, .5); soon(c, .5, () => { aimed(c, { icon: FX.sound, speed: .36, reticle: false }); if (f.turn % 3 === 2) decoy(c, { max: 1, hp: 1, life: 1.6 }); }); },
  },
  // Stretches, and stretches, and lets go.
  'Tar-Bouncer': {
    every: 4.6,
    tick(c, dt) { drift(c, dt, .07, .03); },
    act(c) { field(c.g, c.f, 'slow', .12, 3.5, FX.glob); if (c.f.turn % 3 === 2) mites(c, { count: 1, icon: FX.sac, hp: 8, cap: 5 }); },
    ballHit(c) { const { g, f } = c, b = ball(g), side = b.x < f.x ? -1 : 1; tether(g, 'leash', { a: { x: f.x, y: f.y }, b: { x: b.x, y: b.y }, life: .45, owner: f }); setBall(g, { vx: b.vx * .3, vy: b.vy * .3 }); f.size = .125; if (g.rng.next() < .3) infect(c, 4, f); soon(c, .45, () => { f.size = undefined; if (live(g) && dist(f, ball(g)) < .3) sling(g, { x: ball(g).x + side, y: ball(g).y - .35 }, 1.05); }); },
  },
  // Right on time.
  'Overrun Engine': {
    init(c) { c.f.size = .13; plate(c, { dx: .08, dy: 0, len: .11, angle: DOWN, hits: 5, tag: 'plough' }); },
    tick(c, dt) {
      const { g, f } = c;
      const turned = race(c, dt, .22);
      for (const w of plates(g, f, 'plough')) w.ox = (f.mem.go ?? 1) * (Math.cos(alongCourse(g.shape, f.mem.s ?? 0).angle) < 0 ? -.08 : .08);
      if (every(c, 'embers', .55)) field(g, { x: f.x, y: f.y + .04 }, 'chill', .05, 3, FX.frost);
      if (every(c, 'puff', 3.6)) { fx(g, f.x, f.y - .08, FX.trail, .14, .7); rolling(c, 'static', FX.zap, 4, { r: .055, life: .9, way: f.mem.go }); if (near(c)) aimed(c, { icon: FX.ice, speed: .34 }); }
      if (turned) { tilt(g, f, .2, DOWN + 1, 1.2); railSpark(c, { both: true }); }
    },
    ballHit(c) { nudge(c, 1); hurry(c.g, .2); },
  },
};

/** Shells, and when they open. */
ARMOR['Relay Crab'] = (_g, _f, _t, from) => from && from.y > _f.y ? .5 : 1.15;
ARMOR['Gutter Gargoyle'] = () => .7;
ARMOR['Siphon Chariot'] = () => .8;
ARMOR['Rime Roller'] = () => .75;
ARMOR['Fuse-Beetle'] = () => .85;
ARMOR['Valve Golem'] = (g, f) => (f.mem.open ?? 0) > g.time ? 1.5 : .3;
ARMOR['Pendulum Knight'] = () => .75;
ARMOR['Drain-Dweller'] = () => .8;
ARMOR['Floe Turtle'] = (g, f) => (f.mem.over ?? 0) > g.time ? 1.6 : .4;
ARMOR['Coil-Warden'] = (_g, f) => f.mem.flicker ? 1.4 : .65;
ARMOR['Overrun Engine'] = () => .7;

