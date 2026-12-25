import { describe, expect, it } from 'vitest';
import { enterRoom, startGame, type Game } from './engine';
import { PARTS, addPart, at, buildDown, buildMove, buildUp, canTurn, handleAt, heading, ringAct, span, syncParts, type Part } from './parts';
import { pinballPartFlipperSegment } from '../../mechanics/PinballBoard';

const room = (): Game => { const g = startGame({ character: 'randall', main: 0, sides: [null, null], world: 1, level: 1, seed: 'pit' }); enterRoom(g, 1); g.parts = []; g.table.board.floors[1].splice(0); return g; };
const put = (g: Game, key: string, y: number): Part => { const s = g.table.board.addAttachmentPoint(.5, y)!; return addPart(g, key, [s], true); };
const turnTo = (g: Game, p: Part, deg: number) => {
  g.build = { pick: p }; buildDown(g, handleAt(p)); expect(g.build.drag?.turn).toBe(p);
  const o = at(p), a = deg * Math.PI / 180, to = { x: o.x + Math.cos(a) * .115, y: o.y + Math.sin(a) * .115 }; buildMove(g, to); buildUp(g, to);
};
const ends = (p: Part, k = 0) => { if (!p.shared?.flipperSide) return span(p); const s = pinballPartFlipperSegment(p.shared, k)!; return [{ x: s[0] * 1.5, y: s[1] }, { x: s[2] * 1.5, y: s[3] }]; };
const turning = PARTS.filter(s => s.turns && s.span === 1 && s.key !== 'sweeper');

describe('turning parts', () => {
  it('keeps one length at every angle and through the whole swing', () => {
    for (const spec of turning) for (const flip of [false, true]) {
      const g = room(), p = put(g, spec.key, .35); if (!canTurn(p) || !span(p)) continue;
      if (flip) { g.build = { pick: p }; ringAct(g, 'flip'); }
      const seen = new Set<string>();
      for (let deg = 0; deg < 360; deg += 15) { turnTo(g, p, deg); expect(heading(p)).toBe(deg); for (const k of [0, .5, 1]) { const [a, z] = ends(p, k)!; seen.add(Math.hypot(a.x - z.x, a.y - z.y).toFixed(3)); } }
      expect([spec.key, seen.size]).toEqual([spec.key, 1]);
    }
  });
  it('never lets one hang into the pit, however it is turned, flipped, resized or moved', () => {
    const low = (p: Part) => Math.max(...[0, .3, .6, 1].flatMap(k => (ends(p, k) ?? []).map(e => e.y)));
    let stopped = 0;
    for (const spec of turning) {
      const g = room(), p = put(g, spec.key, .7); if (!span(p)) continue;
      for (const act of ['none', 'flip', 'size', 'flip'] as const) {
        if (act === 'flip' || act === 'size' && spec.key === 'flipper') { g.build = { pick: p }; ringAct(g, act); expect(low(p)).toBeLessThanOrEqual(.7651); }
        for (let deg = 0; deg < 360; deg += 10) { turnTo(g, p, deg); expect([spec.key, low(p) <= .7651]).toEqual([spec.key, true]); if (heading(p) !== deg) stopped += 1; }
      }
    }
    expect(stopped).toBeGreaterThan(20);
    const g = room(), p = put(g, 'flipper', .35); turnTo(g, p, 60); expect(heading(p)).toBe(60);
    p.socks[0].y = .7; syncParts(g); expect(low(p)).toBeLessThanOrEqual(.7651);
  });
  it('puts the handle on the side the flipper points, for A and D alike', () => {
    const g = room(), p = put(g, 'flipper', .35);
    for (let n = 0; n < 2; n += 1) { const [a, z] = ends(p)!, h = handleAt(p); expect((z.x - a.x) * (h.x - a.x)).toBeGreaterThan(0); g.build = { pick: p }; ringAct(g, 'flip'); }
    turnTo(g, p, 330); g.build = { pick: p }; ringAct(g, 'flip'); expect(heading(p)).toBe(210);
    const [, rest] = ends(p)!, [, up] = ends(p, 1)!; expect(up.y).toBeLessThan(rest.y);
  });
});
