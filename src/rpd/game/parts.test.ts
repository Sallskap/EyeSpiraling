import { describe, expect, it } from 'vitest';
import { STEP, enterRoom, pressLaunch, startGame, step, setBall, ball, type Config, type Game } from './engine';
import { CHARMS, HEXES, PARTS, addPart, at, buildDown, buildMove, buildUp, building, choosePart, fits, handleAt, hazards, heading, isPermanent, partSpec, proc, removeSocket, ringAct, ringActions } from './parts';
import { abilityDown, abilityUp, cellCenter, chooseSquare, openMove, updatePieces } from './abilities';
import { PinballBoard } from '../../mechanics/PinballBoard';
import { BALLS } from './data';
import { expire } from './balls';

const room = (over: Partial<Config> = {}): Game => {
  const g = startGame({ character: 'randall', main: 0, sides: [null, null], world: 1, level: 1, seed: 'p', ...over });
  enterRoom(g, 1);
  g.table.board.floors[1].splice(0);
  // A fixed eleven-socket layout, so each part meets the ball from a known angle.
  g.table.board.attachmentPoints.splice(0, 99, ...new PinballBoard().attachmentPoints.map(s => ({ ...s, id: 1000 + s.id })));
  Object.assign(g, { parts: [], foes: [g.foes[0]] });
  Object.assign(g.foes[0], { x: 1.2, y: .14, hp: 1e6, maxHp: 1e6, timer: 1e6, def: { ...g.foes[0].def, anchored: true } });
  return g;
};
const socket = (g: Game, i: number) => g.table.board.attachmentPoints[i];
const launch = (g: Game) => { if (g.ready) pressLaunch(g); for (let i = 0; i < 400 && g.table.ballMode !== 'PLAYFIELD'; i++) step(g); };
const run = (g: Game, s: number, each?: () => void) => { for (let i = 0; i < s / STEP; i++) { step(g); each?.(); } };
/** Put one part mid-board and throw the ball at it. K is the lowest centre socket, C sits above it. */
function thrown(key: string, v: { x?: number; y?: number; vx: number; vy: number }, rot = 0): { g: Game; p: ReturnType<typeof addPart> } {
  const g = room();
  const spec = partSpec(key), a = socket(g, 2);
  const p = addPart(g, key, spec.span === 2 ? [a, socket(g, 4)] : [a], true);
  p.rot = rot;
  launch(g);
  const o = at(p);
  setBall(g, { x: o.x + (v.x ?? 0), y: o.y + (v.y ?? 0), vx: v.vx, vy: v.vy });
  return { g, p };
}
const down = { y: -.12, vx: 0, vy: .6 };

describe('RPD Charms and Hexes', () => {
  it('has 23 of each with unique keys', () => {
    expect([CHARMS.length, HEXES.length, new Set(PARTS.map(p => p.key)).size]).toEqual([23, 23, 46]);
  });

  it('scores or acts when the ball meets each Charm', () => {
    const effects: Record<string, (g: Game) => boolean> = {
      bumper: g => g.score >= 500, gate: g => g.score >= 250, flipper: g => g.score >= 200, kicker: g => g.score >= 150, speed: g => g.cooldowns !== undefined && g.parts[0].at > 0, pad: g => g.parts[0].at > 0,
      catch: g => g.caught?.spec.key === 'catch', arch: g => g.combo === 3, repair: g => g.shield === 1, rebound: g => g.score >= 150, targets: g => g.parts[0].down.some(Boolean),
      spirit: g => g.echoes.length > 0, spring: g => Math.abs(ball(g).vx) > .5, saver: g => g.parts[0].hits < 2, rail: g => g.score >= 100, band: g => g.score >= 200, ramp: g => g.score >= 50, laser: g => g.score >= 150, net: g => ball(g).vy < -.5, ladder: g => g.landing,
    };
    for (const spec of CHARMS) {
      if (['mount', 'circuit', 'oneway'].includes(spec.key)) continue;
      const { g } = thrown(spec.key, down);
      let done = false;
      for (let i = 0; i < 90 && !done; i++) { step(g); done = effects[spec.key](g); }
      expect(done, spec.name).toBe(true);
    }
  });

  it('One-Way Gate lets the ball up, then holds it from above', () => {
    const { g, p } = thrown('oneway', { y: .1, vx: 0, vy: -.9 });
    run(g, .25);
    expect(p.armed).toBe(true);
    expect(ball(g).y).toBeLessThan(at(p).y);
    setBall(g, { x: at(p).x, y: at(p).y - .1, vx: 0, vy: .4 });
    let lowest = 0; run(g, .5, () => { lowest = Math.max(lowest, ball(g).y); });
    expect(lowest).toBeLessThan(at(p).y);
  });

  it('pings every Charm on a Circuit Link, up to three', () => {
    const { g, p } = thrown('bumper', down);
    const other = addPart(g, 'laser', [socket(g, 0), socket(g, 1)], true), third = addPart(g, 'arch', [socket(g, 10)], true);
    addPart(g, 'circuit', [p.socks[0], socket(g, 0), socket(g, 10)], true);
    run(g, .4);
    expect(other.flash + third.flash).toBeGreaterThan(0);
    expect(g.score).toBeGreaterThanOrEqual(600);
  });

  it('Combo Arch doubles the next three hits', () => {
    const { g, p } = thrown('bumper', { y: -.3, vx: 0, vy: 0 });
    g.combo = 3;
    proc(g, p);
    expect([g.score, g.combo]).toEqual([1000, 2]);
  });

  it('each Hex does its harm', () => {
    const slow = (g: Game) => Math.hypot(ball(g).vx, ball(g).vy);
    const effects: Record<string, (g: Game) => boolean> = {
      drain: g => g.hearts === 2, cursed: g => g.score < 5000, piston: g => g.score < 5000, sludge: g => slow(g) < .45, jam: g => slow(g) < .2, spike: g => g.cracks === 1,
      sweeper: g => g.parts[0].at > 0, toll: g => g.score <= 4700, fragile: g => g.parts[0]?.hits < 2, lead: g => g.heavy > 0, mirror: g => ball(g).vy > .7, glue: g => g.parts[0].armed, fence: g => g.cracks === 1, debt: g => g.score <= 4800, null: g => g.parts[0].flash > 0, tape: g => (g.parts[0]?.hits ?? 0) < 3,
    };
    for (const [key, ok] of Object.entries(effects)) {
      const { g, p } = thrown(key, down);
      g.score = 5000;
      if (key === 'mirror') p.rot = -Math.PI / 2; // arrow up, so it fires down
      let done = false;
      for (let i = 0; i < 90 && !done; i++) { step(g); done = ok(g); }
      expect(done, key).toBe(true);
    }
  });

  it('Gravity Well, Fan, Field, Miswarp and Vortex move the ball as described', () => {
    let t = thrown('well', { x: .15, vx: 0, vy: 0 }); run(t.g, .2); expect(ball(t.g).vx).toBeLessThan(-.1);
    t = thrown('fan', { y: -.1, vx: 0, vy: 0 }, -Math.PI / 2); run(t.g, .2); expect(ball(t.g).vy).toBeLessThan(0);
    t = thrown('field', { y: -.05, vx: 0, vy: 0 }, 0); run(t.g, .2); expect(ball(t.g).vx).toBeGreaterThan(.1);
    const g = room(), warp = addPart(g, 'miswarp', [socket(g, 3), socket(g, 1)], true); launch(g);
    setBall(g, { ...at(warp.socks[0]), vx: 0, vy: .5 }); run(g, .03);
    expect(Math.hypot(ball(g).x - at(warp.socks[1]).x, ball(g).y - at(warp.socks[1]).y)).toBeLessThan(.12);
    const h = room(), tube = addPart(h, 'vortex', [socket(h, 3), socket(h, 1)], true); launch(h);
    setBall(h, { ...at(tube.socks[0]), vx: 0, vy: 0 });
    let nearest = 9; run(h, 1.5, () => { nearest = Math.min(nearest, Math.hypot(ball(h).x - at(tube.socks[1]).x, ball(h).y - at(tube.socks[1]).y)); });
    expect(nearest).toBeLessThan(.02);
  });

  it('a Crusher Gate opens and closes, and a Null Zone mutes Charms', () => {
    const { g, p } = thrown('bumper', { y: -.08, vx: 0, vy: 0 });
    addPart(g, 'null', [socket(g, 10)], true);
    setBall(g, { x: at(socket(g, 10)).x, y: at(socket(g, 10)).y - .06, vx: 0, vy: 0 });
    step(g); step(g);
    expect([p.muted, p.shared!.placed]).toEqual([true, false]);
  });

  it('lets everyone build before launch, but only DM moves permanent sockets and hazards', () => {
    for (const character of ['randall', 'chester', 'paul', 'mina'] as const) {
      const g = room({ character });
      expect(building(g)).toBe(true);
      choosePart(g, 'bumper'); buildDown(g, at(socket(g, 0)));
      expect(g.parts).toHaveLength(1);
      // A personal socket goes in open space, holds a Charm and can be dragged.
      choosePart(g, 'socket'); buildDown(g, { x: .3, y: .15 });
      const mine = g.table.board.attachmentPoints.at(-1)!;
      expect(isPermanent(mine)).toBe(false);
      expect([fits(g, partSpec('speed'), mine), fits(g, partSpec('spike'), mine)]).toEqual([true, false]);
      choosePart(g, 'socket');
      buildDown(g, at(mine)); buildMove(g, { x: .4, y: .15 }); buildUp(g, { x: .4, y: .15 });
      expect(mine.x * 1.5).toBeCloseTo(.4);
      // Permanent sockets and hazards stay put for a left-drag.
      const fixed = socket(g, 5), was = at(fixed);
      buildDown(g, was); buildMove(g, { x: .8, y: .2 }); buildUp(g, { x: .8, y: .2 });
      expect(at(fixed)).toEqual(was);
      const hex = addPart(g, 'spike', [socket(g, 6)], false), spot = at(hex);
      expect(ringActions(hex)).toEqual([]);
      buildDown(g, spot); buildMove(g, at(socket(g, 7))); buildUp(g, at(socket(g, 7)));
      expect(hex.socks[0]).toBe(socket(g, 6));
      if (character === 'randall') {
        abilityDown(g, spot); abilityUp(g, at(socket(g, 7)));
        expect([hex.socks[0] === socket(g, 7), g.hexCharges]).toEqual([true, 2]);
      }
      removeSocket(g, mine);
      expect(g.table.board.attachmentPoints).toHaveLength(11);
      launch(g);
      expect(building(g)).toBe(false);
    }
  });

  it('turns, flips, resizes and removes from the ring, and places two-socket parts', () => {
    const g = room();
    choosePart(g, 'flipper'); buildDown(g, at(socket(g, 0)));
    ringAct(g, 'flip'); ringAct(g, 'size');
    expect(g.parts[0].shared!.type).toBe('FLIPPER_RIGHT_SMALL');
    // Drag the handle: any whole degree, or 15 degree steps while snapping.
    const pad = g.parts[0], o = at(pad);
    buildDown(g, handleAt(pad));
    const to = (deg: number) => ({ x: o.x + Math.cos(deg * Math.PI / 180) * .2, y: o.y + Math.sin(deg * Math.PI / 180) * .2 });
    buildMove(g, to(37)); expect([heading(pad), pad.shared!.rotationDeg]).toEqual([37, 217]);
    buildMove(g, to(37), true); expect(heading(pad)).toBe(30);
    buildUp(g, to(30));
    ringAct(g, 'remove');
    expect([g.parts.length, g.table.board.floors[1].length]).toEqual([0, 0]);
    choosePart(g, 'laser'); buildDown(g, at(socket(g, 0))); buildDown(g, at(socket(g, 1)));
    expect(g.parts[0].socks).toHaveLength(2);
  });

  it('Magnetic Catch reopens building and Space fires the ball', () => {
    const { g } = thrown('catch', down);
    run(g, .5);
    expect([building(g), g.hearts]).toEqual([true, 3]);
    pressLaunch(g);
    expect([g.caught, g.hearts]).toEqual([undefined, 3]);
    expect(Math.hypot(ball(g).vx, ball(g).vy)).toBeGreaterThan(1);
  });

  it('plays every ball at every tier on a full board without breaking', () => {
    for (let b = 0; b < BALLS.length; b++) for (let tier = 0; tier < 6; tier++) {
      const g = startGame({ character: 'randall', main: 0, sides: [null, null], world: 1, level: 8, ball: b, tier, seed: `${b}${tier}` });
      enterRoom(g, 2);
      for (let i = 0; i < 4 && g.phase === 'fight'; i++) { launch(g); g.hearts = 3; run(g, 2, () => { if (g.caught) pressLaunch(g); }); }
      expect([ball(g).x, ball(g).y, g.score, ...g.parts.flatMap(p => [p.x, p.y])].every(Number.isFinite), `${BALLS[b].name} ${tier}`).toBe(true);
    }
  }, 30_000);
});

describe('Balls and chess', () => {
  it('Ancient Basic changes ball every launch, but not below Ancient', () => {
    const g = room({ tier: 5 }), seen = new Set<number>();
    for (let i = 0; i < 12; i++) { seen.add(g.ball); g.hearts = 3; launch(g); pressLaunch(g); }
    expect(seen.size).toBeGreaterThan(3);
    const low = room({ tier: 4 }); launch(low); pressLaunch(low);
    expect(low.ball).toBe(0);
  });

  it('mini balls use their ball ability when they expire', () => {
    const g = room({ ball: 13, tier: 3 }); launch(g);
    const foe = g.foes[0], hp = foe.hp;
    expire(g, foe);
    expect(foe.hp).toBeLessThan(hp);
  });

  it('keeps Bishops pulsing along their diagonal and Knights hopping their loop', () => {
    const g = room({ character: 'chester' });
    const make = (kind: 'bishop' | 'knight', col: number, row: number) => ({ kind, col, row, ...cellCenter(col, row), dir: 0, invulnerable: 9, taps: 0, queue: [], wait: 0 });
    const bishop = make('bishop', 1, 1), knight = make('knight', 3, 2);
    g.pieces = [bishop, knight];
    openMove(g, bishop); chooseSquare(g, cellCenter(4, 4));
    openMove(g, knight); [cellCenter(4, 4), cellCenter(3, 2)].forEach(p => chooseSquare(g, p));
    const bishopX: number[] = [], hops: number[] = []; let still = 0;
    for (let i = 0; i < 1200; i++) {
      updatePieces(g, STEP);
      if (bishopX.length && Math.abs(bishopX.at(-1)! - bishop.x) < 1e-9) still++;
      bishopX.push(bishop.x);
      const from = cellCenter(1, 1), to = cellCenter(4, 4);
      expect(Math.abs((bishop.x - from.x) * (to.y - from.y) - (bishop.y - from.y) * (to.x - from.x))).toBeLessThan(1e-9);
      if (hops.at(-1) !== knight.col) hops.push(knight.col);
    }
    expect(still).toBeGreaterThan(300); // it really stops between moves
    expect(bishopX.filter((v, i) => i && (v - cellCenter(1, 1).x < 1e-6) && bishopX[i - 1] - v > 1e-9).length).toBeGreaterThan(1); // and comes back more than once
    expect(hops.length).toBeGreaterThan(10);
  });

  it('counts room hazards for anything that aims at Hexes', () => {
    const g = room(); addPart(g, 'spike', [socket(g, 0)], false);
    expect(hazards(g)).toHaveLength(1);
  });
});
