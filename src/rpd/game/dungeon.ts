/** Dungeon maps: which rooms a level holds and how their doors join up. Pure data, no board. */
import type { ISeededRng } from '../../core/Rng';

/** Walls as you see them from inside a room. The bottom never has an exit: it is the way you came. */
export type Dir = 'left' | 'up' | 'right';
export const DIRS: readonly Dir[] = ['left', 'up', 'right'];
/** Directions on the map itself, clockwise. */
export type Way = 'north' | 'east' | 'south' | 'west';
export const WAYS: readonly Way[] = ['north', 'east', 'south', 'west'];
const STEP: Record<Way, [number, number]> = { north: [0, 1], east: [1, 0], south: [0, -1], west: [-1, 0] };
export const turn = (way: Way, quarters: number): Way => WAYS[(WAYS.indexOf(way) + quarters + 8) % 4];
export const opposite = (way: Way) => turn(way, 2);
/** Whichever way you walked in is up. So a wall on screen is this side of the map. */
export const wayOf = (facing: Way, dir: Dir): Way => turn(facing, dir === 'left' ? -1 : dir === 'right' ? 1 : 0);
export type RoomKind = 'calm' | 'objective' | 'trial' | 'gauntlet' | 'trap' | 'treasure' | 'shop' | 'forge' | 'alchemy' | 'game' | 'event' | 'campfire' | 'boss' | 'hidden' | 'greedy' | 'drift' | 'split' | 'overload' | 'relay' | 'chase';
export const KIND: Record<RoomKind, { name: string; icon: string; safe: boolean }> = {
  calm: { name: 'Calm Room', icon: '1F3E0', safe: true }, objective: { name: 'Objective Room', icon: '2694', safe: false }, trial: { name: 'Trial Room', icon: '2696', safe: false },
  gauntlet: { name: 'Gauntlet', icon: '1F30A', safe: false }, trap: { name: 'Trap Room', icon: '1FAA4', safe: false }, treasure: { name: 'Treasure Room', icon: '1F381', safe: true },
  shop: { name: 'Shop', icon: '1F6D2', safe: true }, forge: { name: 'Forge', icon: '2692', safe: true }, alchemy: { name: 'Alchemy Room', icon: '2697', safe: true },
  game: { name: 'Game Room', icon: '1F3B1', safe: false }, event: { name: 'Event Room', icon: '2753', safe: true }, campfire: { name: 'Campfire', icon: '1F525', safe: true },
  boss: { name: 'Boss Room', icon: '1F480', safe: false }, hidden: { name: 'Hidden Room', icon: '1F5DD', safe: true }, greedy: { name: 'Greedy Path', icon: '1F7E1', safe: true },
  drift: { name: 'Drift Room', icon: '1F9ED', safe: false }, split: { name: 'Split-Path Room', icon: '1F500', safe: false }, overload: { name: 'Overload Room', icon: '1F50B', safe: false },
  relay: { name: 'Relay Course', icon: '1F3C1', safe: false }, chase: { name: 'Chase Room', icon: '1F30A', safe: false },
};
export const HIDDEN = ['Vault', 'Rush Room', 'Infini Forge', 'Time Capsule', 'Black Market', 'Mirror Gallery', 'Sanctum of the Dice'] as const;
export type HiddenRoom = typeof HIDDEN[number];
export type Size = 'Tiny' | 'Small' | 'Med' | 'Large' | 'Huge';
export const SIZES: Record<Size, [number, number]> = { Tiny: [10, 15], Small: [15, 20], Med: [20, 25], Large: [25, 30], Huge: [30, 50] };

export interface Node {
  id: number; kind: RoomKind; col: number; row: number; exits: Partial<Record<Way, number>>;
  /** Fragile walls: hits left before a Hidden Room opens. */
  walls: Partial<Record<Way, { to: number; hits: number }>>;
  seen: boolean; known: boolean; cleared: boolean; hidden?: HiddenRoom; side: 'A' | 'B'; variant: number;
  /** Launches, or rooms, left before the rift here fades, and how many it started with. */
  rift?: number; riftBy?: 'launches' | 'rooms'; riftMax?: number; /** It faded unseen and left something. */ echo?: boolean; used: boolean; marked?: boolean; mini?: boolean;
  /** Which side of its host a side room hangs on, and how deep you have pushed a Greedy Path. */
  from?: Way; greed?: { rank: number; stage: number }; /** Bundles made on this room's bench. */ made?: number; /** Treasure still to take here. */ takes?: number;
  /** A fight a Ghost ball walked out of, frozen until it comes back. */
  frozen?: unknown;
  saved?: unknown;
}
export interface Dungeon { size: Size; nodes: Node[]; start: number; boss: number }
export interface Plan { hidden?: number; hits?: number; rifts?: number; revealed?: boolean; bSide?: boolean; world?: number; /** There has to be a Game Room. */ game?: boolean }

const int = (rng: ISeededRng, lo: number, hi: number) => lo + Math.floor(rng.next() * (hi - lo + 1));
const shuffle = <T>(rng: ISeededRng, list: T[]): T[] => { for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rng.next() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; } return list; };
/** Every map has one of each of these; the rest are drawn by weight. */
const SURE: RoomKind[] = ['shop', 'forge', 'alchemy', 'campfire', 'treasure', 'event'];
const DRAW: [RoomKind, number][] = [['objective', 44], ['trial', 8], ['gauntlet', 8], ['trap', 9], ['event', 9], ['campfire', 6], ['treasure', 5], ['game', 6], ['shop', 5]];
const SPECIAL: Record<number, RoomKind[] | undefined> = { 4: ['drift', 'split', 'overload'], 5: ['relay', 'chase', 'split', 'overload'], 6: ['overload', 'relay', 'chase'] };
function dealKinds(rng: ISeededRng, n: number): RoomKind[] {
  const total = DRAW.reduce((s, d) => s + d[1], 0), list: RoomKind[] = [...SURE];
  // At least a third of a map is plain fights.
  for (let i = 0; i < Math.ceil(n / 3) && list.length < n; i++) list.push('objective');
  while (list.length < n) { let roll = rng.next() * total; list.push(DRAW.find(d => (roll -= d[1]) < 0)![0]); }
  return shuffle(rng, list.slice(0, n));
}
const makeNode = (id: number, kind: RoomKind, col: number, row: number, rng: ISeededRng): Node => ({ id, kind, col, row, exits: {}, walls: {}, seen: false, known: false, cleared: false, side: rng.next() < .5 ? 'A' : 'B', variant: Math.floor(rng.next() * 1000), used: false });

/** A cluster of rooms on a grid where every room has at least two doors. You can never turn straight back,
 *  so two doors each is exactly what keeps every room reachable from every other. */
export function makeDungeon(rng: ISeededRng, size: Size, plan: Plan = {}): Dungeon {
  const n = int(rng, ...SIZES[size]) + 1, cells = new Map<string, [number, number]>(), key = (c: number, r: number) => `${c},${r}`;
  const near = (c: number, r: number) => WAYS.filter(w => cells.has(key(c + STEP[w][0], r + STEP[w][1]))).length;
  const edge = () => [...new Map([...cells.values()].flatMap(([c, r]) => WAYS.map(w => [c + STEP[w][0], r + STEP[w][1]] as [number, number])).filter(([c, r]) => !cells.has(key(c, r))).map(p => [key(...p), p])).values()];
  cells.set('0,0', [0, 0]);
  // Sprawl first, then move every dead end into a corner where it has two neighbours.
  while (cells.size < n) { const p = shuffle(rng, edge())[0]; cells.set(key(...p), p); }
  for (let i = 0; i < 400; i++) {
    const leaf = [...cells.values()].find(p => near(...p) < 2);
    if (!leaf) break;
    cells.delete(key(...leaf));
    const spots = shuffle(rng, edge()), to = spots.find(p => near(...p) >= 2);
    if (to) { cells.set(key(...to), to); continue; }
    // A perfect rectangle has no corner to fill. Go one room smaller, or add a pair side by side.
    if (cells.size > SIZES[size][0]) continue;
    const pair = spots.flatMap(p => spots.filter(q => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) === 1).map(q => [p, q]))[0];
    for (const p of pair) cells.set(key(...p), p);
  }
  const list = [...cells.values()], left = Math.min(...list.map(p => p[0])), low = Math.min(...list.map(p => p[1]));
  const nodes = shuffle(rng, list).map(([c, r], id) => makeNode(id, 'objective', c - left, r - low, rng)), at = new Map(nodes.map(o => [key(o.col, o.row), o]));
  const beside = (o: Node, w: Way) => at.get(key(o.col + STEP[w][0], o.row + STEP[w][1]));
  for (const o of nodes) for (const w of WAYS) { const to = beside(o, w); if (to) o.exits[w] = to.id; }
  // Brick up some doors for shape, never below two a room and never cutting the map in half.
  const joined = () => { const seen = new Set([0]), queue = [0]; while (queue.length) for (const id of Object.values(nodes[queue.pop()!].exits)) if (!seen.has(id)) { seen.add(id); queue.push(id); } return seen.size === nodes.length; };
  const byId = [...nodes].sort((a, b) => a.id - b.id); nodes.splice(0, nodes.length, ...byId);
  for (const [o, w] of shuffle(rng, nodes.flatMap(o => (['north', 'east'] as const).filter(w => o.exits[w] !== undefined).map(w => [o, w] as const)))) {
    const to = nodes[o.exits[w]!];
    if (rng.next() < .4 || Object.keys(o.exits).length < 3 || Object.keys(to.exits).length < 3) continue;
    delete o.exits[w]; delete to.exits[opposite(w)];
    if (!joined()) { o.exits[w] = to.id; to.exits[opposite(w)] = o.id; }
  }
  // Start somewhere with a free side for a hidden wall, and put the boss off the far edge.
  const start = nodes.find(o => Object.keys(o.exits).length < 4)!, far = (o: Node) => routeTo({ nodes } as Dungeon, start.id, o.id).length;
  const [host, side] = nodes.filter(o => o !== start).flatMap(o => WAYS.filter(w => !beside(o, w)).map(w => [o, w] as const)).sort((a, b) => far(b[0]) - far(a[0]))[0];
  const boss = makeNode(nodes.length, 'boss', host.col + STEP[side][0], host.row + STEP[side][1], rng);
  nodes.push(boss); host.exits[side] = boss.id;
  const d: Dungeon = { size, nodes, start: start.id, boss: boss.id };
  deal(rng, d, plan);
  return d;
}
/** How long a rift stays open, counted from the moment you arrive on the level. `away` is the shortest walk to it.
 *  A room takes about 2 launches, so 3 a room plus 6 leaves some spare. Room counts allow half as many wrong turns again, plus 4. */
export const riftTime = (by: 'launches' | 'rooms', away: number, stretch = 1): number => Math.max(2, Math.round((by === 'launches' ? 6 + 3 * away : 4 + 1.5 * away) * stretch));
/** Give every room its contents. A rift keeps the map and deals again. */
export function deal(rng: ISeededRng, d: Dungeon, plan: Plan = {}): void {
  d.nodes = d.nodes.filter(n => n.kind !== 'hidden' && n.kind !== 'greedy');
  const ids = new Set(d.nodes.map(n => n.id)), rooms = d.nodes.filter(n => n.id !== d.start && n.id !== d.boss), kinds = dealKinds(rng, rooms.length);
  for (const n of d.nodes) {
    Object.assign(n, { seen: false, known: false, cleared: false, used: false, saved: undefined, walls: {}, rift: undefined, riftBy: undefined, riftMax: undefined, echo: false, marked: false, mini: false, variant: Math.floor(rng.next() * 1000), side: rng.next() < .5 ? 'A' : 'B' });
    Object.assign(n, { greed: undefined, frozen: undefined, made: undefined });
    for (const w of WAYS) if (n.exits[w] !== undefined && !ids.has(n.exits[w]!)) delete n.exits[w];
  }
  if (plan.game && !kinds.includes('game')) kinds[kinds.indexOf('objective')] = 'game';
  rooms.forEach((n, i) => { n.kind = kinds[i]; });
  // From World 4 some plain fights turn into something stranger. Two stay plain, and two always turn.
  const odd = SPECIAL[plan.world ?? 0];
  if (odd) rooms.filter(n => n.kind === 'objective').slice(2).forEach((n, i) => { if (i < 2 || rng.next() < .3) n.kind = odd[(i + Math.floor(rng.next() * odd.length)) % odd.length]; });
  // Events need a bare wall for the yellow door that may follow them.
  const full = (n: Node) => Object.keys(n.exits).length > 3;
  for (const n of rooms) if (n.kind === 'event' && full(n)) { const other = rooms.find(o => o.kind !== 'event' && !full(o)); if (other) [n.kind, other.kind] = [other.kind, n.kind]; }
  d.nodes.find(n => n.id === d.start)!.kind = 'calm';
  for (const n of rooms) if (rng.next() < .1 && ['objective', 'trap', 'gauntlet'].includes(n.kind)) { n.riftBy = n.variant % 2 ? 'launches' : 'rooms'; n.rift = n.riftMax = riftTime(n.riftBy, routeTo(d, d.start, n.id).length - 1, plan.rifts); }
  const base = { Tiny: 1, Small: 2, Med: 2, Large: 3, Huge: 4 }[d.size], pool = shuffle(rng, [...HIDDEN]);
  // The first Hidden Room hides near the start when there is a wall free.
  const hosts = [d.nodes.find(n => n.id === d.start)!, ...shuffle(rng, [...rooms])].filter(n => n.kind !== 'event' && WAYS.some(k => n.exits[k] === undefined));
  for (let i = 0; i < Math.max(0, base + (plan.hidden ?? 0)) && hosts[i]; i++) {
    const host = hosts[i], side = shuffle(rng, WAYS.filter(k => host.exits[k] === undefined))[0], node = sideRoom(rng, d, host, side, 'hidden');
    node.hidden = pool[i % pool.length];
    if (plan.bSide) node.side = 'B';
    host.walls[side] = { to: node.id, hits: Math.max(1, plan.hits ?? 2) };
  }
  if (plan.revealed) d.nodes.forEach(n => { if (n.kind !== 'hidden') n.known = true; });
}
export const nodeOf = (d: Dungeon, id: number): Node => d.nodes.find(n => n.id === id)!;

/** Doors to walk, in order, from one room to another. You cannot leave the way you came in. */
export function routeTo(d: Dungeon, from: number, to: number, facing?: Way): number[] {
  type Stop = { id: number; facing?: Way; before?: Stop };
  const seen = new Set<string>(), queue: Stop[] = [{ id: from, facing }];
  while (queue.length) {
    const stop = queue.shift()!;
    if (stop.id === to) { const path: number[] = []; for (let s: Stop | undefined = stop; s; s = s.before) path.unshift(s.id); return path; }
    const node = d.nodes.find(n => n.id === stop.id)!;
    for (const [w, id] of Object.entries(node.exits) as [Way, number][]) if (w !== (stop.facing && opposite(stop.facing)) && !seen.has(`${id}${w}`)) { seen.add(`${id}${w}`); queue.push({ id, facing: w, before: stop }); }
  }
  return [];
}
/** Which way to face when you arrive without walking: up if that shows a door, else whatever shows most. */
export function openFacing(n: Node): Way {
  if (n.from) return n.from;
  const shows = (f: Way) => DIRS.filter(dir => n.exits[wayOf(f, dir)] !== undefined || n.walls[wayOf(f, dir)]).length;
  return [...WAYS].sort((a, b) => shows(b) - shows(a))[0];
}
function sideRoom(rng: ISeededRng, d: Dungeon, host: Node, side: Way, kind: RoomKind): Node {
  const node = makeNode(Math.max(...d.nodes.map(n => n.id)) + 1, kind, host.col + STEP[side][0] * .5, host.row + STEP[side][1] * .5, rng);
  node.from = side;
  // Every wall but the one behind you leads back.
  for (const w of WAYS) if (w !== opposite(side)) node.exits[w] = host.id;
  d.nodes.push(node);
  return node;
}
/** Hang a one-off room off a bare wall you can see from here. */
export function addSideRoom(rng: ISeededRng, d: Dungeon, host: Node, facing: Way): boolean {
  const side = DIRS.map(dir => wayOf(facing, dir)).find(w => host.exits[w] === undefined && !host.walls[w]);
  if (!side) return false;
  const node = sideRoom(rng, d, host, side, 'greedy');
  node.known = true;
  host.exits[side] = node.id;
  return true;
}
