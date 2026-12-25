/** Practice rooms: one weapon, ball or item, a few dummies, and nothing that can go wrong. The real run waits elsewhere. */
import { BALLS, CHARACTERS, SIDE_WEAPONS, type CharacterId, type FoeDef, type Trigger } from './data';
import { enterRoom, pressLaunch, slotDef, spawnFoe, startGame, weaponSummary, type Game } from './engine';
import { ACTIVES, CONSUMABLES, PASSIVES, activeText, give, stash } from './items';
import { seedParts } from './parts';
import { layoutSockets } from './rooms';
import { FX } from './data';
import { PERSISTENT } from './weapons';

export type EntryKind = 'main' | 'side' | 'ball' | 'active' | 'passive' | 'consumable';
export interface Entry { readonly id: string; readonly kind: EntryKind; readonly name: string; readonly icon: string; readonly text: string; readonly who?: CharacterId; readonly n?: number; readonly key?: string }
export const ENTRIES: readonly Entry[] = [
  ...(Object.keys(CHARACTERS) as CharacterId[]).flatMap(who => CHARACTERS[who].mains.map((m, n) => ({ id: `main:${who}:${n}`, kind: 'main' as const, name: m.name, icon: m.icon, text: `${CHARACTERS[who].name}. ${m.type}, ${weaponSummary(m, 1)}`, who, n }))),
  ...SIDE_WEAPONS.map((w, n) => ({ id: `side:${n}`, kind: 'side' as const, name: w.name, icon: w.icon, text: `${w.type}, ${weaponSummary(w, Math.max(1, w.start))}`, n })),
  ...BALLS.map((b, n) => ({ id: `ball:${n}`, kind: 'ball' as const, name: `${b.name} ball`, icon: b.icon, text: b.hint, n })),
  ...ACTIVES.map(a => ({ id: `active:${a.key}`, kind: 'active' as const, name: a.name, icon: a.icon, text: activeText({ key: a.key } as Parameters<typeof activeText>[0]), key: a.key })),
  ...PASSIVES.map(p => ({ id: `passive:${p.key}`, kind: 'passive' as const, name: p.name, icon: p.icon, text: p.text, key: p.key })),
  ...CONSUMABLES.map(c => ({ id: `consumable:${c.key}`, kind: 'consumable' as const, name: c.name, icon: c.icon, text: c.text, key: c.key })),
];
export const entryById = (id: string): Entry | undefined => ENTRIES.find(e => e.id === id);
export const KINDS: readonly { readonly kind: EntryKind; readonly name: string }[] = [{ kind: 'main', name: 'Main weapons' }, { kind: 'side', name: 'Side weapons' }, { kind: 'ball', name: 'Pinballs' }, { kind: 'active', name: 'Active items' }, { kind: 'passive', name: 'Passive items' }, { kind: 'consumable', name: 'Consumables' }];

const DUMMY: FoeDef = { name: 'Training Dummy', icon: '1F383', type: 'Kinetic', hp: 40, moves: [], anchored: true };
const SPOTS = [{ x: .45, y: .3 }, { x: .75, y: .22 }, { x: 1.02, y: .32 }];
const HOW: Record<Trigger, string> = {
  click: 'Click on the board to fire it', e: 'Press E to use it', q: 'Press Q to use it', f: 'Press F to use it', qe: 'Press Q or E to use it', space: 'Press Space while the ball is flying', flipper: 'Hit the ball with a flipper', flipper3: 'Hit the ball with a flipper 3 times',
  bounce4: 'Let the ball bounce 4 times', bounce10: 'Let the ball bounce 10 times', wall3: 'Hit the walls 3 times', wall6: 'Hit the walls 6 times', hex: 'Hit a Hex', charm: 'Hit a Charm', charm5: 'Hit 5 Charms', charm8: 'Hit 8 Charms',
};
export interface Practice { readonly entry: Entry; done: number; need: number; say: string; over: boolean; was: number; seconds: number; mark: number; readonly home: number; foes: Map<object, number> }

export function startPractice(entry: Entry, seed = String(Date.now())): { g: Game; p: Practice } {
  const who = entry.who ?? 'randall', side = entry.kind === 'side' ? entry.n! : undefined;
  const g = startGame({ character: who, main: entry.kind === 'main' ? entry.n! : 0, sides: side === undefined ? [] : [side], world: 1, level: 1, tier: 1, seed, ball: entry.kind === 'ball' ? entry.n! : 0, free: true } as Parameters<typeof startGame>[0]);
  enterRoom(g, 1);
  Object.assign(g, { foes: [], parts: [], hexes: [], walls: [], zones: [], targets: [], pickups: [], gates: undefined, wave: undefined, relic: undefined, relay: undefined, bullets: [], onWin: undefined, failed: false, clockLeft: 0, dialog: undefined, message: '' });
  g.table.board.floors[1].splice(0); g.shape = 'square'; g.waves = 1e9; g.goal = { kind: 'kill', need: 1e9, done: 0, text: `Practice: ${entry.name}`, waves: 1e9 };
  layoutSockets(g, 10);
  seedParts(g, 0, 0, ['bumper', 'bumper', 'bumper', 'gate', 'spring', 'sludge', 'sludge']);
  const slot = side === undefined ? 0 : 1, def = slotDef(g, slot);
  if (entry.kind === 'active') give(g, { kind: 'active', key: entry.key! });
  if (entry.kind === 'passive') give(g, { kind: 'passive', key: entry.key! });
  if (entry.kind === 'consumable') stash(g, entry.key!, 3);
  if (entry.key === 'slip') stash(g, 'mend', 1); // It needs something to copy.
  g.souls = Math.max(g.souls, 30); g.cracks = 2; g.hearts = Math.max(2, g.hearts - 1); g.purse = g.souls;
  const p: Practice = { entry, done: 0, over: false, was: 0, seconds: 0, mark: 0, home: g.here.id, foes: new Map(), need: 3, say: '' };
  if (entry.kind === 'main' || entry.kind === 'side') { p.need = /5|6|8|10/.test(def!.trigger) ? 1 : 3; p.say = HOW[def!.trigger]; }
  if (entry.kind === 'ball') { p.need = 5; p.say = 'Hit dummies with the ball and feel how it moves'; }
  if (entry.kind === 'active') { p.need = 1; p.say = 'Launch, then press 1 to use it'; }
  if (entry.kind === 'passive') { p.need = 20; p.say = 'It works by itself. Play on and watch for it'; }
  if (entry.kind === 'consumable') { p.need = 1; p.say = 'Open the Bag (B), click it, then Use'; }
  if (entry.name === PERSISTENT) { p.need = 10; p.say = 'It flies by itself and never leaves. Watch it cut through'; }
  if (entry.key === 'die' && entry.kind === 'consumable') p.say = 'It changes what a room offers. Open the Bag (B), click it, then Use';
  p.mark = tally(g, entry.key);
  keep(g, p);
  return { g, p };
}
const tally = (g: Game, key?: string) => key ? g.tab.find(s => s.key === key)?.n ?? 0 : 0;
/** Dummies come back, and nothing here can end the room. */
function keep(g: Game, p: Practice): void {
  // Weapons shove dummies around, so count them instead of looking where they stood.
  const dummies = g.foes.filter(f => f.def.name === DUMMY.name);
  for (const spot of SPOTS.slice(0, SPOTS.length - dummies.length)) p.foes.set(spawnFoe(g, DUMMY, spot.x, spot.y), -9);
  if (g.hearts < 2) g.hearts = 2;
  if (g.phase !== 'fight') g.phase = 'fight';
  g.goal!.done = 0; g.rewards = [];
  // Some things only work on something, so there is always some of it about.
  const key = p.entry.kind === 'consumable' ? p.entry.key : undefined;
  if (key === 'flare' && !g.hexes.length) for (const x of [.4, .75, 1.1]) g.hexes.push({ x, y: .52, life: 1e9, icon: FX.toxic });
  if (key === 'wedge' && g.clockLeft < 30) g.clockLeft = 60;
  if (key === 'die') g.reroll ??= () => undefined;
}
/** Call it after every step. False once the thing has carried you out of the room: set up a new one. */
export function practiceTick(g: Game, p: Practice, dt: number): boolean {
  const { entry } = p, gone = !g.goal || g.here.id !== p.home || g.phase === 'paths';
  if (!gone) keep(g, p);
  if (!p.over) count(g, p, dt, entry);
  return !gone;
}
function count(g: Game, p: Practice, dt: number, entry: Entry): void {
  if (entry.name === PERSISTENT) { if (g.disc) p.seconds += dt; p.done = Math.floor(p.seconds); }
  else if (entry.kind === 'main' || entry.kind === 'side') { const slot = entry.kind === 'main' ? 0 : 1, wait = g.cooldowns[slot]; if (wait > p.was + 1e-6) p.done++; p.was = wait; }
  if (entry.kind === 'ball') for (const f of g.foes) if (f.lastHit > (p.foes.get(f) ?? -9)) { p.foes.set(f, f.lastHit); p.done++; }
  if (entry.kind === 'active' && (g.actives[0]?.wait ?? 0) > 0) p.done = 1;
  if (entry.kind === 'passive' && !g.ready) { p.seconds += dt; p.done = Math.floor(p.seconds); }
  if (entry.kind === 'consumable') { const n = tally(g, entry.key); if (n < p.mark) p.done = 1; if (n < 1) stash(g, entry.key!, 1); p.mark = tally(g, entry.key); }
  if (p.done >= p.need) { p.done = p.need; p.over = true; }
}
export { pressLaunch };

const KEY = 'rpd.codex.v1';
export interface RpdCodex { seenEntries: string[]; completedTutorials: string[] }
const words = (v: unknown): string[] => Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string'))] : [];
export function loadCodex(): RpdCodex { try { const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<RpdCodex> | null; return { seenEntries: words(v?.seenEntries), completedTutorials: words(v?.completedTutorials) }; } catch { return { seenEntries: [], completedTutorials: [] }; } }
export function saveCodex(c: RpdCodex): void { try { localStorage.setItem(KEY, JSON.stringify({ schemaVersion: 1, ...c })); } catch { /* Storage can be off or full. */ } }
/** Everything in hand right now, as practice entries. */
export const carried = (g: Game): string[] => [`main:${g.character}:${g.main.id}`, ...g.sides.flatMap(s => s ? [`side:${s.id}`] : []), ...g.balls.map(b => `ball:${b}`), ...g.actives.flatMap(a => a ? [`active:${a.key}`] : []), ...PASSIVES.filter(x => (g.passives[x.key] ?? 0) > 0).map(x => `passive:${x.key}`), ...g.tab.filter(s => CONSUMABLES.some(c => c.key === s.key)).map(s => `consumable:${s.key}`)];
