import { describe, expect, it } from 'vitest';
import { enterRoom, pressLaunch, setBall, startGame, step, type Game } from './engine';
import { abilityDown, abilityMove, abilityUp } from './abilities';
import { addPart, at, heading, ringAct, ringNow, stockOf } from './parts';

const room = (character: 'randall' | 'paul' = 'randall'): Game => {
  const g = startGame({ character, main: 0, sides: [null, null], world: 1, level: 1, seed: 'dm', free: false }); enterRoom(g, 1);
  g.parts = []; g.table.board.floors[1].splice(0); g.foes = g.foes.slice(0, 1); g.invulnerable = 1e6; Object.assign(g.foes[0], { x: 1.25, y: .12, hp: 1e9, maxHp: 1e9, timer: 1e9 });
  pressLaunch(g); for (let i = 0; i < 600 && g.table.ballMode !== 'PLAYFIELD'; i += 1) step(g);
  setBall(g, { x: 1.2, y: .3, vx: 0, vy: 0 }); return g;
};
const put = (g: Game, key: string, x = .4, y = .35, mine = true) => addPart(g, key, [g.table.board.addAttachmentPoint(x, y)!], mine);
const drag = (g: Game, from: { x: number; y: number }, to: { x: number; y: number }) => { abilityDown(g, from); abilityMove(g, to); abilityUp(g, to); };

describe('DM while the ball is out', () => {
  it('turns a Charm toward the pointer without moving it, for one move', () => {
    const g = room(), p = put(g, 'flipper'), o = at(p), had = g.charges;
    drag(g, o, { x: o.x, y: o.y + .1 });
    expect(heading(p)).toBe(90); expect(at(p)).toEqual(o); expect(g.charges).toBe(had - 1); expect(g.build.pick).toBeUndefined();
  });
  it('deletes a Charm from its ring, and yours goes back in the box', () => {
    const g = room(), p = put(g, 'bumper'), had = g.charges, stock = stockOf(g, 'bumper');
    drag(g, at(p), at(p)); expect(g.build.pick).toBe(p); expect(ringNow(g)).toEqual(['remove']); expect(g.charges).toBe(had);
    ringAct(g, 'size'); expect(g.parts).toContain(p);
    ringAct(g, 'remove'); expect(g.parts).not.toContain(p); expect(g.charges).toBe(had - 1); expect(stockOf(g, 'bumper')).toBe(stock + 1);
    const q = put(g, 'kicker'); drag(g, at(q), at(q)); expect(ringNow(g)).toEqual(['flip', 'remove']);
  });
  it('still moves empty sockets, and says so when it is out of moves', () => {
    const g = room(), s = g.table.board.addAttachmentPoint(.4, .35)!, p = put(g, 'flipper', .6, .35);
    drag(g, at(s), { x: .5, y: .45 }); expect(at(s).x).toBeCloseTo(.5);
    g.charges = 0; const was = heading(p); g.message = ''; drag(g, at(p), { x: at(p).x, y: at(p).y + .1 });
    expect(heading(p)).toBe(was); expect(g.message).toContain('out of moves');
    drag(g, at(p), at(p)); ringAct(g, 'remove'); expect(g.parts).toContain(p); expect(g.charges).toBe(0);
  });
  it('is only for Randall', () => { const g = room('paul'), p = put(g, 'bumper'); g.build = { pick: p }; expect(ringNow(g)).toEqual([]); ringAct(g, 'remove'); expect(g.parts).toContain(p); });
});
