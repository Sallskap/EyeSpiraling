/** The 14 pinballs, layered over the shared physics from outside.
 *  FEEL scales every trait: a hint at Common, clearly felt from Rare, dramatic at Ancient. */
import { BALLS, BALL_DAMAGE, ENEMIES, FX } from './data';
import { FEEL, LEFT, RIGHT, TOP, as, ball, blast, clamp, dist, freeSockets, fx, hurt, knock, live, nearestFoe, placedParts, radius, scaledCount, scaled, segmentDistance, setBall, shoot, zone, type Foe, type Game, type Point } from './core';
import { emit } from './weapons';
import { itemBounce, itemSteady } from './items';
import { tag, tagBounce } from './mods';
import { statusBounce } from './status';
import { doorAt, doorState, exitAt } from './rooms';
import { confine, rebound } from './shape';
import { DIRS, nodeOf, wayOf } from './dungeon';
import { rollDrop, spill } from './drops';
import { RUN_MODS } from './mods';
import { CHARMS, HEXES, addPart, at, breakHexes, fits, hazards, isPermanent, proc, removePart, syncParts, type Part, type PartSpec } from './parts';

export type BounceKind = 'flipper' | 'wall' | 'charm' | 'enemy' | 'plate';
const id = (g: Game) => BALLS[g.ball].name;
const ancient = (g: Game) => g.ballTier >= 5;
const feel = (g: Game) => FEEL[g.ballTier];
const speed = (g: Game) => { const b = ball(g); return Math.hypot(b.vx, b.vy); };
function boost(g: Game, k: number, cap: number): void {
  const b = ball(g), s = Math.hypot(b.vx, b.vy);
  if (s > .01) { const next = Math.min(cap, s * k) / s; if (next > 1) setBall(g, { vx: b.vx * next, vy: b.vy * next }); }
}
/** How long Ooze holds on to whatever it lands on, by tier. */
export const CLING = [.15, .25, .4, .55, .7, .9] as const;
/** Stuck fast: it stays where it landed, then springs off the way it was going to bounce. */
function cling(g: Game, dt: number): void {
  const s = g.ballState, b = ball(g);
  if (!s.held) { const outX = b.vx + (s.kickX ?? 0), outY = b.vy + (s.kickY ?? 0), v = Math.hypot(outX, outY) || 1; Object.assign(s, { held: 1, outX, outY, atX: b.x + outX / v * .004, atY: b.y + outY / v * .004 }); }
  // Something stronger took the ball: a warp, a cue shot, a kick.
  else if (Math.hypot(b.x - s.atX, b.y - s.atY) > .03 || speed(g) > .3) { s.hold = s.held = 0; s.unstuck = g.time; return; }
  s.hold -= dt;
  if (s.hold > 0) { setBall(g, { x: s.atX, y: s.atY, vx: 0, vy: 0 }); return; }
  const v = Math.hypot(s.outX, s.outY) || 1, go = Math.max(v, Math.min(1.5, Math.max(.4, v) * (1.05 + .12 * feel(g))));
  setBall(g, { x: s.atX, y: s.atY, vx: s.outX / v * go, vy: s.outY / v * go });
  s.hold = s.held = 0; s.unstuck = g.time;
}
const jolt = (g: Game, amount: number) => { g.shake = Math.max(g.shake, amount); };

export const phasing = (g: Game) => (g.ballState.phasing ?? 0) > 0;
/** Floaty hits harder the longer it has been in the air: a hint at Common, nearly double at Ancient. */
const aloft = (g: Game) => Math.min(1, (g.ballState.aloft ?? 0) / 2.5);
export const hitScale = (g: Game) => id(g) === 'Dense' ? 1 + .22 * feel(g) : id(g) === 'Floaty' ? 1 + .3 * feel(g) * aloft(g) : 1;
/** Knockback the ball deals. */
export const shove = (g: Game) => (g.buff.weighty ? 1.8 : 1) * (id(g) === 'Dense' ? 1 + .9 * feel(g) : id(g) === 'Zippy' ? 1 + .35 * feel(g) : 1);
/** How much of an enemy's kick the ball takes. */
export const steady = (g: Game) => (id(g) === 'Dense' ? Math.max(.1, 1 - .3 * feel(g)) : id(g) === 'Basic' ? 1 - .2 * feel(g) : 1) * (tag(g, 3, 'anchor') ? .35 : 1) * itemSteady(g);
/** Zippy runs its own clock: the ball lives up to a third faster than the room around it. */
export const ballTime = (g: Game) => id(g) === 'Zippy' ? 1 + .11 * feel(g) : 1;
/** How much a slowing thing slows the ball. Zippy carries its momentum through. */
export const grip = (g: Game) => id(g) === 'Zippy' ? 1 / (1 + .5 * feel(g)) : 1;
/** Loose Souls drift in from this far. Only Magnet reaches out for them. */
export const lootPull = (g: Game) => id(g) === 'Magnet' ? { reach: .12 + .3 * feel(g), force: 1 + 2 * feel(g) } : { reach: .06, force: 2 };

/** Fresh ball, fresh timers. */
export function ballStart(g: Game): void {
  const keep = { oozed: g.ballState.oozed ?? 0, debt: g.ballState.debt ?? 0 };
  g.ballState = { ...keep, bounces: 0, sparks: 0 };
  g.echoes = [];
}

/** Gravity by tier for the balls that change it. */
const FLOAT = [.95, .86, .66, .52, .4], HEAVY = [1.1, 1.16, 1.28, 1.38, 1.5, 1.7];

export function ballUpdate(g: Game, dt: number): void { as(g, 3, () => update(g, dt)); }
function update(g: Game, dt: number): void {
  const s = g.ballState, name = id(g), tier = g.ballTier, f = feel(g);
  s.phasing = Math.max(0, (s.phasing ?? 0) - dt);
  s.freeze = Math.max(0, (s.freeze ?? 0) - dt);
  for (const t of g.trail) t.life -= dt;
  g.trail = g.trail.filter(t => t.life > 0);
  updateEchoes(g, dt);
  if (!live(g)) return;
  const b = ball(g), raw = g.table.ball;
  // Ancient Thumbtacks go off when the ball sweeps past.
  for (const foe of g.foes) if (foe.tacks && dist(foe, b) < radius(foe) + .09) { const n = foe.tacks; foe.tacks = 0; blast(g, foe, .1, n * 3, 'Kinetic', FX.tack); for (let i = 0; i < 6; i++) shoot(g.shots, { x: foe.x, y: foe.y, vx: Math.cos(i * 1.047) * .8, vy: Math.sin(i * 1.047) * .8, icon: FX.tile, damage: n * 2, life: .35, r: .012, hit: new Set([foe]) }); }
  // The trail is the tier you can see: none at Common, long and bright at Ancient.
  if (tier > 0 && (s.puff = (s.puff ?? 0) - dt) <= 0) { s.puff = .025; g.trail.push({ x: b.x, y: b.y, life: .08 + .07 * f }); }
  // Ancient Floaty swaps between floating and slow falling every 10s.
  s.air = (s.air ?? 0) + dt;
  raw.ay = name === 'Floaty' ? (ancient(g) ? (Math.floor(s.air / 10) % 2 ? .3 : .02) : FLOAT[tier]) : name === 'Dense' ? HEAVY[tier] : 1.05;
  const push = (from: Point, strength: number) => { const d = dist(from, b) || 1, v = ball(g); setBall(g, { vx: v.vx + (b.x - from.x) / d * strength * dt, vy: v.vy + (b.y - from.y) / d * strength * dt }); };

  if (name === 'Floaty') s.aloft = (s.aloft ?? 0) + dt;
  if (name === 'Floaty' && b.vy > 0) { const cap = [1.15, .94, .74, .61, .48, .35][tier]; if (b.vy > cap) setBall(g, { vy: b.vy + (cap - b.vy) * 6 * dt }); }
  if (name === 'Attraction') {
    // Loot first, then Charms. Rare and up leans toward hollow walls too, and Ancient drags hard at doors.
    const prize = g.pickups.filter(p => p.loot).sort((x, y) => dist(x, b) - dist(y, b))[0];
    if (prize) push(prize, -.5 * f);
    if (tier >= 2 && g.phase !== 'fight') for (const dir of DIRS) { const door = exitAt(g, dir), hidden = door === undefined ? !!g.here.walls[wayOf(g.facing, dir)] : nodeOf(g.dungeon, door).kind === 'hidden'; if (hidden || ancient(g) && doorState(g, dir) === 'open') push(doorAt(g, dir), ancient(g) ? -1.3 : -.18 * f); }
    const part = placedParts(g).map(p => ({ p, d: dist(at(p), b) })).filter(i => g.time - i.p.at > .8).sort((x, y) => x.d - y.d)[0];
    if (part && part.d > .05) {
      push(at(part.p), -.55 * f);
      // Ancient: Charms lean off their sockets to meet it.
      if (ancient(g)) for (const p of placedParts(g)) { const d = dist(at(p), b); if (d < .24 && d > .05) { p.ox += (b.x - at(p).x) / 1.5 * dt * 3; p.oy += (b.y - at(p).y) * dt * 3; } }
    }
  }
  if (name === 'Repulsion') {
    const reach = .14 + .05 * f;
    for (const h of hazards(g)) if (dist(h, b) < reach) push(h, 1.5 * f);
    for (const h of g.bullets) if (dist(h, b) < reach) { push(h, .5 * f); const d = dist(h, b) || 1; h.vx += (h.x - b.x) / d * 1.6 * f * dt; h.vy += (h.y - b.y) / d * 1.6 * f * dt; }
  }
  if (name === 'Magnet') {
    // The other pole: loose Hexes and shots are nudged off, a hint at Common and a real shove at Ancient.
    const reach = .1 + .04 * f, shove = .1 * f;
    for (const h of g.hexes) { const d = dist(h, b) || 1; if (d < reach) { h.x = clamp(h.x + (h.x - b.x) / d * shove * dt, LEFT, RIGHT); h.y = clamp(h.y + (h.y - b.y) / d * shove * dt, TOP, .7); } }
    for (const h of g.bullets) { const d = dist(h, b) || 1; if (d < reach) { h.vx += (h.x - b.x) / d * 6 * shove * dt; h.vy += (h.y - b.y) / d * 6 * shove * dt; } }
    if (ancient(g)) for (const p of placedParts(g).concat(g.parts.filter(q => q.spec.family === 'hex'))) {
      const o = at(p), d = dist(o, b), way = p.spec.family === 'hex' ? .5 : -.35;
      if (d < .2 && d > .05) { p.ox += (o.x - b.x) / d / 1.5 * way * dt; p.oy += (o.y - b.y) / d * way * dt; }
    }
  }
  if (name === 'Ghost') { s.ghost = (s.ghost ?? 0) + dt; if (s.ghost >= scaled(10, tier)) { s.ghost = 0; s.phasing = .7 + .4 * f; fx(g, b.x, b.y, FX.ghost, .1 + .03 * f, 1); } }
  if (name === 'Ooze') {
    setBall(g, { vx: ball(g).vx * (1 - .07 * f * dt), vy: ball(g).vy * (1 - .2 * f * dt) });
    if (s.hold > 0) cling(g, dt);
    else if (s.cling > 0) { const v = ball(g); setBall(g, { vx: v.vx * (1 - 5 * dt), vy: v.vy * (1 - 5 * dt) }); if ((s.cling -= dt) <= 0) boost(g, 1.35 + .35 * f, 1.5); }
    if ((s.sticky = (s.sticky ?? 0) - dt) > 0) zone(g, { x: b.x, y: b.y, r: .05, life: 1.5, kind: 'ink', icon: FX.glob });
    // Ancient: the first fall toward the pit each room jumps back to the top.
    if (ancient(g) && !s.oozed && b.y > .9 && b.vy > 0) { s.oozed = 1; s.sticky = 1.2; setBall(g, { x: .75, y: .14, vx: .25, vy: .1 }); blast(g, { x: .75, y: .14 }, .3, BALL_DAMAGE[tier], 'Blight', FX.ring, .5); jolt(g, .25); }
  }
  if (name === 'Slick' && speed(g) > .12) {
    // Glides: keeps gathering speed, most of all along walls and rails.
    const hugging = b.x < LEFT + .05 || b.x > RIGHT - .05 || b.y < TOP + .05 || b.y > .6;
    boost(g, 1 + (hugging ? .4 : .16) * f * dt, 1.1 + .16 * f);
  }

  if (s.seek) {
    // Ancient Volatile occasionally charges a hazard, immune until it gets there.
    const h = hazards(g).sort((x, y) => dist(x, b) - dist(y, b))[0];
    if (!h || (s.seek -= dt) <= 0) s.seek = 0;
    else { const d = dist(h, b) || 1; setBall(g, { vx: (h.x - b.x) / d * 1.2, vy: (h.y - b.y) / d * 1.2 }); g.invulnerable = .2; if (d < .07) { breakHexes(g, h, .05); s.seek = 0; blast(g, h, .18, BALL_DAMAGE[tier] * 2, 'Blight'); jolt(g, .25); } }
  }
}

/** An echo ball. Twin makes its own; Spirit Gates give any ball one for `life` seconds. */
export function spawnEcho(g: Game, life?: number, from: Point = ball(g)): void {
  const twin = id(g) === 'Twin', cap = twin ? [1, 1, 2, 2, 3, 4][g.ballTier] : 3;
  if (g.echoes.length >= cap) return;
  const b = ball(g);
  g.echoes.push({ x: from.x, y: from.y, vx: -b.vx + (g.rng.next() - .5) * .3, vy: -Math.abs(b.vy) - .2, life: life ?? 2 + 1.5 * feel(g), at: 0, power: twin ? Math.min(1, .35 + .3 * feel(g)) : .5 });
  fx(g, from.x, from.y, twin ? FX.mirror : FX.ghost, .1);
}
function updateEchoes(g: Game, dt: number): void {
  const split = ancient(g) && id(g) === 'Twin';
  for (const e of [...g.echoes]) {
    e.life -= dt; e.vy += .8 * dt; e.x += e.vx * dt; e.y += e.vy * dt;
    let bounced = false;
    if (e.x < LEFT || e.x > RIGHT) { e.vx *= -.95; e.x = clamp(e.x, LEFT, RIGHT); bounced = true; }
    if (e.y < TOP) { e.vy *= -.95; e.y = TOP; bounced = true; }
    const slope = confine(g.shape, e, .02); if (slope) { rebound(slope, e, .95); bounced = true; }
    for (const foe of g.foes) if (dist(e, foe) < radius(foe) + .02 && g.time >= e.at) {
      e.at = g.time + .3; bounced = true;
      hurt(g, foe, BALL_DAMAGE[g.ballTier] * e.power, BALLS[g.ball].type, false, e);
      e.vx = (e.x - foe.x) * 8; e.vy = (e.y - foe.y) * 8;
    }
    for (const p of placedParts(g)) if (dist(e, at(p)) < .045 && g.time >= e.at) { e.at = g.time + .3; bounced = true; e.vx *= -1; e.vy = -Math.abs(e.vy) - .2; p.flash = .3; if (split) emit(g, 'charm'); }
    if (bounced && split && g.rng.next() < .25) spawnEcho(g, undefined, e);
  }
  const lost = g.echoes.filter(e => e.y > .9 || e.life <= 0);
  g.echoes = g.echoes.filter(e => !lost.includes(e));
  for (const e of lost) { expire(g, e); if (split) spawnEcho(g); }
}

/** A mini ball ran out, on a hit or on time: it sets off its ball's own trick, if it has one to set off. */
export function expire(g: Game, where: Point, name = id(g)): void { as(g, g.src ?? 3, () => expireNow(g, where, name)); }
function expireNow(g: Game, where: Point, name: string): void {
  if (g.phase !== 'fight') return;
  const f = feel(g), dmg = BALL_DAMAGE[g.ballTier], o = { x: clamp(where.x, LEFT, RIGHT), y: clamp(where.y, TOP, .85) };
  const near = (r: number) => g.foes.filter(foe => dist(foe, o) < r + radius(foe));
  switch (name) {
    case 'Volatile': shiftSockets(g, o, .14, .015 + .008 * f); blast(g, o, .08 + .025 * f, dmg * (.5 + .2 * f), 'Blight', FX.ring, .3 + .2 * f); fx(g, o.x, o.y, '1F4A3', .08, .3); break;
    case 'Zippy': { let from = o; const seen = new Set<Foe>(); for (let i = 0; i < 1 + Math.ceil(f); i++) { const next = nearestFoe(g, from, seen); if (!next || dist(next, from) > .45) break; seen.add(next); g.tethers.push({ a: from, b: { x: next.x, y: next.y }, life: .25, kind: 'shock', at: g.time + 99 }); hurt(g, next, dmg * (.3 + .1 * f), 'Arc'); from = { x: next.x, y: next.y }; } break; }
    case 'Repulsion': g.bullets = g.bullets.filter(s => dist(s, o) > .08 + .04 * f); for (const foe of near(.16)) knock(foe, (foe.x - o.x) * 3 * f, (foe.y - o.y) * 3 * f); fx(g, o.x, o.y, FX.ring, .12 + .03 * f, .3); break;
    case 'Attraction': case 'Magnet': for (const foe of near(.2 + .04 * f)) knock(foe, (o.x - foe.x) * 2 * f, (o.y - foe.y) * 2 * f); fx(g, o.x, o.y, FX.suction, .12 + .03 * f, .4); break;
    case 'Dense': blast(g, o, .07 + .025 * f, dmg * (.5 + .15 * f), 'Frost', FX.ring, .2 + .2 * f); break;
    case 'Ooze': zone(g, { ...o, r: .05 + .015 * f, life: 1 + .6 * f, kind: 'ink', icon: FX.glob, damage: dmg * .2, type: 'Blight' }); break;
    case 'Slick': for (const foe of near(.08 + .03 * f)) foe.frozen = Math.max(foe.frozen, (.3 + .3 * f) * (foe.boss ? .5 : 1)); fx(g, o.x, o.y, FX.ice, .1 + .02 * f, .4); break;
    case 'Ghost': g.ballState.phasing = Math.max(g.ballState.phasing ?? 0, .15 + .15 * f); fx(g, o.x, o.y, FX.ghost, .1, .4); break;
    case 'Wildcard': expire(g, where, ['Volatile', 'Zippy', 'Repulsion', 'Dense', 'Ooze', 'Slick'][Math.floor(g.rng.next() * 6)]); break;
    // Basic, Floaty and Elastic have no trick to trigger. Twin's copies already split and return.
  }
}

/** Push sockets, and whatever sits on them, away from a blast. */
function shiftSockets(g: Game, from: Point, reach: number, by: number): void {
  if (tag(g, 3, 'anchor')) return; // Anchored sockets stay put.
  for (const socket of g.table.board.attachmentPoints) {
    const o = at(socket), d = dist(o, from) || 1;
    if (d > reach) continue;
    const x = clamp(o.x + (o.x - from.x) / d * by, LEFT + .04, RIGHT - .04), y = clamp(o.y + (o.y - from.y) / d * by, TOP + .03, .66);
    for (const h of g.hexes) if (dist(h, o) < .02) { h.x = x; h.y = y; }
    const to = { x, y }; confine(g.shape, to, .03);
    for (const h of g.hexes) if (h.x === x && h.y === y) Object.assign(h, to);
    socket.x = to.x / 1.5; socket.y = to.y;
  }
  syncParts(g);
}
/** Volatile: blow the sockets back, then throw the ball off the thing it hit. */
function explode(g: Game, from: Point): void {
  const b = ball(g), f = feel(g);
  shiftSockets(g, b, .2 + .03 * f, .03 + .018 * f);
  blast(g, b, .1 + .05 * f, BALL_DAMAGE[g.ballTier] * (.9 + .35 * f), 'Blight', FX.ring, .3 + .25 * f);
  fx(g, b.x, b.y, '1F4A3', .1 + .03 * f, .35);
  jolt(g, .06 * f);
  const d = dist(b, from) || 1, v = .75 + .25 * f;
  setBall(g, { vx: (b.x - from.x) / d * v, vy: (b.y - from.y) / d * v });
  if (ancient(g)) {
    breakHexes(g, b, .24);
    for (const p of placedParts(g)) if (dist(at(p), b) < .25) proc(g, p);
    if (hazards(g).length && g.rng.next() < .3) g.ballState.seek = 1.5;
  }
}

const drop = (g: Game, list: readonly PartSpec[]): Part | undefined => {
  const spec = list[Math.floor(g.rng.next() * list.length)], open = g.table.board.attachmentPoints.filter(s => fits(g, spec, s) && dist(at(s), ball(g)) > .1);
  return open.length ? addPart(g, spec.key, [open[Math.floor(g.rng.next() * open.length)]], false) : undefined;
};
const single = (list: readonly PartSpec[]) => list.filter(s => s.span === 1 && s.key !== 'mount');
const newSocket = (g: Game) => { const p = { x: LEFT + .1 + g.rng.next() * .95, y: .16 + g.rng.next() * .42 }; confine(g.shape, p, .05); return g.table.board.addAttachmentPoint(p.x / 1.5, p.y); };
/** One random effect for the Wildcard ball. Returns false when it was bad for you. */
function chaos(g: Game): boolean {
  const b = ball(g), roll = Math.floor(g.rng.next() * (ancient(g) ? 16 : 12));
  const say = (icon: string) => fx(g, b.x, b.y - .06, icon, .1, .6);
  switch (roll) {
    case 0: drop(g, single(CHARMS)); say(FX.flash); return true;
    case 1: { const parts = placedParts(g); if (parts.length > 2) removePart(g, parts[Math.floor(g.rng.next() * parts.length)]); say(FX.down); return false; }
    case 2: drop(g, single(HEXES)); say(FX.warn); return false;
    case 3: { const h = hazards(g)[0]; if (h) { breakHexes(g, h, .02); say(FX.mend); } return true; }
    case 4: boost(g, 1.6, 1.6); say(FX.trail); return true;
    case 5: if (g.phase === 'fight' && g.foes.length < 8) { g.ballState.spawn = 1 + Math.floor(g.rng.next() * ENEMIES.length); } say(FX.double); return false;
    case 6: { const victim = g.foes.find(f => !f.boss); if (victim) { victim.hp = 0; fx(g, victim.x, victim.y, FX.flash, .14); } return true; }
    case 7: g.ballState.phasing = 1; say(FX.ghost); return true;
    case 8: explode(g, { x: b.x, y: b.y + .05 }); return true;
    case 9: spawnEcho(g, 4); return true;
    case 10: spill(g, { x: b.x, y: b.y - .08 }, rollDrop(g, Math.floor(g.level / 3) + 1)); say('1F381'); return true;
    case 11: { const s = newSocket(g); if (s) { if (ancient(g)) s.id = 1500 + g.nextPart++; say('1F536'); } return true; }
    // Ancient only: a Hyper-Blessing, Hyper-Jinx or Meta-Rule for a few seconds, and meta effects.
    case 12: { const list = RUN_MODS.filter(m => ['cannon', 'wind', 'supernova', 'zero', 'mirror', 'clockwork', 'glass'].includes(m.key)), m = list[Math.floor(g.rng.next() * list.length)]; g.buff[`mod:${m.key}`] = 8; fx(g, b.x, b.y - .06, '', .02, 1, m.name); return m.kind !== 'hyperJinx'; }
    case 13: blast(g, b, .5, BALL_DAMAGE[g.ballTier], 'Mind', FX.shimmer); return true;
    case 14: g.ballState.freeze = 2; for (const foe of g.foes) foe.frozen = foe.boss ? 1 : 2; say(FX.ice); return true;
    default: g.cooldowns = [0, 0, 0]; say(FX.alarm); return true;
  }
}
function wildcard(g: Game): void {
  if (g.rng.next() > [.15, .25, .5, .7, .85, 1][g.ballTier]) return;
  if ((g.ballState.debt ?? 0) >= 4) {
    g.ballState.debt = 0; breakHexes(g, ball(g), 9); g.bullets = [];
    blast(g, ball(g), 1, BALL_DAMAGE[g.ballTier] * 3, 'Mind', FX.shimmer); jolt(g, .4);
    return;
  }
  // Better tiers roll luckier: a bad result may be followed by a good turn. Ancient settles its debts below instead.
  const lucky = () => { const good = chaos(g); return !good && !ancient(g) && g.rng.next() < .16 * g.ballTier ? chaos(g) : good; };
  const results = [lucky(), ...(ancient(g) ? [chaos(g)] : [])];
  if (!ancient(g)) return;
  g.ballState.debt = (g.ballState.debt ?? 0) + results.filter(good => !good).length;
  // Two bad rolls pay a jackpot: a chest, a permanent socket or a Charm.
  if (results.every(good => !good)) { const r = g.rng.next(); if (r < .34) spill(g, ball(g), rollDrop(g, 4)); else if (r < .67) { const s = newSocket(g); if (s) s.id = 1500 + g.nextPart++; } else drop(g, single(CHARMS)); fx(g, ball(g).x, ball(g).y, '1F3B0', .14, .8); }
}

/** `lost` is the speed a wall soaked up, pointing back into the room. */
export function ballBounce(g: Game, from: Point, kind: BounceKind, lost?: Point): void { g.ballState.lostX = lost?.x ?? 0; g.ballState.lostY = lost?.y ?? 0; as(g, 3, () => bounce(g, from, kind)); }
function bounce(g: Game, from: Point, kind: BounceKind): void {
  statusBounce(g, kind);
  tagBounce(g, kind);
  itemBounce(g, kind);
  if (g.core && kind !== 'flipper') boost(g, 1 + .03 * g.core, 1.4);
  const s = g.ballState, name = id(g), tier = g.ballTier, f = feel(g), b = ball(g);
  s.bounces = (s.bounces ?? 0) + 1;
  const paced = (floor: number, cap = 9) => { const v = speed(g); if (kind !== 'plate' && v > .01 && v < floor) boost(g, floor / v, cap); };
  if (name === 'Floaty' && kind === 'flipper') s.aloft = 0;
  // Attraction loves what it reaches: Charms ring out around it, wider and harder every tier.
  if (name === 'Attraction' && kind === 'charm') { blast(g, from, .07 + .035 * f, BALL_DAMAGE[tier] * (.2 + .15 * f), 'Mind', FX.heart, -.12 * f); paced(.3 + .14 * f); }
  // Repulsion shoves whatever is near each bounce. The Ancient wave below takes over from this one.
  if (name === 'Repulsion' && !ancient(g) && g.time - (s.wave ?? -9) > 1.4 - .15 * tier) {
    s.wave = g.time; const reach = .1 + .05 * f;
    for (const h of g.bullets) { const d = dist(h, b) || 1; if (d < reach) { h.vx += (h.x - b.x) / d * .5 * f; h.vy += (h.y - b.y) / d * .5 * f; } }
    for (const foe of g.foes) { const d = dist(foe, b) || 1; if (d < reach) knock(foe, (foe.x - b.x) / d * .22 * f, (foe.y - b.y) / d * .22 * f); }
    fx(g, b.x, b.y, FX.ring, reach, .25);
  }
  // Slick leaves frost on whatever it clips, and Ooze leaves some of itself.
  if (name === 'Slick' && kind === 'enemy') { const foe = nearestFoe(g, from); if (foe) foe.chill = Math.max(foe.chill, .4 + .7 * f); }
  if (name === 'Ooze' && (kind === 'enemy' || kind === 'wall')) zone(g, { x: b.x, y: b.y, r: .035 + .017 * f, life: .8 + .6 * f, kind: 'ink', icon: FX.glob, damage: BALL_DAMAGE[tier] * (.08 + .05 * f), type: 'Blight' });
  const counted = (n: number) => s.bounces % scaledCount(n, tier) === 0;
  if (name === 'Zippy') {
    // Snaps off everything: never leaves a bounce slower than its floor. Hexes and plates still get their say.
    const v = speed(g), floor = .55 + .17 * f;
    boost(g, kind !== 'plate' && v > .01 && v < floor ? floor / v : 1 + .07 * f, 1.15 + .2 * f);
  }
  if (name === 'Basic') {
    // Reliable: a tired bounce is brought back to pace, and flipper shots lean a few degrees toward an enemy.
    const v = speed(g), floor = .3 + .12 * f;
    if (kind !== 'plate' && v > .01 && v < floor) boost(g, floor / v, floor);
    const foe = kind === 'flipper' ? nearestFoe(g, b) : undefined, now = ball(g);
    if (foe && now.vy < 0) {
      const v2 = speed(g), have = Math.atan2(now.vy, now.vx), want = Math.atan2(foe.y - now.y, foe.x - now.x), off = Math.atan2(Math.sin(want - have), Math.cos(want - have));
      const turn = have + clamp(off, -.07 * f, .07 * f);
      setBall(g, { vx: Math.cos(turn) * v2, vy: Math.sin(turn) * v2 });
    }
  }
  if (name === 'Elastic') {
    boost(g, 1 + .09 * f, 1.15 + .22 * f);
    paced(.35 + .15 * f, 1.15 + .22 * f);
    if (ancient(g) && (kind === 'flipper' || kind === 'wall')) {
      const charm = placedParts(g).map(at).sort((x, y) => dist(x, b) - dist(y, b))[0];
      if (charm && !hazards(g).some(h => segmentDistance(h, b, charm) < .05)) { const d = dist(charm, b) || 1, v = Math.max(.9, speed(g)); setBall(g, { vx: (charm.x - b.x) / d * v, vy: (charm.y - b.y) / d * v }); }
    }
  }
  if (name === 'Ooze') {
    const part = kind === 'charm' ? placedParts(g).find(q => dist(at(q), from) < .02) : undefined;
    // It holds on to walls, enemies and solid Charms. Flippers stay quick, and it only drags across the rest.
    if (kind === 'wall' || kind === 'enemy' || part && (part.spec.solid || part.spec.key === 'bumper')) { if (!(s.hold > 0) && g.time - (s.unstuck ?? -9) > .25) { s.hold = CLING[tier]; s.held = 0; s.kickX = .8 * s.lostX; s.kickY = .8 * s.lostY; } } else if (!(s.hold > 0)) s.cling = .05 + .06 * f;
    if (ancient(g) && kind === 'charm') { const p = part; if (p && !['spring', 'rebound', 'catch'].includes(p.spec.key)) proc(g, p); }
  }
  if (name === 'Dense' && speed(g) > 1 - .06 * tier && g.time - (s.slam ?? -9) > .5) {
    // Hard slams crater. Ancient ones shatter enemy plates and shake out Souls.
    s.slam = g.time; blast(g, b, .06 + .04 * f, BALL_DAMAGE[tier] * (.3 + .2 * f), 'Frost', FX.ring, .15 * f); jolt(g, .05 * f);
    if (ancient(g)) {
      for (const w of g.walls) if (segmentDistance(b, { x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 }) < .2) w.hits = 0;
      const loose = freeSockets(g).filter(o => dist(o, b) < .22)[0];
      if (loose) g.pickups.push({ ...loose, vx: 0, vy: -.2, value: g.level });
    }
  }
  if (name === 'Repulsion' && ancient(g) && g.time - (s.wave ?? -9) > .6) {
    // Shockwave: enemy Hexes and shots fly off, and the room's Hexes are flung to far sockets.
    s.wave = g.time;
    // Enemy Hexes are thrown clear as shots of your own.
    for (const h of g.hexes.filter(o => dist(o, b) <= .24)) { const d = dist(h, b) || 1; shoot(g.shots, { x: h.x, y: h.y, vx: (h.x - b.x) / d * 1.1, vy: (h.y - b.y) / d * 1.1, icon: h.icon, damage: BALL_DAMAGE[tier], type: 'Blight', life: 1.2, r: .028, pierce: true }); }
    g.hexes = g.hexes.filter(h => dist(h, b) > .24);
    for (const h of g.bullets) { const d = dist(h, b) || 1; if (d < .3) { h.vx = (h.x - b.x) / d * 1.4; h.vy = (h.y - b.y) / d * 1.4; } }
    for (const foe of g.foes) { const d = dist(foe, b) || 1; if (d < .3) knock(foe, (foe.x - b.x) / d * .6, (foe.y - b.y) / d * .6); }
    for (const p of g.parts) if (p.spec.family === 'hex' && p.spec.span === 1 && dist(at(p), b) < .2) { const far = g.table.board.attachmentPoints.filter(q => isPermanent(q) && fits(g, p.spec, q)).sort((x, y) => dist(at(y), b) - dist(at(x), b))[0]; if (far) p.socks = [far]; }
    fx(g, b.x, b.y, FX.ring, .3, .3); jolt(g, .1);
  }
  if (name === 'Twin' && counted(7)) spawnEcho(g);
  if (name === 'Volatile' && counted(7)) explode(g, from);
  if (name === 'Wildcard') wildcard(g);
  if (name === 'Zippy' && ancient(g)) {
    if (kind === 'charm' && s.charged) {
      s.charged = 0; jolt(g, .15);
      let last: Point = b;
      for (const p of placedParts(g)) { const next = at(p); g.tethers.push({ a: last, b: next, life: .25, kind: 'shock', at: g.time + 99 }); blast(g, next, .12, BALL_DAMAGE[tier], 'Arc', FX.zap); if (!['pad', 'spring'].includes(p.spec.key)) proc(g, p); last = next; }
    } else if (speed(g) > .6) s.charged = 1;
  }
}

/** Called after the ball takes a crack. */
export function ballHurt(g: Game): void {
  if (id(g) !== 'Slick' || !ancient(g)) return;
  g.ballState.freeze = 2;
  for (const foe of g.foes) { foe.frozen = foe.boss ? 1 : 2; fx(g, foe.x, foe.y, FX.ice, .1, .8); }
}

/** How close the ball is to its next trick. `drain` marks a trick that is running out instead. */
export interface BallGauge { fill: number; steps?: number; drain?: boolean; text: string }
export function ballGauge(g: Game): BallGauge | undefined {
  const s = g.ballState, name = id(g), wait = (key: string, of: number) => Math.min(1, (g.time - (s[key] ?? -9)) / of), secs = (v: number) => `${Math.max(0, Math.ceil(v))}s`;
  if (name === 'Twin' || name === 'Volatile') { const n = scaledCount(7, g.ballTier), k = (s.bounces ?? 0) % n; return { fill: k / n, steps: n, text: `${name === 'Twin' ? 'split' : 'blast'} in ${n - k}` }; }
  if (name === 'Ghost') { const of = scaled(10, g.ballTier); return phasing(g) ? { fill: Math.min(1, s.phasing / (.7 + .4 * feel(g))), drain: true, text: 'phasing' } : { fill: Math.min(1, (s.ghost ?? 0) / of), text: `phase in ${secs(of - (s.ghost ?? 0))}` }; }
  if (name === 'Floaty' && ancient(g)) { const air = s.air ?? 0; return { fill: 1 - air % 10 / 10, drain: true, text: `${Math.floor(air / 10) % 2 ? 'falling' : 'floating'} ${secs(10 - air % 10)}` }; }
  if (name === 'Wildcard' && ancient(g)) return { fill: Math.min(1, (s.debt ?? 0) / 4), steps: 4, text: `debt ${s.debt ?? 0}/4` };
  if (name === 'Dense') { const k = wait('slam', .5); return { fill: k, text: k < 1 ? 'slam resting' : 'slam ready' }; }
  if (name === 'Repulsion' && ancient(g)) { const k = wait('wave', .6); return { fill: k, text: k < 1 ? 'wave resting' : 'wave ready' }; }
  if (name === 'Ooze' && s.hold > 0) return { fill: Math.min(1, s.hold / CLING[g.ballTier]), drain: true, text: 'clinging' };
  if (name === 'Ooze' && ancient(g)) return { fill: s.oozed ? 0 : 1, text: s.oozed ? 'save used' : 'save ready' };
  if (name === 'Zippy' && ancient(g)) return { fill: s.charged ? 1 : 0, text: s.charged ? 'charged' : 'speed charges it' };
  return undefined;
}
export const ballHud = (g: Game): string => { const line = ballGauge(g)?.text ?? ''; return line.slice(0, 1).toUpperCase() + line.slice(1); };
