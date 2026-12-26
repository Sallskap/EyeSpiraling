/** Two of the three Game Rooms: Pool, and Checkmate Breaker. Mina's is in minefield.ts. */
import { FLOOR, FX, LEFT, RIGHT, TOP, type FoeDef } from './data';
import { ball, clamp, dist, fx, live, setBall, type Game, type Point } from './core';
import { summon } from './engine';
import { blink, dash, nudge, ring, type Brain } from './moves';

/* Pool: knock the numbered balls into the pockets. Draining ends the table. */
export interface Billiard { x: number; y: number; vx: number; vy: number; n: number }
export const POCKETS: readonly Point[] = [{ x: LEFT + .045, y: TOP + .045 }, { x: RIGHT - .045, y: TOP + .045 }, { x: LEFT + .045, y: .55 }, { x: RIGHT - .045, y: .55 }];
const R = .024;
export function rackPool(g: Game): void {
  g.billiards = [];
  for (let row = 0, n = 1; row < 3; row++) for (let i = 0; i <= row; i++) g.billiards.push({ x: .735 + (i - row / 2) * .056, y: .26 + row * .05, vx: 0, vy: 0, n: n++ });
  g.goal = { kind: 'pool', need: 6, done: 0, text: 'Pool: sink the balls. A drain ends the table' };
}
export function updatePool(g: Game, dt: number): void {
  if (!g.billiards.length) return;
  const b = ball(g), r = g.table.ball.radius;
  for (const o of g.billiards) {
    o.vx *= 1 - .7 * dt; o.vy *= 1 - .7 * dt; o.x += o.vx * dt; o.y += o.vy * dt;
    if (o.x < LEFT + R || o.x > RIGHT - R) { o.vx *= -.85; o.x = clamp(o.x, LEFT + R, RIGHT - R); }
    if (o.y < TOP + R || o.y > FLOOR + .02) { o.vy *= -.85; o.y = clamp(o.y, TOP + R, FLOOR + .02); }
    if (!live(g)) continue;
    const d = dist(o, b);
    if (d < R + r && d > 0) {
      const nx = (o.x - b.x) / d, ny = (o.y - b.y) / d, into = (b.vx - o.vx) * nx + (b.vy - o.vy) * ny;
      if (into > 0) { o.vx += nx * into * 1.05; o.vy += ny * into * 1.05; setBall(g, { vx: b.vx - nx * into * .85, vy: b.vy - ny * into * .85 }); }
      o.x = b.x + nx * (R + r + .001); o.y = b.y + ny * (R + r + .001);
    }
  }
  for (const [i, a] of g.billiards.entries()) for (const o of g.billiards.slice(i + 1)) {
    const d = dist(a, o);
    if (d >= 2 * R || !d) continue;
    const nx = (o.x - a.x) / d, ny = (o.y - a.y) / d, into = (a.vx - o.vx) * nx + (a.vy - o.vy) * ny, gap = (2 * R - d) / 2;
    if (into > 0) { a.vx -= nx * into; a.vy -= ny * into; o.vx += nx * into; o.vy += ny * into; }
    a.x -= nx * gap; a.y -= ny * gap; o.x += nx * gap; o.y += ny * gap;
  }
  for (const o of g.billiards) for (const p of POCKETS) {
    const d = dist(o, p);
    if (d < .1) { o.vx += (p.x - o.x) * 5 * dt; o.vy += (p.y - o.y) * 5 * dt; }
    if (d < .038) { o.n = -o.n; g.goal!.done++; g.score += 400 * -o.n; g.souls += 3; fx(g, p.x, p.y, FX.flash, .14, .5, `+${-o.n * 400}00`); }
  }
  g.billiards = g.billiards.filter(o => o.n > 0);
}

/* Checkmate Breaker: smash the guard, then the Black King. */
const piece = (name: string, icon: string, hp: number, extra: Partial<FoeDef> = {}): FoeDef => ({ name, icon, type: 'Kinetic', hp, moves: [], ...extra });
const PAWN = piece('Black Pawn', '265F', 14), ROOK = piece('Black Rook', '265C', 34), KNIGHT = piece('Black Knight', '265E', 26), KING = piece('Black King', '265A', 90, { anchored: true });
export const CHESS_BRAINS: Record<string, Brain> = {
  'Black Pawn': { every: 2.4, act(c) { const { f } = c; f.y += .06; if (f.y > FLOOR - .02) { ring(c, .16, .8, .3); f.y = TOP + .16; } }, ballHit(c) { nudge(c, .4); } },
  'Black Rook': { every: 3.6, act(c) { dash(c, { x: c.f.x < .75 ? RIGHT - .12 : LEFT + .12, y: c.f.y }, .9); } },
  'Black Knight': { every: 2.8, act(c) { const { g, f } = c, s = g.rng.next() < .5 ? -1 : 1; blink(c, { x: clamp(f.x + s * .15, LEFT + .1, RIGHT - .1), y: clamp(f.y + (g.rng.next() < .5 ? -.19 : .19), TOP + .1, FLOOR - .06) }); ring(c, .14, .7, .35); } },
  'Black King': { every: 5, act(c, turn) { ring(c, .2, 1, .6); if (turn % 2 && c.g.foes.length < 8) c.spawn(PAWN, c.g.rng.next() * .8 + .35, TOP + .14); } },
};
export function setupChess(g: Game): void {
  g.goal = { kind: 'king', need: 1, done: 0, text: 'Checkmate: break the Black King' };
  const king = summon(g, KING, .735, .17); king.x = .735; king.y = .17;
  for (const x of [.45, 1.02]) summon(g, ROOK, x, .2);
  for (const x of [.58, .89]) summon(g, KNIGHT, x, .28);
  for (let i = 0; i < 4; i++) summon(g, PAWN, .42 + i * .21, .37);
}
export const CHESS_ICONS = ['265F'];
