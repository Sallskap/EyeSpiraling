/** Choosing the next level: drop a ball through a field of pegs, bent by your own Charms. */
import { PinballWidget } from '../../minigames/PinballWidget';
import { PinballBoard } from '../../mechanics/PinballBoard';
import { LEFT, RIGHT } from './data';
import { ball, setBall, type Game } from './core';
import { addPart, releaseCatch, syncParts, updateParts } from './parts';
import { choosePath } from './rooms';
import { fitRoom } from './course';

export interface Pachinko { state: 'aim' | 'drop' | 'done'; x: number; t: number; lane: number; slow: number; age: number }
/** Below this line the ball has picked its lane. */
export const LANE_Y = .625;
export const laneOf = (g: Game, x: number) => Math.max(0, Math.min(g.paths.length - 1, Math.floor((x - LEFT) / (RIGHT - LEFT) * g.paths.length)));

export function openPachinko(g: Game): void {
  const board = new PinballBoard();
  board.floors[1].splice(0);
  g.table = new PinballWidget(50_000, board, g.rng);
  Object.assign(g, { parts: [], build: {}, mounts: new Set(), ready: true, caught: undefined, pieces: [], bubbles: undefined, cue: undefined, carry: undefined, chess: undefined, supply: {}, foes: [], bullets: [], shots: [], zones: [] });
  g.shape = 'square'; g.sections = g.tilt = undefined; fitRoom(g);
  g.pachinko = { state: 'aim', x: .735, t: g.rng.next() * 6, lane: 0, slow: 0, age: 0 };
  // Staggered rows. Every peg is a permanent socket; about half are filled with stoppers.
  const pegs: { x: number; y: number }[] = [];
  for (let row = 0; row < 5; row++) for (let i = 0; i < (row % 2 ? 6 : 7); i++) pegs.push({ x: .225 + (row % 2 ? .085 : 0) + i * .17, y: .19 + row * .092 });
  board.attachmentPoints.splice(0, 99, ...pegs.map((p, i) => ({ id: 1000 + i, x: p.x / 1.5, y: p.y, label: '', icon: '', color: '#6b7f9a' })));
  for (const s of board.attachmentPoints) if (g.rng.next() < .48) addPart(g, 'stopper', [s], false);
  syncParts(g);
  g.message = '';
}
export function dropPachinko(g: Game): void {
  const p = g.pachinko;
  if (!p || p.state !== 'aim' || g.dialog) return;
  p.state = 'drop'; g.ready = false; g.build = {};
  g.table.ballMode = 'PLAYFIELD';
  setBall(g, { x: p.x, y: .1, vx: 0, vy: 0 });
}
export function stepPachinko(g: Game, dt: number): void {
  const p = g.pachinko;
  if (!p) return;
  g.effects.forEach(e => e.life -= dt); g.effects = g.effects.filter(e => e.life > 0);
  p.t += dt; g.charge += dt;
  if (p.state === 'aim') { p.x = (LEFT + RIGHT) / 2 + Math.sin(p.t * 1.5) * (RIGHT - LEFT - .09) / 2; setBall(g, { x: p.x, y: .1, vx: 0, vy: 0 }); return; }
  if (p.state === 'done') { if (p.t > 1.6) { g.pachinko = undefined; choosePath(g, p.lane); } return; }
  g.time += dt; p.age += dt;
  syncParts(g);
  g.table.tick(dt * 1000);
  g.table.consumeHeartLosses();
  updateParts(g, dt, () => undefined);
  if (g.caught) releaseCatch(g);
  const b = ball(g);
  // A ball balanced on a peg gets a nudge; one that will not come down is waved through.
  p.slow = Math.hypot(b.vx, b.vy) < .06 ? p.slow + dt : 0;
  if (p.slow > .25) { p.slow = 0; setBall(g, { vx: (g.rng.next() < .5 ? -1 : 1) * .22, vy: -.12 }); }
  if (b.y > LANE_Y || p.age > 18) { p.lane = laneOf(g, b.x); p.state = 'done'; p.t = 0; setBall(g, { vx: 0, vy: 0 }); }
}
