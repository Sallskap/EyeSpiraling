import { describe, expect, it } from 'vitest';
import { STEP, enterRoom, pressLaunch, setBall, startGame, step, type Game } from './engine';
import type { Drop } from './drops';

const loot: Drop = { kind: 'ball', id: 0 };
const room = (): Game => {
  const g = startGame({ character: 'randall', main: 0, sides: [null, null], world: 1, level: 1, seed: 'knock' }); enterRoom(g, 1);
  g.parts = []; g.table.board.floors[1].splice(0); g.foes = g.foes.slice(0, 1); Object.assign(g.foes[0], { x: 1.25, y: .12, hp: 1e6, maxHp: 1e6, timer: 1e6 }); g.invulnerable = 99;
  pressLaunch(g); for (let i = 0; i < 400 && g.table.ballMode !== 'PLAYFIELD'; i += 1) step(g);
  return g;
};
const run = (g: Game, s: number) => { for (let i = 0; i < s / STEP; i += 1) { setBall(g, { x: 1.2, y: .3, vx: 0, vy: 0 }); step(g); } };
const gap = (g: Game) => { const p = g.pickups.filter(q => q.loot); return Math.min(...p.flatMap((a, i) => p.slice(i + 1).map(b => Math.hypot(a.x - b.x, a.y - b.y)))); };

describe('drops on the board', () => {
  it('bounce back when they meet', () => {
    const g = room(); g.pickups = [{ x: .4, y: .4, vx: .3, vy: 0, value: 1, loot }, { x: .5, y: .4, vx: -.3, vy: 0, value: 1, loot }];
    run(g, .3); expect(g.pickups[0].vx).toBeLessThan(-.05); expect(g.pickups[1].vx).toBeGreaterThan(.05);
  });
  it('spread out from one spot, even in the corner, and stay on the table', () => {
    for (const x of [.4, .15, .7]) {
      const g = room(); g.pickups = Array.from({ length: 5 }, () => ({ x, y: .7, vx: 0, vy: 0, value: 1, loot }));
      run(g, 3); expect(g.pickups).toHaveLength(5); expect(gap(g)).toBeGreaterThan(.05);
      for (const p of g.pickups) { expect(p.x).toBeGreaterThanOrEqual(.15); expect(p.y).toBeLessThanOrEqual(.74); }
    }
  });
});
