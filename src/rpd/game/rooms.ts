/** Room flow: walking through doors, what each room asks of you, and what it pays. */
import { clues } from './clues';
import { PinballWidget } from '../../minigames/PinballWidget';
import { PinballBoard } from '../../mechanics/PinballBoard';
import { BALLS, ENEMIES, FX, LEFT, RIGHT, SIDE_WEAPONS, TOP } from './data';
import { LEVELS, ball, clamp, dist, fx, live, setBall, type Game, type Point } from './core';
import { bossesOf, clearRoom, enemiesOf, rollEnemy, summon, worldOf } from './engine';
import { DOORS, TALL, bendsOf, decksOf, entry, inside, isTall, type Door, type Shape } from './shape';
import { boostRails, buildStations, deckAir, fitRoom, gatesLit, layGates, liftsOf, startWave } from './course';
import { DIRS, KIND, WAYS, addSideRoom, deal, makeDungeon, nodeOf, openFacing, opposite, wayOf, type Dir, type Dungeon, type Node, type Plan, type Size, type Way } from './dungeon';
import { agePotions, addBundle, cashOut, curseCount, luck, mod, randomBundle, rollPaths, soulScale, spiritsFor, type Bundle, type Path } from './mods';
import { CHARMS, addPart, fits, partSpec, removePart, seedParts, syncParts } from './parts';
import { GEAR_SLOTS, furnish, type Dialog } from './npcs';
import { corrupt, lightNodes, relic, rocking, split, spread, switches, updateCaches, updateOverload, updateRelic } from './goals';
import { giveBack } from './altars';
import { bagFull, makeRoom } from './fullbag';
import { openPachinko } from './pachinko';
import { rollDrop, spill, sweep } from './drops';
import { skill } from './skills';
import { give, itemSouls, lootInfo, pas, randomLoot, ranks, roomStart, roomWon, stash, up, type Loot } from './items';
import { phasing } from './balls';
import { randomAir } from './moves';
import { addLoft, crowd, foldAway, linkWalls, onOtherFloor, swapFloors } from './fold';
import { rackPool, setupChess } from './gamerooms';
import { isSwept, minePay, setupMinefield } from './minefield';

export const isBoss = (g: Game) => g.here.kind === 'boss';
/** Holes sit in the middle of the left and right walls and at the top. */
export const doorAt = (g: Game, dir: Dir): Door => DOORS[g.shape][dir];
/** What is behind a wall as you see it, whichever way the map is turned. */
export const exitAt = (g: Game, dir: Dir): number | undefined => g.here.exits[wayOf(g.facing, dir)];
const wallIn = (g: Game, dir: Dir) => g.here.walls[wayOf(g.facing, dir)];
/** The drawn hole plus the ball's own radius, so touching any part of it counts. */
const DOOR_HALF = .082;

export type GoalKind = 'kill' | 'score' | 'targets' | 'survive' | 'king' | 'pool' | 'switches' | 'relic' | 'link' | 'purge' | 'gates' | 'outrun' | 'mines';
export interface Goal { kind: GoalKind; need: number; done: number; text: string; /** Waves in all, when there is more than one. */ waves?: number; /** Circuit nodes lit this flight. */ lit?: number[]; /** The Overload meter: how hot, how hot it was, how full, and how often it has paid. */ heat?: number; heatAt?: number; full?: number; paid?: number; /** World 5 asks two things at once. Either may be done first. */ also?: Goal; met?: boolean }
export type TrialRule = 'timer' | 'clean' | 'bare';
export const TRIAL_TEXT: Record<TrialRule, string> = { timer: 'Clear it before the clock runs out', clean: 'Clear it without a crack', bare: 'Weapons are off: ball only' };

const int = (g: Game, lo: number, hi: number) => lo + Math.floor(g.rng.next() * (hi - lo + 1));

/* ------------------------------------------------------------ Boards */
/** Scatter permanent sockets with room to breathe, clear of doors and flippers. */
export function layoutSockets(g: Game, n: number): void {
  const spots: Point[] = [];
  for (let gap = .175; spots.length < n && gap > .06; gap -= .008) for (let i = 0; i < 60 && spots.length < n; i++) {
    const p = { x: .24 + g.rng.next() * .99, y: TOP + .065 + g.rng.next() * (.535 - TOP) };
    // Bends, lifts and the launch stay clear.
    if (spots.some(q => dist(p, q) < gap) || bendsOf(g.shape).some(b => dist(b, p) < .21 || dist(b.pivot, p) < .13) || isTall(g.shape) && (dist(entry(g.shape), p) < .27 || liftsOf(g.shape).some(l => dist(l, p) < .13)) || DIRS.some(d => dist(doorAt(g, d), p) < .13) || !inside(g.shape, p, .06)) continue;
    spots.push(p);
  }
  g.table.board.attachmentPoints.splice(0, 99, ...spots.map((p, i) => ({ id: 1000 + i, x: p.x / 1.5, y: p.y, label: String(i + 1), icon: '', color: '#6b7f9a' })));
}
/** Sockets per room and the share of them that hold a Hex. */
export const SOCKETS = { 1: { count: [8, 10], hexes: [.2, .4] }, 2: { count: [10, 15], hexes: [.3, .5] }, 3: { count: [11, 16], hexes: [.4, .6] }, 4: { count: [12, 17], hexes: [.4, .6] }, 5: { count: [18, 24], hexes: [.35, .5] }, 6: { count: [12, 18], hexes: [.35, .55] } } as const;
/** How many sockets a World 3 outline has room for. */
const ROOMY = { square: SOCKETS[3].count, triangle: [9, 12], pentagon: [12, 18], star: [9, 13], heart: [12, 17], circle: [11, 16], ell: [9, 13], elr: [9, 13], ess: [18, 23], zee: [18, 23], coil: [23, 29], loc: [23, 29], fork: [17, 22] } as const;
const WARPED = ['star', 'heart', 'circle', 'ell', 'elr'] as const;
/** World 3 fights are held on three kinds of board. Everywhere else is a standard one. */
const rollShape = (g: Game, node: Node, fighting: boolean): Shape => { if (g.world < 3 || !fighting || node.kind === 'game') return 'square'; if (g.world === 6) return foldedShape(g, node); if (g.world === 5) { if (node.kind === 'split') return 'fork'; /* A visiting boss brings a room it knows. */ if (node.kind !== 'boss' || worldOf(bossesOf(5)[g.bossOrder[g.level - 1]]) === 5) return TALL[Math.floor(g.rng.next() * TALL.length)]; return WARPED[Math.floor(g.rng.next() * WARPED.length)]; } if (g.world === 4) return node.kind === 'split' ? (['heart', 'star'] as const)[node.variant % 2] : WARPED[Math.floor(g.rng.next() * WARPED.length)]; const r = g.rng.next(); return r < .3 ? 'triangle' : r < .7 ? 'pentagon' : 'square'; };
/** World 6 borrows every outline there has been. Races still need a course to run on, and a visiting boss brings a room it knows. */
function foldedShape(g: Game, node: Node): Shape {
  const from = <T>(list: readonly T[]) => list[Math.floor(g.rng.next() * list.length)], visitor = node.kind === 'boss' ? worldOf(bossesOf(6)[g.bossOrder[g.level - 1]]) : 6;
  if (visitor === 5 || ['relay', 'chase'].includes(node.kind) || visitor === 6 && node.kind === 'objective' && g.rng.next() < .2) return from(TALL);
  return from(HALLS);
}
/** Not the circle: it has no straight wall to take away. */
const HALLS = ['square', 'square', 'pentagon', 'star', 'heart', 'ell', 'elr'] as const;
/** World 6 rooms have a second floor, walls that open onto each other, or both. Returns the parts the ground floor needs for it. */
function foldRoom(g: Game, node: Node, hexes: number): void {
  const double = !isTall(g.shape) && (node.kind === 'boss' ? worldOf(bossesOf(6)[g.bossOrder[g.level - 1]]) === 6 : g.rng.next() < .7);
  if (!double || g.rng.next() < .5) linkWalls(g);
  if (!double) return;
  addLoft(g, HALLS[Math.floor(g.rng.next() * HALLS.length)], () => {
    layoutSockets(g, int(g, ROOMY[g.shape][0], ROOMY[g.shape][1]));
    seedParts(g, 3, Math.max(1, Math.round(hexes * .6)), ['ladder']);
    // Nothing up here costs a Heart: falling only takes you down.
    for (const p of g.parts.filter(o => o.spec.key === 'drain')) removePart(g, p);
    if (g.rng.next() < .5) linkWalls(g);
  });
}
function newBoard(g: Game, node: Node, fighting: boolean): void {
  const board = new PinballBoard();
  board.floors[1].splice(0);
  g.table = new PinballWidget(50_000, board, g.rng);
  g.mounts = new Set();
  g.shape = rollShape(g, node, fighting);
  fitRoom(g);
  if (isTall(g.shape)) buildStations(g);
  const rule = SOCKETS[g.world], count = g.world >= 3 ? ROOMY[g.shape] : rule.count, n = int(g, count[0], count[1]) + (node.kind === 'overload' ? 3 : 0);
  layoutSockets(g, n);
  // Trap Rooms always sit at the top of the range.
  const share = node.kind === 'trap' ? rule.hexes[1] : rule.hexes[0] + g.rng.next() * (rule.hexes[1] - rule.hexes[0]);
  // Whole sockets, still inside the range. Calm Rooms can hold one lone Gravity Well.
  const low = Math.ceil(n * rule.hexes[0]), high = Math.floor(n * rule.hexes[1]), wanted = clamp(Math.round(n * share), low, high);
  // Cthulhu's favours are paid for with one more Hex than the room would hold.
  const hexes = fighting && node.kind !== 'game' ? Math.max(0, wanted + (g.next.peek ? 1 : 0) + (g.next.hexes ?? 0) + (g.vows.empty ? 1 : 0)) : 0;
  const charms = node.kind === 'game' ? 0 : fighting ? isTall(g.shape) ? 6 : 3 : node.kind === 'calm' ? 1 : 0;
  seedParts(g, charms, hexes, node.kind === 'calm' ? ['speed', 'pad', ...(g.rng.next() < .35 ? ['well'] : [])] : []);
  if (g.world === 6 && fighting && node.kind !== 'game') { foldRoom(g, node, hexes); if (g.loft) waysUp(g); }
  // Run rules: five Charms and five sockets a room to build with.
  g.supply = { socket: 5 };
  const pool = CHARMS.filter(c => c.key !== 'circuit');
  const bare = fighting && !!g.vows.empty;
  if (bare) g.vows.empty--;
  for (let i = bare ? 0 : 5 + skill(g, 'hand') + (fighting ? g.next.charms ?? 0 : 0); i > 0; i--) { const key = pool[Math.floor(g.rng.next() * pool.length)].key; g.supply[key] = (g.supply[key] ?? 0) + 1; }
}

/** There is always a ladder on the ground floor, and usually a lift nobody asked for. */
function waysUp(g: Game): void {
  for (const key of g.rng.next() < .6 ? ['ladder', 'lift'] : ['ladder']) {
    if (g.parts.some(p => p.spec.key === key)) continue;
    const spec = partSpec(key), open = () => g.table.board.attachmentPoints.filter(s => s.y > .2 && s.y < .55 && fits(g, spec, s));
    // A full board makes room for it.
    if (!open().length) { const spare = g.parts.find(p => p.spec.span === 1 && p.spec.key !== 'ladder' && p.socks[0].y > .2 && p.socks[0].y < .55) ?? g.parts[0]; if (spare) removePart(g, spare); }
    const free = open();
    if (free.length) addPart(g, key, [free[Math.floor(g.rng.next() * free.length)]], false);
  }
}

/* ------------------------------------------------------------ Levels */
const plan = (g: Game): Plan => ({ hidden: mod(g, 'hollow') - mod(g, 'reinforced'), hits: 2 - mod(g, 'hairline') + mod(g, 'masonry'), rifts: 1.5 ** mod(g, 'patient') * (2 / 3) ** mod(g, 'fleeting'), revealed: mod(g, 'keen') > 0, bSide: mod(g, 'ab') > 0, world: g.world, game: g.character === 'mina' && !g.hosted });
export function enterCalm(g: Game, level: number, size: Size = 'Tiny', keepMap = false, made?: Dungeon): void {
  if (level !== g.level) delete g.vows.plain;
  Object.assign(g, { level, windUsed: false, beatUsed: false, here: undefined });
  if (keepMap && g.dungeon) deal(g.rng, g.dungeon, plan(g)); else g.dungeon = made ?? makeDungeon(g.rng, size, plan(g));
  if (pas(g, 'skeleton')) for (const n of g.dungeon.nodes.filter(x => x.kind === 'hidden').slice(0, up(g, 'skeleton') ? 9 : 1)) n.known = true;
  enterNode(g, g.dungeon.start);
  const open = g.dungeon.nodes.filter(n => n.rift);
  if (open.length && !g.message) g.message = open.length > 1 ? `${open.length} rifts hum somewhere on this level` : `A rift hums somewhere on this level. It fades in ${riftLeft(open[0])}`;
}
/** Straight to a numbered fight, or the boss: used by "Test the boss" and by tests. */
export function enterRoom(g: Game, room: number): void {
  const boss = room > 3, fights = g.dungeon.nodes.filter(n => n.kind === 'objective');
  const node = boss ? nodeOf(g.dungeon, g.dungeon.boss) : fights[(room - 1) % fights.length];
  node.saved = undefined; node.cleared = false;
  g.depth = room - 1;
  enterNode(g, node.id, 'kill');
}

const FREEZE = ['time', 'foes', 'bullets', 'zones', 'walls', 'tethers', 'hexes', 'turrets', 'minions', 'goal', 'waves', 'trial', 'clockLeft', 'failed', 'targets', 'sections', 'relic', 'caches', 'gates', 'wave', 'relay', 'respawn', 'billiards', 'minefield', 'score', 'pickups', 'links', 'loft'] as const;
function leave(g: Game): void {
  const node = g.here;
  if (!node) return;
  if (g.floor) swapFloors(g);
  // Parts, sockets and shop stock stay the way you left them.
  node.saved = { shape: g.shape, board: g.table.board, parts: g.parts, mounts: g.mounts, wares: g.wares, npcs: g.npcs, supply: {} };
  if (g.phase === 'fight' && g.goal) node.frozen = Object.fromEntries(FREEZE.map(k => [k, g[k]]));
  // Charms you did not place move to the Invocation Tab.
  if (!g.free) for (const [key, n] of Object.entries(g.supply)) if (n > 0 && key !== 'socket') stash(g, `part:${key}`, n);
}
interface Saved { shape: Shape; board: PinballBoard; parts: Game['parts']; mounts: Set<number>; wares: Game['wares']; npcs: Game['npcs']; supply: Game['supply'] }

export function enterNode(g: Game, id: number, force?: GoalKind, facing?: Way): void {
  giveBack(g);
  leave(g);
  const node = nodeOf(g.dungeon, id), first = !node.seen, fighting = !KIND[node.kind].safe && !node.cleared;
  if (fighting && !node.frozen) agePotions(g);
  clearRoom(g);
  g.hearts += g.bonusHeart; if (fighting) g.bonusHeart = 0;
  node.seen = node.known = true;
  if (!mod(g, 'fog')) for (const next of Object.values(node.exits)) nodeOf(g.dungeon, next).known = true;
  Object.assign(g, { here: node, facing: facing ?? openFacing(node), phase: fighting ? 'fight' : node.cleared ? 'doors' : 'calm', room: node.kind === 'calm' ? 0 : ++g.depth });
  const saved = node.saved as Saved | undefined;
  if (saved) { Object.assign(g, { shape: saved.shape, parts: saved.parts, mounts: saved.mounts, wares: saved.wares, npcs: saved.npcs, supply: saved.supply }); for (const p of g.parts) { p.at = -9; p.t = 0; p.armed = p.inside = false; } g.table = new PinballWidget(50_000, saved.board, g.rng); fitRoom(g); syncParts(g); }
  else newBoard(g, node, fighting);
  g.open = fighting ? [] : [...DIRS];
  fadeRifts(g, 'rooms');
  if (node.echo) { node.echo = false; spill(g, { x: .75, y: .3 }, rollDrop(g, 0)); g.message = 'A rift was here. It left something'; }
  // Finding one always leaves time to use it.
  if (node.rift) node.rift = Math.min(node.riftMax!, Math.max(node.rift, node.riftBy === 'rooms' ? 2 : 4));
  if (node.rift) g.portal = { x: .5 + g.rng.next() * .47, y: .42 + g.rng.next() * .1 };
  if (node.kind === 'calm' && mod(g, 'collector') && !curseCount(g) && g.souls) { const tax = Math.floor(g.souls / 4); g.souls -= tax; g.message = `Debt Collector took ${tax} Souls`; }
  if (fighting && node.frozen) { Object.assign(g, node.frozen); node.frozen = undefined; g.message = 'The fight thaws'; }
  else if (fighting) setGoal(g, node, force);
  else if (!saved) furnish(g, node);
  if (node.kind === 'campfire' && !node.used) g.phase = 'campfire';
  // A Greedy Path keeps its doors shut until you take the prize.
  if (node.kind === 'greedy' && !node.used) g.open = [];
  roomStart(g, fighting);
  // Flood the Pegs and Greased Rails ride in on the next active room.
  if (g.buff.flood) for (const p of g.parts) if (p.spec.family === 'charm') p.coat = { type: 'Frost', until: 1e9 };
  if (g.buff.warm) g.shield = 1;
  if (fighting && g.buff.frostbite) { g.ballStatus.frostbitten = 8; delete g.buff.frostbite; }
  if (g.buff.gift) { const l = randomLoot(g, 3); if (!give(g, l)) g.message = `Waiting for you: ${lootInfo(l).name}`; }
  if (first && fighting && !g.message) g.message = node.kind === 'boss' ? '' : [g.goal!.text, ...(g.loft ? ['There is a second floor: take the ladder'] : g.links ? ['Some walls are missing, and lead to each other'] : [])].join('. ');
}
/** The way you leave becomes up. Leaving a side room puts you back where you stood, with it behind you. */
function walk(g: Game, dir: Dir, to: number): void { const from = g.here.from; enterNode(g, to, undefined, from ? opposite(from) : wayOf(g.facing, dir)); }
export function travel(g: Game, dir: Dir): boolean {
  const to = exitAt(g, dir);
  if (to === undefined || !g.open.includes(dir) || !['calm', 'doors'].includes(g.phase)) return false;
  walk(g, dir, to);
  return true;
}
function warpTo(g: Game, among: readonly Node[]): void {
  enterNode(g, among[Math.floor(g.rng.next() * among.length)].id);
  g.message = `Warped to the ${KIND[g.here.kind].name}`;
}
const elsewhere = (g: Game): Node[] => g.dungeon.nodes.filter(n => n.id !== g.here.id && n.kind !== 'boss' && n.kind !== 'greedy');
export function warpRandom(g: Game): void {
  const rare = g.rng.next() < .12, all = elsewhere(g), pick = all.filter(n => (n.kind === 'hidden') === rare);
  warpTo(g, pick.length ? pick : all);
}
/** A Gravity Well lets go: often into a fight still waiting, sometimes a Hidden Room, otherwise anywhere.
 *  Mid-fight it mostly throws the ball across the room; now and then it takes you with it, and the fight freezes until you return. */
export function wellWarp(g: Game): boolean {
  const fight = g.phase === 'fight', stay = isBoss(g) || !fight && !['calm', 'doors'].includes(g.phase);
  if (stay || fight && g.rng.next() >= .25) {
    const b = ball(g), to = randomAir(g), turn = g.rng.next() * Math.PI * 2;
    fx(g, b.x, b.y, FX.suction, .12); fx(g, to.x, to.y, FX.flash, .12);
    setBall(g, { ...to, vx: Math.cos(turn) * .5, vy: Math.sin(turn) * .5 });
    return false;
  }
  const all = elsewhere(g), active = all.filter(n => !KIND[n.kind].safe && !n.cleared), hidden = all.filter(n => n.kind === 'hidden'), unfound = hidden.filter(n => !n.seen);
  const roll = g.rng.next() * (fight ? .6 : 1);
  if (roll < .4 && active.length) warpTo(g, active);
  else if (roll < .6 && hidden.length) warpTo(g, unfound.length ? unfound : hidden);
  else warpRandom(g);
  return true;
}
/** A rift: same map, dealt again. It adds a Blessing, a Jinx, a Hyper of each and a Meta-Rule to whatever this level already carries. */
export function enterRift(g: Game): void {
  const rift = rollPaths(g).at(-1)!;
  g.mods = rift.mods;
  swapBoss(g);
  enterCalm(g, g.level, g.dungeon.size, true);
  g.message = `The same halls, dealt again. Added: ${rift.label.replace('Rift: ', '').split(' + ').join(', ')}`;
}
function swapBoss(g: Game): void { const spare = LEVELS + Math.floor(g.rng.next() * (g.bossOrder.length - LEVELS)), here = g.level - 1; [g.bossOrder[here], g.bossOrder[spare]] = [g.bossOrder[spare], g.bossOrder[here]]; }
/** After a boss: one of the paths rolled for you. */
export function choosePath(g: Game, i?: number): void {
  if (g.phase !== 'paths') return;
  const way = i === undefined ? undefined : g.paths[i];
  g.mods = way?.mods ?? {};
  if (way?.bossAt !== undefined) [g.bossOrder[g.level], g.bossOrder[way.bossAt]] = [g.bossOrder[way.bossAt], g.bossOrder[g.level]];
  if (way?.rift) { swapBoss(g); enterCalm(g, g.level, g.dungeon.size, true); } else enterCalm(g, g.level + 1, way?.size ?? 'Tiny', false, way?.dungeon);
}

/* -------------------------------------------------------- Objectives */
function setGoal(g: Game, node: Node, force?: GoalKind): void {
  const L = g.level, wave = Math.min(7, 2 + Math.floor((L - 1) / 2) + (g.world - 1) * 2 + (g.depth > 2 ? 1 : 0));
  g.waves = 0;
  const crowd = decksOf(g.shape)[Math.max(0, decksOf(g.shape).length - 2)];
  if (node.kind === 'boss') { g.goal = { kind: 'kill', need: 1, done: 0, text: 'Beat the boss' }; const boss = bossesOf(g.world)[g.bossOrder[L - 1]]; const f = summon(g, boss, .75, isTall(g.shape) ? crowd.y - .02 : .26, true); if (g.vows.toast) f.hp = Math.ceil(f.hp * .85); if (g.loft) onOtherFloor(g, () => fillFloor(g, 2)); g.message = `${boss.name}: "${clues(`${g.level}${boss.name}`, `${boss.type} boss`)}"`; return; }
  if (node.kind === 'game') { /* Mina always gets their own game first. */ const n = g.character === 'mina' && !g.hosted ? 2 : node.variant % 3; if (n === 2) setupMinefield(g); else if (n) setupChess(g); else rackPool(g); return; }
  if (g.world === 5 && !force && ['objective', 'relay', 'chase'].includes(node.kind)) { doubleGoal(g, node, wave); return; }
  if (g.world === 6 && !force && (['relay', 'chase'].includes(node.kind) || node.kind === 'objective' && isTall(g.shape))) { doubleGoal(g, node, wave); return; }
  const kind = force ?? (g.world === 6 && node.kind === 'objective' ? (['kill', 'kill', 'kill', 'score', 'targets', 'survive'] as const)[Math.floor(g.rng.next() * 6)] : node.kind === 'trap' ? (g.rng.next() < .5 ? 'targets' : 'survive') : node.kind === 'gauntlet' || node.kind === 'trial' ? 'kill' : node.kind === 'drift' ? (node.variant % 2 ? 'switches' : 'kill') : node.kind === 'split' || node.kind === 'overload' ? 'kill' : g.world >= 4 && g.rng.next() < .55 ? (['switches', 'relic', 'link', 'purge'] as const)[Math.floor(g.rng.next() * 4)] : (['kill', 'kill', 'kill', 'kill', 'score', 'score', 'targets', 'targets', 'survive'] as const)[Math.floor(g.rng.next() * 9)]);
  const more = rounds(g), several = more > 1 && !force && kind === 'kill' && node.kind !== 'trial';
  begin(g, kind, several ? eased(wave) : wave);
  if (node.kind === 'gauntlet') setWaves(g, more + 2, `Hold out for ${more + 2} waves`); else if (several) setWaves(g, more);
  if (node.kind === 'trial') {
    g.trial = (['timer', 'clean', 'bare'] as const)[node.variant % 3];
    if (g.trial === 'timer') g.clockLeft = 60 + wave * 5;
    g.goal!.text = TRIAL_TEXT[g.trial];
  }
  if (node.kind === 'trap') g.goal!.text = `Trap Room: ${g.goal!.text}`;
  if (node.kind === 'drift' && kind === 'kill') { rocking(g); g.goal!.text = 'Defeat every enemy while gravity rocks'; }
  if (node.kind === 'split') { split(g); g.goal!.text = 'Two sides, two caches. Open one and the other starts to close'; }
  if (node.kind === 'overload') { g.goal!.heat = 0; g.goal!.text = 'Defeat every enemy. Charm hits and reactions fill the meter'; }
  if (g.loft && kind === 'kill') g.goal!.text = g.goal!.text.replace('every enemy', 'every enemy on both floors');
  for (; g.extraFoes > 0; g.extraFoes--) summon(g, ENEMIES[g.extraFoes % 2 ? 2 : 0], .3 + g.rng.next() * .9, .2 + g.rng.next() * .2);
}
/** How many waves a plain fight comes in. From World 3 it is always more than one. */
export const rounds = (g: Game): number => g.world < 3 ? 1 : g.world === 6 || g.level >= 5 ? 3 : 2;
/** More waves, each a little smaller, so a fight grows without doubling. */
const eased = (wave: number): number => Math.max(2, Math.ceil(wave * .65));
function setWaves(g: Game, n: number, text = `Defeat every enemy, in ${n} waves`): void { g.waves = n - 1; Object.assign(g.goal!, { waves: n, text }); }
/** Start an objective in the current room. Vendors and Hidden Rooms use this for their own challenges. */
export function begin(g: Game, kind: GoalKind, wave: number, onWin?: (g: Game) => void): void {
  g.onWin = onWin; g.challenge = undefined; g.phase = 'fight'; g.open = []; g.targets = []; g.gates = g.wave = g.relay = g.relic = undefined; g.trial = undefined; g.failed = false; g.clockLeft = 0; g.waves = 0;
  const L = g.level;
  if (kind === 'kill') { g.goal = { kind, need: wave, done: 0, text: 'Defeat every enemy' }; spawnWave(g, wave); }
  if (kind === 'score') { const need = Math.round(2500 * (1 + .3 * (L - 1)) * (1 + .2 * mod(g, 'tithe'))); g.goal = { kind, need, done: 0, text: `Score ${need}00` }; spawnWave(g, Math.max(1, wave - 2)); }
  if (kind === 'survive') { const need = 22 + 2 * L; g.goal = { kind, need, done: 0, text: `Survive ${need} seconds` }; spawnWave(g, wave); }
  if (kind === 'switches') { g.targets = switches(g); g.goal = { kind, need: g.targets.length, done: 0, text: `Hit ${g.targets.length} switches to right the gravity` }; spawnWave(g, Math.max(1, wave - 2)); }
  if (kind === 'link') { const need = Math.min(5, 3 + Math.floor(L / 3)); g.targets = spread(g, need, .2); g.goal = { kind, need: g.targets.length, done: 0, lit: [], text: `Light ${g.targets.length} nodes without losing the ball` }; spawnWave(g, Math.max(1, wave - 3)); }
  if (kind === 'relic') { relic(g); g.goal = { kind, need: 1, done: 0, text: 'Knock the relic into its pocket' }; spawnWave(g, Math.max(1, wave - 3)); }
  if (kind === 'purge') { const need = corrupt(g, 3 + Math.floor(L / 3)); g.goal = { kind, need, done: 0, text: `Break ${need} corrupt sockets` }; spawnWave(g, Math.max(1, wave - 2)); }
  if (kind === 'gates' || kind === 'outrun') { g.goal = moveGoal(g, kind); spawnWave(g, wave); }
  if (kind === 'targets') {
    const need = 4 + Math.floor(L / 2); g.goal = { kind, need, done: 0, text: `Hit all ${need} targets` };
    const place = (most: number) => { for (let i = 0; i < 400 && g.targets.length < most; i++) { const p = { x: .26 + g.rng.next() * .95, y: TOP + .055 + g.rng.next() * (.535 - TOP) }; if (inside(g.shape, p, .05) && bendsOf(g.shape).every(b => dist(b, p) > .17) && g.targets.every(t => dist(t, p) > .15) && g.table.board.attachmentPoints.every(s => dist({ x: s.x * 1.5, y: s.y }, p) > .075)) g.targets.push(p); } };
    // With two floors, some of them are upstairs.
    const away = g.loft ? Math.floor(need / 2) : 0;
    place(need - away); if (away) onOtherFloor(g, () => place(away));
    g.goal.need = g.targets.length + (g.loft?.targets.length ?? 0);
    if (wave > 2) spawnWave(g, wave - 2);
  }
}
const SPOTS = [[.4, .2], [1.05, .2], [.72, .34], [.45, .46], [1.0, .46], [.3, .33], [1.17, .33]];
export function spawnWave(g: Game, count: number): void {
  // With two floors, half of them come in on the other one.
  if (g.loft) { const away = Math.floor(count / 2); fillFloor(g, count - away); if (away) onOtherFloor(g, () => fillFloor(g, away)); } else fillFloor(g, count);
}
function fillFloor(g: Game, count: number): void {
  if (isTall(g.shape)) { fillCourse(g, count); return; }
  const roster = enemiesOf(g.world), offset = (g.level - 1) * 3 + g.depth * 4 + g.waves;
  for (let i = 0; i < count; i++) {
    // Earlier-world enemies carry forward, a little rarer for each world, never the other way.
    const def = g.world > 1 ? rollEnemy(g) : roster[(offset + i) % roster.length];
    summon(g, def, SPOTS[i % 7][0], SPOTS[i % 7][1]);
  }
}
/** A course is filled from the top down: World 5's own enemies know their way round one, so they take every floor. The rest wait at the bottom. */
function fillCourse(g: Game, count: number): void {
  const own = enemiesOf(5), n = decksOf(g.shape).length;
  for (let i = 0, up = Math.floor(g.rng.next() * n), low = 0; i < count; i++) {
    const def = i < 2 && count > 2 ? own[Math.floor(g.rng.next() * own.length)] : rollEnemy(g);
    if (worldOf(def) === 5) { const p = deckAir(g, up++ % n); summon(g, def, p.x, p.y); } else { const [x, y] = SPOTS[low++ % 7]; summon(g, def, x, Math.max(y, .3)); }
  }
}
/** World 5's plain fights, Relay Courses and Chase Rooms: something to beat, and somewhere to get to. */
function doubleGoal(g: Game, node: Node, wave: number): void {
  const fight = (['kill', 'kill', 'score', 'targets', 'purge', 'survive'] as const)[Math.floor(g.rng.next() * 6)], move = (['gates', 'gates', 'relic', 'outrun'] as const)[Math.floor(g.rng.next() * 4)];
  if (node.kind === 'chase') { begin(g, 'outrun', Math.max(2, wave - 3)); return; }
  const main = node.kind === 'relay' ? 'kill' : fight, size = node.kind === 'relay' ? Math.max(2, wave - 2) : wave;
  begin(g, main, main === 'kill' ? eased(size) : size);
  if (main === 'kill') setWaves(g, rounds(g));
  const goal = g.goal!;
  goal.also = moveGoal(g, node.kind === 'relay' ? 'gates' : move);
  if (node.kind === 'relay') { layGates(g, true); boostRails(g); g.relay = true; goal.also.need = g.gates!.length; goal.also.text = `Reach ${goal.also.need} checkpoints`; }
}
/** The half that is about getting somewhere. */
function moveGoal(g: Game, kind: 'gates' | 'relic' | 'outrun'): Goal {
  if (kind === 'relic') { relic(g); return { kind, need: 1, done: 0, text: 'Herd the relic home' }; }
  layGates(g, kind === 'outrun');
  if (kind === 'outrun') { startWave(g); return { kind, need: g.gates!.length, done: 0, text: 'Outrun the wave' }; }
  return { kind, need: g.gates!.length, done: 0, text: `Pass ${g.gates!.length} gates` };
}
/** Advance the room's objective. Called once a step, after the dead are buried. */
export function updateGoal(g: Game, dt: number): void {
  const goal = g.goal;
  if (g.phase !== 'fight' || !goal) return;
  if (g.clockLeft > 0 && (g.clockLeft -= dt) <= 0) { g.clockLeft = 0; g.failed = true; g.message = 'Too slow: no trial bonus'; }
  if (g.trial === 'clean' && g.cracked) g.failed = true;
  const b = ball(g);
  // The second half runs beside the first. Whichever ends last opens the doors.
  const also = goal.also;
  if (also && !also.met) {
    if (also.kind === 'relic') { if (updateRelic(g, dt)) also.done = 1; } else also.done = gatesLit(g);
    if (also.done >= also.need) { also.met = true; if (also.kind === 'outrun') g.wave = undefined; if (goal.met) { finishRoom(g); return; } g.message = `Done. Still to do: ${goal.text}`; }
  }
  const meet = () => {
    if (!also || also.met) { finishRoom(g); return; }
    goal.met = true; g.targets = []; g.respawn = 9; g.message = `Done. Still to do: ${also.text}`;
  };
  if (goal.met) { if (!crowd(g) && (g.respawn -= dt) <= 0) { g.respawn = 9; spawnWave(g, 2); } return; }
  if (goal.kind === 'gates' || goal.kind === 'outrun') goal.done = gatesLit(g);
  if (goal.kind === 'kill') {
    if (goal.heat !== undefined) updateOverload(g);
    updateCaches(g);
    if (crowd(g)) return;
    if (g.waves > 0) { g.waves--; if (up(g, 'lacquer')) g.lacquered = false; spawnWave(g, Math.min(7, goal.need + 1)); g.message = `Wave ${(goal.waves ?? 3) - g.waves} of ${goal.waves ?? 3}`; return; }
    if (g.rush > 0) { nextRush(g); return; }
    meet(); return;
  }
  if (goal.kind === 'king') { if (!g.foes.some(f => f.def.name === 'Black King')) { g.foes = []; finishRoom(g); } return; }
  if (goal.kind === 'score') goal.done = g.score;
  if (goal.kind === 'survive') goal.done += dt;
  if (goal.kind === 'relic' && updateRelic(g, dt)) goal.done = 1;
  if (goal.kind === 'purge') goal.done = goal.need - g.hexes.filter(h => h.soft).length;
  if (goal.kind === 'link' && live(g)) { lightNodes(g); goal.done = goal.lit?.length ?? 0; }
  if (goal.kind === 'switches' && live(g)) for (const t of g.targets.filter(o => dist(o, b) < .05 + g.table.ball.radius * .5)) {
    goal.done++; g.targets = g.targets.filter(o => o !== t); g.score += 300; fx(g, t.x, t.y, FX.arrow, .14, .6);
    const s = g.sections?.find(o => t.x >= o.x && t.x <= o.x + o.w); if (s) s.angle = Math.PI / 2;
  }
  if (goal.kind === 'targets' && live(g)) {
    const left = g.targets.filter(t => dist(t, b) > .045 + g.table.ball.radius * .5);
    if (left.length < g.targets.length) { goal.done += g.targets.length - left.length; g.score += 300; fx(g, b.x, b.y, FX.reticle, .14, .4); g.targets = left; }
  }
  if (goal.done >= goal.need) { meet(); return; }
  // These rooms keep sending company.
  if (goal.kind !== 'pool' && goal.kind !== 'mines' && !crowd(g) && (g.respawn -= dt) <= 0) { g.respawn = 5; spawnWave(g, (g.world >= 3 ? 2 : 1) + Math.floor(g.level / 3)); if (g.world >= 3) g.message = 'Another wave comes in'; }
}

/* -------------------------------------------------------------- Rush */
export function startRush(g: Game, count: number): void {
  g.rush = count; g.rushed = 0;
  begin(g, 'kill', 0, () => undefined);
  g.goal!.text = 'Boss rush';
}
function nextRush(g: Game): void {
  if (g.rushed > 0) { g.spirits++; g.souls += 15; if (g.here.side === 'B') { const l = randomLoot(g, 2); give(g, l); g.message = `Chest: ${lootInfo(l).name}`; } }
  g.rush--; g.rushed++;
  const list = bossesOf(g.world); summon(g, list[(g.bossOrder[0] + g.rushed * 3) % list.length], .75, .26, true);
}

/* ------------------------------------------------------------ Payoff */
export type Reward = { kind: 'ball' } | { kind: 'main' } | { kind: 'repair' } | { kind: 'side'; slot: number; id: number } | { kind: 'swap'; id: number } | { kind: 'bundle' } | { kind: 'loot'; loot: Exclude<Loot, { kind: 'bundle' }> };
export function rollRewards(g: Game): void {
  const rich = ['trial', 'gauntlet', 'boss', 'overload'].includes(g.here.kind) && !g.failed, tier = Math.min(5, Math.floor(g.level / 3) + (rich ? 2 : 1) + ranks(g, 'crate')), list: Reward[] = [];
  const add = (r: Reward) => { if (!list.some(o => JSON.stringify(o) === JSON.stringify(r))) list.push(r); };
  if (rich || g.rng.next() < .3) add(g.rng.next() < .5 ? { kind: 'ball' } : { kind: 'main' });
  if (g.here.kind === 'boss') { add({ kind: 'ball' }); add({ kind: 'main' }); }
  const id = Math.floor(g.rng.next() * SIDE_WEAPONS.length), held = g.sides.findIndex(s => s?.id === id), empty = g.sides.indexOf(null);
  if (g.rng.next() < .45 || held >= 0) add({ kind: 'side', slot: held >= 0 ? held : empty >= 0 ? empty : Math.floor(g.rng.next() * 2), id });
  if (g.rng.next() < .3) { const b = Math.floor(g.rng.next() * BALLS.length); if (!g.balls.includes(b)) add({ kind: 'swap', id: b }); }
  if (g.rng.next() < .5) { const slot = Math.floor(g.rng.next() * 4) as 0 | 1 | 2 | 3; if (slot === 0 || slot === 3 || g.sides[slot - 1]) { g.offer = { slot, bundle: randomBundle(g, tier, slot) }; add({ kind: 'bundle' }); } }
  if (g.cracks) add({ kind: 'repair' });
  const most = 4 + (pas(g, 'crate') ? 1 : 0) + mod(g, 'payday');
  for (let i = 0; list.length < most && i < 20; i++) add({ kind: 'loot', loot: randomLoot(g, tier) });
  g.rewards = list.slice(0, most);
}
/** Lay out a path's dungeon now, so the roadmap can say what is really down there. */
function drawPath(g: Game, p: Path): Path { const was = g.mods; g.mods = p.mods; const dungeon = makeDungeon(g.rng, p.size, plan(g)); g.mods = was; return { ...p, dungeon, unknown: g.rng.next() < .25 }; }
/** The objective is met: tidy up, pay out, unlock the doors. */
export function finishRoom(g: Game): void {
  if (g.phase !== 'fight') return;
  const boss = isBoss(g), won = g.onWin;
  foldAway(g);
  roomWon(g);
  const found = sweep(g), loose = Math.floor(g.pickups.reduce((n, p) => n + (p.loot ? 0 : p.value), 0) * (1 - .15 * mod(g, 'leaky')) * soulScale(g) * itemSouls(g)), cash = Math.floor(cashOut(g) * soulScale(g) * itemSouls(g));
  const bonus = g.here.kind === 'trap' ? 8 + 2 * g.level : g.here.kind === 'gauntlet' ? 10 + 2 * g.level : g.here.kind === 'game' ? 12 + minePay(g) : 0, swept = isSwept(g);
  g.souls += loose + cash + bonus;
  g.note = [...(cash + bonus ? [`Paid ${cash + bonus} Souls`] : []), ...found.slice(0, 2)].join('. ');
  Object.assign(g, { gates: undefined, wave: undefined, relay: undefined, relic: undefined, caches: undefined, foes: [], bullets: [], hexes: [], zones: [], walls: [], tethers: [], later: [], chess: undefined, bubbles: undefined, minefield: undefined, pieces: [], turrets: [], minions: [], carry: undefined, cue: undefined, disc: undefined, echoes: [], pickups: [], targets: [], billiards: [], goal: undefined, onWin: undefined, challenge: undefined, clockLeft: 0, rush: 0, caught: undefined, build: {}, open: [...DIRS] });
  g.reroll = undefined;
  if (won) { g.phase = 'calm'; won(g); return; }
  if (mod(g, 'clean') && !g.cracked) g.bonusHeart = 1;
  // Heavy Core comes off after a room won without the main weapon.
  if (!g.usedMain) for (const b of g.bundles[3]) delete b.tags.core;
  g.here.cleared = true;
  if (g.trial && !g.failed) { g.spirits++; g.note += `${g.note ? '. ' : ''}Trial passed: +1 Spirit`; }
  if (boss) {
    const pay = Math.max(0, spiritsFor(g, ++g.bossesBeaten) - (g.vows.toast ? 1 : 0));
    if (g.vows.tide) { g.souls += g.vows.tide; g.note += `${g.note ? '. ' : ''}The tide pays back ${g.vows.tide} Souls`; }
    delete g.vows.tide; delete g.vows.toast;
    g.spirits += pay; g.note += `${g.note ? '. ' : ''}+${pay} Spirit${pay === 1 ? '' : 's'}`;
    if (mod(g, 'forge')) { const gear = [g.main, ...g.sides.filter(x => x !== null)].sort((a, b) => a.tier - b.tier)[0]; gear.tier = Math.min(5, gear.tier + 1); }
    // Each way down has its own boss waiting. Bosses already beaten are earlier in the order.
    g.paths = rollPaths(g).map((p, i) => p.rift ? p : { ...drawPath(g, p), bossAt: i ? Math.min(g.bossOrder.length - 1, g.level + 1 + Math.floor(g.rng.next() * (g.bossOrder.length - g.level - 1))) : g.level });
    if (g.level >= LEVELS) { g.phase = 'won'; return; }
  }
  // Game Rooms pay in Souls and one item.
  if (g.here.kind === 'game') { const l = randomLoot(g, swept ? 3 : 2); if (swept) g.note = `Swept clean! ${g.note}`; if (!give(g, l)) g.note += `. Won ${lootInfo(l).name}`; g.message = g.note; g.phase = 'doors'; return; }
  g.picks = g.buff.token ? 2 : 1;
  rollRewards(g);
  g.reroll = rollRewards;
  g.phase = 'reward';
}
export function chooseReward(g: Game, reward: Reward): void {
  if (g.phase !== 'reward') return;
  if (reward.kind === 'loot' && reward.loot.kind === 'consumable' && bagFull(g, reward.loot.key)) { makeRoom(g, reward.loot.key, h => chooseReward(h, reward), 'Keep everything'); return; }
  if (reward.kind === 'loot') { const no = give(g, reward.loot); if (no) { g.message = g.note = no; return; } }
  if (reward.kind === 'ball') g.ballTier = Math.min(5, g.ballTier + 1);
  if (reward.kind === 'main') g.main.tier = Math.min(5, g.main.tier + 1);
  if (reward.kind === 'repair') g.cracks = 0;
  if (reward.kind === 'swap') g.balls = [...g.balls.filter(b => b !== reward.id), reward.id];
  if (reward.kind === 'bundle' && g.offer) { const no = addBundle(g, g.offer.slot, g.offer.bundle); if (no) { g.note = no; return; } }
  if (reward.kind === 'side') equipSide(g, reward.slot, reward.id);
  g.rewards = g.rewards.filter(r => r !== reward);
  if (--g.picks > 0 && g.rewards.length) return;
  toDoors(g);
}
function toDoors(g: Game): void { g.reroll = undefined; g.phase = isBoss(g) ? 'paths' : 'doors'; g.message = isBoss(g) ? '' : 'Doors open. Shoot the ball through one, or click it'; if (isBoss(g)) openPachinko(g); }
export const skipReward = (g: Game) => { if (g.phase === 'reward') toDoors(g); };
export function equipSide(g: Game, slot: number, id: number, tier?: number): void {
  const held = g.sides[slot];
  // Bundles live on the item: the old weapon takes its own along to the Equipment Tab. A duplicate merges into the equipped copy.
  if (held && held.id !== id && g.gear.length < GEAR_SLOTS) g.gear.push({ kind: 'side', id: held.id, tier: held.tier, bundles: g.bundles[slot + 1] });
  if (held?.id !== id) g.bundles[slot + 1] = [];
  g.sides[slot] = held?.id === id ? { id, tier: Math.min(5, held.tier + 1) } : { id, tier: Math.max(tier ?? 0, SIDE_WEAPONS[id].start) };
}
export const REPAIR_PRICE = 12;
export type CampPick = 'patch' | 'mend' | 'polish' | 'rest' | 'brew' | 'burn';
export function campfire(g: Game, picks: readonly CampPick[]): void {
  if (g.phase !== 'campfire' || picks.length !== 2) return;
  const said: string[] = [];
  if (picks.includes('mend') && g.souls >= REPAIR_PRICE) { g.souls -= REPAIR_PRICE; g.cracks = 0; said.push('Ball good as new'); }
  else if (picks.includes('patch')) { g.cracks = Math.max(0, g.cracks - 1); said.push('One crack patched'); }
  // These wait for the next active room.
  if (picks.includes('polish')) { g.next.chip = 9999; said.push('Weapons polished for the next fight'); }
  if (picks.includes('rest')) { g.next.warm = 9999; said.push('Shielded for the next fight'); }
  if (picks.includes('burn')) { const t = g.tab.pop(); if (t) { g.souls += 8 * t.n; g.cracks = Math.max(0, g.cracks - 1); said.push('Burned your newest item for Souls'); } else said.push('Nothing to burn'); }
  if (picks.includes('brew')) { const potion: Bundle = randomBundle(g, g.ballTier, 4); addBundle(g, 4, potion); said.push(`Drank ${potion.name}`); }
  g.here.used = g.here.cleared = true;
  g.phase = 'calm';
  g.message = said.join('. ');
}

/* ---------------------------------------------- Doors, walls, rifts */
export type DoorState = 'open' | 'locked' | 'cracked' | 'hollow' | 'none';
export function doorState(g: Game, dir: Dir): DoorState {
  if (exitAt(g, dir) !== undefined) return g.open.includes(dir) && ['calm', 'doors'].includes(g.phase) ? 'open' : 'locked';
  const w = wallIn(g, dir);
  return !w ? 'none' : w.hits <= 1 ? 'cracked' : g.buff.bell || nodeOf(g.dungeon, w.to).known ? 'hollow' : 'none';
}
const atDoor = (g: Game, dir: Dir, p: Point, depth: number) => { const door = doorAt(g, dir); return ['triangle', 'star', 'circle'].includes(g.shape) || ['pentagon', 'heart'].includes(g.shape) && dir === 'up' ? dist(door, p) < DOOR_HALF - .008 : dir === 'up' ? p.y < TOP + depth && Math.abs(p.x - door.x) < DOOR_HALF : Math.abs(p.y - door.y) < DOOR_HALF && (dir === 'left' ? p.x < LEFT + depth : p.x > RIGHT - depth); };
/** The ball reached a wall: through an open door, or into a hollow wall. True when the room changed. */
export function touchDoors(g: Game): boolean {
  const b = ball(g);
  for (const dir of DIRS) {
    if (!atDoor(g, dir, b, .04)) continue;
    if (doorState(g, dir) === 'open') return travel(g, dir);
    const w = wallIn(g, dir), to = exitAt(g, dir) ?? w?.to;
    // Ancient Ghost slips through any door or false wall, even mid-fight. The fight waits, frozen.
    if (to !== undefined && phasing(g) && BALLS[g.ball].name === 'Ghost' && g.ballTier >= 5 && !isBoss(g) && !g.onWin) { if (w) breakWall(g, dir); walk(g, dir, to); g.message = 'You slipped through'; return true; }
    // Dense breaks false walls in one hit from Mythic up.
    if (w && BALLS[g.ball].name === 'Dense' && g.ballTier >= 3) w.hits = 1;
    // False walls only give way while nothing is hunting you.
    if (w && g.phase !== 'fight' && g.time - g.wallAt > .4) { g.wallAt = g.time; w.hits--; fx(g, doorAt(g, dir).x, doorAt(g, dir).y, FX.plate, .14); g.message = w.hits ? 'The wall cracks' : 'A Hidden Room'; if (w.hits <= 0) breakWall(g, dir); }
  }
  if (g.portal && g.phase !== 'fight' && dist(g.portal, b) < .06 && g.time - g.wallAt > 1.5) { g.wallAt = g.time; g.dialog = riftDialog(); }
  return false;
}
function breakWall(g: Game, dir: Dir): void { const way = wayOf(g.facing, dir), w = g.here.walls[way]!; g.here.exits[way] = w.to; nodeOf(g.dungeon, w.to).known = true; delete g.here.walls[way]; if (!g.open.includes(dir)) g.open.push(dir); }
export function openWall(g: Game): boolean { const dir = DIRS.find(d => wallIn(g, d)); if (!dir) return false; breakWall(g, dir); return true; }
/** Slip out of a fight early. The room stays uncleared. */
export function unlockDoors(g: Game, n: number): boolean {
  if (g.phase !== 'fight' || isBoss(g)) return false;
  foldAway(g);
  const shut = DIRS.filter(d => exitAt(g, d) !== undefined);
  g.open = shut.slice(0, n); g.phase = 'doors'; g.foes = []; g.bullets = []; g.goal = undefined;
  return true;
}
export function revealHidden(g: Game, near: boolean): boolean {
  let found = false;
  for (const n of near ? [g.here, ...Object.values(g.here.exits).map(i => nodeOf(g.dungeon, i))] : g.dungeon.nodes) for (const d of WAYS) if (n.walls[d]) { nodeOf(g.dungeon, n.walls[d]!.to).known = true; found = true; }
  return found;
}
export const nearTargets = (g: Game) => { for (const t of g.targets) fx(g, t.x, t.y, FX.reticle, .14, 1.5); };
export const riftDialog = (): Dialog => ({ who: 'Rift', icon: FX.suction, line: 'The same dungeon hums on the other side, dealt differently. You would start this level over in there.', options: [{ label: 'Step through', hint: 'Same map, new rooms. Adds a Blessing, a Jinx, a Hyper of each and a Meta-Rule, on top of any you have, until you leave this level', run: g => { g.escape = () => enterRift(g); } }], leave: 'Not yet' });
/** Every rift on the level fades a little: some with each launch, some with each room you walk into. A fight in its own room holds it open. */
function fadeRifts(g: Game, by: 'launches' | 'rooms'): void {
  for (const n of g.dungeon.nodes) {
    const here = n === g.here;
    if (!n.rift || n.riftBy !== by || here && (by === 'rooms' || g.phase === 'fight')) continue;
    if (--n.rift > 0) { if (n.rift === 3 && n.seen) g.message = `The rift you found fades in 3 ${by}`; continue; }
    // It leaves something small behind, right where it was.
    if (here && g.portal) spill(g, g.portal, rollDrop(g, 0)); else n.echo = true;
    if (here) g.portal = undefined;
    n.rift = undefined;
    g.message = here ? 'The rift faded and left something' : 'Somewhere, a rift faded';
  }
}
export const launchTick = (g: Game): void => fadeRifts(g, 'launches');
/** "9 rooms", or "1 launch". */
export const riftLeft = (n: Node): string => `${n.rift} ${n.rift === 1 ? n.riftBy === 'rooms' ? 'room' : 'launch' : n.riftBy}`;
/** Something to click on the board while walking around: doors and rifts. */
export function pokeDoor(g: Game, p: Point): boolean {
  if (g.portal && g.phase !== 'fight' && dist(g.portal, p) < .05) { g.dialog = riftDialog(); return true; }
  const dir = DIRS.find(d => doorState(g, d) === 'open' && dist(doorAt(g, d), p) < .07);
  return dir ? travel(g, dir) : false;
}
/** The end of an event: a yellow side room may open, unless you took its main treasure. */
export function endEvent(g: Game, how: { risky?: boolean; passed?: boolean; treasure?: boolean }): void {
  g.here.used = g.here.cleared = true;
  const two = mod(g, 'twoway') > 0;
  if (how.treasure) { if (two) g.extraFoes = Math.min(4, g.extraFoes + 1); return; }
  const chance = two ? .5 : Math.min(.65, .2 + (how.risky ? .15 : 0) + (how.passed ? .1 : 0));
  if (g.rng.next() < chance * Math.min(1.3, luck(g, 4)) && addSideRoom(g.rng, g.dungeon, g.here, g.facing)) g.message = `${g.message ? `${g.message}. ` : ''}A yellow door opens`;
}
