/** Where the board is scrolled to. Only the long courses of Worlds 5 and 6 are taller than the screen, and there the view follows the ball. */
import { ball, clamp, live, type Game } from '../game/core';
import { decksOf, isTall, topOf } from '../game/shape';

const VIEW = 1.053;
let y = 0, room: unknown, free: number | undefined, screen: { x: number; y: number } | undefined;
const highest = (g: Game) => topOf(g.shape) - .085;
export const scrolls = (g: Game): boolean => isTall(g.shape) && !g.pachinko;
/** The top of the view, in board units. */
export const camera = (g: Game): number => scrolls(g) ? Math.round(y * 170) / 170 : 0;
/** Look around while the ball waits. */
export function scroll(g: Game, by: number): void { if (scrolls(g) && !live(g)) free = clamp((free ?? y) + by, highest(g), 0); }
export const canScroll = (g: Game, way: 1 | -1): boolean => scrolls(g) && !live(g) && (way < 0 ? y > highest(g) + .02 : y < -.02);
/** Remember where the mouse is on screen, so aim keeps up as the board slides under it. */
export const pointAt = (p: { x: number; y: number }): void => { screen = p; };
export function follow(g: Game, dt: number): void {
  if (!scrolls(g)) { y = 0; room = undefined; free = undefined; return; }
  const top = highest(g);
  if (room !== g.here) { room = g.here; y = top; free = undefined; }
  let to = free ?? top, pace = 9;
  if (live(g)) {
    const b = ball(g);
    // Look a little ahead of a falling ball, and keep the big flippers in view once it is on the last floor.
    free = undefined; pace = 7;
    to = b.y > decksOf(g.shape).at(-1)!.top + .12 ? 0 : clamp(b.y + clamp(b.vy * .18, -.12, .2) - VIEW * .4, top, 0);
  } else if (!g.ready) to = top;
  // Carrying something to the edge of the view pulls the view along.
  if (g.ready && screen && (g.build.drag?.part || g.build.drag?.socket || g.carry)) { if (screen.y < .1) scroll(g, -1.1 * dt); else if (screen.y > .95) scroll(g, 1.1 * dt); }
  y += (to - y) * Math.min(1, dt * pace);
  if (Math.abs(to - y) < .003) y = to;
  if (screen && live(g)) g.pointer = { x: screen.x, y: screen.y + camera(g) };
}
