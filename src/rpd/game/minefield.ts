/** Mina's Game Room, the Bubble Minefield: Minesweeper with a pinball. The ball pops what it hits; a ribbon lets it pass through. */
import { COLS, cellAt, cellCenter, rows } from './abilities';
import { FX } from './data';
import { ball, dist, fx, live, setBall, type Game, type Point } from './core';
import { finishRoom } from './rooms';
import { flood, type BubbleField } from './mina';

export interface Minefield extends BubbleField { laid: boolean; /** Mines and lost balls you can still afford. */ tries: number; /** Time crawls for a moment after a pop, so the new numbers can be read. */ slow: number }
export const MINES = 5, TRIES = 3, BUBBLE_R = .042;
/** Rows and columns of the board that hold bubbles. The outer lanes stay clear. */
const WIDE = [1, 6], DEEP = 5;
export const bubbleAt = (i: number): Point => cellCenter(i % COLS, Math.floor(i / COLS));
const covered = (f: Minefield, i: number) => !!f.cells[i] && !f.cells[i].open && !f.cells[i].gone;
const say = (g: Game) => { const t = g.minefield!.tries; g.goal!.text = `Pop the safe bubbles, click to ribbon a mine. ${t} ${t === 1 ? 'try' : 'tries'} left`; };

export function setupMinefield(g: Game): void {
  const cells = Array.from({ length: rows() * COLS }, (_, i) => ({ mine: false, open: false, ribbon: false, gone: i % COLS < WIDE[0] || i % COLS > WIDE[1] || i >= DEEP * COLS }));
  g.minefield = { rows: rows(), cells, laid: false, tries: TRIES, slow: 0 };
  g.goal = { kind: 'mines', need: cells.filter(c => !c.gone).length - MINES, done: 0, text: '' };
  g.hosted = true;
  say(g);
}
/** The first bubble is always safe, and so is everything touching it. */
function lay(g: Game, f: Minefield, first: number): void {
  f.laid = true;
  const col = first % COLS, row = Math.floor(first / COLS), spots = f.cells.flatMap((c, i) => c.gone || Math.abs(i % COLS - col) < 2 && Math.abs(Math.floor(i / COLS) - row) < 2 ? [] : [i]);
  for (let n = 0; n < MINES; n++) f.cells[spots.splice(Math.floor(g.rng.next() * spots.length), 1)[0]].mine = true;
}
/** Left-click: tie a ribbon on a bubble, or take it off. True when there was a bubble there. */
export function tieRibbon(g: Game, at: Point): boolean {
  const f = g.minefield, i = bubbleUnder(g, at);
  if (!f || i === undefined) return false;
  f.cells[i].ribbon = !f.cells[i].ribbon;
  return true;
}
export function bubbleUnder(g: Game, at: Point): number | undefined {
  const { col, row } = cellAt(at), i = row * COLS + col;
  return g.minefield && g.phase === 'fight' && covered(g.minefield, i) && dist(bubbleAt(i), at) < BUBBLE_R + .012 ? i : undefined;
}
/** Mina's right-click in here checks a bubble for you: a mine gets a ribbon, anything else pops. True when it was worth a charge. */
export function checkBubble(g: Game, at: Point): boolean {
  const f = g.minefield, i = bubbleUnder(g, at);
  if (!f || i === undefined) return false;
  if (!f.laid) lay(g, f, i);
  const c = f.cells[i], p = bubbleAt(i);
  if (c.mine) { c.ribbon = true; fx(g, p.x, p.y, FX.ribbon, .1, .6, 'Mine'); } else open(g, f, i);
  return true;
}
function open(g: Game, f: Minefield, i: number): void {
  const p = bubbleAt(i), was = g.goal!.done;
  flood(f, i);
  g.goal!.done = f.cells.filter(c => c.open).length;
  g.score += 200 * (g.goal!.done - was);
  f.slow = .3;
  fx(g, p.x, p.y, FX.bubble, .13, .4);
}
/** A mine, a lost ball or a reset costs a try. The last one ends the game; you keep what you earned. */
export function loseTry(g: Game, why: string): void {
  const f = g.minefield;
  if (!f) return;
  f.tries--;
  if (f.tries <= 0) { finishRoom(g); return; }
  say(g); g.message = `${why}. ${f.tries} ${f.tries === 1 ? 'try' : 'tries'} left`;
}
export function updateMinefield(g: Game, dt: number): void {
  const f = g.minefield;
  if (!f || g.phase !== 'fight') return;
  f.slow = Math.max(0, f.slow - dt);
  if (!live(g)) return;
  const b = ball(g), reach = BUBBLE_R + g.table.ball.radius;
  const i = f.cells.map((_, n) => n).filter(n => covered(f, n) && !f.cells[n].ribbon && dist(bubbleAt(n), b) < reach).sort((x, y) => dist(bubbleAt(x), b) - dist(bubbleAt(y), b))[0];
  if (i === undefined) return;
  if (!f.laid) lay(g, f, i);
  const p = bubbleAt(i), d = dist(p, b), nx = d ? (b.x - p.x) / d : 0, ny = d ? (b.y - p.y) / d : 1, into = b.vx * nx + b.vy * ny;
  if (f.cells[i].mine) {
    f.cells[i].gone = true; f.slow = .3; g.shake = Math.max(g.shake, .25);
    setBall(g, { vx: nx * 1.1, vy: ny * 1.1 });
    fx(g, p.x, p.y, FX.bomb, .1, .7); fx(g, p.x, p.y, FX.flash, .22, .35);
    loseTry(g, 'That was a mine');
    return;
  }
  if (into < 0) setBall(g, { vx: b.vx - 1.75 * into * nx, vy: b.vy - 1.75 * into * ny });
  open(g, f, i);
}
export const isSwept = (g: Game): boolean => !!g.minefield && g.goal?.kind === 'mines' && g.goal.done >= g.goal.need;
/** Up to 18 Souls for what you popped, and 10 more for all of it. */
export const minePay = (g: Game): number => g.minefield && g.goal?.kind === 'mines' ? Math.floor(18 * g.goal.done / g.goal.need) + (isSwept(g) ? 10 : 0) : 0;
/** How fast time runs: slow while Paul aims, and for a moment after a bubble pops. */
export const pace = (g: Game): number => g.cue || g.phase === 'fight' && (g.minefield?.slow ?? 0) > 0 ? .35 : 1;
