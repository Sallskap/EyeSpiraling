/** Turning a run into text and back. The run is a web of things that point at each other, so every object is written
 *  once and referred to by number. Behaviour is never written: what a room does is rebuilt from what the room is. */
import { SeededRng } from '../../core/Rng';
import { PinballBoard } from '../../mechanics/PinballBoard';
import { BOSSES, ENEMIES, W2_BOSSES, W2_ENEMIES, W3_BOSSES, W3_ENEMIES, W4_BOSSES, W4_ENEMIES, W5_BOSSES, W5_ENEMIES, W6_BOSSES, W6_ENEMIES } from './data';
import { CHARMS, HEXES } from './parts';
import type { Game } from './core';

/** Catalogue entries are looked up again by name, so a saved run follows later balance changes. */
let shelf: { byKey: Map<string, object>; byThing: Map<object, string> } | undefined;
function catalogue() {
  if (shelf) return shelf;
  const byKey = new Map<string, object>([...[...ENEMIES, ...BOSSES, ...W2_ENEMIES, ...W2_BOSSES, ...W3_ENEMIES, ...W3_BOSSES, ...W4_ENEMIES, ...W4_BOSSES, ...W5_ENEMIES, ...W5_BOSSES, ...W6_ENEMIES, ...W6_BOSSES].map(f => [`foe:${f.name}`, f] as const), ...[...CHARMS, ...HEXES].map(p => [`part:${p.key}`, p] as const)]);
  return shelf = { byKey, byThing: new Map([...byKey].map(([k, v]) => [v, k])) };
}
type Cell = number | string | boolean | null | { r: number } | { x: string };
type Row = { a: Cell[] } | { m: [Cell, Cell][] } | { s: Cell[] } | { o: Record<string, Cell>; c?: 'rng' | 'board' } | { k: string };

export function encode(root: object): string {
  const rows: Row[] = [], seen = new Map<object, number>(), { byThing } = catalogue();
  const cell = (v: unknown): Cell => {
    if (typeof v === 'number') return Number.isFinite(v) ? v : { x: String(v) };
    if (v === null || typeof v === 'string' || typeof v === 'boolean') return v;
    if (typeof v !== 'object') return { x: 'undefined' };
    let at = seen.get(v);
    if (at !== undefined) return { r: at };
    seen.set(v, at = rows.length); rows.push({ a: [] });
    const known = byThing.get(v);
    if (known) rows[at] = { k: known };
    else if (Array.isArray(v)) rows[at] = { a: v.map(cell) };
    else if (v instanceof Map) rows[at] = { m: [...v].map(([k, x]) => [cell(k), cell(x)]) };
    else if (v instanceof Set) rows[at] = { s: [...v].map(cell) };
    else rows[at] = { o: Object.fromEntries(Object.entries(v).filter(([, x]) => typeof x !== 'function' && x !== undefined).map(([k, x]) => [k, cell(x)])), ...(v instanceof SeededRng ? { c: 'rng' as const } : v instanceof PinballBoard ? { c: 'board' as const } : {}) };
    return { r: at };
  };
  cell(root);
  return JSON.stringify(rows);
}
export function decode(text: string): object {
  const rows = JSON.parse(text) as Row[], { byKey } = catalogue();
  const things: object[] = rows.map(row => {
    if ('k' in row) { const known = byKey.get(row.k); if (!known) throw new Error(`Unknown ${row.k}`); return known; }
    return 'a' in row ? [] : 'm' in row ? new Map() : 's' in row ? new Set() : row.c === 'rng' ? new SeededRng(0) : row.c === 'board' ? new PinballBoard() : {};
  });
  const value = (c: Cell): unknown => c === null || typeof c !== 'object' ? c : 'r' in c ? things[c.r] : c.x === 'undefined' ? undefined : Number(c.x);
  rows.forEach((row, i) => {
    if ('a' in row) (things[i] as unknown[]).push(...row.a.map(value));
    else if ('m' in row) for (const [k, v] of row.m) (things[i] as Map<unknown, unknown>).set(value(k), value(v));
    else if ('s' in row) for (const v of row.s) (things[i] as Set<unknown>).add(value(v));
    else if ('o' in row) for (const [k, v] of Object.entries(row.o)) (things[i] as Record<string, unknown>)[k] = value(v);
  });
  return things[0];
}

/** In the air for a moment, or only on screen. None of it outlives a launch. */
const FLEETING = ['table', 'later', 'effects', 'shots', 'bullets', 'zones', 'echoes', 'disc', 'trail', 'ghosts', 'dialog', 'chess', 'cue', 'carry', 'caught', 'build', 'escape', 'onWin', 'reroll', 'lastFoe'] as const;
export interface Snapshot { game: Partial<Game>; board: PinballBoard; /** The ball was in play. */ flying: boolean; /** This room could still be rerolled. */ rerolls: boolean }
export function snapshot(g: Game): string {
  const game: Partial<Game> = { ...g, tethers: g.tethers.filter(t => t.follow && !t.onPass) };
  for (const key of FLEETING) delete game[key];
  return encode({ game, board: g.table.board, flying: !g.ready, rerolls: !!g.reroll } satisfies Snapshot);
}
