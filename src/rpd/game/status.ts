/** Type reactions (instant) and the 17 status effects (lingering), for enemies and for the ball. */
import type { RpdType } from '../data/registry';
import { levelEscalation } from '../runtime/rules';
import { FX, TYPE_COLORS } from './data';
import { ARMOR } from './armor';
import { LEFT, RIGHT, TOP, FLOOR, ball, blast, clamp, dist, foeTypes, fx, hurt, knock, later, live, radius, setBall, shoot, sockets, zone, type Foe, type Game, type Point } from './core';
import { luck, quietly } from './mods';

export type StatusKey = 'braced' | 'hollowed' | 'charged' | 'brittle' | 'tainted' | 'distracted' | 'frostbitten' | 'fractured' | 'stiffened' | 'polarized' | 'forgotten' | 'paranoid' | 'hypnotized' | 'overloaded' | 'haunted' | 'decaying' | 'outOfSync';
export interface StatusDef { key: StatusKey; name: string; icon: string; types: readonly RpdType[]; foe: string; ball: string }
const S = (key: StatusKey, name: string, icon: string, types: string, foe: string, onBall: string): StatusDef => ({ key, name, icon, types: types.split('+') as RpdType[], foe, ball: onBall });
export const STATUSES: readonly StatusDef[] = [
  S('braced', 'Unstable', '2696', 'Kinetic', 'Knocked further and wobbles', 'Weaker flipper bounces'),
  S('hollowed', 'Hollowed', '1FAE5', 'Void', 'No armor and no healing', 'Slips through sludge, nets and catches'),
  S('charged', 'Charged', '1F50B', 'Arc', 'Arc hits stall its next attack', 'Tugged toward the nearest Charm'),
  S('brittle', 'Brittle', '1F9CA', 'Frost', 'The next hit lands twice as hard', 'Stiff, deadened wall bounces'),
  S('tainted', 'Tainted', '2620', 'Blight', 'Heals half as much', '25% less score'),
  S('distracted', 'Distracted', '1F441', 'Mind', 'Attacks come late', 'Your aim drifts'),
  S('frostbitten', 'Frostbitten', '1F976', 'Kinetic+Frost', 'Slow, with short dashes', 'Lower top speed'),
  S('fractured', 'Fractured', '1F4A2', 'Kinetic+Blight', 'Hurt by hitting walls', 'Cracks sometimes count double'),
  S('stiffened', 'Stiffened', '2744', 'Arc+Frost', 'Long gaps between attacks', 'Flippers feel late'),
  S('polarized', 'Polarized', '1F9F2', 'Arc+Void', 'Pulled to pegs, pushed off its own type', 'Pulled at by pegs'),
  S('forgotten', 'Forgotten', '1F9E0', 'Void+Mind', 'Half its attacks never happen', 'Hides HUD extras'),
  S('paranoid', 'Paranoid', '1F630', 'Blight+Mind', 'Jitters when anything comes near', 'Jitters when slow'),
  S('hypnotized', 'Hypnotized', '1F300', 'Frost+Mind', 'Drifts to the nearest peg', 'Curves to the middle when slow'),
  S('overloaded', 'Overloaded', '2699', 'Kinetic+Arc+Frost', 'Stutters and overshoots', 'Surges and drags each second'),
  S('haunted', 'Haunted', '1F47B', 'Void+Blight+Mind', 'Its ghosts stall its allies', 'Ghosts lure away weak shots'),
  S('decaying', 'Decaying', '1FAA6', 'Kinetic+Void+Blight', 'Gets lighter and softer', 'Loses speed until a flipper hit'),
  S('outOfSync', 'Out of Sync', '23F1', 'Arc+Frost+Mind', 'Attack timing slips', 'Cooldown numbers lie a little'),
];
export const STATUS_ICONS = STATUSES.map(s => s.icon);
export const statusDef = (key: StatusKey) => STATUSES.find(s => s.key === key)!;
export const noStatus = () => Object.fromEntries(STATUSES.map(s => [s.key, 0])) as Record<StatusKey, number>;

/** Per-status chance from the types in one strike. */
export function procChance(types: readonly RpdType[], def: StatusDef): number {
  const kinds = new Set(types), each = [.12, .06, .04][def.types.length - 1];
  // Stacking a type on itself doubles that component. So does matching the set exactly.
  const exact = def.types.length > 1 && kinds.size === def.types.length && def.types.every(t => kinds.has(t)) ? 2 : 1;
  return def.types.reduce((n, t) => { const c = types.filter(x => x === t).length; return n + (c ? each * (c > 1 ? 2 : 1) * exact : 0); }, 0);
}
function rollStatus(g: Game, types: readonly RpdType[], lucky: number, give: (def: StatusDef) => void): void {
  for (const def of STATUSES) if (g.rng.next() < procChance(types, def) * lucky) give(def);
}
export function afflict(g: Game, foe: Foe, key: StatusKey, time = 4): void {
  if (foe.status[key] <= 0) fx(g, foe.x, foe.y - radius(foe) - .03, statusDef(key).icon, .07, .7);
  foe.status[key] = Math.max(foe.status[key], time * (foe.boss ? .6 : 1));
  if (key === 'distracted') foe.timer += .6;
}
export function afflictBall(g: Game, key: StatusKey, time = 4): void {
  if (g.ballStatus[key] <= 0) { const b = ball(g); fx(g, b.x, b.y - .05, statusDef(key).icon, .07, .8); }
  g.ballStatus[key] = Math.max(g.ballStatus[key], time);
}
/** An enemy's touch or attack rolls the ball's version, at the same odds, plus the level's bonus. */
export function threatenBall(g: Game, types: readonly RpdType[]): void {
  if (!types.length || g.time < g.ballProcAt) return;
  g.ballProcAt = g.time + .5;
  const bonus = levelEscalation(g.level, g.world - 1).procBonus;
  rollStatus(g, types, 1, def => afflictBall(g, def.key));
  if (g.rng.next() < bonus) afflictBall(g, STATUSES.find(s => s.types.length === 1 && s.types[0] === types[0])!.key);
}

/* ---------------------------------------------------------- Reactions */
export interface Reaction { name: string; types: readonly RpdType[]; text: string; run: (g: Game, foe: Foe, dealt: number, from: Point) => void }
const R = (name: string, types: string, text: string, run: Reaction['run']): Reaction => ({ name, types: types.split('+') as RpdType[], text, run });
const others = (g: Game, foe: Foe, reach: number) => g.foes.filter(f => f !== foe && !f.decoy && dist(f, foe) < reach);
const spark = (g: Game, a: Point, b: Point) => g.tethers.push({ a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y }, life: .25, kind: 'shock', at: g.time + 99 });
const rot = (foe: Foe, damage: number) => { if (foe.dots.filter(d => d.type === 'Blight').length < 5) foe.dots.push({ left: 3, damage, type: 'Blight', t: 1 }); };
const popRot = (g: Game, foe: Foe, scale: number) => { const held = foe.dots.filter(d => d.type === 'Blight'), sum = held.reduce((n, d) => n + d.left * d.damage, 0); foe.dots = foe.dots.filter(d => d.type !== 'Blight'); if (sum) hurt(g, foe, sum * scale, 'Blight'); return sum; };
const shoveOff = (foe: Foe, from: Point, by: number) => { const d = dist(foe, from) || 1; knock(foe, (foe.x - from.x) / d * by, (foe.y - from.y) / d * by); };

export const CONCENTRATES: readonly Reaction[] = [
  R('Impact', 'Kinetic', 'Heavy knockback, and hitting a wall hurts', (g, foe, _d, from) => { shoveOff(foe, from, .55); foe.slam = g.time + 1; }),
  R('Collapse', 'Void', 'Pulls enemies in and breaks 1 shield', (g, foe) => { for (const f of others(g, foe, .28)) knock(f, (foe.x - f.x) * 1.6, (foe.y - f.y) * 1.6); const w = g.walls.find(q => q.owner === foe && q.hits < 99); if (w) w.hits = 0; fx(g, foe.x, foe.y, FX.suction, .13, .3); }),
  R('Conduction', 'Arc', 'Jumps to the nearest enemy for 35%', (g, foe, dealt) => { const next = others(g, foe, .45).sort((a, b) => dist(a, foe) - dist(b, foe))[0]; if (next) { spark(g, foe, next); hurt(g, next, dealt * .35, 'Arc'); } }),
  R('Chill', 'Frost', '25% slower for 2.5s, shots too', (g, foe) => { foe.chill = 2.5; for (const s of g.bullets) if (dist(s, foe) < .25) { s.vx *= .75; s.vy *= .75; } }),
  R('Rot', 'Blight', '3 damage ticks over 3s', (g, foe) => rot(foe, 2 + g.ballTier)),
  R('Daze', 'Mind', 'Delays its attack 0.4s', (g, foe) => { foe.timer += .4; for (const s of g.bullets) if (dist(s, foe) < .3) { s.vx *= .9; s.vy *= .9; } }),
];
export const SYNERGIES: readonly Reaction[] = [
  R('Shatter', 'Kinetic+Frost', 'Burst of damage and ice shards', (g, foe, dealt) => { foe.shatter = true; blast(g, foe, .16, dealt * .8, 'Kinetic', FX.ice); for (let i = 0; i < 5; i++) shoot(g.shots, { x: foe.x, y: foe.y, vx: Math.cos(i * 1.257) * .6, vy: Math.sin(i * 1.257) * .6, icon: FX.frost, damage: dealt * .3, type: 'Frost', life: .45, r: .015, hit: new Set([foe]), src: -1 }); }),
  R('Rupture', 'Kinetic+Blight', 'Pops Rot at once and splashes a pool', (g, foe, dealt) => { foe.shatter = true; if (!popRot(g, foe, 1)) hurt(g, foe, dealt * .5, 'Blight'); zone(g, { x: foe.x, y: foe.y, r: .08, life: 2, kind: 'acid', icon: FX.toxic, damage: 2 + g.ballTier, type: 'Blight', src: -1 }); }),
  R('Superconduct', 'Arc+Frost', '+25% damage taken for 4s, in a wide wave', (g, foe) => { fx(g, foe.x, foe.y, FX.gleam, .3, .35); for (const f of [foe, ...others(g, foe, .28)]) f.vulnerable = Math.max(f.vulnerable, 4); }),
  R('Singularity Surge', 'Arc+Void', 'Pulls enemies in, then zaps them all', (g, foe, dealt) => { for (const f of others(g, foe, .38)) { knock(f, (foe.x - f.x) * 1.5, (foe.y - f.y) * 1.5); spark(g, foe, f); hurt(g, f, dealt * .5, 'Arc'); } hurt(g, foe, dealt * .4, 'Arc'); }),
  R('Oblivion', 'Void+Mind', 'Erases nearby bullets, bonus Mind damage', (g, foe, dealt) => { g.bullets = g.bullets.filter(s => dist(s, foe) > .26); fx(g, foe.x, foe.y, FX.hole, .16, .35); hurt(g, foe, dealt * .5, 'Mind'); }),
  R('Fever Dream', 'Blight+Mind', 'Rot bites harder, attacks misfire', (g, foe) => { foe.fever = 4; rot(foe, 2 + g.ballTier); knock(foe, (g.rng.next() - .5) * .8, (g.rng.next() - .5) * .8); }),
  R('Charm', 'Frost+Mind', 'Fights its friends, then bursts', (g, foe) => { if (foe.charmed <= 0) foe.charmed = foe.boss ? 2 : 4; fx(g, foe.x, foe.y, FX.heart, .1, .6); }),
];
export const COMBOS: readonly Reaction[] = [
  R('Railgun Freeze', 'Kinetic+Arc+Frost', 'Locks it, then a piercing lance along your path', (g, foe, dealt) => {
    foe.frozen = Math.max(foe.frozen, foe.boss ? .4 : .9);
    const b = ball(g), v = Math.hypot(b.vx, b.vy) || 1, u = v > .05 ? { x: b.vx / v, y: b.vy / v } : { x: 0, y: -1 };
    zone(g, { x: foe.x - u.x * 2, y: foe.y - u.y * 2, x2: foe.x + u.x * 2, y2: foe.y + u.y * 2, r: .02, kind: 'lane', life: .3, icon: FX.zap });
    for (const f of [...g.foes]) { const along = (f.x - foe.x) * u.y - (f.y - foe.y) * u.x; if (Math.abs(along) < radius(f) + .03) hurt(g, f, dealt * 1.2, 'Arc'); }
  }),
  R('Eldritch Bloom', 'Void+Blight+Mind', 'A lingering puddle that slows and rots', (g, foe) => zone(g, { x: foe.x, y: foe.y, r: .15, life: 5, kind: 'bloom', icon: FX.squid, damage: 3 + g.ballTier, type: 'Void', src: -1 })),
  R('Entropy Crash', 'Kinetic+Void+Blight', 'Massive knockback, then Rot pops at 1.5x', (g, foe, dealt, from) => { shoveOff(foe, from, 1.2); foe.slam = g.time + 1.2; g.shake = Math.max(g.shake, .2); if (!popRot(g, foe, 1.5)) hurt(g, foe, dealt, 'Void'); blast(g, foe, .18, dealt * .6, 'Void', FX.hole); }),
  R('Neural Lock', 'Arc+Frost+Mind', 'Freezes attack timers in a wide ring, with static', (g, foe, dealt) => { const all = [foe, ...others(g, foe, .4)]; all.forEach((f, i) => { f.locked = Math.max(f.locked, 1.6); fx(g, f.x, f.y, FX.dial, .08, .8); if (i) { spark(g, all[i - 1], f); hurt(g, f, dealt * .25, 'Arc'); } }); }),
];
export const REACTIONS = [...CONCENTRATES, ...SYNERGIES, ...COMBOS];

const MARK = 2.5;
/** Which reactions a strike sets off: its own types plus those still marked on the target. */
export function reactionsFor(strike: readonly RpdType[], marks: readonly RpdType[]): Reaction[] {
  const all = new Set([...strike, ...marks]), fresh = (r: Reaction) => r.types.every(t => all.has(t)) && r.types.some(t => strike.includes(t));
  const stacked = (t: RpdType) => strike.filter(x => x === t).length > 1 || marks.includes(t);
  return [
    ...CONCENTRATES.filter(r => strike.includes(r.types[0]) && (new Set(strike).size === 1 && all.size === 1 || stacked(r.types[0]))),
    // Every Synergy that qualifies fires, on top of a Combo.
    ...SYNERGIES.filter(fresh), ...COMBOS.filter(fresh),
  ];
}
/** Called for each real hit an item lands. */
export function strikeFoe(g: Game, foe: Foe, types: readonly RpdType[], dealt: number, from: Point, slot: number): void {
  if (!types.length) return;
  const marks = [...foe.marks].filter(([, until]) => until > g.time).map(([t]) => t);
  const set = reactionsFor(types, marks);
  let row = 0;
  for (const r of set) {
    const key = `r${r.name}`;
    if ((foe.mem[key] ?? -9) > g.time) continue;
    foe.mem[key] = g.time + (r.types.length === 1 ? .8 : 1.5);
    g.seen[r.name] = (g.seen[r.name] ?? 0) + 1;
    quietly(g, () => r.run(g, foe, dealt, from));
    if (r.types.length > 1) { fx(g, foe.x, foe.y - radius(foe) - .02 - .045 * row++, '', .02, .9, r.name); g.effects.at(-1)!.color = TYPE_COLORS[r.types[0]]; }
  }
  // From World 4, an enemy made of two types feeds a second reaction of its own.
  const own = foeTypes(foe), next = g.world >= 4 && own.length > 1 && set.some(r => r.types.length > 1) ? SYNERGIES.find(r => !set.includes(r) && r.types.every(t => own.includes(t))) : undefined;
  if (next && (foe.mem.chain ?? -9) < g.time) {
    foe.mem.chain = g.time + 2.5; g.seen[next.name] = (g.seen[next.name] ?? 0) + 1;
    later(g, .18, () => { if (g.foes.includes(foe)) quietly(g, () => next.run(g, foe, dealt * .5, from)); });
    fx(g, foe.x, foe.y - radius(foe) - .02 - .045 * row++, '', .02, .9, `+ ${next.name}`); g.effects.at(-1)!.color = TYPE_COLORS[next.types[0]];
  }
  // A reaction with partners spends the marks it used.
  const spent = new Set(set.filter(r => r.types.length > 1).flatMap(r => r.types));
  for (const t of spent) foe.marks.delete(t);
  for (const t of types) if (!spent.has(t)) foe.marks.set(t, g.time + MARK);
  if (g.time < (foe.mem.proc ?? 0)) return;
  foe.mem.proc = g.time + .35;
  rollStatus(g, types, luck(g, slot), def => { afflict(g, foe, def.key); g.seen[def.name] = (g.seen[def.name] ?? 0) + 1; });
}

/* -------------------------------------------------- Lingering effects */
/** Damage multiplier from the target's statuses. Brittle is spent by the hit. */
export function softness(foe: Foe): number {
  let k = 1;
  if (foe.status.brittle > 0) { k *= 2; foe.status.brittle = 0; }
  if (foe.status.decaying > 0) k *= 1 + .06 * (4 - Math.min(4, foe.status.decaying));
  return k;
}
export const armorOf = (g: Game, foe: Foe, type: RpdType, from?: Point) => foe.status.hollowed > 0 ? 1 : ARMOR[foe.def.name]?.(g, foe, type, from) ?? 1;
export const knockScale = (foe: Foe) => (foe.status.braced > 0 ? 1.6 : 1) * (foe.status.decaying > 0 ? 1.8 : 1);
export const healScale = (foe: Foe) => foe.status.hollowed > 0 ? 0 : foe.status.tainted > 0 ? .5 : 1;
/** Movement and attack speed multipliers. */
export const foePace = (g: Game, foe: Foe) => (foe.chill > 0 ? .75 : 1) * (foe.status.frostbitten > 0 ? .6 : 1) * (foe.status.overloaded > 0 ? (Math.sin(g.time * 9) > 0 ? 1.7 : .15) : 1);
export const foeTempo = (g: Game, foe: Foe) => (foe.chill > 0 ? .75 : 1) * (foe.status.stiffened > 0 ? .55 : 1) * (foe.status.outOfSync > 0 ? .4 + Math.abs(Math.sin(g.time * 5)) : 1)
  * (g.foes.some(f => f !== foe && f.status.haunted > 0 && dist(f, foe) < .3) ? .6 : 1);
/** Some attacks simply fail. */
export const misfires = (g: Game, foe: Foe) => foe.status.forgotten > 0 && g.rng.next() < .5 || foe.fever > 0 && g.rng.next() < .35;

export function tickFoe(g: Game, foe: Foe, dt: number): void {
  for (const s of STATUSES) foe.status[s.key] = Math.max(0, foe.status[s.key] - dt);
  foe.chill = Math.max(0, foe.chill - dt); foe.fever = Math.max(0, foe.fever - dt); foe.locked = Math.max(0, foe.locked - dt);
  for (const d of foe.dots) if ((d.t -= dt) <= 0) { d.t = 1; d.left--; quietly(g, () => hurt(g, foe, d.damage * (foe.fever > 0 ? 1.5 : 1), d.type)); }
  foe.dots = foe.dots.filter(d => d.left > 0);
  const near = sockets(g).sort((a, b) => dist(a, foe) - dist(b, foe))[0], pull = (to: Point, by: number) => { const d = dist(to, foe) || 1; if (d > .02) { foe.vx += (to.x - foe.x) / d * by * dt; foe.vy += (to.y - foe.y) / d * by * dt; } };
  const st = foe.status;
  if (st.braced > 0) foe.vx += Math.sin(g.time * 14 + foe.phase) * .5 * dt;
  if (st.hypnotized > 0 && near) pull(near, .5);
  if (st.polarized > 0) { if (near) pull(near, .35); for (const f of g.foes) if (f !== foe && f.def.type === foe.def.type && dist(f, foe) < .3) pull(f, -.5); }
  if (st.paranoid > 0 && (dist(ball(g), foe) < .3 || g.shots.some(s => dist(s, foe) < .2) || g.foes.some(f => f !== foe && dist(f, foe) < .2))) { foe.vx += (g.rng.next() - .5) * 9 * dt; foe.vy += (g.rng.next() - .5) * 9 * dt; }
  if (st.tainted > 0 && g.rng.next() < dt * 4) fx(g, foe.x, foe.y + radius(foe), FX.ink, .03, .8);
  if (foe.charmed > 0) charmed(g, foe, dt);
}
/** A charmed enemy brawls with its neighbours. Alone, or when it ends, it bursts. */
function charmed(g: Game, foe: Foe, dt: number): void {
  foe.charmed -= dt;
  const rival = others(g, foe, 9).filter(f => f.charmed <= 0).sort((a, b) => dist(a, foe) - dist(b, foe))[0];
  if (!rival || foe.charmed <= 0) {
    foe.charmed = 0;
    const burst = foe.maxHp * (foe.boss ? .06 : .3);
    quietly(g, () => { hurt(g, foe, burst, foe.def.type); for (const f of others(g, foe, .22)) hurt(g, f, burst * .6, foe.def.type); });
    fx(g, foe.x, foe.y, FX.ring, .24, .4); fx(g, foe.x, foe.y, FX.heart, .12, .5);
    return;
  }
  const d = dist(rival, foe) || 1;
  if (!foe.def.anchored) { foe.vx += (rival.x - foe.x) / d * 1.1 * dt; foe.vy += (rival.y - foe.y) / d * 1.1 * dt; }
  if ((foe.mem.brawl ?? 0) <= g.time && d < (foe.def.anchored ? .5 : radius(foe) + radius(rival) + .06)) { foe.mem.brawl = g.time + .7; fx(g, (foe.x + rival.x) / 2, (foe.y + rival.y) / 2, FX.slash, .08, .3); quietly(g, () => hurt(g, rival, foe.maxHp * .12, foe.def.type)); }
}

/** The ball's own statuses, each step. */
export function tickBall(g: Game, dt: number): void {
  const st = g.ballStatus;
  for (const s of STATUSES) st[s.key] = Math.max(0, st[s.key] - dt);
  if (!live(g)) return;
  const b = ball(g), v = Math.hypot(b.vx, b.vy), add = (vx: number, vy: number) => { const n = ball(g); setBall(g, { vx: n.vx + vx * dt, vy: n.vy + vy * dt }); }, scale = (k: number) => { const n = ball(g); setBall(g, { vx: n.vx * k, vy: n.vy * k }); };
  const pegs = sockets(g).sort((x, y) => dist(x, b) - dist(y, b)), toward = (p: Point, by: number) => { const d = dist(p, b) || 1; if (d > .05) add((p.x - b.x) / d * by, (p.y - b.y) / d * by); };
  if (st.charged > 0) { const c = g.parts.filter(p => p.spec.family === 'charm').map(p => ({ x: p.x * 1.5, y: p.y })).sort((x, y) => dist(x, b) - dist(y, b))[0]; if (c) toward(c, .4); }
  if (st.polarized > 0 && pegs[0]) toward(pegs[0], Math.sin(g.time * 2) > 0 ? .5 : -.35);
  if (st.frostbitten > 0 && v > .85) scale(1 - 2.5 * dt);
  if (st.paranoid > 0 && v < .5) add((g.rng.next() - .5) * 9, 0);
  if (st.hypnotized > 0 && v < .7) add((.735 - b.x) * 1.6, 0);
  if (st.overloaded > 0) scale(Math.floor(g.time) % 2 ? 1 + .5 * dt : 1 - 1.1 * dt);
  if (st.decaying > 0) scale(1 - .3 * dt);
  if (st.haunted > 0 && g.rng.next() < dt * 5) g.ghosts.push({ x: b.x, y: b.y, life: 1.2 });
  for (const o of g.ghosts) o.life -= dt;
  g.ghosts = g.ghosts.filter(o => o.life > 0);
  // Ghosts pull weak shots off target.
  for (const s of g.bullets) for (const o of g.ghosts) if (dist(s, o) < .1) { s.vx += (o.x - s.x) * 3 * dt; s.vy += (o.y - s.y) * 3 * dt; }
}
/** Bounce changes from ball statuses. */
export function statusBounce(g: Game, kind: string): void {
  const st = g.ballStatus, b = ball(g), k = (n: number) => setBall(g, { vx: b.vx * n, vy: b.vy * n });
  if (kind === 'flipper') { st.decaying = 0; if (st.braced > 0) setBall(g, { vx: b.vx + (g.rng.next() - .5) * .3, vy: b.vy * .85 }); else if (st.stiffened > 0) k(.85); }
  if (kind === 'wall' && st.brittle > 0) k(.8);
}
/** Hitting a wall hurts a foe that was just slammed, or is Fractured. */
export function foeWall(g: Game, foe: Foe, speed: number): void {
  if ((foe.slam > g.time || foe.status.fractured > 0) && speed > .15 && (foe.mem.wall ?? 0) < g.time) { foe.mem.wall = g.time + .5; quietly(g, () => hurt(g, foe, 4 + speed * 14, 'Kinetic')); fx(g, clamp(foe.x, LEFT, RIGHT), clamp(foe.y, TOP, FLOOR), FX.ring, .1, .3); }
}
