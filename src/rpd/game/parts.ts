/** All 23 Charms and 23 Hexes, plus build mode. Parts the shared table already knows run on the shared
 *  physics (`shared`); the rest are resolved here with the same ball. */
import type { PinballAttachmentPoint, PinballPart, PinballPartType } from '../../mechanics/PinballBoard';
import { pinballPartLinearSegment, pinballPartFlipperSegment } from '../../mechanics/PinballBoard';
import type { RpdType } from '../data/registry';
import { BALLS, FX } from './data';
import { take } from './items';
import { debuffTime, mod, scoreScale, socketCap, tag } from './mods';
import { LEFT, RIGHT, TOP, ball, clamp, dist, fx, live, segmentDistance, setBall, type Game, type Point } from './core';
import { emit } from './weapons';
import { confine, inside } from './shape';
import { keepsOpen } from './seal';
import { ballBounce, phasing, spawnEcho } from './balls';

export type Family = 'charm' | 'hex';
export interface PartSpec {
  key: string; name: string; icon: string; family: Family; hint: string; points: number; color: string;
  /** Sockets it spans. */
  span: 1 | 2; shared?: PinballPartType; turns?: boolean; hole?: boolean; solid?: boolean;
}
const c = (key: string, name: string, icon: string, points: number, color: string, hint: string, extra: Partial<PartSpec> = {}): PartSpec => ({ key, name, icon, family: 'charm', points, color, hint, span: 1, ...extra });
const x = (key: string, name: string, icon: string, points: number, color: string, hint: string, extra: Partial<PartSpec> = {}): PartSpec => ({ key, name, icon, family: 'hex', points, color, hint, span: 1, ...extra });

export const CHARMS: readonly PartSpec[] = [
  c('bumper', 'Circle Bumper', '1F7E3', 500, '#c084fc', 'Pops the ball away for points.', { shared: 'BUMPER' }),
  c('gate', 'Pass-Through Gate', '26E9', 250, '#22d3ee', 'Scores as the ball rolls through.', { shared: 'PASS_THROUGH', turns: true }),
  c('flipper', 'Auxiliary Flipper', '1F991', 200, '#a855f7', 'An extra A or D flipper. Flip swaps sides, Size changes length.', { shared: 'FLIPPER_LEFT_LARGE', turns: true }),
  c('kicker', 'Slingshot Kicker', '1FA83', 150, '#fb923c', 'Angled kicker that throws the ball off its face.', { turns: true, solid: true }),
  c('speed', 'Speed Kick', '23E9', 0, '#facc15', 'Boosts the ball along its current direction.', { shared: 'SPEED_KICK' }),
  c('pad', 'Launch Pad', '1F680', 0, '#4ade80', 'Redirects and boosts the ball the way it points.', { shared: 'BOOST_RAIL', turns: true }),
  c('mount', 'Mounting Socket', '1F539', 0, '#f472b6', 'Place in open air: a socket you can drag even while the ball is live.'),
  c('catch', 'Magnetic Catch', '1F9F2', 100, '#ef4444', 'Holds the ball and reopens building. Space fires it the way it points.', { turns: true }),
  c('arch', 'Combo Multiplier Arch', '1F308', 50, '#e879f9', 'Roll through it and the next 3 part hits score double. Turn it to face the traffic.', { turns: true }),
  c('oneway', 'One-Way Gate', '2B06', 100, '#38bdf8', 'Let the ball through from below, then hold it from above.', { turns: true, solid: true }),
  c('repair', 'Repair Peg', '1F527', 100, '#34d399', 'Mends 1 crack, or blocks the next one.', { solid: true }),
  c('rebound', 'Rebound Wall', '1F3BE', 150, '#a3e635', 'Fires the ball back faster than it came.', { turns: true, solid: true }),
  c('targets', 'Drop Target Bank', '1F3B3', 100, '#fbbf24', 'Knock down all 3 for a bonus burst.', { turns: true, solid: true }),
  c('spirit', 'Spirit Gate', '1F47B', 200, '#b9a8ff', 'Fires a ghost ball the way it points. It scores for a few seconds.', { turns: true }),
  c('spring', 'Spring Floor', '1F998', 100, '#f59e0b', 'Launches the ball sideways to its own path. Turn it to bend the launch.', { turns: true }),
  c('saver', 'Pocket Saver', '1F6DF', 100, '#fb7185', 'Sits on a hole or socket and kicks the ball the way it points. Breaks after 2.', { turns: true, solid: true }),
  c('rail', 'Tiltless Rail', '1F6E4', 100, '#67e8f9', 'No gravity or drag along its length.', { span: 2 }),
  c('band', 'Slingshot Band', '1F3F9', 200, '#f97316', 'A taut band that snaps the ball straight off it.', { span: 2, solid: true }),
  c('ramp', 'Bridge Ramp', '1F309', 50, '#d6d3d1', 'A smooth rail the ball slides along.', { span: 2, solid: true }),
  c('laser', 'Laser Tripwire', '1F6A8', 150, '#f43f5e', 'Every crossing scores and counts as a Charm hit.', { span: 2 }),
  c('net', 'Trampoline Net', '1F945', 100, '#e2e8f0', 'Catches a falling ball softly and bounces it up.', { span: 2 }),
  c('ladder', 'Skylight Ladder', '1FA9C', 100, '#5eead4', 'Climb to the other floor and choose where you come out: point, then click or press Space. With no second floor, it is any spot on this one.'),
  c('circuit', 'Circuit Link', '1F50C', 50, '#fde047', 'Links Charms: hit one and the others ping too.', { span: 2 }),
];
export const HEXES: readonly PartSpec[] = [
  x('drain', 'Drain Hole', '1F573', -400, '#b91c1c', 'Swallows the ball and costs a Heart.', { shared: 'DRAIN_HOLE', hole: true }),
  x('cursed', 'Cursed Bumper', '1F47F', -350, '#be123c', 'Knocks the ball away and takes points.', { shared: 'NEGATIVE_BUMPER' }),
  x('piston', 'Two-Way Piston', '2194', -100, '#f97316', 'Shoves the ball out along its line, whichever side it came from.', { turns: true, solid: true }),
  x('sludge', 'Sludge', '1F6E2', -100, '#7f1d1d', 'Nearly halves the ball speed.', { shared: 'SPEED_DAMPER' }),
  x('well', 'Gravity Well', '1F300', 0, '#7c3aed', 'Drags the ball to its centre. Stuck over 4s and it warps you, maybe into an active room or a Hidden Room. Mid-fight it usually just throws the ball.', { hole: true }),
  x('jam', 'Flipper Jam', '1F6D1', 0, '#dc2626', 'Kills the ball\'s momentum.'),
  x('spike', 'Spike Peg', '1F335', 0, '#16a34a', 'Cracks the ball.', { solid: true }),
  x('miswarp', 'Miswarp', '1F501', 0, '#6366f1', 'Two linked holes that spit the ball out skewed.', { span: 2, hole: true }),
  x('sweeper', 'Spinning Sweeper', '1F9F9', 0, '#ca8a04', 'A slow bar that bats the ball around. Flip reverses it.', { turns: true, solid: true }),
  x('toll', 'Toll Gate', '1F4B8', -300, '#b45309', 'Takes points every time you cross.', { turns: true }),
  x('null', 'Null Zone', '1F6AB', 0, '#64748b', 'Nearby Charms stop working while the ball is inside.'),
  x('fragile', 'Fragile Wall', '1F9F1', 0, '#c2410c', 'A block that shatters after 2 hits.', { turns: true, solid: true }),
  x('fan', 'Wind Fan', '1F32C', 0, '#7dd3fc', 'Blows the ball along its lane.', { turns: true }),
  x('field', 'Gravity Field', '1F643', 0, '#a78bfa', 'Changes which way is down.', { turns: true }),
  x('lead', 'Lead Pad', '1F3CB', 0, '#475569', 'Makes the ball heavy for 2s.'),
  x('mirror', 'Mirror Kicker', '1FA9E', 0, '#93c5fd', 'Fires the ball the opposite way from its arrow.', { turns: true }),
  x('glue', 'Glue Patch', '1F9F4', 0, '#d9f99d', 'Holds the ball, then lets it go the way it points.', { turns: true }),
  x('fence', 'Electric Fence', '26A1', 0, '#facc15', 'Cracks and stuns a ball that crosses it.', { span: 2 }),
  x('tape', 'Barrier Tape', '1F6A7', 0, '#fbbf24', 'A wall until it is hit 3 times or hit hard.', { span: 2, solid: true }),
  x('crusher', 'Crusher Gate', '2702', 0, '#9f1239', 'Slowly closes its lane, then opens again.', { span: 2, solid: true }),
  x('vortex', 'Vortex Tunnel', '1F32A', 0, '#0ea5e9', 'Sucks the ball in at one end and drags it to the other. Flip swaps the ends.', { span: 2 }),
  x('lift', 'Runaway Lift', '1F6D7', 0, '#64748b', 'Whisks the ball to the other floor and drops it somewhere at random. With no second floor, somewhere on this one.'),
  x('debt', 'Debt Wire', '1F4C9', -200, '#b91c1c', 'Takes points on every crossing.', { span: 2 }),
];
export const PARTS: readonly PartSpec[] = [...CHARMS, ...HEXES];
/** A plugged peg on the Pachinko board. Nobody can move, take or break it. */
export const STOPPER = x('stopper', 'Stopper', '26AA', 0, '#94a3b8', 'Fixed for good. Steer around it.', { solid: true });
export const partSpec = (key: string): PartSpec => key === 'stopper' ? STOPPER : PARTS.find(p => p.key === key)!;
/** How many sockets a part takes up, in words. */
export const socketsText = (s: PartSpec): string => s.key === 'mount' ? 'makes a socket' : s.key === 'circuit' ? '2 or 3 sockets' : s.span === 2 ? '2 sockets' : '1 socket';
export const PART_ICONS = PARTS.map(p => p.icon).concat('1F536', '1F5D1', '2195', '1F517');

/** x and y are in shared table units, like every PinballPart. */
export interface Part {
  id: number; spec: PartSpec; x: number; y: number; socks: PinballAttachmentPoint[]; rot: number; flip: boolean; small: boolean;
  /** Placed by the player, so the player may also turn or remove it. */
  mine: boolean; shared?: PinballPart; at: number; hits: number; armed: boolean; inside: boolean; t: number; ox: number; oy: number; down: boolean[]; flash: number; muted: boolean; /** Turned bad by a Parasite until then, or until the Hex on it breaks. */ sick?: number;
  /** Type painted on by Coated Bumper, for one strike. */
  coat?: { type: RpdType; until: number };
}
export const MAX_PERSONAL = 12;
/** The dungeon's own sockets are numbered from 1000; yours count up from 12. */
export const isPermanent = (s: { id: number }) => s.id >= 1000;

export const at = (p: { x: number; y: number }): Point => ({ x: p.x * 1.5, y: p.y });
export const facing = (p: Part): Point => ({ x: Math.cos(p.rot) * (p.flip ? -1 : 1), y: Math.sin(p.rot) });
/** The line a part occupies, or undefined for round parts. */
export function span(p: Part): [Point, Point] | undefined {
  if (p.spec.span === 2) return [at(p.socks[0]), at(p.socks[1])];
  // Pads and gates push along their true heading, so show and test that line rather than the stretched one.
  if (p.shared && !['pad', 'gate'].includes(p.spec.key)) {
    const s = p.shared.flipperSide ? pinballPartFlipperSegment(p.shared, 0) : pinballPartLinearSegment(p.shared);
    return s ? [{ x: s[0] * 1.5, y: s[1] }, { x: s[2] * 1.5, y: s[3] }] : undefined;
  }
  const half: Record<string, number> = { kicker: .06, oneway: .07, rebound: .07, targets: .07, fragile: .055, toll: .055, arch: .055, sweeper: .1, pad: .085, gate: .07 };
  const len = half[p.spec.key];
  if (!len) return undefined;
  const o = at(p), d = facing(p);
  return [{ x: o.x - d.x * len, y: o.y - d.y * len }, { x: o.x + d.x * len, y: o.y + d.y * len }];
}
/** Which way a part points on screen, in degrees clockwise from right, and how to set it. */
export const heading = (p: Part): number => { const a = !p.flip || p.spec.key === 'spring' ? p.rot : p.spec.key === 'flipper' ? Math.PI + p.rot : Math.PI - p.rot; return ((Math.round(a * 180 / Math.PI) % 360) + 360) % 360; };
export function setHeading(p: Part, degrees: number): void { const a = Math.round(degrees) * Math.PI / 180; p.rot = !p.flip || p.spec.key === 'spring' ? a : p.spec.key === 'flipper' ? a - Math.PI : Math.PI - a; }
/** Nothing that turns may hang down into the pit and block it. A flipper counts all the way through its swing. */
const PIT = .765;
function dips(p: Part): boolean {
  if (p.shared) turnShared(p);
  if (p.shared?.flipperSide) return [0, .25, .5, .75, 1].some(k => pinballPartFlipperSegment(p.shared!, k)![3] > PIT);
  return !!span(p)?.some(end => end.y > PIT);
}
function turnShared(p: Part): void {
  const deg = Math.round(p.rot * 180 / Math.PI);
  Object.assign(p.shared!, { x: p.x, y: p.y, rotation: deg, rotationDeg: (deg % 360 + 360) % 360, flipX: p.spec.key !== 'flipper' && p.flip, wideTable: true });
}
/** Turn it back to the nearest angle that is clear of the pit. */
function clearPit(p: Part): boolean {
  // Nothing this far up can reach. A Sweeper never stops turning, so it never blocks for long.
  if (!p.spec.turns || p.spec.span !== 1 || p.spec.key === 'sweeper' || p.y < PIT - .3 || !dips(p)) return false;
  const want = heading(p);
  for (let off = 1; off <= 180; off++) for (const way of [off, -off]) { setHeading(p, want + way); if (!dips(p)) return true; }
  setHeading(p, want);
  return false;
}
export const HANDLE = .115;
/** Two-socket parts have a handle on every end: each can move to another socket. */
export const handleAt = (p: Part, end = p.socks.length - 1): Point => { if (p.spec.span === 2) return at(p.socks[end]); const o = at(p), a = heading(p) * Math.PI / 180; return { x: o.x + Math.cos(a) * HANDLE, y: o.y + Math.sin(a) * HANDLE }; };
export const canTurn = (p: Part) => (!!p.spec.turns || p.spec.span === 2) && (p.spec.family === 'charm' || p.mine);
export const dropPegs = (p: Part): Point[] => { const o = at(p), d = facing(p); return [-1, 0, 1].map(i => ({ x: o.x + d.x * .055 * i, y: o.y + d.y * .055 * i })); };
export const crusherOpen = (g: Game, p: Part): number => { const k = (g.time + p.id) % 4; return k < 1.6 ? 1 : k < 2.4 ? 1 - (k - 1.6) / .8 : k < 3.6 ? 0 : (k - 3.6) / .4; };

const sharedType = (p: Part): PinballPartType => p.spec.key === 'flipper' ? `FLIPPER_${p.flip ? 'RIGHT' : 'LEFT'}_${p.small ? 'SMALL' : 'LARGE'}` : p.spec.shared!;
function dropShared(g: Game, p: Part): void {
  const list = g.table.board.floors[1], i = p.shared ? list.indexOf(p.shared) : -1;
  if (i >= 0) list.splice(i, 1);
  p.shared = undefined;
}
function makeShared(g: Game, p: Part): void {
  if (!p.spec.shared) return;
  dropShared(g, p);
  const board = g.table.board, part = board.addPart(sharedType(p));
  board.inventory.splice(board.inventory.indexOf(part), 1);
  board.floors[1].push(part);
  part.placed = true;
  p.shared = part;
}

/** Keep every part glued to its socket and its shared twin in step. */
export function syncParts(g: Game): void {
  const ghost = phasing(g);
  for (const p of g.parts) {
    p.x = p.socks.reduce((n, s) => n + s.x, 0) / p.socks.length + p.ox;
    p.y = p.socks.reduce((n, s) => n + s.y, 0) / p.socks.length + p.oy;
    if (!g.build.drag?.part && !g.build.drag?.socket && clearPit(p) && g.build.pick === p) g.message = 'Any lower and it would hang in the pit';
    if (!p.shared) continue;
    turnShared(p);
    // Muted Charms, covered holes and a phasing ball all skip the shared collision.
    const covered = p.spec.hole && g.parts.some(q => q.spec.key === 'saver' && q.socks[0] === p.socks[0]);
    p.shared.placed = !p.muted && !covered && !(ghost && !p.shared.flipperSide) && !(p.spec.key === 'sludge' && g.ballStatus.hollowed > 0);
  }
}

export function addPart(g: Game, key: string, socks: PinballAttachmentPoint[], mine: boolean): Part {
  const p: Part = { id: g.nextPart++, spec: partSpec(key), x: 0, y: 0, socks, rot: 0, flip: false, small: false, mine, at: -9, hits: key === 'tape' ? 3 : 2, armed: false, inside: false, t: 0, ox: 0, oy: 0, down: [false, false, false], flash: 0, muted: false };
  if (['catch', 'fan', 'field', 'mirror', 'spirit', 'saver'].includes(key)) p.rot = -Math.PI / 2;
  if (key === 'glue') p.rot = Math.PI / 2;
  g.parts.push(p);
  makeShared(g, p);
  syncParts(g);
  return p;
}
export function removePart(g: Game, p: Part): void {
  dropShared(g, p);
  g.parts = g.parts.filter(q => q !== p);
  if (g.build.pick === p) g.build.pick = undefined;
  if (g.caught === p) g.caught = undefined;
}

/** What may go on this socket right now? */
export function fits(g: Game, spec: PartSpec, s: PinballAttachmentPoint, ignore?: Part): boolean {
  if (spec.family === 'hex' && !isPermanent(s)) return false; // Hexes only live on permanent circle sockets.
  const here = g.parts.filter(p => p !== ignore && p.socks.includes(s));
  if (spec.key === 'circuit') return !here.some(p => p.spec.key === 'circuit' && p.socks.length > 2);
  if (g.hexes.some(h => dist(h, at(s)) < .02) || g.foes.some(f => f.def.anchored && dist(f, at(s)) < .03)) return false;
  const solid = here.filter(p => p.spec.key !== 'circuit');
  if (spec.key === 'saver') return solid.every(p => p.spec.hole);
  return !solid.length;
}
const socketNear = (g: Game, p: Point, reach = .055) => g.table.board.attachmentPoints.map(s => ({ s, d: dist(at(s), p) })).filter(i => i.d < reach).sort((a, b) => a.d - b.d)[0]?.s;

/** Put a dungeon part on whatever sockets are free. */
function placeAnywhere(g: Game, spec: PartSpec): void {
  const open = g.table.board.attachmentPoints.filter(s => fits(g, spec, s)).sort(() => g.rng.next() - .5);
  if (open.length < spec.span) return;
  // Two-socket parts prefer a neighbour, so spans stay readable.
  const second = open.slice(1).sort((a, b) => dist(at(a), at(open[0])) - dist(at(b), at(open[0])))[0];
  const p = addPart(g, spec.key, spec.span === 2 ? [open[0], second] : [open[0]], false);
  if (spec.turns && !['saver', 'glue', 'spirit'].includes(spec.key)) p.rot += Math.floor(g.rng.next() * 8) * Math.PI / 4;
  if (spec.key === 'flipper') { p.rot = 0; p.flip = open[0].x > .5; p.small = g.rng.next() < .5; makeShared(g, p); }
}
/** Add Hexes until this many permanent sockets hold one. Counted by sockets filled, so a room's share is exact. */
export function growHexes(g: Game, want: number, place = (spec: PartSpec) => placeAnywhere(g, spec)): void {
  const hexPool = HEXES.filter(s => s.key !== 'drain' || g.level > 2);
  const held = () => g.table.board.attachmentPoints.filter(s => g.parts.some(p => p.spec.family === 'hex' && p.socks.includes(s))).length;
  for (let tries = 0; held() < want && tries < 40; tries++) {
    const room = want - held(), wide = g.rng.next() < .15 * mod(g, 'tangled') && room > 1, pick = hexPool.filter(s => wide ? s.span === 2 : s.span <= room);
    place(pick[Math.floor(g.rng.next() * pick.length)]);
  }
}
/** Fill a room: Charms to start from, and the hazards the dungeon put on its permanent sockets. */
export function seedParts(g: Game, charms: number, hexes: number, sure: string[] = []): void {
  g.parts = []; g.build = { }; g.caught = undefined; g.nextPart ??= 1;
  const pickFrom = (list: readonly PartSpec[]) => list[Math.floor(g.rng.next() * list.length)];
  const place = (spec: PartSpec) => placeAnywhere(g, spec);
  const wide = (key: string) => g.rng.next() < .15 * mod(g, key), charmPool = CHARMS.filter(s => s.key !== 'mount' && s.key !== 'circuit');
  sure.forEach(key => place(partSpec(key)));
  if (hexes) growHexes(g, mod(g, 'architect') ? 0 : hexes + mod(g, 'hardened') - mod(g, 'softened'), place);
  if (charms) for (let i = Math.max(1, charms + mod(g, 'draw') - mod(g, 'thin')); i > 0; i--) place(pickFrom(wide('woven') ? charmPool.filter(s => s.span === 2) : charmPool));

  syncParts(g);
}

/* ---------------------------------------------------------------- Effects */

export const addScore = (g: Game, points: number, where: Point, wide = false) => {
  if (!points) return;
  let n = points;
  if (points > 0 && g.combo > 0) { n *= 2; g.combo--; }
  n = Math.round(n * scoreScale(g, n, wide));
  if (!n) return;
  g.score = Math.max(0, g.score + n);
  // Same two extra zeros as the scoreboard.
  fx(g, where.x, where.y - .05, '', .02, .6, `${n > 0 ? '+' : ''}${n}00`);
};
/** Destroy hazards of both kinds in reach: enemy-made ones and the room's own. */
export function breakHexes(g: Game, centre: Point, r: number): number {
  const gone = g.parts.filter(p => p.spec.family === 'hex' && dist(at(p), centre) < r), before = g.hexes.length;
  g.hexes = g.hexes.filter(h => dist(h, centre) > r);
  for (const p of gone) { fx(g, at(p).x, at(p).y, FX.flash, .12); removePart(g, p); }
  return gone.length + before - g.hexes.length;
}
/** Every hazard as a point, for anything that aims at or avoids them. */
export const hazards = (g: Game): Point[] => [...g.hexes, ...g.parts.filter(p => p.spec.family === 'hex').map(at)];

const speedOf = (g: Game) => { const b = ball(g); return Math.hypot(b.vx, b.vy); };
const aim = (g: Game, d: Point, v: number) => setBall(g, { vx: d.x * v, vy: d.y * v });
export function ping(g: Game, p: Part): void {
  for (const wire of g.parts) if (wire.spec.key === 'circuit' && wire.socks.some(s => p.socks.includes(s))) {
    wire.flash = .4;
    for (const other of g.parts) if (other !== p && other.spec.family === 'charm' && other.spec.key !== 'circuit' && other.socks.some(s => wire.socks.includes(s))) { other.flash = .4; addScore(g, 50, at(other)); }
  }
}
/** The ball touched a Charm: score it, tell weapons and the ball, and ping its circuit. */
function touch(g: Game, p: Part, points = p.spec.points): void {
  p.at = g.time; p.flash = .3;
  if (p.spec.family === 'charm') { const o = at(p); g.lastCharm = { x: o.x, y: o.y }; }
  addScore(g, points, at(p), p.spec.span === 2);
  if (p.spec.family === 'charm') {
    // A coated Charm lends its type to one strike; Blanking Residue takes one away.
    if (p.coat && p.coat.until > g.time) { g.strike = p.coat.type; p.coat = undefined; }
    if (tag(g, 3, 'coated')) p.coat = { type: BALLS[g.ball].type, until: g.time + 4 };
    if (tag(g, 3, 'blank')) g.blanked = true;
    emit(g, 'charm'); ping(g, p);
  } else emit(g, 'hex');
  emit(g, 'bounce');
  ballBounce(g, at(p), p.spec.family === 'charm' ? 'charm' : 'plate');
}
/** Set off a Charm without the ball touching it: chess pieces, kings, echoes and blasts use this. */
export function proc(g: Game, p: Part, times = 1): void {
  if (p.spec.family !== 'charm') return;
  p.flash = .3;
  fx(g, at(p).x, at(p).y, FX.flash, .09);
  for (let i = 0; i < times; i++) {
    addScore(g, p.spec.points, at(p));
    emit(g, 'charm');
    if (p.spec.key === 'arch') g.combo = 3;
    if (p.spec.key === 'repair') mend(g);
    if (!live(g)) continue;
    const b = ball(g), d = facing(p);
    if (p.spec.key === 'speed') setBall(g, { vx: b.vx * 1.3, vy: b.vy * 1.3 });
    else if (p.spec.key === 'pad') aim(g, d, Math.max(.7, speedOf(g)));
    else if (p.spec.key === 'spirit') ghostOut(g, p, 3);
    else if (p.spec.key === 'spring') sideways(g, p);
    else if (['bumper', 'kicker', 'rebound', 'band', 'net'].includes(p.spec.key)) setBall(g, { vy: b.vy - .2 });
  }
}
/** A Spirit Gate's ghost leaves along the arrow. */
function ghostOut(g: Game, p: Part, life: number): void {
  const had = g.echoes.length, f = facing(p);
  spawnEcho(g, life);
  if (g.echoes.length > had) Object.assign(g.echoes.at(-1)!, { vx: f.x * .85, vy: f.y * .85 });
}
function mend(g: Game): void {
  if (g.cracks > 0) g.cracks--; else g.shield = 1;
  fx(g, ball(g).x, ball(g).y, FX.heal, .1, .7);
}
function sideways(g: Game, p: Part): void {
  const b = ball(g), turn = Math.atan2(b.vy, b.vx) + (p.flip ? -1 : 1) * Math.PI / 2 + p.rot;
  aim(g, { x: Math.cos(turn), y: Math.sin(turn) }, Math.max(.8, speedOf(g) * 1.1));
}
/** Solid line contact. Returns the inward speed when the ball hit it, or -1. `side` limits it to one face. */
function wall(g: Game, a: Point, z: Point, bounce: number, kick = 0, side?: Point): number {
  const b = ball(g), reach = g.table.ball.radius + .01;
  if (segmentDistance(b, a, z) >= reach) return -1;
  const len = dist(a, z) || 1, k = clamp(((b.x - a.x) * (z.x - a.x) + (b.y - a.y) * (z.y - a.y)) / len ** 2, 0, 1);
  const near = { x: a.x + (z.x - a.x) * k, y: a.y + (z.y - a.y) * k };
  let nx = b.x - near.x, ny = b.y - near.y;
  const gap = Math.hypot(nx, ny);
  if (gap < 1e-6) { nx = -(z.y - a.y) / len; ny = (z.x - a.x) / len; if (nx * b.vx + ny * b.vy > 0) { nx = -nx; ny = -ny; } } else { nx /= gap; ny /= gap; }
  if (side && nx * side.x + ny * side.y <= 0) return -1;
  const into = -(b.vx * nx + b.vy * ny), out = Math.max(kick, into * bounce);
  setBall(g, { x: near.x + nx * reach, y: near.y + ny * reach, ...(into > 0 || kick ? { vx: b.vx + (Math.max(into, 0) + (into > 0 ? out : 0)) * nx, vy: b.vy + (Math.max(into, 0) + (into > 0 ? out : 0)) * ny } : {}) });
  return Math.max(0, into);
}

/** Every custom part's behaviour for one step. `hurtBall` is the engine's crack rule. */
export function updateParts(g: Game, dt: number, hurtBall: (g: Game) => void): void {
  for (const p of g.parts) { p.flash = Math.max(0, p.flash - dt); p.ox *= 1 - 2 * dt; p.oy *= 1 - 2 * dt; }
  // The shared table scores its own parts; read the change and rebase it.
  const delta = Math.round(g.table.score - 50_000);
  g.table.score = 50_000;
  if (!live(g)) return;
  if (delta) addScore(g, delta, ball(g));
  g.heavy = Math.max(0, g.heavy - dt);
  if (g.heavy > 0) setBall(g, { vy: ball(g).vy + .9 * dt });

  // Null Zones mute the Charms around them while the ball is inside.
  const nulls = g.parts.filter(p => p.spec.key === 'null' && dist(at(p), ball(g)) < .17 && !phasing(g));
  for (const p of g.parts) p.muted = p.spec.family === 'charm' && (nulls.some(n => dist(at(n), at(p)) < .24) || !!p.sick);
  for (const p of g.parts) if (p.sick && (p.sick < g.time || !g.hexes.some(h => dist(h, at(p)) < .03))) p.sick = undefined;
  nulls.forEach(n => { n.flash = .2; });

  for (const p of [...g.parts]) {
    if (!g.parts.includes(p) || !live(g) || g.caught) continue;
    const b = ball(g), o = at(p), r = g.table.ball.radius, d = dist(b, o), near = d < .045 + r * .5, ready = (wait: number) => g.time - p.at > wait;
    if (p.spec.family === 'hex' && phasing(g) || p.spec.solid && phasing(g) || p.muted || g.ballStatus.hollowed > 0 && ['net', 'catch'].includes(p.spec.key)) continue;
    const line = span(p);
    if (p.shared) {
      // Shared parts already moved the ball; just announce the hit.
      const reach = p.shared.flipperSide ? .042 : ['bumper', 'cursed'].includes(p.spec.key) ? .056 : .064;
      const close = (line ? segmentDistance(b, line[0], line[1]) : d) < reach;
      if (close && !p.inside && ready(.25)) touch(g, p, 0);
      p.inside = close;
      continue;
    }
    const crossed = line ? segmentDistance(b, line[0], line[1]) < r + .004 : near;
    const entered = crossed && !p.inside;
    const wasInside = p.inside;
    p.inside = crossed;
    switch (p.spec.key) {
      /* ---- Charms */
      case 'kicker': if (wall(g, line![0], line![1], .9, .75) > 0 && ready(.15)) touch(g, p); break;
      case 'catch':
        if (near && ready(1.2)) { touch(g, p); setBall(g, { x: o.x, y: o.y, vx: 0, vy: 0 }); g.caught = p; g.message = 'Caught. Build, then Space to fire'; }
        break;
      case 'arch': if (entered && ready(.4)) { touch(g, p); g.combo = 3; } break;
      case 'oneway': {
        const f = facing(p), up = { x: f.y * (p.flip ? -1 : 1), y: -f.x * (p.flip ? -1 : 1) };
        if (up.y > 0) { up.x = -up.x; up.y = -up.y; }
        const over = (b.x - o.x) * up.x + (b.y - o.y) * up.y;
        if (p.armed) { if (over > 0 && !p.down[0] && wall(g, line![0], line![1], .5, 0, up) > .1 && ready(.3)) touch(g, p); }
        if (crossed && !wasInside && over < 0) p.down[0] = true; // coming up from below
        if (!crossed && wasInside) { if (p.down[0] && over > 0) { p.armed = true; touch(g, p); } p.down[0] = false; }
        break;
      }
      case 'repair': if (round(g, o, .03, .8) && ready(.3)) { const charged = p.t <= g.time; touch(g, p); if (charged) { mend(g); p.t = g.time + 8; } } break;
      case 'rebound': if (wall(g, line![0], line![1], 1.35, .35) > 0 && ready(.15)) touch(g, p); break;
      case 'targets': {
        if (p.down.every(Boolean)) { if (g.time > p.t) p.down = [false, false, false]; break; }
        dropPegs(p).forEach((peg, i) => {
          if (p.down[i] || !round(g, peg, .018, .7)) return;
          p.down[i] = true; touch(g, p);
          if (p.down.every(Boolean)) { p.t = g.time + 2.5; addScore(g, 1000, o); fx(g, o.x, o.y, FX.ring, .2); for (const foe of g.foes) if (dist(foe, o) < .3) { foe.vx += (foe.x - o.x) * 2; foe.vy += (foe.y - o.y) * 2; } }
        });
        break;
      }
      case 'spirit': if (entered && ready(2)) { touch(g, p); ghostOut(g, p, 4); } break;
      case 'spring': if (entered && ready(.35)) { sideways(g, p); touch(g, p); } break;
      case 'saver': if (round(g, o, .036, 1, .8) && ready(.15)) { aim(g, facing(p), Math.max(.95, speedOf(g))); touch(g, p); if (--p.hits <= 0) { fx(g, o.x, o.y, FX.plate, .12); removePart(g, p); } } break;
      case 'rail': {
        if (segmentDistance(b, line![0], line![1]) > .045) break;
        if (!wasInside && ready(.6)) touch(g, p);
        p.at = g.time; p.flash = .1;
        const len = dist(line![0], line![1]) || 1, u = { x: (line![1].x - line![0].x) / len, y: (line![1].y - line![0].y) / len }, v = ball(g);
        const way = Math.sign(v.vx * u.x + v.vy * u.y) || 1, go = Math.max(.55, Math.hypot(v.vx, v.vy)), blend = Math.min(1, 14 * dt);
        setBall(g, { vx: v.vx + (u.x * way * go - v.vx) * blend, vy: v.vy - (g.table.ball.ay ?? 1.05) * dt + (u.y * way * go - v.vy) * blend });
        break;
      }
      case 'band': if (wall(g, line![0], line![1], 0) >= 0 && ready(.12)) { snap(g, line!, b, 1.05); touch(g, p); } break;
      case 'ramp': if (wall(g, line![0], line![1], .05) > .12 && ready(.6)) touch(g, p); break;
      case 'laser': if (entered && ready(.15)) touch(g, p); break;
      case 'net': {
        const over = segmentDistance(b, line![0], line![1]);
        if (b.vy > 0 && over < r + .05) { p.armed = true; setBall(g, { vx: b.vx * (1 - 2 * dt), vy: b.vy * (1 - 14 * dt) }); p.flash = .2; if (ball(g).vy < .16) { setBall(g, { vy: -1.02 }); p.armed = false; touch(g, p); } }
        break;
      }
      case 'ladder': if (near && ready(2.5) && !g.shift) { touch(g, p); g.shift = { choose: true }; } break;
      /* ---- Hexes */
      case 'lift': if (near && ready(2.5) && !g.shift) { touch(g, p); g.shift = {}; } break;
      case 'well': {
        if (d > .2) break;
        const pull = 6 * (1 - d / .24); p.flash = .2;
        setBall(g, { vx: b.vx * (1 - 1.3 * dt) - (b.x - o.x) / (d || 1) * pull * dt, vy: b.vy * (1 - 1.3 * dt) - (b.y - o.y) / (d || 1) * pull * dt });
        if (d < .05) { p.t += dt; if (p.t > 4) { p.t = 0; g.warp = true; } } else p.t = 0;
        break;
      }
      case 'jam': if (entered && ready(1)) { setBall(g, { vx: b.vx * .15, vy: b.vy * .15 }); touch(g, p); } break;
      case 'stopper': if (round(g, o, .03, .62) && ready(.06)) { p.at = g.time; p.flash = .15; setBall(g, { vx: ball(g).vx + (g.rng.next() - .5) * .14 }); } break;
      case 'spike': if (round(g, o, .028, .7, .35) && ready(.4)) { touch(g, p); hurtBall(g); } break;
      case 'miswarp': {
        const ends = p.socks.map(at), i = ends.findIndex(e => dist(e, b) < .04);
        if (i < 0 || !ready(1)) break;
        const to = ends[1 - i], turn = Math.atan2(b.vy, b.vx) + (g.rng.next() - .5) * 1.2, v = Math.max(.45, speedOf(g) * (.8 + g.rng.next() * .5));
        setBall(g, { x: to.x + Math.cos(turn) * .05, y: to.y + Math.sin(turn) * .05 }); aim(g, { x: Math.cos(turn), y: Math.sin(turn) }, v);
        fx(g, ends[i].x, ends[i].y, FX.suction, .12); fx(g, to.x, to.y, FX.flash, .12); touch(g, p);
        break;
      }
      case 'sweeper': p.rot += 1.5 * dt; if (wall(g, line![0], line![1], .8, .45) > 0 && ready(.2)) touch(g, p); break;
      case 'toll': case 'debt': if (entered && ready(.3)) touch(g, p); break;
      case 'fragile': if (wall(g, line![0], line![1], .6) > .05 && ready(1)) { touch(g, p); if (--p.hits <= 0) { fx(g, o.x, o.y, FX.plate, .13); removePart(g, p); } } break;
      case 'fan': {
        const f = facing(p), along = (b.x - o.x) * f.x + (b.y - o.y) * f.y, off = Math.abs((b.x - o.x) * f.y - (b.y - o.y) * f.x);
        if (along > -.03 && along < .45 && off < .06) { setBall(g, { vx: b.vx + f.x * 2.6 * dt, vy: b.vy + f.y * 2.6 * dt }); p.flash = .1; }
        break;
      }
      case 'field': if (d < .19) { const f = facing(p), a = g.table.ball.ay ?? 1.05; setBall(g, { vx: b.vx + f.x * 1.15 * dt, vy: b.vy + (f.y * 1.15 - a) * dt }); p.flash = .1; } break;
      case 'lead': if (entered && ready(.5)) { g.heavy = 2 * debuffTime(g); touch(g, p); fx(g, b.x, b.y, FX.down, .1); } break;
      case 'mirror': if (entered && ready(.4)) { const f = facing(p); aim(g, { x: -f.x, y: -f.y }, Math.max(.85, speedOf(g))); touch(g, p); } break;
      case 'piston': {
        if (!round(g, o, .034, .45) || !ready(.15)) break;
        const f = facing(p), side = (b.x - o.x) * f.x + (b.y - o.y) * f.y >= 0 ? 1 : -1, v = ball(g);
        setBall(g, { vx: v.vx + f.x * side * .5, vy: v.vy + f.y * side * .5 }); touch(g, p);
        break;
      }
      case 'glue':
        if (p.armed) { setBall(g, { x: o.x, y: o.y, vx: 0, vy: 0 }); if ((p.t -= dt) <= 0) { p.armed = false; p.at = g.time; const f = facing(p); setBall(g, { x: o.x + f.x * .055, y: o.y + f.y * .055, vx: f.x * .3, vy: f.y * .3 }); } }
        else if (near && ready(1.5)) { touch(g, p); p.armed = true; p.t = .75 * debuffTime(g); }
        break;
      case 'fence': if (entered && ready(.9)) { touch(g, p); setBall(g, { vx: b.vx * .35, vy: b.vy * .35 }); fx(g, b.x, b.y, FX.zap, .12); hurtBall(g); } break;
      case 'tape': { const hit = wall(g, line![0], line![1], .5); if (hit > .08 && ready(.3)) { touch(g, p); if (--p.hits <= 0 || hit > 1.1) { fx(g, o.x, o.y, FX.plate, .13); removePart(g, p); } } break; }
      case 'crusher': {
        const open = crusherOpen(g, p);
        if (open > .95) break;
        const [m, n] = line!, half = (1 - open) / 2, lerp = (k: number): Point => ({ x: m.x + (n.x - m.x) * k, y: m.y + (n.y - m.y) * k });
        for (const [q, w] of [[m, lerp(half)], [lerp(1 - half), n]]) if (wall(g, q, w, .5, .2) > .05 && ready(.3)) touch(g, p);
        break;
      }
      case 'vortex': {
        const [m, n] = line!, len = dist(m, n) || 1, u = { x: (n.x - m.x) / len, y: (n.y - m.y) / len };
        if (!p.armed) {
          const gap = dist(b, m);
          if (gap < .14) setBall(g, { vx: b.vx + (m.x - b.x) / (gap || 1) * 2.4 * dt, vy: b.vy + (m.y - b.y) / (gap || 1) * 2.4 * dt });
          if (gap < .045 && ready(1)) { p.armed = true; p.t = 0; touch(g, p); }
          break;
        }
        p.t += .8 * dt / len; p.flash = .1;
        const k = Math.min(1, p.t);
        setBall(g, { x: m.x + (n.x - m.x) * k, y: m.y + (n.y - m.y) * k, vx: u.x * .8, vy: u.y * .8 });
        if (k >= 1) { p.armed = false; p.at = g.time; }
        break;
      }
    }
  }
}
/** Round solid contact, reflecting off the peg. */
function round(g: Game, o: Point, r: number, bounce: number, kick = 0): boolean {
  const b = ball(g), reach = r + g.table.ball.radius, d = dist(b, o);
  if (d >= reach) return false;
  const nx = d ? (b.x - o.x) / d : 0, ny = d ? (b.y - o.y) / d : -1, into = -(b.vx * nx + b.vy * ny);
  const out = into > 0 ? into + Math.max(kick, into * bounce) : 0;
  setBall(g, { x: o.x + nx * reach, y: o.y + ny * reach, vx: b.vx + out * nx, vy: b.vy + out * ny });
  return true;
}
/** Fire straight off a line, away from the side the ball came from. */
function snap(g: Game, [a, z]: [Point, Point], from: Point, v: number): void {
  const len = dist(a, z) || 1, n = { x: -(z.y - a.y) / len, y: (z.x - a.x) / len };
  const s = (from.x - a.x) * n.x + (from.y - a.y) * n.y >= 0 ? 1 : -1;
  aim(g, { x: n.x * s, y: n.y * s }, Math.max(v, speedOf(g)));
}
/** Space while a Magnetic Catch holds the ball. */
/** Charms that rest between uses: how rested, 0 to 1. */
const REST: Record<string, number> = { catch: 1.2, spirit: 2, ladder: 2.5 };
export const partRest = (g: Game, p: Part): number => p.spec.key === 'repair' ? 1 - clamp((p.t - g.time) / 8, 0, 1) : REST[p.spec.key] ? clamp((g.time - p.at) / REST[p.spec.key], 0, 1) : 1;
export function releaseCatch(g: Game): void {
  const p = g.caught;
  if (!p) return;
  g.caught = undefined; p.at = g.time; g.message = '';
  const f = facing(p);
  setBall(g, { x: at(p).x + f.x * .06, y: at(p).y + f.y * .06 });
  aim(g, f, 1.15);
}

/* -------------------------------------------------------------- Build mode */

/** Anyone can build before a launch, or while a Magnetic Catch holds the ball. */
export const building = (g: Game): boolean => !g.landing && (g.ready || !!g.caught) && !g.chess && !g.carry && (['calm', 'fight', 'doors'].includes(g.phase) || g.pachinko?.state === 'aim') && !g.dialog;
/** How many of a part you may still place. Free build never runs out. */
export const stockOf = (g: Game, key: string): number => g.free ? 99 : (g.supply[key] ?? 0) + (g.tab.find(s => s.key === (key === 'socket' ? 'socket' : `part:${key}`))?.n ?? 0);
function spend(g: Game, key: string): void { if (g.free) return; if ((g.supply[key] ?? 0) > 0) g.supply[key]--; else take(g, key === 'socket' ? 'socket' : `part:${key}`); }
export interface Build { key?: string; first?: PinballAttachmentPoint; third?: Part; pick?: Part; sock?: PinballAttachmentPoint; drag?: { turn?: Part; /** Which end of a two-socket part, and where its own socket was. */ end?: number; own?: PinballAttachmentPoint; home?: Point; part?: Part; socket?: PinballAttachmentPoint; from: Point; moved: boolean } }

export const partNear = (g: Game, p: Point): Part | undefined => g.parts.map(q => {
  const line = span(q);
  return { q, d: q.spec.span === 2 ? segmentDistance(p, line![0], line![1]) + .012 : Math.min(dist(at(q), p), line ? segmentDistance(p, line[0], line[1]) : 9) };
}).filter(i => i.d < .05).sort((a, b) => a.d - b.d)[0]?.q;

/** Take hold of the end of a two-socket part nearest to a point. */
function grabEnd(q: Part, p: Point): Build['drag'] {
  if (q.spec.span !== 2 || !canTurn(q)) return undefined;
  const end = q.socks.map((s, i) => ({ i, d: dist(at(s), p) })).filter(o => o.d < .045).sort((a, b) => a.d - b.d)[0]?.i;
  return end === undefined ? undefined : { turn: q, end, own: q.socks[end], home: { x: q.socks[end].x, y: q.socks[end].y }, from: p, moved: false };
}

export function choosePart(g: Game, key: string): void {
  if (g.pachinko && (key === 'socket' || key === 'mount' || HEXES.some(h => h.key === key))) { g.message = 'Only Charms fit these pegs'; return; }
  if (!g.free && HEXES.some(h => h.key === key) && stockOf(g, key) <= 0) { g.message = 'Hexes belong to the dungeon. Turn on Free build to place them'; return; }
  if (stockOf(g, key) <= 0) { g.message = `You have no ${key === 'socket' ? 'personal sockets' : partSpec(key).name} left`; return; }
  g.build = g.build.key === key ? {} : { key };
  g.message = '';
}
export function buildDown(g: Game, p: Point): void {
  if (!building(g)) { g.build = {}; dragMount(g, p); return; }
  const b = g.build;
  if (b.third) {
    const s = socketNear(g, p);
    if (s && !b.third.socks.includes(s)) { b.third.socks.push(s); syncParts(g); }
    g.build = { pick: b.third };
    return;
  }
  if (b.key === 'socket' || b.key === 'mount') {
    const mine = g.table.board.attachmentPoints.filter(s => !isPermanent(s)).length;
    const most = socketCap(g, MAX_PERSONAL);
    if (mine >= most) { g.message = `Up to ${most} personal sockets`; return; }
    if (p.x < LEFT + .02 || p.x > RIGHT - .02 || p.y < TOP + .02 || p.y > .7 || !inside(g.shape, p, .03) || socketNear(g, p, .05)) { g.message = 'Pick open board space for a socket'; return; }
    const made = g.table.board.addAttachmentPoint(p.x / 1.5, p.y);
    if (made) spend(g, b.key);
    if (made && b.key === 'mount') g.mounts.add(made.id);
    if (stockOf(g, b.key) <= 0) g.build = {};
    return;
  }
  if (b.key) {
    const spec = partSpec(b.key), s = socketNear(g, p);
    if (!s) { g.message = 'Click a socket'; return; }
    if (!fits(g, spec, s) || s === b.first) { g.message = spec.family === 'hex' && !isPermanent(s) ? 'Hexes only fit round permanent sockets' : 'That socket is taken'; return; }
    if (spec.span === 2 && !b.first) { b.first = s; g.message = `${spec.name}: socket 1 of 2 set. Now click the second one`; return; }
    let made!: Part;
    if (!keepsOpen(g, () => { made = addPart(g, b.key!, spec.span === 2 ? [b.first!, s] : [s], true); })) { removePart(g, made); return; }
    spend(g, b.key);
    g.message = '';
    // Turnable parts open their ring straight away; the rest stay in hand for quick placing.
    g.build = spec.turns || spec.span === 2 ? { pick: made } : stockOf(g, b.key) > 0 ? { key: b.key } : {};
    return;
  }
  // The round handle on the chosen part turns it.
  const end = b.pick && grabEnd(b.pick, p);
  if (end) { b.drag = end; return; }
  if (b.pick && b.pick.spec.span === 1 && canTurn(b.pick) && dist(handleAt(b.pick), p) < .035) { b.drag = { turn: b.pick, from: p, moved: false }; return; }
  const part = partNear(g, p), socket = socketNear(g, p, .035);
  if (part) {
    g.build = { pick: part, drag: part.spec.family === 'charm' && part.spec.span === 1 ? { part, from: p, moved: false } : grabEnd(part, p) };
    g.message = part.spec.key === 'stopper' ? 'Stoppers never move' : part.spec.family === 'hex' && !part.mine ? 'Only DM can move hazards' : '';
    return;
  }
  g.build = {};
  if (socket) { if (isPermanent(socket)) g.message = 'Only DM can move permanent sockets'; else g.build = { sock: socket, drag: { socket, from: p, moved: false } }; }
}
/** Mounting Sockets stay draggable during play. */
function dragMount(g: Game, p: Point): void {
  const s = socketNear(g, p, .06);
  if (s && g.mounts.has(s.id)) g.build = { drag: { socket: s, from: p, moved: false } };
}
export const dragging = (g: Game): boolean => !!g.build.drag;
const moveSocket = (g: Game, s: PinballAttachmentPoint, p: Point) => { const to = { x: clamp(p.x, LEFT + .03, RIGHT - .03), y: clamp(p.y, TOP + .02, .7) }; confine(g.shape, to, .03); s.x = to.x / 1.5; s.y = to.y; };
export function buildMove(g: Game, p: Point, snap = false): void {
  // A part still in hand is checked when it is let go.
  if (g.build.drag && !g.build.drag.part) keepsOpen(g, () => dragTo(g, p, snap)); else dragTo(g, p, snap);
}
function dragTo(g: Game, p: Point, snap: boolean): void {
  const d = g.build.drag;
  if (d?.turn?.spec.span === 2) {
    if (!d.moved && dist(p, d.from) < .02) return;
    const q = d.turn, i = d.end!, own = d.own!, loose = !isPermanent(own);
    // Your own square sockets come along; round ones stay, and the end jumps to another.
    const near = g.table.board.attachmentPoints.filter(s => s !== own && !q.socks.some((o, k) => o === s && k !== i) && fits(g, q.spec, s, q)).map(s => ({ s, d: dist(at(s), p) })).filter(o => o.d < (loose ? .05 : .3)).sort((a, b) => a.d - b.d)[0];
    d.moved = true;
    if (near && (loose || near.d < dist(at(own), p))) { q.socks[i] = near.s; Object.assign(own, d.home); }
    else { q.socks[i] = own; if (loose) moveSocket(g, own, p); }
    syncParts(g);
    return;
  }
  if (d?.turn) { const o = at(d.turn), deg = Math.atan2(p.y - o.y, p.x - o.x) * 180 / Math.PI; setHeading(d.turn, snap ? Math.round(deg / 15) * 15 : deg); g.message = ''; syncParts(g); return; }
  if (!d || !d.moved && dist(p, d.from) < .02) return;
  d.moved = true;
  if (d.socket) moveSocket(g, d.socket, p);
  // Show the part in hand; it snaps to a socket on release.
  if (d.part) { d.part.ox = p.x / 1.5 - d.part.socks[0].x; d.part.oy = p.y - d.part.socks[0].y; }
  syncParts(g);
}
export function buildUp(g: Game, p: Point): void {
  const d = g.build.drag;
  g.build.drag = undefined;
  if (d?.socket) syncParts(g);
  if (!d?.part) return;
  d.part.ox = d.part.oy = 0;
  syncParts(g);
  const part = d.part;
  if (d.moved) keepsOpen(g, () => { const s = socketNear(g, p, .09); if (s && fits(g, part.spec, s, part)) part.socks = [s]; else if (!s && !isPermanent(part.socks[0])) moveSocket(g, part.socks[0], p); syncParts(g); });
}
export type RingAction = 'flip' | 'size' | 'third' | 'remove';
export function ringActions(p: Part): RingAction[] {
  if (p.spec.family === 'hex' && !p.mine) return [];
  return [...(p.spec.key === 'vortex' || p.spec.turns && !['fan', 'arch', 'saver', 'glue', 'spirit', 'piston'].includes(p.spec.key) ? ['flip' as const] : []), ...(p.spec.key === 'flipper' ? ['size' as const] : []), ...(p.spec.key === 'circuit' && p.socks.length < 3 ? ['third' as const] : []), 'remove'];
}
export const OUT_OF_MOVES = 'DM is out of moves. They come back with a new ball';
/** The ball is out, or you are walking around: no building, only what DM can do. */
export const midRound = (g: Game): boolean => g.character === 'randall' && !g.ready && !g.caught && !g.dialog && !g.chess && !g.pachinko && ['fight', 'calm', 'doors'].includes(g.phase);
/** What the ring around the chosen part offers right now. */
export const ringNow = (g: Game): RingAction[] => !g.build.pick ? [] : building(g) ? ringActions(g.build.pick) : midRound(g) && g.build.pick.spec.family === 'charm' ? ringActions(g.build.pick).filter(a => a === 'flip' || a === 'remove') : [];
export function ringAct(g: Game, action: RingAction): void {
  const p = g.build.pick;
  if (!p) return;
  if (!building(g)) {
    // Randall's DM reaches Charms while the ball is out, one move each.
    if (!ringNow(g).includes(action)) return;
    if (g.charges <= 0) { g.message = OUT_OF_MOVES; return; }
    g.charges -= 1;
  }
  if (action === 'flip' && p.spec.key === 'vortex') p.socks.reverse();
  else if (action === 'flip') { if (p.spec.key === 'flipper') { p.flip = !p.flip; p.rot = -p.rot; makeShared(g, p); } else if (!keepsOpen(g, () => { p.flip = !p.flip; syncParts(g); }) && !building(g)) g.charges += 1; } // A flipper mirrors, so it still swings up.
  if (action === 'size') { p.small = !p.small; makeShared(g, p); }
  if (action === 'third') { g.build = { third: p }; g.message = 'Click a third socket to link'; return; }
  if (action === 'remove') { if (p.mine && !g.free) g.supply[p.spec.key] = (g.supply[p.spec.key] ?? 0) + 1; removePart(g, p); g.build = {}; }
  syncParts(g);
}
/** Personal sockets can be taken back while empty or full. */
export function removeSocket(g: Game, s: PinballAttachmentPoint): void {
  if (isPermanent(s)) return;
  g.parts.filter(p => p.socks.includes(s)).forEach(p => removePart(g, p));
  const list = g.table.board.attachmentPoints;
  list.splice(list.indexOf(s), 1);
  g.mounts.delete(s.id);
}
