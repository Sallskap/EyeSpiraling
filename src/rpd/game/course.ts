/** World 5's long courses: floors joined by bends, a small flipper hung at each one, lifts back up, gates to pass and a wave behind you. */
import { FX, TOP, setTop } from './data';
import { ball, clamp, dist, fx, live, setBall, zone, type Game, type Point } from './core';
import { alongCourse, bendsOf, confine, courseAt, courseLength, deckOf, decksOf, entry, isTall, topOf, type Shape } from './shape';
import type { PinballPart } from '../../mechanics/PinballBoard';

/** A hoop to pass through. `s` is how far down the course it stands. */
export interface Gate extends Point { s: number; lit: boolean; shut?: boolean }
/** The hazard rolling down behind you. */
export interface Wave { s: number; speed: number; wait: number; at: number; /** It has just caught the ball. */ hit?: boolean }
export interface Lift extends Point { deck: number }
export const LIFT_R = .05;
/** Gates on the racing line are wide: the trick there is the clock, not the aim. */
export const gateR = (g: Game): number => g.wave || g.relay ? .085 : .064;

/** Point the ceiling, and the shared table's, at this room. */
export function fitRoom(g: Game): void {
  const top = topOf(g.shape);
  if (TOP !== top) setTop(top);
  if (g.table) g.table.topWall = isTall(g.shape) ? top - .03 : undefined;
}
/** Every bend has a small flipper of its own. It answers A or D like the big ones. */
export function buildStations(g: Game): void {
  const board = g.table.board;
  for (const b of bendsOf(g.shape)) {
    const part = board.addPart(`FLIPPER_${b.side === 'left' ? 'LEFT' : 'RIGHT'}_${g.shape === 'fork' ? 'SMALL' : 'LARGE'}`), deg = b.side === 'left' ? 12 : 348;
    board.inventory.splice(board.inventory.indexOf(part), 1); board.floors[1].push(part);
    Object.assign(part, { placed: true, station: true, points: null, wideTable: true, x: b.pivot.x / 1.5, y: b.pivot.y, rotation: deg, rotationDeg: deg, flipX: false });
  }
}
export const stationsOf = (g: Game): PinballPart[] => isTall(g.shape) ? g.table.board.floors[1].filter(p => p.station) : [];
/** Something is holding the small flippers down. */
export const jam = (g: Game, secs: number): void => { if (isTall(g.shape)) { g.jammed = g.time + secs; for (const b of bendsOf(g.shape)) fx(g, b.pivot.x, b.pivot.y, FX.gear, .09, 1); } };

/** Under each shelf, a lift back to the floor above. */
const liftCache = new Map<Shape, Lift[]>();
export function liftsOf(shape: Shape): readonly Lift[] {
  let list = liftCache.get(shape);
  if (list) return list;
  const decks = decksOf(shape), bends = bendsOf(shape);
  list = decks.slice(1).map((d, i) => {
    const deck = i + 1, above = bends.find(b => b.deck === i)!, own = bends.find(b => b.deck === deck);
    // Over this floor's own flipper, or across from where you fell in.
    const p = { x: shape === 'fork' ? .735 : own ? own.pivot.x + (own.side === 'left' ? .1 : -.1) : above.side === 'left' ? .3 : 1.17, y: d.top - .1 };
    while (deckOf(shape, p) < deck) p.y += .01;
    p.y += .05; confine(shape, p, .062);
    return { ...p, deck };
  });
  liftCache.set(shape, list);
  return list;
}
/** Open air on one floor. */
export const deckAir = (g: Game, k: number): Point => { const d = decksOf(g.shape)[k]; const p = { x: .3 + g.rng.next() * .87, y: d.top + .1 + g.rng.next() * Math.max(.05, d.bottom - d.top - .24) }; confine(g.shape, p, .07); return p; };
/** Keep something on the floor it is on. */
export function sameDeck(shape: Shape, from: Point, to: Point): Point {
  if (!isTall(shape) || deckOf(shape, from) === deckOf(shape, to)) return to;
  const d = decksOf(shape)[deckOf(shape, from)];
  return { x: to.x, y: clamp(to.y, d.top + .1, d.bottom - .1) };
}

/* ----------------------------------------------- Setting them up */
/** One hoop in the open air of every floor, in any order you like. With `line` they stand on the racing line instead, in order. */
export function layGates(g: Game, line = false): void {
  const L = courseLength(g.shape), decks = decksOf(g.shape), n = Math.max(3, decks.length);
  g.gates = Array.from({ length: n }, (_, i) => {
    let p: Point;
    if (line || !isTall(g.shape)) p = alongCourse(g.shape, L * (i + .72) / (n + .1));
    else { p = deckAir(g, i); for (let t = 0; t < 30 && (bendsOf(g.shape).some(b => dist(b, p) < .2) || liftsOf(g.shape).some(l => dist(l, p) < .16)); t++) p = deckAir(g, i); }
    confine(g.shape, p, .06);
    return { x: p.x, y: p.y, s: courseAt(g.shape, p), lit: false };
  });
}
export function startWave(g: Game): void { g.wave = { s: 0, speed: courseLength(g.shape) / Math.max(17, 27 - g.level), wait: 3, at: 0 }; }
/** Rails that hurry the ball along every floor. */
export function boostRails(g: Game): void {
  const L = courseLength(g.shape);
  for (let s = .15; s < L - .4; s += .3) { const p = alongCourse(g.shape, s); if (bendsOf(g.shape).every(b => dist(b, p) > .2)) zone(g, { x: p.x, y: p.y + .03, r: .06, kind: 'haste', life: 1e9, icon: FX.arrow, angle: p.angle }); }
}
/** A fresh launch: the wave starts over, and so do its gates. */
export function relaunchCourse(g: Game): void { if (g.wave) { startWave(g); for (const o of g.gates ?? []) o.lit = o.shut = false; } }
/** Where a launched ball comes in: the top, or the last gate you lit on a Relay Course. */
export const startOf = (g: Game): Point => { const last = g.relay ? g.gates?.filter(o => o.lit).at(-1) : undefined; return last ? { x: last.x, y: last.y } : entry(g.shape); };

/* --------------------------------------------------- Every step */
export function updateCourse(g: Game, dt: number): void {
  if (isTall(g.shape)) for (const p of stationsOf(g)) p.placed = !(g.jammed && g.jammed > g.time);
  if (!live(g)) return;
  const b = ball(g);
  if (isTall(g.shape) && g.time > (g.ballState.lift ?? 0)) {
    const up = liftsOf(g.shape).find(l => dist(l, b) < LIFT_R);
    if (up) {
      const to = decksOf(g.shape)[up.deck - 1], out = bendsOf(g.shape).find(o => o.deck === up.deck - 1)!, p = { x: to.x + (g.shape === 'fork' ? 0 : out.side === 'left' ? -.25 : .25), y: to.top + .12 };
      confine(g.shape, p, .05); fx(g, up.x, up.y, FX.suction, .12, .4); fx(g, p.x, p.y, FX.flash, .12, .4);
      setBall(g, { ...p, vx: (out.side === 'left' ? -1 : 1) * .3, vy: -.15 });
      g.ballState.lift = g.time + 1.2; g.still = { ...p, t: 0 };
      return;
    }
  }
  const next = g.gates?.findIndex(o => !o.lit && !o.shut) ?? -1;
  g.gates?.forEach((o, i) => {
    if (o.lit || o.shut || dist(o, b) > gateR(g) + .012 || (g.relay && i !== next)) return;
    o.lit = true; g.score += 300; fx(g, o.x, o.y, FX.flash, .15, .5);
    if (g.relay && g.gates!.some(x => !x.lit)) g.message = 'Checkpoint. Launches start from here';
  });
  if (g.wave && g.gates?.some(o => !o.lit)) rollWave(g, g.wave, b, dt);
}
function rollWave(g: Game, w: Wave, b: Point, dt: number): void {
  if (w.wait > 0) { w.wait -= dt; return; }
  w.s += w.speed * dt;
  for (const o of g.gates!) if (!o.lit && !o.shut && o.s < w.s) { o.shut = true; fx(g, o.x, o.y, FX.plate, .13, .6); }
  // One missed gate ends the run, so nobody chases a lost cause.
  if (g.gates!.some(o => o.shut)) { back(g, 'The wave closed the gate. Back to the start'); return; }
  const at = courseAt(g.shape, b);
  if (at < w.s && w.s - at < 1.2) {
    // Caught: a crack, and a shove on down the course.
    const to = alongCourse(g.shape, w.s + .12), d = dist(to, b) || 1;
    setBall(g, { vx: (to.x - b.x) / d * .8, vy: (to.y - b.y) / d * .8 });
    if (g.time > w.at) { w.at = g.time + 1.2; w.hit = true; }
  }
}
function back(g: Game, why: string): void {
  relaunchCourse(g);
  const p = entry(g.shape); fx(g, ball(g).x, ball(g).y, FX.suction, .15, .4);
  setBall(g, { ...p, vx: -.5, vy: 0 }); g.still = { ...p, t: 0 }; g.message = why;
}
/** Goal progress, for the count at the top. */
export const gatesLit = (g: Game): number => g.gates?.filter(o => o.lit).length ?? 0;
