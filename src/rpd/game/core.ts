/** Shared run state and helpers. Positions use table units: X runs 0..1.5 (shared x * 1.5), y 0..1. */
import type { Loft, Loop, Shift } from './fold';
import type { PinballWidget } from '../../minigames/PinballWidget';
import type { PinballAttachmentPoint } from '../../mechanics/PinballBoard';
import type { ISeededRng } from '../../core/Rng';
import { typeMultiplier, type RpdType } from '../data/registry';
import type { Build, Part } from './parts';
import { armorOf, knockScale, noStatus, softness, strikeFoe, type StatusKey } from './status';
import type { Dungeon, Dir, Node, Way } from './dungeon';
import type { Goal, Reward, TrialRule } from './rooms';
import type { Dialog, Gear, Npc, Ware } from './npcs';
import type { Billiard } from './gamerooms';
import type { Drop } from './drops';
import type { Pachinko } from './pachinko';
import type { Skills } from './skills';
import { damageScale, heartCap, shatterCap, tagHit, tuneShot, typesOf, type Bundle, type Path, type Stacks } from './mods';
import type { BubbleField } from './mina';
import type { Minefield } from './minefield';
import { FX, type CharacterId, type FoeDef, type World } from './data';
import type { Shape } from './shape';
import type { Section } from './gravity';
import type { Cache, Relic } from './goals';
import type { Gate, Wave } from './course';

export { LEFT, RIGHT, TOP, FLOOR } from './data';
export { ARMOR, type Armor } from './armor';
export const MAX_HEARTS = 3, SHATTER_HITS = 3, LEVELS = 8;

export type Point = { x: number; y: number };
export interface Dash { x: number; y: number; t: number; speed?: number; trail?: 'slow' | 'burn' | 'static'; wire?: Point; graze?: boolean; /** May leave the floor it is on. */ far?: boolean; done?: () => void }
export interface Foe {
  def: FoeDef; x: number; y: number; vx: number; vy: number; hp: number; maxHp: number; boss: boolean; decoy?: boolean; mite?: boolean; splits: number;
  timer: number; turn: number; hitAt: number; lastHit: number; dashes: Dash[]; pull: number; sling?: () => void; hidden: number; frozen: number; stunned: number; vulnerable: number; tacks: number; phase: number;
  mem: Record<string, number>; icon?: string; size?: number; fade?: number; owner?: Foe; chain?: Foe[];
  /** Hits a shield still soaks up, and an ally sharing half of every hit. */ ward?: number; bond?: Foe;
  status: Record<StatusKey, number>; marks: Map<RpdType, number>; dots: { left: number; damage: number; type: RpdType; t: number }[];
  chill: number; fever: number; locked: number; charmed: number; slam: number; shatter: boolean;
}
/** Everything a foe starts with for statuses and reactions. */
export const freshFoe = () => ({ status: noStatus(), marks: new Map<RpdType, number>(), dots: [], chill: 0, fever: 0, locked: 0, charmed: 0, slam: 0, shatter: false });
export interface Shot {
  x: number; y: number; vx: number; vy: number; r: number; damage: number; type: RpdType; icon: string; life: number; hit: Set<unknown>;
  pierce?: boolean; pierces?: number; bounce?: boolean; bounces?: number; knock?: number; grow?: number; home?: Foe | 'ball'; eats?: boolean; wraps?: number; slow?: number; boost?: boolean;
  /** Item that made it: 0 to 2 weapons, 3 ball, 5 ability, -1 a reaction. */
  src?: number; from?: Foe; /** Who fired the bullet this shard blocked. */ ate?: Foe;
  label?: string; color?: string; spin?: boolean; soft?: boolean;
  onHit?: (foe: Foe) => void; onWall?: (s: Shot) => void; onEnd?: (s: Shot) => void; onTick?: (s: Shot, dt: number) => void;
}
export type ZoneKind = 'slow' | 'chill' | 'burn' | 'static' | 'gravity' | 'void' | 'swing' | 'pocket' | 'ink' | 'mist' | 'acid' | 'knot' | 'rack' | 'lane' | 'wave' | 'ring' | 'suck' | 'slash' | 'bloom' | 'haste' | 'flip' | 'tilt';
export interface Zone {
  x: number; y: number; r: number; life: number; age: number; icon: string; kind: ZoneKind; damage: number; type: RpdType; tick: number; rare?: boolean; ancient?: boolean; onEnd?: () => void;
  angle?: number; x2?: number; y2?: number; follow?: Foe; pulse?: number; hit?: Set<unknown>; src?: number;
}
export interface Wall {
  x1: number; y1: number; x2: number; y2: number; hits: number; life: number; at: number; onBreak?: () => void;
  owner?: Foe; ox: number; oy: number; len: number; angle: number; spin: number; orbit?: number; sweep?: number; flicker?: boolean; /** Throws shots back. */ glass?: boolean; tag?: string; /** Which place in its set, so a broken plate comes back where it was. */ slot?: number; icon: string;
}
export type TetherKind = 'shock' | 'ink' | 'repair' | 'frost' | 'mirror' | 'leech' | 'web' | 'leash' | 'aim';
export interface Tether { a: Point; b: Point; life: number; kind: TetherKind; at: number; owner?: Foe; follow?: boolean; onPass?: () => void }
export interface Effect { x: number; y: number; icon: string; life: number; size: number; text?: string; color?: string }
export interface Hex extends Point { /** Corrupt sockets break without cracking the ball. */ soft?: boolean; life: number; owner?: Foe; icon: string; onPop?: () => void }
export type PieceKind = 'pawn' | 'rook' | 'knight' | 'bishop' | 'queen' | 'king';
export interface ChessPiece { kind: PieceKind; col: number; row: number; x: number; y: number; dir: number; invulnerable: number; taps: number; patrol?: { a: Point; b: Point; t: number; pulse?: boolean; carrying?: boolean }; loop?: Point[]; queue: Point[]; wait: number }
export interface Turret { x: number; y: number; icon: string; life: number; timer: number; every: number; damage: number; type: RpdType; twin?: boolean; grid?: boolean; cardinal?: boolean; src?: number }
export interface Minion { x: number; y: number; icon: string; life: number; timer: number; kind: 'king' | 'creature'; dir: number; target?: Foe; swing: number; age: number; src?: number; /** An Ancient Weighted King: walks back and forth for as long as it is on the board. */ march?: boolean }
export interface Echo { x: number; y: number; vx: number; vy: number; life: number; at: number; power: number }
/** Souls and loot dropped by defeated enemies. */
export interface Pickup extends Point { vx: number; vy: number; value: number; loot?: Drop; at?: number }
export interface Equipped { id: number; tier: number }
export type Phase = 'calm' | 'fight' | 'reward' | 'doors' | 'paths' | 'campfire' | 'won' | 'lost';
export interface Config { character: CharacterId; main: number; sides: (number | null)[]; ball?: number; world: World; level: number; tier?: number; seed?: string; lab?: Stacks; bundles?: Bundle[][]; /** Unlimited parts while building. */ free?: boolean; skills?: Skills }

export interface Game {
  character: CharacterId; world: World; /** Outline of this room's board. */ shape: Shape; level: number; room: number; phase: Phase; hearts: number; cracks: number; shield: number; time: number;
  table: PinballWidget; ready: boolean; power: number; charge: number; launchPower: number; rng: ISeededRng; bossOrder: number[];
  foes: Foe[]; shots: Shot[]; bullets: Shot[]; zones: Zone[]; walls: Wall[]; tethers: Tether[]; effects: Effect[]; hexes: Hex[];
  pieces: ChessPiece[]; turrets: Turret[]; minions: Minion[]; echoes: Echo[]; disc?: Shot; later: { t: number; run: () => void }[];
  main: Equipped; sides: (Equipped | null)[]; ball: number; balls: number[]; ballTier: number; cooldowns: number[]; counts: number[]; lastFoe?: Foe;
  charges: number; hexCharges: number; recharge: number; abilityCooldown: number;
  carry?: { kind: 'hex'; hex: Point; part?: Part } | { kind: 'socket'; socket: PinballAttachmentPoint; from: Point } | { kind: 'turn'; part: Part; from: Point; moved: boolean };
  parts: Part[]; nextPart: number; build: Build; mounts: Set<number>; caught?: Part; combo: number; heavy: number; warp: boolean;
  score: number; souls: number; pickups: Pickup[]; trail: { x: number; y: number; life: number }[]; shake: number;
  /** Floor modifiers, Lab modifiers, and bundles on main, sides, ball and player. */
  mods: Stacks; lab: Stacks; /** Run modifiers sworn at an altar: they last the whole run. */ sworn: Stacks;
  /** Promises made at altars: hands left empty, Souls lent, toasts raised, tickets bought. */ vows: Record<string, number>; /** Your own weapons, while you play with borrowed ones. */ lent?: { main: Equipped; sides: (Equipped | null)[]; bundles: Bundle[][] };
  bundles: Bundle[][]; paths: Path[]; ballStatus: Record<StatusKey, number>; ballProcAt: number; ghosts: { x: number; y: number; life: number }[];
  src?: number; quiet: boolean; strike?: RpdType; blanked: boolean; streak: number; linger: number; circuit: number; polished: boolean; unhurt: boolean; corruption: number;
  spirits: number; bossesBeaten: number; bonusHeart: number; cracked: boolean; windUsed: boolean; frenzy: number; extraFoes: number; kills: number; usedMain: boolean; seen: Record<string, number>; note: string; offer?: { slot: 0 | 1 | 2 | 3; bundle: Bundle };
  /** The map, where you are on it, and which doors are open. */
  dungeon: Dungeon; here: Node; /** The map side that is up on screen: the way you last walked. */ facing: Way; depth: number; open: Dir[]; portal?: Point; wallAt: number;
  /** What this room asks for. */
  goal?: Goal; /** Stretches of board that lean their own way, a lean over all of it, and what World 4's rooms leave lying about. */ sections?: Section[]; tilt?: { angle: number; until: number }; relic?: Relic; caches?: Cache[]; /** World 5's courses: hoops, the wave behind you, whether gates are checkpoints, and until when the small flippers are held down. */ gates?: Gate[]; wave?: Wave; relay?: boolean; jammed?: number; waves: number; trial?: TrialRule; clockLeft: number; failed: boolean; targets: Point[]; respawn: number; rush: number; rushed: number; onWin?: (g: Game) => void; billiards: Billiard[];
  rewards: Reward[]; picks: number; reroll?: (g: Game) => void; /** A wager taken in this room: the run just before it, and what was picked. */ challenge?: { before: string; label: string };
  dialog?: Dialog; wares: Ware[]; npcs: Npc[]; rerolls: number; gear: Gear[]; pot: number; forged: number;
  /** Permanent marks: Dagon's core, and Hearts traded away. */
  core: number; scars: number; pachinko?: Pachinko; skills: Skills; /** Souls earned this run, spent or not. */ earned: number; purse: number; lastCharm?: Point;
  /** Items. `buff` runs now, `next` waits for the next active room. */
  actives: ({ key: string; wait: number; /** Its rank, once it has gone up. */ tier?: number } | null)[]; passives: Record<string, number>; tab: { key: string; n: number }[]; buff: Record<string, number>; next: Record<string, number>;
  guard: number; banked: number; orb?: Point; history: { x: number; y: number; vx: number; vy: number; cracks: number }[]; sampleAt: number;
  flips: number; hot: number; pings: number; ratchet: number; cored: number; lacquered: boolean; beatUsed: boolean; saving: boolean;
  supply: Record<string, number>; /** Invocations won with a full bag, waiting to be asked about. */ surplus?: string[]; free: boolean; rescue: boolean; /** Leaves the room once the current step is done. */ escape?: (g: Game) => void;
  chess?: { piece: ChessPiece; moves: Point[]; path: Point[] };
  cue?: { angle: number; power: number; from?: Point };
  /** Mina's field, once the first bubble is popped. */ bubbles?: BubbleField; /** Mina's Game Room, and whether this run has had it yet. */ minefield?: Minefield; hosted?: boolean;
  ballState: Record<string, number>; healedRoom: boolean;
  /** World 6: missing walls that open onto each other, the floor you are not on, which floor you are on (1 is upstairs), a move between them, and whether you are choosing where to land. */
  links?: Loop[]; loft?: Loft; floor: number; shift?: Shift; landing: boolean;
  pointer: Point; clock: number; invulnerable: number; still: { x: number; y: number; t: number }; message: string;
}

export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
export const ball = (g: Game) => ({ x: g.table.ball.x * 1.5, y: g.table.ball.y, vx: g.table.ball.vx * 1.5, vy: g.table.ball.vy });
export function setBall(g: Game, v: { x?: number; y?: number; vx?: number; vy?: number }): void {
  const b = g.table.ball;
  if (v.x !== undefined) b.x = v.x / 1.5;
  if (v.y !== undefined) b.y = v.y;
  if (v.vx !== undefined) b.vx = v.vx / 1.5;
  if (v.vy !== undefined) b.vy = v.vy;
}
export const dragBall = (g: Game, rate: number) => { const b = ball(g); setBall(g, { vx: b.vx * (1 - rate), vy: b.vy * (1 - rate) }); };
export const fx = (g: Game, x: number, y: number, icon: string, size = .07, life = .5, text?: string) => g.effects.push({ x, y, icon, size, life, text });
export const live = (g: Game) => !g.ready && g.table.ballMode === 'PLAYFIELD' && g.table.isActive;
/** Delayed work remembers which item asked for it. */
export const later = (g: Game, t: number, run: () => void) => { const src = g.src; g.later.push({ t, run: () => as(g, src, run) }); };
export const sockets = (g: Game): Point[] => g.table.board.attachmentPoints.map(p => ({ x: p.x * 1.5, y: p.y }));
/** Charms on the board. Positions are in shared table units. */
export const placedParts = (g: Game): Part[] => g.parts.filter(p => p.spec.family === 'charm' && p.spec.key !== 'circuit');
export const randomSocket = (g: Game): Point => { const s = sockets(g); return s[Math.floor(g.rng.next() * s.length)]; };
export function freeSockets(g: Game): Point[] {
  return g.table.board.attachmentPoints.filter(s => !g.parts.some(p => p.spec.key !== 'circuit' && p.socks.includes(s))).map(p => ({ x: p.x * 1.5, y: p.y }))
    .filter(s => !g.hexes.some(h => dist(h, s) < .02) && !g.foes.some(f => f.def.anchored && dist(f, s) < .03));
}
export const radius = (foe: Foe) => foe.size ? foe.size / 2 : foe.boss && !foe.mite && !foe.decoy ? .085 : foe.mite ? .03 : .045;

/** Tier speeds up every cooldown: timers and hit-count charges alike (Ancient is 1.5x). */
export const tierRate = (tier: number) => 1 + .1 * tier;
export const scaled = (base: number, tier: number) => base / tierRate(tier);
export const scaledCount = (base: number, tier: number) => Math.max(1, Math.round(base / tierRate(tier)));

export function segmentDistance(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x, dy = b.y - a.y, t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t);
}


/** Every weapon tier reaches a little wider and lasts a little longer, on top of its damage and speed. */
export const grown = (tier: number) => 1 + .06 * tier;
/** Give everything just made to the item that made it. */
function claim(g: Game, src: number): void {
  const size = src >= 0 && src < 3 ? grown(src === 0 ? g.main.tier : g.sides[src - 1]?.tier ?? 0) : 1;
  if (size > 1) {
    for (const s of g.shots) if (s.src === undefined) { s.r *= size; s.life *= size; }
    for (const z of g.zones) if (z.src === undefined && !['lane', 'ring'].includes(z.kind)) { z.r *= size; if (z.kind !== 'swing' && z.kind !== 'wave') z.life *= size; }
    for (const t of g.turrets) if (t.src === undefined) t.life *= size;
  }
  for (const s of g.shots) if (s.src === undefined) { s.src = src; if (src >= 0 && src < 4) tuneShot(g, s, src); }
  for (const list of [g.zones, g.turrets, g.minions]) for (const item of list) item.src ??= src;
}
/** Run something as an item, so its hits, shots and fields carry that item's types and tags. */
export function as(g: Game, src: number | undefined, run: () => void): void {
  const was = g.src;
  if (src !== undefined) claim(g, was ?? -1);
  g.src = src;
  run();
  if (src !== undefined) claim(g, src);
  g.src = was;
}
/** The best multiplier for a strike with several types. */
const edgeOf = (types: readonly RpdType[], foe: Foe): number => types.length ? Math.max(...types.map(t => Math.max(.65, Math.min(1.5, typeMultiplier(t, foe.def.type) * (foe.def.also ? typeMultiplier(t, foe.def.also) : 1) * (foe.def.third ? typeMultiplier(t, foe.def.third) : 1))))) : 1;
export const foeTypes = (foe: Foe): RpdType[] => [foe.def.type, foe.def.also, foe.def.third].filter(t => t !== undefined);

export function hurt(g: Game, foe: Foe, amount: number, type: RpdType, quiet = false, from?: Point): void {
  if (foe.hidden > .3 && !from) return;
  if (foe.ward) { foe.ward--; g.lastFoe = foe; fx(g, foe.x, foe.y, FX.shield, .1, .4); return; }
  // Item hits may carry extra types. Reaction damage never sets off more of itself.
  const own = !g.quiet && g.src !== undefined && g.src >= 0, types = own ? typesOf(g, g.src, type) : [type];
  const edge = edgeOf(types, foe), scale = own ? damageScale(g, g.src) : 1;
  const share = foe.bond && g.foes.includes(foe.bond) && foe.bond.hp > 1 ? foe.bond : undefined;
  const dealt = Math.max(1, Math.round((share ? .5 : 1) * amount * scale * edge * (foe.vulnerable > 0 ? 1.25 : 1) * softness(foe) * armorOf(g, foe, type, from)));
  foe.hp -= dealt;
  if (share) { share.hp = Math.max(1, share.hp - dealt); fx(g, share.x, share.y - .07, FX.ring, .045, .4, `${dealt}`); }
  g.lastFoe = foe;
  if (!quiet) { fx(g, foe.x, foe.y - .07, FX.ring, .045, .4, `${dealt}${edge > 1 ? '!' : ''}`); g.effects.at(-1)!.color = edge > 1 ? '#ffd27a' : edge < 1 ? '#8f97a3' : '#ffffff'; }
  if (!own) return;
  if (foe.status.charged > 0 && types.includes('Arc')) foe.timer += .4;
  if (!foe.decoy) strikeFoe(g, foe, types, dealt, from ?? ball(g), g.src!);
  tagHit(g, foe, dealt, type, g.src!);
  if (g.src === 3) { g.strike = undefined; g.blanked = false; }
}
export const maxHearts = (g: Game) => Math.max(1, heartCap(g, MAX_HEARTS) - g.scars);
export const shatterLimit = (g: Game) => shatterCap(g, SHATTER_HITS);

/** How strongly a ball's trait shows: a hint at Common, felt from Rare, dramatic at Ancient. */
export const FEEL = [.25, .45, 1, 1.5, 2.1, 3] as const;

/** Knockback. Peg-attached enemies drift with drag and never snap back. */
export function knock(foe: Foe, vx: number, vy: number): void {
  const k = knockScale(foe);
  foe.vx += vx * k;
  foe.vy += vy * k;
}

/** Damage everything in a circle. */
export function blast(g: Game, at: Point, r: number, damage: number, type: RpdType, icon: string = FX.ring, push = 0): void {
  fx(g, at.x, at.y, icon, r * 1.6, .35);
  for (const foe of g.foes) {
    const d = dist(foe, at);
    if (d > r + radius(foe)) continue;
    hurt(g, foe, damage, type, false, at);
    if (push) knock(foe, (foe.x - at.x) / (d || 1) * push, (foe.y - at.y) / (d || 1) * push);
  }
}

export function shoot(list: Shot[], s: Partial<Shot> & { x: number; y: number; vx: number; vy: number; icon: string }): Shot {
  const shot: Shot = { r: .025, damage: 0, type: 'Kinetic', life: 3, hit: new Set(), ...s };
  list.push(shot);
  return shot;
}

export function zone(g: Game, z: Partial<Zone> & Point & { kind: ZoneKind; r: number }): void {
  g.zones.push({ life: 3, age: 0, icon: FX.field, damage: 0, type: 'Kinetic', tick: 0, ...z });
}

export const nearestFoe = (g: Game, at: Point, skip?: Set<Foe>): Foe | undefined =>
  g.foes.filter(f => !skip?.has(f)).sort((a, b) => dist(a, at) - dist(b, at))[0];
