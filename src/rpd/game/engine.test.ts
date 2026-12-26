import { describe, expect, it } from 'vitest';
import { BOSSES, CHARACTERS, ENEMIES, SIDE_WEAPONS, W2_BOSSES, W2_ENEMIES, type CharacterId } from './data';
import { LEVELS, MAX_HEARTS, STEP, choosePath, chooseReward, damageBall, enterRoom, fire, pressClock, pressLaunch, startGame, step, travel, type Config, type Game } from './engine';
import { abilityDown, abilityUp, cellCenter, chessMoves, chooseSquare, openMove, updatePieces } from './abilities';
import { brainOf } from './engine';
import { scaled } from './core';
import { DIRS } from './dungeon';
import { exitAt } from './rooms';
import { ballBounce } from './balls';

const start = (over: Partial<Config> = {}) => startGame({ character: 'randall', main: 0, sides: [null, null], world: 1, level: 1, ...over });
const run = (g: Game, seconds: number) => { for (let i = 0; i < seconds / STEP; i++) step(g); };
const clear = (g: Game) => { g.foes = []; g.ready = false; step(g); };
const launch = (g: Game) => { if (g.ready) pressLaunch(g); for (let i = 0; i < 400 && g.table.ballMode !== 'PLAYFIELD'; i++) step(g); };
const finite = (g: Game) => expect([g.table.ball.x, g.table.ball.y, ...g.foes.flatMap(f => [f.x, f.y, f.hp])].every(Number.isFinite)).toBe(true);

describe('RPD', () => {
  it('has both world rosters, 12 main and 16 side weapons, and a brain for every boss', () => {
    expect([ENEMIES, BOSSES, W2_ENEMIES, W2_BOSSES].map(r => r.length)).toEqual([12, 12, 12, 12]);
    expect(Object.values(CHARACTERS).flatMap(c => c.mains)).toHaveLength(12);
    expect(SIDE_WEAPONS).toHaveLength(16);
    for (const foe of [...BOSSES, ...W2_BOSSES, ...ENEMIES, ...W2_ENEMIES]) expect(brainOf(foe.name), foe.name).toBeDefined();
  });

  it('resets cooldowns and charges with the ball, and clears cracks with a Heart', () => {
    const g = start({ sides: [0, 1] });
    enterRoom(g, 1);
    launch(g);
    g.cooldowns = [1, 1, 1]; g.charges = 0; g.cracks = 2;
    pressLaunch(g);
    expect([g.cooldowns, g.charges, g.cracks, g.hearts]).toEqual([[0, 0, 0], 3, 0, MAX_HEARTS - 1]);
    damageBall(g);
    clear(g); chooseReward(g, { kind: 'ball' }); travel(g, DIRS.find(d => exitAt(g, d) !== undefined)!);
    expect(g.cracks).toBe(1);
  });

  it('lets DM move a socket before the launch', () => {
    const g = start();
    enterRoom(g, 1);
    const socket = g.table.board.attachmentPoints[5];
    abilityDown(g, { x: socket.x * 1.5, y: socket.y });
    abilityUp(g, { x: .4, y: .2 });
    expect([socket.x * 1.5, socket.y].map(v => Number(v.toFixed(2)))).toEqual([.4, .2]);
    expect([g.ready, g.charges]).toEqual([true, 2]);
  });

  it('pauses for a chess move and keeps every piece legal', () => {
    for (let seed = 0; seed < 60; seed++) {
      const g = start({ character: 'chester', seed: `c${seed}` });
      enterRoom(g, 1);
      abilityDown(g, { x: .6, y: .3 });
      expect(g.pieces).toHaveLength(1);
      for (let i = 0; i < 12 && g.chess; i++) {
        const { piece, path } = g.chess;
        const home = chessMoves(g, piece, piece);
        chooseSquare(g, path.length ? { x: piece.x, y: piece.y } : home[0]);
      }
      launch(g); run(g, 2); finite(g);
    }
  });

  it('runs every weapon at Common and Ancient', () => {
    for (const id of Object.keys(CHARACTERS) as CharacterId[]) for (let side = 0; side < SIDE_WEAPONS.length; side++) for (const tier of [0, 5]) {
      const g = start({ character: id, main: side % 3, sides: [side, (side + 7) % 16], tier, seed: `${id}${side}` });
      enterRoom(g, 2);
      for (let i = 0; i < 3; i++) { launch(g); g.hearts = 3; [0, 1, 2].forEach(slot => { g.cooldowns[slot] = 0; fire(g, slot, 2); }); run(g, .7); if (g.phase !== 'fight') break; }
      finite(g);
    }
  });

  it('runs every boss at every pattern level in both worlds', () => {
    for (const world of [1, 2] as const) for (let boss = 0; boss < 12; boss++) for (let level = 1; level <= LEVELS; level++) {
      const g = start({ world, level, seed: `${boss}-${level}` });
      g.bossOrder[level - 1] = boss;
      enterRoom(g, 4);
      for (let i = 0; i < 4; i++) { launch(g); run(g, 2.5); g.hearts = 3; if (g.phase !== 'fight') break; }
      finite(g);
    }
  }, 60_000);

  it('combines Q and E into the diagonal Chess Clock shot', () => {
    const g = start({ character: 'chester', main: 1 });
    enterRoom(g, 1);
    launch(g);
    pressClock(g, 0, -1); pressClock(g, 0, 1);
    run(g, .1);
    const diagonal = g.shots.filter(s => Math.abs(s.vx) > .1 && Math.abs(s.vy) > .1);
    expect(diagonal.length).toBeGreaterThanOrEqual(8);
  });

  it('walks all 8 levels to a win without repeating a boss', () => {
    const g = start({ character: 'paul' });
    const seen: string[] = [];
    for (let level = 1; level <= LEVELS; level++) {
      for (let room = 1; room <= 4; room++) { enterRoom(g, room); if (room > 3) seen.push(g.foes[0].def.name); clear(g); }
      if (level < LEVELS) { chooseReward(g, { kind: 'main' }); choosePath(g, 0); }
    }
    expect([g.phase, new Set(seen).size]).toEqual(['won', LEVELS]);
  });

  it('shortens cooldowns and triggers with each tier', () => {
    const waits = [0, 1, 2, 3, 4, 5].map(tier => scaled(5, tier));
    expect(waits).toEqual([...waits].sort((a, b) => b - a));
    expect(new Set(waits).size).toBe(6);
  });

  it('never lets a Rook slide diagonally, even when redirected mid-slide', () => {
    const g = start({ character: 'chester' });
    enterRoom(g, 1);
    const rook = { kind: 'rook' as const, col: 2, row: 2, ...cellCenter(2, 2), dir: 0, invulnerable: 9, taps: 0, queue: [], wait: 0 };
    g.pieces = [rook];
    for (let turn = 0; turn < 12; turn++) {
      openMove(g, rook);
      const moves = g.chess!.moves;
      chooseSquare(g, moves[(turn * 5) % moves.length]);
      const { a, b } = g.pieces[0].patrol!;
      expect(Math.min(Math.abs(a.x - b.x), Math.abs(a.y - b.y))).toBeLessThan(1e-9);
      for (let i = 0; i < 17 + turn * 3; i++) updatePieces(g, STEP);
    }
  });

  it('rewinds a Knight path to a clicked number and closes on square 1', () => {
    const g = start({ character: 'chester' });
    enterRoom(g, 1);
    const knight = { kind: 'knight' as const, col: 3, row: 2, ...cellCenter(3, 2), dir: 0, invulnerable: 9, taps: 0, queue: [], wait: 0 };
    g.pieces = [knight];
    openMove(g, knight);
    const [two, three, four] = [cellCenter(4, 4), cellCenter(6, 3), cellCenter(5, 1)];
    [two, three, four].forEach(at => chooseSquare(g, at));
    expect(g.chess!.path).toHaveLength(3);
    chooseSquare(g, two);
    expect(g.chess!.path).toEqual([two]);
    // Back to a square a single hop from 1, then click 1 to finish the loop.
    chooseSquare(g, three); chooseSquare(g, four);
    chooseSquare(g, { x: knight.x, y: knight.y });
    expect(g.chess).toBeUndefined();
    expect(knight.queue.at(-1)).toEqual(cellCenter(3, 2));
  });

  it('keeps the Event Horizon Disc on the table through a ball reset', () => {
    const g = start({ sides: [14, null], tier: 2 });
    enterRoom(g, 1);
    launch(g); run(g, .5);
    const disc = g.disc;
    expect(disc).toBeDefined();
    pressLaunch(g); run(g, .5);
    expect(g.disc).toBe(disc);
  });

  it('throws a Volatile ball away from what it bounced off', () => {
    const g = start({ ball: 13 });
    enterRoom(g, 1);
    launch(g);
    Object.assign(g.table.ball, { x: .4, y: .3, vx: 0, vy: 0 });
    for (let i = 0; i < 7; i++) ballBounce(g, { x: .8, y: .3 }, 'charm');
    expect(g.table.ball.vx).toBeLessThan(0);
  });

  it('stops enemy shots at the cabinet walls', () => {
    const g = start();
    enterRoom(g, 1);
    g.bullets.push({ x: 1.3, y: .3, vx: 2, vy: 0, r: .02, life: 5, icon: '26AB', damage: 0, type: 'Void', hit: new Set() });
    run(g, .1);
    expect(g.bullets.some(s => s.x > 1.32)).toBe(false);
  });
});
