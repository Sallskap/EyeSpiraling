import { describe, expect, it } from 'vitest';
import { ball, live, setBall } from './core';
import { enterRoom, startGame, step, type Game } from './engine';
import { CHARMS, addPart, buildDown, buildMove, buildUp, choosePart } from './parts';
import { SEALS, shutIn } from './seal';
import { EDGES, type Shape } from './shape';

const room = (character: 'randall' | 'chester' = 'chester'): Game => { const g = startGame({ character, main: 0, sides: [null, null], world: 1, level: 1, seed: 'seal' }); enterRoom(g, 1); g.parts = []; g.shape = 'square'; g.table.board.floors[1].splice(0); g.table.board.attachmentPoints.splice(0); g.foes = []; g.free = true; g.message = ''; return g; };
const socket = (g: Game, x: number, y: number) => g.table.board.addAttachmentPoint(x / 1.5, y)!;
const stretch = (g: Game, key: string, x1: number, y1: number, x2: number, y2: number) => { socket(g, x1, y1); socket(g, x2, y2); choosePart(g, key); buildDown(g, { x: x1, y: y1 }); buildDown(g, { x: x2, y: y2 }); };

describe('a way down', () => {
  it('will not take a band, ramp or net from wall to wall, and keeps it in your hand', () => {
    for (const key of ['band', 'ramp', 'net']) {
      const g = room(); g.free = false; g.supply[key] = 1;
      stretch(g, key, .19, .575, 1.28, .57);
      expect([key, g.parts.length, g.message, g.supply[key]]).toEqual([key, 0, SEALS, 1]);
      socket(g, 1.05, .5); buildDown(g, { x: 1.05, y: .5 });
      expect([key, g.parts.length, g.supply[key]]).toEqual([key, 1, 0]);
    }
  });
  it('lets the ball through what it lets you wire across: lasers, rails and circuits', () => { for (const key of ['laser', 'rail', 'circuit']) { const g = room(); stretch(g, key, .19, .575, 1.28, .57); expect([key, g.parts.length]).toEqual([key, 1]); } });
  it('sees two short bands that close a room together', () => {
    const g = room(); stretch(g, 'band', .19, .5, .74, .5); expect(g.parts).toHaveLength(1);
    g.build = {}; stretch(g, 'band', .8, .5, 1.28, .5); expect(g.parts).toHaveLength(1); expect(g.message).toBe(SEALS);
  });
  it('stops an end, or a socket under it, from being dragged shut', () => {
    const g = room(); stretch(g, 'band', .19, .5, 1, .5); const p = g.parts[0]; g.build = { pick: p };
    buildDown(g, { x: 1, y: .5 }); expect(g.build.drag).toBeTruthy();
    for (let x = 1; x <= 1.29; x += .02) buildMove(g, { x, y: .5 }); buildUp(g, { x: 1.29, y: .5 });
    expect(shutIn(g)).toBeLessThan(.04); expect(p.socks[1].x * 1.5).toBeGreaterThan(1); expect(g.message).toBe(SEALS);
  });
  it('cannot be walked shut a little at a time', () => {
    const g = room(); stretch(g, 'band', .19, .11, 1.28, .11); expect(g.parts).toHaveLength(1); const p = g.parts[0];
    for (let y = .11; y < .55; y += .01) for (const i of [0, 1]) { const from = { x: p.socks[i].x * 1.5, y: p.socks[i].y }; g.build = { pick: p }; buildDown(g, from); buildMove(g, { x: from.x, y: from.y + .021 }); buildUp(g, { x: from.x, y: from.y + .021 }); }
    expect(shutIn(g)).toBeLessThan(.041);
  });
  it('leaves every room shape open with nothing in it, and shuts none for one short Charm', () => {
    for (const shape of Object.keys(EDGES) as Shape[]) { const g = room(); g.shape = shape; expect([shape, shutIn(g) < .12]).toEqual([shape, true]); }
    for (const spec of CHARMS.filter(s => s.span === 1)) for (const [x, y] of [[.2, .2], [.735, .34], [1.27, .55], [.6, .69]]) { const g = room(); addPart(g, spec.key, [socket(g, x, y)], true); expect([spec.key, x, shutIn(g) < .04]).toEqual([spec.key, x, true]); }
  });
  it('is right about the ball: it drops past a band that is allowed', () => {
    const g = room(); stretch(g, 'band', .19, .5, 1.05, .56); expect(g.parts).toHaveLength(1);
    g.ready = false; g.table.ballMode = 'PLAYFIELD'; setBall(g, { x: 1.2, y: .2, vx: 0, vy: 0 });
    let low = 0; for (let n = 0; n < 400 && live(g); n += 1) { step(g, 1 / 60); low = Math.max(low, ball(g).y); }
    expect(low).toBeGreaterThan(.65);
  });
});
