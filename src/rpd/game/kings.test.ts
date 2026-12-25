import { describe, expect, it } from 'vitest';
import { STEP, enterRoom, fire, pressLaunch, setBall, spawnFoe, startGame, step, type Game } from './engine';
import { FLOOR, TOP, W2_ENEMIES } from './data';
import { inside, type Shape } from './shape';

const room = (tier: number, shape: Shape = 'square'): Game => {
  const g = startGame({ character: 'chester', main: 2, sides: [null, null], world: 1, level: 1, seed: 'kings', free: true }); enterRoom(g, 1); g.main.tier = tier;
  g.parts = []; g.table.board.floors[1].splice(0); g.foes = []; g.shape = shape; g.invulnerable = 1e6; spawnFoe(g, W2_ENEMIES[0], .3, .12); Object.assign(g.foes[0], { hp: 1e9, maxHp: 1e9, timer: 1e9 });
  pressLaunch(g); for (let i = 0; i < 600 && g.table.ballMode !== 'PLAYFIELD'; i += 1) step(g);
  return g;
};
const run = (g: Game, s: number, each = () => {}) => { for (let i = 0; i < s / STEP; i += 1) { setBall(g, { x: 1, y: .4, vx: 0, vy: 0 }); step(g); each(); } };
const call = (g: Game) => { g.cooldowns[0] = 0; setBall(g, { x: 1, y: .4, vx: 0, vy: 0 }); expect(fire(g, 0)).toBe(true); };
const kings = (g: Game) => g.minions.filter(m => m.kind === 'king');

describe('The Weighted King', () => {
  it('turns round at each end of the board at Ancient, on every outline', () => {
    for (const shape of ['square', 'triangle', 'pentagon'] as const) {
      const g = room(5, shape); call(g); const king = kings(g)[0]; let turns = 0, dir = king.dir, low = 1, high = 0;
      run(g, 20, () => { if (king.dir !== dir) { turns += 1; dir = king.dir; } low = Math.min(low, king.y); high = Math.max(high, king.y); expect(inside(shape, king, 0)).toBe(true); });
      expect(kings(g)).toEqual([king]); expect(turns).toBeGreaterThan(4); expect(low).toBeGreaterThanOrEqual(TOP); expect(high).toBeLessThanOrEqual(FLOOR); expect(high - low).toBeGreaterThan(.15);
    }
  });
  it('keeps three at most, the newest ones', () => {
    const g = room(5), seen = [] as unknown[];
    for (let n = 0; n < 5; n += 1) { call(g); seen.push(kings(g).at(-1)); run(g, .5); expect(kings(g)).toHaveLength(Math.min(3, n + 1)); }
    expect(kings(g)).toEqual(seen.slice(-3));
    enterRoom(g, 2); expect(kings(g)).toHaveLength(0);
  });
  it('still walks off the end below Ancient', () => { const g = room(4); call(g); run(g, 5); expect(kings(g)).toHaveLength(0); });
});
