import { describe, expect, it } from 'vitest';
import { BALLS } from './data';
import { CLING } from './balls';
import { STEP, ball, enterRoom, pressLaunch, setBall, startGame, step, type Game } from './engine';
import { addPart, at } from './parts';

const room = (tier: number): Game => {
  const g = startGame({ character: 'paul', main: 0, sides: [null, null], world: 1, level: 1, seed: 'ooze' }); enterRoom(g, 1); g.ball = BALLS.findIndex(b => b.name === 'Ooze'); g.ballTier = tier;
  g.parts = []; g.table.board.floors[1].splice(0); g.foes = g.foes.slice(0, 1); g.invulnerable = 1e6; Object.assign(g.foes[0], { x: 1.25, y: .5, hp: 1e9, maxHp: 1e9, timer: 1e9 });
  pressLaunch(g); for (let i = 0; i < 900 && g.table.ballMode !== 'PLAYFIELD'; i += 1) step(g);
  g.ballState = {}; return g;
};
/** Seconds spent still, and the speed it leaves with. */
const stuck = (g: Game, s = 2) => { let still = 0, after = 0, out = 0; for (let i = 0; i < s / STEP; i += 1) { step(g); const v = Math.hypot(ball(g).vx, ball(g).vy); if (v < .06) still += STEP; else if (still && !after) { after = v; out = ball(g).vx; } } return { still, after, out }; };

describe('Ooze', () => {
  it('holds on to a wall longer every tier, then springs off the way it was bouncing', () => {
    const list = CLING.map((_, tier) => { const g = room(tier); setBall(g, { x: .3, y: .3, vx: -.6, vy: 0 }); const r = stuck(g, CLING[tier] + .45); expect(r.out).toBeGreaterThan(.3); expect(r.after).toBeGreaterThan(.3); return r.still; });
    list.forEach((s, tier) => expect(Math.abs(s - CLING[tier])).toBeLessThan(.05)); expect(list.every((s, i) => !i || s > list[i - 1] + .05)).toBe(true);
  });
  it('clings to a Bumper without scoring it over and over', () => {
    const g = room(3), p = addPart(g, 'bumper', [g.table.board.addAttachmentPoint(.4, .3)!], true); step(g); const before = g.table.score;
    setBall(g, { x: at(p).x - .15, y: .3, vx: .6, vy: 0 }); const r = stuck(g, .8); expect(r.still).toBeGreaterThan(.4); expect(g.table.score - before).toBeLessThanOrEqual(p.spec.points! * 2);
  });
  it('lets go at once when something stronger takes the ball', () => {
    const g = room(5); setBall(g, { x: .2, y: .3, vx: -.6, vy: 0 }); for (let i = 0; i < 200 && !(g.ballState.held > 0); i += 1) step(g); expect(g.ballState.held).toBe(1);
    setBall(g, { vx: .9, vy: -.4 }); step(g); step(g); expect(ball(g).vx).toBeGreaterThan(.7);
  });
  it('and every other ball count a wall hit on a square board', () => {
    for (const [x, y, vx, vy] of [[.3, .3, -.6, 0], [1.2, .3, .6, 0], [.7, .2, 0, -.9]]) { const g = room(0); g.ball = 0; g.foes = g.foes.map(f => Object.assign(f, { x: .7, y: .55 })); setBall(g, { x, y, vx, vy }); for (let i = 0; i < .4 / STEP; i += 1) step(g); expect(g.ballState.bounces).toBe(1); if (vx) expect(ball(g).vx / -vx).toBeCloseTo(.55, 1); else expect(ball(g).vy).toBeGreaterThan(.4); }
  });
  it('never gets stuck for good', () => {
    for (const tier of [0, 5]) { const g = room(tier); let still = 0, worst = 0; for (let i = 0; i < 40 / STEP && !g.ready; i += 1) { if (ball(g).y > .75) setBall(g, { y: .7, vy: -1 }); step(g); still = Math.hypot(ball(g).vx, ball(g).vy) < .06 ? still + STEP : 0; worst = Math.max(worst, still); } expect(worst).toBeLessThan(2.2); }
  });
});
