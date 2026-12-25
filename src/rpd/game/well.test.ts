import { describe, expect, it } from 'vitest';
import { KIND } from './dungeon';
import { STEP, ball, enterRoom, pressLaunch, setBall, startGame, step, type Game } from './engine';
import { addPart, at } from './parts';
import { wellWarp } from './rooms';

const game = (seed: string): Game => startGame({ character: 'randall', main: 0, sides: [null, null], world: 1, level: 1, seed });

describe('a Gravity Well letting go', () => {
  it('sends you on from a quiet room, often into an active room or a Hidden Room', () => {
    let active = 0, hidden = 0;
    for (let n = 0; n < 300; n += 1) {
      const g = game(`calm-${n}`), from = g.here.id;
      expect(wellWarp(g)).toBe(true);
      expect(g.here.id).not.toBe(from); expect(['boss', 'greedy']).not.toContain(g.here.kind);
      if (g.here.kind === 'hidden') hidden += 1; else if (!KIND[g.here.kind].safe) { active += 1; expect(g.phase).toBe('fight'); }
    }
    expect(active).toBeGreaterThan(150); expect(hidden).toBeGreaterThan(45); expect(active + hidden).toBeLessThan(300);
  });
  it('mostly throws the ball mid-fight, and a fight you are pulled out of waits for you', () => {
    let left = 0;
    for (let n = 0; n < 300; n += 1) {
      const g = game(`fight-${n}`); enterRoom(g, 1); const from = g.here, foes = g.foes.length; setBall(g, { x: .4, y: .5, vx: 0, vy: 0 });
      if (wellWarp(g)) { left += 1; expect(from.cleared).toBe(false); expect((from.frozen as { foes: unknown[] }).foes).toHaveLength(foes); }
      else { expect(g.here).toBe(from); expect(Math.hypot(ball(g).vx, ball(g).vy)).toBeGreaterThan(.3); }
    }
    expect(left).toBeGreaterThan(45); expect(left).toBeLessThan(105);
  });
  it('never pulls you out of a boss fight, and copes with a level that has no Hidden Rooms', () => {
    for (let n = 0; n < 60; n += 1) { const g = game(`boss-${n}`); enterRoom(g, 4); expect(wellWarp(g)).toBe(false); expect(g.here.kind).toBe('boss'); }
    for (let n = 0; n < 60; n += 1) { const g = game(`none-${n}`); g.dungeon.nodes.forEach(node => { if (node.kind === 'hidden') node.kind = 'event'; }); expect(wellWarp(g)).toBe(true); }
  });
});

describe('a ball held by a Gravity Well', () => {
  it('is let go after 4 seconds in a fight too', () => {
    const g = game('held'); enterRoom(g, 1); const from = g.here;
    g.parts = []; g.table.board.floors[1].splice(0); g.invulnerable = 99; g.foes = g.foes.slice(0, 1); Object.assign(g.foes[0], { x: 1.2, y: .14, hp: 1e6, maxHp: 1e6, timer: 1e6 });
    pressLaunch(g); for (let i = 0; i < 400 && g.table.ballMode !== 'PLAYFIELD'; i += 1) step(g);
    const well = addPart(g, 'well', [g.table.board.attachmentPoints[0]!], true), spot = at(well);
    let freed = 0;
    for (let i = 0; i < 6 / STEP && !freed; i += 1) { setBall(g, { ...spot, vx: 0, vy: 0 }); step(g); if (g.here !== from || Math.hypot(ball(g).x - spot.x, ball(g).y - spot.y) > .05) freed = i * STEP; }
    expect(freed).toBeGreaterThan(3.8); expect(freed).toBeLessThan(4.3);
  });
});
