/** Charms may steer the ball, never shut it in: every open part of a room keeps a way down to the flippers. */
import { PINBALL_GEOMETRY } from '../../minigames/PinballWidget';
import { segmentDistance, type Game, type Point } from './core';
import { at, span, syncParts, type Part } from './parts';
import { inside, topOf, type Shape } from './shape';

export const SEALS = 'That would shut the ball in. Leave it a way down to the flippers';
/** Grid step, half the width of the narrowest gap that counts as a way through, and the depth that counts as down. */
const STEP = .025, ROOM = .05, DOWN = .75;
/** Share of a room that may be cut off before it counts: nooks behind a Charm are fine. */
const NOOK = .04;
const across = PINBALL_GEOMETRY.leftWall * 1.5, over = PINBALL_GEOMETRY.rightWall * 1.5;
const guides = [PINBALL_GEOMETRY.leftGuide, PINBALL_GEOMETRY.rightGuide].map(([a, b]) => [{ x: a[0] * 1.5, y: a[1] }, { x: b[0] * 1.5, y: b[1] }] as const);

interface Grid { cols: number; rows: number; top: number; open: boolean[]; size: number; /** Share cut off with no parts at all: tips too narrow to count. */ bare: number }
const grids = new Map<Shape, Grid>();
const spot = (grid: Grid, i: number): Point => ({ x: across + (i % grid.cols) * STEP, y: grid.top + Math.floor(i / grid.cols) * STEP });
/** The bare room, without parts. */
function gridOf(shape: Shape): Grid {
  let grid = grids.get(shape);
  if (grid) return grid;
  const top = topOf(shape) - .03, cols = Math.floor((over - across) / STEP) + 1, rows = Math.ceil((DOWN - top) / STEP) + 1;
  grid = { cols, rows, top, open: [], size: 0, bare: 0 };
  for (let i = 0; i < cols * rows; i++) {
    const p = spot(grid, i), [left, right] = guides.map(([a, b]) => a.x + (b.x - a.x) * Math.max(0, p.y - a.y) / (b.y - a.y));
    grid.open.push(p.x > left + ROOM && p.x < right - ROOM && p.y > top + ROOM && inside(shape, p, ROOM));
  }
  grid.size = grid.open.filter(Boolean).length;
  grid.bare = cutOff(grid, []);
  grids.set(shape, grid);
  return grid;
}
/** Charms that stop a falling ball. Flippers swing out of the way, so they do not count. */
const blocks = (p: Part): boolean => p.spec.family === 'charm' && (!!p.spec.solid || p.spec.key === 'net' || p.spec.key === 'bumper');
/** The share of the room the ball could not get down from. */
export const shutIn = (g: Game): number => cutOff(gridOf(g.shape), g.parts.filter(blocks).map(p => span(p) ?? [at(p), at(p)]));
function cutOff(grid: Grid, walls: [Point, Point][]): number {
  const free = grid.open.map((open, i) => open && !walls.some(([a, b]) => segmentDistance(spot(grid, i), a, b) < ROOM)), todo: number[] = [];
  let left = free.filter(Boolean).length;
  const visit = (i: number) => { if (free[i]) { free[i] = false; left--; todo.push(i); } };
  // Flood up from the flippers.
  for (let i = (grid.rows - 1) * grid.cols; i < free.length; i++) visit(i);
  while (todo.length) { const i = todo.pop()!, col = i % grid.cols; if (col) visit(i - 1); if (col < grid.cols - 1) visit(i + 1); if (i >= grid.cols) visit(i - grid.cols); if (i + grid.cols < free.length) visit(i + grid.cols); }
  return left / grid.size;
}
/** Make a change to the board, and take it back if it would shut the ball in. Says whether it stands. */
export function keepsOpen(g: Game, change: () => void): boolean {
  if (g.pachinko) { change(); return true; }
  const most = Math.max(shutIn(g), gridOf(g.shape).bare + NOOK), parts = g.parts.map(p => ({ p, socks: [...p.socks], rot: p.rot, flip: p.flip })), socks = g.table.board.attachmentPoints.map(s => ({ s, x: s.x, y: s.y }));
  change();
  if (shutIn(g) <= most) return true;
  for (const { s, x, y } of socks) { s.x = x; s.y = y; }
  for (const { p, ...was } of parts) Object.assign(p, was);
  syncParts(g);
  g.message = SEALS;
  return false;
}
