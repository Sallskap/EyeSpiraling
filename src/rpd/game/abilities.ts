/** Right-click character abilities: DM, Check it Mate, Pool Que and Bubble Sweep. */
import { ABILITY_DAMAGE, FX, PIECE_ICONS } from './data';
import { as, ball, blast, clamp, dist, fx, live, placedParts, scaled, segmentDistance, setBall, shoot, type ChessPiece, type Game, type PieceKind, type Point } from './core';
import { LEFT, RIGHT, TOP, FLOOR } from './data';
import { keepsOpen } from './seal';
import { OUT_OF_MOVES, breakHexes, canTurn, hazards, isPermanent, midRound, partNear, proc, setHeading, syncParts, at as spot } from './parts';
import { expire } from './balls';
import { skill } from './skills';
import { confine, inside } from './shape';
import { popBubble } from './mina';
import type { RpdType } from '../data/registry';

export const MAX_CHARGES = { randall: 3, chester: 2, paul: 2, mina: 3 } as const;
/** Seconds until one charge comes back while the ball is in play. The others wait for a new ball. */
export const RECHARGE: Partial<Record<Game['character'], number>> = { paul: 10, mina: 8 };
/** Chester's pieces, Paul's shots and Mina's bubbles hit harder with the ball's tier. DM hits nothing, so each tier gives it one more move instead. */
export const moreMoves = (g: Game) => g.character === 'randall' ? { sockets: Math.ceil(g.ballTier / 2), hexes: Math.floor(g.ballTier / 2) } : { sockets: 0, hexes: 0 };
export const mostCharges = (g: Game) => MAX_CHARGES[g.character] + skill(g, 'charge') + moreMoves(g).sockets;
export const mostHexes = (g: Game) => 3 + skill(g, 'hands') + moreMoves(g).hexes;
export const COLS = 8;
/** Six rows on a normal board, more on a long course. */
export const rows = () => Math.max(6, Math.round((.68 - TOP) / .0992));
export const CELL_W = (RIGHT - LEFT) / COLS, cellH = () => (.68 - TOP) / rows();
export const cellCenter = (col: number, row: number): Point => ({ x: LEFT + (col + .5) * CELL_W, y: TOP + (row + .5) * cellH() });
export const cellAt = (p: Point) => ({ col: clamp(Math.floor((p.x - LEFT) / CELL_W), 0, COLS - 1), row: clamp(Math.floor((p.y - TOP) / cellH()), 0, rows() - 1) });
const damage = (g: Game) => ABILITY_DAMAGE[Math.min(5, g.ballTier)] * (1 + .15 * skill(g, 'gambit') + .25 * skill(g, 'spirit') + .2 * skill(g, 'fizz'));

export const PIECE_ODDS: readonly [PieceKind, number][] = [['rook', 26], ['bishop', 26], ['pawn', 20.5], ['knight', 17], ['queen', 8], ['king', 2.5]];
export function randomPiece(g: Game): PieceKind {
  // Rook and Bishop are the common ones, then Pawn, then Knight. Queen is rare and King rarer still.
  const table = PIECE_ODDS.map(([k, w]) => [k, k === 'queen' || k === 'king' ? w * (1 + .5 * skill(g, 'royal')) : w] as const);
  let roll = g.rng.next() * table.reduce((n, t) => n + t[1], 0);
  for (const [kind, weight] of table) if ((roll -= weight) < 0) return kind;
  return 'pawn';
}

const pawnCaptures = (g: Game, p: ChessPiece): Point[] => [-1, 1].map(dx => ({ x: p.col + dx, y: p.row + p.dir }))
  .filter(c => c.x >= 0 && c.x < COLS && c.y >= 0 && c.y < rows())
  .map(c => cellCenter(c.x, c.y)).filter(at => inside(g.shape, at))
  .filter(at => hazards(g).some(h => dist(h, at) < CELL_W / 2) || g.pieces.some(o => o !== p && dist(o, at) < CELL_W / 2) || placedParts(g).some(q => dist({ x: q.x * 1.5, y: q.y }, at) < CELL_W / 2));

/** Legal destination squares, as cell centres. */
export function chessMoves(g: Game, p: ChessPiece, from: { col: number; row: number } = p): Point[] {
  const out: Point[] = [];
  const add = (col: number, row: number) => { if (col >= 0 && col < COLS && row >= 0 && row < rows() && (col !== from.col || row !== from.row) && inside(g.shape, cellCenter(col, row))) out.push(cellCenter(col, row)); };
  const ray = (dx: number, dy: number) => { for (let i = 1; i < 24; i++) add(from.col + dx * i, from.row + dy * i); };
  if (p.kind === 'rook' || p.kind === 'queen') { ray(1, 0); ray(-1, 0); ray(0, 1); ray(0, -1); }
  if (p.kind === 'bishop' || p.kind === 'queen') { ray(1, 1); ray(-1, 1); ray(1, -1); ray(-1, -1); }
  if (p.kind === 'knight') for (const [dx, dy] of [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]) add(from.col + dx, from.row + dy);
  if (p.kind === 'king') for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) add(from.col + dx, from.row + dy);
  if (p.kind === 'pawn') { add(p.col, p.row + p.dir); out.push(...pawnCaptures(g, p)); }
  return out;
}

/** Period of one square in a pulsing Bishop slide: go, then stop. */
const PULSE = .46, HOP = .42;
/** Where a patrolling piece is on its line, 0..1. */
function progress(p: ChessPiece): number {
  const { a, b, t, pulse } = p.patrol!;
  if (!pulse) return (1 - Math.cos(t * 3.2)) / 2;
  // Bishops pulse square by square, there and back.
  const n = Math.max(1, Math.round(Math.abs(a.x - b.x) / CELL_W)), step = t / PULSE, leg = step % (2 * n), whole = Math.floor(leg), part = Math.min(1, (leg - whole) / .45);
  const along = whole + part * part * (3 - 2 * part);
  return (along <= n ? along : 2 * n - along) / n;
}
/** Stop a moving piece on the nearest square of its own line, so it can only ever run along that line. */
function halt(p: ChessPiece): void {
  p.loop = undefined; p.queue = [];
  if (!p.patrol) return;
  const a = cellAt(p.patrol.a), b = cellAt(p.patrol.b), n = Math.max(Math.abs(a.col - b.col), Math.abs(a.row - b.row)), k = Math.round(progress(p) * n) / (n || 1);
  const cell = { col: Math.round(a.col + (b.col - a.col) * k), row: Math.round(a.row + (b.row - a.row) * k) };
  Object.assign(p, cell, cellCenter(cell.col, cell.row), { patrol: undefined });
}

/** Pause and ask where the piece goes. */
export function openMove(g: Game, piece: ChessPiece): void {
  halt(piece);
  const moves = chessMoves(g, piece);
  if (moves.length) g.chess = { piece, moves, path: [] };
}

function procCharms(g: Game, at: Point, times: number): void {
  for (const part of placedParts(g)) if (dist(spot(part), at) < CELL_W * .7) proc(g, part, times);
}

export function burst(g: Game, at: Point, r: number, scale: number, push: number, type: RpdType = 'Kinetic', icon: string = FX.ring): void {
  blast(g, at, r, damage(g) * scale, type, icon, .4);
  procCharms(g, at, 1);
  const b = ball(g), d = dist(b, at);
  if (push && live(g) && d < r + .08) setBall(g, { vx: (b.x - at.x) / (d || 1) * push, vy: (b.y - at.y) / (d || 1) * push });
}

const guard = (g: Game) => scaled(5, g.ballTier);
function settle(g: Game, p: ChessPiece, at: Point): void {
  Object.assign(p, cellAt(at), { x: at.x, y: at.y, invulnerable: guard(g) });
}

export function movePiece(g: Game, p: ChessPiece, to: Point, path: Point[] = []): void { as(g, 5, () => moveNow(g, p, to, path)); }
function moveNow(g: Game, p: ChessPiece, to: Point, path: Point[]): void {
  halt(p);
  const start = { x: p.x, y: p.y }, b = ball(g), carrying = live(g) && dist(b, p) < .2;
  if (p.kind === 'rook') { p.patrol = { a: start, b: to, t: 0 }; Object.assign(p, cellAt(to), { invulnerable: guard(g) }); return; }
  if (p.kind === 'knight') { p.loop = [...path]; p.queue = [...path]; p.wait = 0; p.invulnerable = guard(g); return; }
  if (p.kind === 'bishop') { p.patrol = { a: start, b: to, t: 0, pulse: true, carrying }; Object.assign(p, cellAt(to), { invulnerable: guard(g) }); return; }
  // The Queen sweeps the line she zips along.
  if (p.kind === 'queen') for (const foe of g.foes) if (segmentDistance(foe, start, to) < .06) blast(g, foe, .03, damage(g), 'Kinetic', FX.trail);
  settle(g, p, to);
  const dx = to.x - start.x;
  if (p.kind === 'queen') { burst(g, to, .2, 1.6, 1.3); }
  if (p.kind === 'king') { burst(g, to, .3, 3, .8); procCharms(g, to, 1); captures(g, p, to); }
  if (p.kind === 'pawn') {
    const diagonal = Math.abs(dx) > .01;
    burst(g, to, .08, .5, .35);
    if (diagonal) captures(g, p, to);
    else if (p.row === (p.dir < 0 ? 0 : rows() - 1)) { const kinds: PieceKind[] = ['rook', 'bishop', 'knight', 'queen']; p.kind = kinds[Math.floor(g.rng.next() * 4)]; fx(g, p.x, p.y, FX.flash, .16); }
  }
}

/** Pawn and King captures. The Pawn dies unless it only proc'd a Charm. */
function captures(g: Game, p: ChessPiece, at: Point): void {
  const hex = breakHexes(g, at, CELL_W / 2) > 0;
  const other = g.pieces.find(o => o !== p && dist(o, at) < CELL_W / 2);
  if (other) { halt(other); const moves = chessMoves(g, other); if (moves.length) movePiece(g, other, moves[Math.floor(g.rng.next() * moves.length)], [moves[0], { x: other.x, y: other.y }]); }
  if (p.kind === 'pawn' && (hex || other)) g.pieces = g.pieces.filter(o => o !== p);
}

export function updatePieces(g: Game, dt: number): void {
  for (const p of g.pieces) {
    p.invulnerable = Math.max(0, p.invulnerable - dt);
    if (p.patrol) {
      const { a, b, pulse } = p.patrol, was = progress(p);
      p.patrol.t += dt;
      const k = progress(p), moving = Math.abs(k - was) > 1e-6;
      p.x = a.x + (b.x - a.x) * k; p.y = a.y + (b.y - a.y) * k;
      if (moving) for (const foe of g.foes) if (dist(foe, p) < .08 && g.time >= foe.hitAt) { blast(g, foe, .02, damage(g) * .5, 'Kinetic'); foe.hitAt = g.time + .5; }
      if (pulse) {
        const len = dist(a, b) || 1;
        // Each stop is a small burst; the far square lets go of a carried ball.
        const n = Math.max(1, Math.round(Math.abs(a.x - b.x) / CELL_W)), landed = Math.floor(p.patrol.t / PULSE - .45) !== Math.floor((p.patrol.t - dt) / PULSE - .45);
        if (p.patrol.carrying && live(g)) {
          setBall(g, { x: p.x, y: p.y - .05, vx: 0, vy: 0 });
          if (k >= .999) { p.patrol.carrying = false; setBall(g, { vx: (b.x - a.x) / len * .95, vy: (b.y - a.y) / len * .95 }); }
        }
        if (landed && p.patrol.t > PULSE * .4) { blast(g, p, .08, damage(g) * .6 / n, 'Kinetic', FX.ring); procCharms(g, p, 1); }
      }
    }
    if (p.loop && !p.queue.length) p.queue = [...p.loop];
    if (p.queue.length && (p.wait -= dt) <= 0) { const next = p.queue.shift()!; p.wait = HOP; Object.assign(p, cellAt(next), { x: next.x, y: next.y }); burst(g, next, .13, p.invulnerable > 0 ? 1 : .5, .5); }
    if (p.patrol?.carrying) continue;
    const b = ball(g), d = dist(b, p);
    if (!live(g) || d > .04 + g.table.ball.radius) continue;
    const nx = (b.x - p.x) / (d || 1), ny = (b.y - p.y) / (d || 1), along = b.vx * nx + b.vy * ny;
    setBall(g, { x: p.x + nx * (.04 + g.table.ball.radius), y: p.y + ny * (.04 + g.table.ball.radius), vx: b.vx - Math.min(0, along) * 2 * nx, vy: b.vy - Math.min(0, along) * 2 * ny });
    if (p.invulnerable > 0 || p.queue.length && !p.loop) continue;
    if (p.kind === 'king' && ++p.taps < 3) { p.invulnerable = 1; fx(g, p.x, p.y, FX.flash, .08, .5, `${p.taps}/3`); continue; }
    p.taps = 0;
    if (!g.chess) openMove(g, p);
  }
}

/** A click while a chess move is pending. */
export function chooseSquare(g: Game, at: Point): void {
  const pending = g.chess;
  if (!pending) return;
  const { piece, path } = pending;
  if (piece.kind !== 'knight') { g.chess = undefined; movePiece(g, piece, [...pending.moves].sort((a, b) => dist(a, at) - dist(b, at))[0]); return; }
  // Knights queue numbered hops (start is 1) until the loop closes on the start square.
  const same = (a: Point, b: Point) => { const x = cellAt(a), y = cellAt(b); return x.col === y.col && x.row === y.row; };
  const home = cellCenter(piece.col, piece.row);
  const numbered = [home, ...path];
  const index = numbered.findIndex(p => same(p, at));
  const legal = pending.moves.find(m => same(m, at));
  if (index === 0 && legal && path.length) { g.chess = undefined; movePiece(g, piece, home, [...path, home]); return; }
  if (index >= 0) {
    // Clicking an earlier number drops every square after it.
    path.length = index;
    pending.moves = chessMoves(g, piece, cellAt(numbered[index]));
  } else if (legal) {
    path.push(legal);
    pending.moves = chessMoves(g, piece, cellAt(legal));
  }
}

export function abilityDown(g: Game, at: Point): void {
  g.pointer = at;
  if (!['fight', 'calm', ...(g.character === 'randall' ? ['doors'] : [])].includes(g.phase)) return;
  if (g.chess) { chooseSquare(g, at); return; }
  if (g.abilityCooldown > 0) return;
  if (g.character === 'randall') {
    if (g.carry) return;
    // A hazard first: enemy-made Hexes, then the room's own.
    const hex = g.hexes.find(h => dist(h, at) < .06), part = g.parts.find(p => p.spec.family === 'hex' && p.spec.span === 1 && dist(spot(p), at) < .06);
    if (hex || part) { if (g.hexCharges > 0) g.carry = { kind: 'hex', hex: hex ?? spot(part!), part: hex ? undefined : part }; else g.message = OUT_OF_MOVES; return; }
    // Mid-round a Charm stays where it is: drag to turn it, or click it for the ring.
    const mid = midRound(g), charm = mid ? partNear(g, at) : undefined;
    if (mid) g.build = {};
    if (charm?.spec.family === 'charm') { g.build = { pick: charm }; g.message = ''; g.carry = { kind: 'turn', part: charm, from: at, moved: false }; return; }
    if (g.charges <= 0) { g.message = OUT_OF_MOVES; return; }
    const socket = g.table.board.attachmentPoints.filter(s => dist(at, spot(s)) < .06 && !(mid && g.parts.some(p => p.spec.family === 'charm' && p.socks.includes(s)))).sort((a, b) => dist(spot(a), at) - dist(spot(b), at))[0];
    if (socket) g.carry = { kind: 'socket', socket, from: spot(socket) };
  } else if (g.character === 'chester') {
    if (g.charges <= 0) return;
    const cell = cellAt(at), kind = randomPiece(g);
    let dir = 0;
    if (kind === 'pawn') {
      const bottom = cell.row >= rows() / 2;
      cell.row = bottom ? Math.max(cell.row, rows() - 2) : Math.min(cell.row, 1);
      dir = bottom ? -1 : 1;
    }
    const piece: ChessPiece = { kind, ...cell, ...cellCenter(cell.col, cell.row), dir, invulnerable: guard(g), taps: 0, queue: [], wait: 0 };
    g.pieces.push(piece);
    g.charges -= 1;
    g.abilityCooldown = scaled(.6, g.ballTier);
    openMove(g, piece);
  } else if (g.character === 'mina') as(g, 5, () => popBubble(g, at));
  else if (live(g) && g.charges > 0 && !g.caught) {
    const b = ball(g);
    // A Distracted ball drifts your aim.
    g.cue = { angle: Math.atan2(at.y - b.y, at.x - b.x), power: 0, from: at };
  }
}

export function abilityMove(g: Game, at: Point): void {
  g.pointer = at;
  const c = g.carry, moved = c?.kind === 'turn' && c.moved;
  if (!c || c.kind === 'hex') carryTo(g, at);
  else if (!keepsOpen(g, () => carryTo(g, at)) && c.kind === 'turn') c.moved = moved;
  if (g.cue?.from) g.cue.power = clamp(dist(at, g.cue.from) / .3, 0, 1);
}
function carryTo(g: Game, at: Point): void {
  const c = g.carry;
  if (c?.kind === 'hex') { Object.assign(c.hex, at); if (c.part) { c.part.ox = at.x / 1.5 - c.part.socks[0].x; c.part.oy = at.y - c.part.socks[0].y; } }
  if (c?.kind === 'socket') { const to = { x: clamp(at.x, LEFT + .03, RIGHT - .03), y: clamp(at.y, TOP + .02, FLOOR) }; confine(g.shape, to, .03); c.socket.x = to.x / 1.5; c.socket.y = to.y; }
  if (c?.kind === 'turn') {
    if (!c.moved && dist(at, c.from) < .03) return;
    if (c.part.spec.span !== 1 || !canTurn(c.part)) { g.message = 'That Charm does not turn. Right-click it to delete it'; return; }
    if (g.charges <= 0) { g.message = OUT_OF_MOVES; return; }
    const o = spot(c.part); g.message = ''; c.moved = true;
    setHeading(c.part, Math.atan2(at.y - o.y, at.x - o.x) * 180 / Math.PI);
  }
  if (c) syncParts(g);
}

export function abilityUp(g: Game, at: Point): void {
  const c = g.carry;
  abilityMove(g, at);
  if (c) {
    g.carry = undefined;
    if (c.kind === 'hex') {
      // Hexes stay fixed to circle sockets.
      const taken = (s: { x: number; y: number }) => g.hexes.some(h => h !== c.hex && dist(h, spot(s)) < .02) || g.parts.some(p => p !== c.part && p.spec.key !== 'circuit' && p.socks.some(q => q === s));
      const to = g.table.board.attachmentPoints.filter(s => isPermanent(s) && !taken(s)).sort((a, b) => dist(spot(a), at) - dist(spot(b), at))[0];
      if (c.part) { c.part.ox = c.part.oy = 0; if (to) c.part.socks = [to]; syncParts(g); } else if (to) Object.assign(c.hex, spot(to));
      g.hexCharges -= 1;
    } else if (c.kind === 'turn') { if (c.moved) { g.charges -= 1; g.build = {}; } }
    else if (dist({ x: c.socket.x * 1.5, y: c.socket.y }, c.from) > .02) g.charges -= 1;
  }
  if (g.cue?.from) {
    const power = g.cue.power, angle = g.cue.angle + (g.ballStatus.distracted > 0 ? Math.sin(g.time * 3) * .3 : 0);
    g.cue = undefined;
    if (!live(g) || power < .08) return;
    const speed = .5 + power * .9;
    setBall(g, { vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed });
    shoot(g.shots, { ...ball(g), vx: Math.cos(angle) * 1.2, vy: Math.sin(angle) * 1.2, icon: FX.ghost, damage: damage(g), pierce: true, bounce: true, life: 1.6, src: 5, onEnd: s => expire(g, s) });
    g.charges -= 1;
    g.abilityCooldown = scaled(1.5, g.ballTier);
  }
}

export const pieceIcon = (p: ChessPiece) => PIECE_ICONS[p.kind];
