/** Mina's Bubble Sweep: Minesweeper under the table, the other way round. The mines are yours, and finding one is the point. */
import { COLS, burst, cellAt, cellCenter, mostCharges, rows } from './abilities';
import { FX } from './data';
import { ball, fx, live, scaled, type Game, type Point } from './core';
import { chargeCap } from './mods';
import { skill } from './skills';
import { inside } from './shape';
import { checkBubble } from './minefield';

export interface BubbleCell { mine: boolean; open: boolean; /** Mina tied a ribbon on it: a mine, for sure. */ ribbon: boolean; /** Outside the board, or a mine that has gone off. */ gone: boolean }
export interface BubbleField { rows: number; cells: BubbleCell[] }
const SHARE = .17, REST = .35;
const cellPoint = (i: number): Point => cellCenter(i % COLS, Math.floor(i / COLS));
export const fieldCell = (at: Point): number => { const { col, row } = cellAt(at); return row * COLS + col; };
export function around(field: BubbleField, i: number): number[] {
  const col = i % COLS, row = Math.floor(i / COLS), out: number[] = [];
  for (let y = Math.max(0, row - 1); y <= Math.min(field.rows - 1, row + 1); y++) for (let x = Math.max(0, col - 1); x <= Math.min(COLS - 1, col + 1); x++) if (y !== row || x !== col) out.push(y * COLS + x);
  return out;
}
/** Mines still waiting around a square. A number goes down as you pop them. */
export const near = (field: BubbleField, i: number): number => around(field, i).filter(n => field.cells[n].mine && !field.cells[n].gone).length;

/** Open a square, and everything around it while nothing is near. */
export function flood(field: BubbleField, from: number): void {
  const queue = [from];
  while (queue.length) { const n = queue.pop()!, next = field.cells[n]; if (next.open || next.gone || next.mine) continue; next.open = true; next.ribbon = false; if (!near(field, n)) queue.push(...around(field, n)); }
}
/** The first pop is safe, and so is everything touching it. */
function lay(g: Game, first: number): BubbleField {
  const field: BubbleField = { rows: rows(), cells: Array.from({ length: rows() * COLS }, (_, i) => ({ mine: false, open: false, ribbon: false, gone: !inside(g.shape, cellPoint(i)) })) };
  const kept = new Set([first, ...around(field, first)]), spots = field.cells.flatMap((c, i) => c.gone || kept.has(i) ? [] : [i]);
  const draw = (list: number[]) => list.splice(Math.floor(g.rng.next() * list.length), 1)[0];
  const mines: number[] = [];
  for (let n = Math.max(3, Math.round(spots.length * SHARE)); n > 0 && spots.length; n--) { const i = draw(spots); field.cells[i].mine = true; mines.push(i); }
  for (let n = skill(g, 'ribbons'); n > 0 && mines.length; n--) field.cells[draw(mines)].ribbon = true;
  return field;
}
/** Right-click: pop the bubble on one square. Runs as the ability, so its tags and tier apply. */
export function popBubble(g: Game, at: Point): void {
  if (!live(g) || g.charges <= 0 || g.caught) return;
  // In Mina's own Game Room it checks a bubble instead.
  if (g.minefield) { if (checkBubble(g, at)) { g.charges -= 1; g.abilityCooldown = scaled(REST, g.ballTier); } return; }
  const i = fieldCell(at);
  if (g.bubbles?.rows !== rows()) g.bubbles = undefined;
  if (!inside(g.shape, cellPoint(i))) return;
  const field = g.bubbles ??= lay(g, i), cell = field.cells[i];
  if (!cell || cell.open || cell.gone) return;
  const spot = cellPoint(i);
  g.charges -= 1; g.abilityCooldown = scaled(REST, g.ballTier);
  if (!cell.mine) {
    flood(field, i);
    burst(g, spot, .08, .5, 0, 'Mind', FX.bubble);
    return;
  }
  // A mine: the big one, and the pop comes back to you.
  cell.gone = true; g.charges += 1;
  burst(g, spot, .19, 2.2, 1, 'Mind', FX.bubble);
  fx(g, spot.x, spot.y, FX.heart, .12, .7);
  if (field.cells.some(c => c.mine && !c.gone)) return;
  // The last one pops the whole field, and a new one floats up.
  for (const foe of [...g.foes]) burst(g, foe, .05, 1.5, 0, 'Mind', FX.bubble);
  g.bubbles = undefined; g.charges = Math.max(g.charges, chargeCap(g, mostCharges(g)));
  const b = ball(g); fx(g, b.x, b.y - .06, FX.ribbon, .1, 1, 'Swept!');
}
