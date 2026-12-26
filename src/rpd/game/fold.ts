/** World 6, the folded halls: rooms with a second floor over the first, and walls that are missing and open onto each other. */
import { PinballWidget } from '../../minigames/PinballWidget';
import { PinballBoard } from '../../mechanics/PinballBoard';
import { FX } from './data';
import { TOP, ball, clamp, dist, fx, live, setBall, type Foe, type Game, type Point } from './core';
import { fitRoom } from './course';
import { syncParts } from './parts';
import { randomAir } from './moves';
import { EDGES, confine, decksOf, isTall, type Shape } from './shape';

/* ---------------------------------------------------- Linked walls */
/** A missing stretch of wall. `n` points into the room, and a to b always runs the same way round it. */
export interface Gap { a: Point; b: Point; nx: number; ny: number }
/** Gaps that open onto each other: go in at one, come out of the next one round. */
export interface Loop { tone: number; gaps: Gap[]; /** Boarded up until then. */ shut?: number }
const WEST = .135, EAST = 1.335, ROOF = .055, FOOT = .59, SHOULDER = .27, TRIM = .04, SHORTEST = .28;
const gap = (a: Point, b: Point, nx: number, ny: number): Gap => {
  const len = dist(a, b), x = (b.x - a.x) / len, y = (b.y - a.y) / len, p = { x: a.x + x * TRIM, y: a.y + y * TRIM }, q = { x: b.x - x * TRIM, y: b.y - y * TRIM };
  return x * -ny + y * nx > 0 ? { a: p, b: q, nx, ny } : { a: q, b: p, nx, ny };
};
/** The walls long enough to go missing. Never one the ball could lie on. */
export function wallsOf(shape: Shape): Gap[] {
  const sides = (top: number) => [gap({ x: WEST, y: top }, { x: WEST, y: FOOT }, 1, 0), gap({ x: EAST, y: top }, { x: EAST, y: FOOT }, -1, 0)];
  if (shape === 'square') return [...sides(ROOF), gap({ x: WEST, y: ROOF }, { x: EAST, y: ROOF }, 0, 1)];
  const list = EDGES[shape].filter(e => dist(e.a, e.b) >= SHORTEST && (isTall(shape) ? Math.abs(e.nx) > .9 : e.ny > -.35)).map(e => gap(e.a, e.b, e.nx, e.ny));
  return shape === 'pentagon' ? [...list, ...sides(SHOULDER)] : list;
}
/** Take some walls away: a pair, sometimes two pairs, sometimes three in a ring. */
export function linkWalls(g: Game): void {
  const list = wallsOf(g.shape);
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(g.rng.next() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  const roll = g.rng.next();
  g.links = list.length < 2 ? undefined : list.length > 3 && roll < .35 ? [{ tone: 0, gaps: list.slice(0, 2) }, { tone: 1, gaps: list.slice(2, 4) }] : [{ tone: 0, gaps: list.slice(0, list.length > 2 && roll < .6 ? 3 : 2) }];
}
export const middle = (o: Gap): Point => ({ x: (o.a.x + o.b.x) / 2, y: (o.a.y + o.b.y) / 2 });
/** The gap you come out of. */
export const partner = (loop: Loop, i: number): Gap => loop.gaps[(i + 1) % loop.gaps.length];
/** Carry something through a missing wall. Its path turns with the walls, so a perpendicular pair turns it a quarter. */
export function through(g: Game, o: { x: number; y: number; vx: number; vy: number }, pad: number, dt = 0): Gap | undefined {
  for (const loop of g.links ?? []) if ((loop.shut ?? 0) <= g.time) for (const [i, e] of loop.gaps.entries()) {
    const d = (o.x - e.a.x) * e.nx + (o.y - e.a.y) * e.ny, into = o.vx * e.nx + o.vy * e.ny;
    if (into > -.02 || d + into * dt > pad || d < -.12) continue;
    const len = dist(e.a, e.b), k = ((o.x - e.a.x) * -e.ny + (o.y - e.a.y) * e.nx) / len;
    if (k < 0 || k > 1) continue;
    const to = partner(loop, i), long = dist(to.a, to.b), at = clamp(1 - k, .03 / long, 1 - .03 / long) * long, along = o.vx * -e.ny + o.vy * e.nx, out = Math.max(.12, -into);
    o.x = to.a.x - to.ny * at + to.nx * (pad + .006); o.y = to.a.y + to.nx * at + to.ny * (pad + .006);
    o.vx = to.nx * out + to.ny * along; o.vy = to.ny * out - to.nx * along;
    return to;
  }
  return undefined;
}

/* ------------------------------------------------------- Two floors */
/** Everything that belongs to one floor. The floor you are not on waits, frozen. */
const PER_FLOOR = ['shape', 'parts', 'mounts', 'foes', 'bullets', 'shots', 'zones', 'walls', 'tethers', 'hexes', 'turrets', 'minions', 'pieces', 'targets', 'pickups', 'later', 'links', 'bubbles'] as const;
export type Loft = Pick<Game, typeof PER_FLOOR[number]> & { board: PinballBoard; /** Seconds the ground floor has stood empty. */ idle: number };
/** Change floors. `floor` is 0 on the ground and 1 upstairs. */
export function swapFloors(g: Game): void {
  const loft = g.loft;
  if (!loft) return;
  const was = g.table, other = { board: was.board, idle: 0, ...Object.fromEntries(PER_FLOOR.map(k => [k, g[k]])) } as Loft;
  Object.assign(g, Object.fromEntries(PER_FLOOR.map(k => [k, loft[k]])));
  g.table = new PinballWidget(50_000, loft.board, g.rng);
  // The same ball and the same flippers, over a different floor.
  Object.assign(g.table, { ball: was.ball, ballMode: was.ballMode, isActive: was.isActive, leftFlipper: was.leftFlipper, rightFlipper: was.rightFlipper, leftFlipperProgress: was.leftFlipperProgress, rightFlipperProgress: was.rightFlipperProgress });
  g.loft = other; g.floor = g.floor ? 0 : 1; g.build = {}; g.carry = undefined;
  fitRoom(g);
}
/** Do something on the other floor without going there. */
export function onOtherFloor(g: Game, run: () => void): void { swapFloors(g); run(); swapFloors(g); }
/** Put an empty floor over this one, and fill it. */
export function addLoft(g: Game, shape: Shape, fill: () => void): void {
  const board = new PinballBoard();
  board.floors[1].splice(0);
  g.loft = { shape, board, idle: 0, parts: [], mounts: new Set(), foes: [], bullets: [], shots: [], zones: [], walls: [], tethers: [], hexes: [], turrets: [], minions: [], pieces: [], targets: [], pickups: [], later: [], links: undefined, bubbles: undefined };
  onOtherFloor(g, fill);
}
/** The room is one floor again, and you are on the ground. What was dropped upstairs comes with you. */
export function foldAway(g: Game): void {
  if (g.floor) { swapFloors(g); syncParts(g); if (live(g)) setBall(g, spotFrom(g, ball(g))); }
  for (const p of g.loft?.pickups ?? []) { confine(g.shape, p, .02); g.pickups.push(p); }
  g.loft = g.links = g.shift = undefined; g.floor = 0; g.landing = false;
}
/** Everyone still standing, on either floor. */
export const crowd = (g: Game): number => g.foes.length + (g.loft?.foes.length ?? 0);

/** Where the ball is headed next: up, down, or to another spot if there is only the one floor. */
export interface Shift { /** You pick the spot. */ choose?: boolean; at?: Point; /** Only once the ball is lost: back to the ground, nothing else. */ reset?: boolean }
const spotFrom = (g: Game, p: Point): Point => { const at = { x: clamp(p.x, .2, 1.27), y: clamp(p.y, TOP + .05, .58) }; confine(g.shape, at, .05); return at; };
/** Moves the ball between floors, between steps. True while the room should hold still. */
export function updateFloors(g: Game): boolean {
  const s = g.shift;
  if (s) {
    g.shift = undefined;
    if (s.reset) { if (g.floor) { swapFloors(g); syncParts(g); } return false; }
    if (!live(g)) return false;
    const from = ball(g); fx(g, from.x, from.y, FX.suction, .14, .4);
    if (g.loft) {
      swapFloors(g); g.echoes = []; g.effects = [];
      for (const p of g.parts) p.inside = false;
      syncParts(g);
      g.message = s.at ? 'You drop back to the ground floor' : g.floor ? 'Second floor' : 'Ground floor';
      for (const f of g.loft.foes.filter(o => o.mem.tails)) g.later.push({ t: 1.6, run: () => comeAlong(g, f) });
    }
    const at = spotFrom(g, s.at ?? randomAir(g));
    setBall(g, { ...at, vx: s.at ? from.vx * .5 : (g.rng.next() - .5) * .9, vy: s.at ? .1 : -.25 - g.rng.next() * .3 });
    g.still = { ...at, t: 0 }; g.invulnerable = Math.max(g.invulnerable, .7); fx(g, at.x, at.y, FX.flash, .14, .4);
    // Ladders on this floor rest too, so you never bounce straight back.
    for (const p of g.parts) if (p.spec.key === 'ladder' || p.spec.key === 'lift') p.at = g.time;
    if (s.choose) { g.landing = true; g.message = 'Choose where to come out: point, then click or press Space'; }
  }
  if (!g.landing) return false;
  setBall(g, { ...spotFrom(g, g.pointer), vx: 0, vy: 0 });
  return true;
}
/** Come out where you are pointing. */
export function land(g: Game, p: Point = g.pointer): void {
  if (!g.landing) return;
  g.landing = false; g.message = '';
  const at = spotFrom(g, p);
  setBall(g, { ...at, vx: 0, vy: -.35 }); g.still = { ...at, t: 0 }; fx(g, at.x, at.y, FX.flash, .16, .4);
}
/** Someone from the floor you left turns up on this one. */
export function comeAlong(g: Game, f: Foe, at: Point = randomAir(g)): void {
  if (!g.loft?.foes.includes(f)) return;
  g.loft.foes = g.loft.foes.filter(o => o !== f);
  arrive(g, f, at);
}
const settleFoe = (f: Foe, at: Point): void => { Object.assign(f, { x: at.x, y: at.y, vx: 0, vy: 0, dashes: [], hidden: .7, pull: 0, sling: undefined }); for (const k of ['s', 'k', 'deck']) delete f.mem[k]; };
function arrive(g: Game, f: Foe, at: Point): void {
  const spot = { x: at.x, y: at.y };
  confine(g.shape, spot, f.boss ? .095 : .055);
  settleFoe(f, spot);
  g.foes.push(f); fx(g, spot.x, spot.y, FX.arrow, .13, .7);
}
/** Slip off to the floor you are not on. */
export function slipAway(g: Game, f: Foe): boolean {
  if (!g.loft || !g.foes.includes(f)) return false;
  g.foes = g.foes.filter(o => o !== f); fx(g, f.x, f.y, FX.suction, .2, .7);
  const spot = { ...decksOf(g.loft.shape).at(-1)! };
  confine(g.loft.shape, spot, f.boss ? .095 : .055);
  settleFoe(f, spot); g.loft.foes.push(f);
  g.message = `${f.def.name} went ${g.floor ? 'down' : 'up'} a floor`;
  return true;
}
/** After a save, anything that was mid-air on the other floor is gone. */
export function settle(loft: Loft | undefined): void { if (loft) { Object.assign(loft, { later: [], bullets: [], shots: [], zones: [], tethers: [] }); for (const f of loft.foes) { f.dashes = []; f.pull = 0; f.bond = undefined; } } }
export const PATIENCE = 20;
/** Whoever is left upstairs does not wait for ever, so a lost ladder never ends a run. */
export function restless(g: Game, dt: number): void {
  const up = g.loft;
  if (!up || g.floor) return;
  if (g.foes.length || g.targets.length || !up.foes.length && !up.targets.length) { up.idle = 0; return; }
  if ((up.idle += dt) < PATIENCE) return;
  up.idle = 0; g.message = 'Tired of waiting, they come down to you';
  for (const f of [...up.foes]) comeAlong(g, f);
  for (const t of up.targets.splice(0)) { confine(g.shape, t, .05); g.targets.push(t); }
}
