import { describe, expect, it } from 'vitest';
import { SeededRng } from '../../core/Rng';
import { makeDungeon, riftTime, routeTo, type Size } from './dungeon';
import { pressLaunch, startGame, step, STEP, type Game } from './engine';
import { addPart, at, buildDown, buildMove, buildUp, isPermanent } from './parts';
import { enterNode, launchTick } from './rooms';
import { ballGauge } from './balls';
import { giveActive, givePassive, passiveCounts, useActive, waiting } from './items';
import { chips, share, weaponGauge } from '../ui/timers';

const start = (over = {}): Game => startGame({ character: 'randall', main: 0, sides: [0, 1], world: 1, level: 1, seed: 'nine', free: true, ...over });
const run = (g: Game, secs: number) => { for (let t = 0; t < secs; t += STEP) step(g, STEP); };

describe('Rifts', () => {
  it('stay open longer the further they are, always past the shortest walk', () => {
    const seen = { launches: 0, rooms: 0 };
    for (const size of ['Tiny', 'Med', 'Huge'] as Size[]) for (let i = 0; i < 120; i++) {
      const d = makeDungeon(new SeededRng(`${size}${i}`), size);
      for (const n of d.nodes.filter(o => o.rift)) {
        const away = routeTo(d, d.start, n.id).length - 1; seen[n.riftBy!]++;
        expect(n.rift).toBe(riftTime(n.riftBy!, away));
        expect(n.rift).toBeGreaterThanOrEqual(n.riftBy === 'rooms' ? away + 4 : away * 3 + 6);
      }
    }
    expect(Math.min(seen.launches, seen.rooms)).toBeGreaterThan(20);
  });
  it('count rooms or launches anywhere on the level, wait out a fight, and leave something behind', () => {
    const g = start(), [a, b] = g.dungeon.nodes.filter(n => n.kind === 'objective');
    g.dungeon.nodes.forEach(n => { n.rift = undefined; });
    Object.assign(a, { rift: 2, riftMax: 5, riftBy: 'rooms' }); Object.assign(b, { rift: 9, riftMax: 9, riftBy: 'launches' });
    launchTick(g);
    expect([a.rift, b.rift]).toEqual([2, 8]);
    enterNode(g, b.id);
    expect(a.rift).toBe(1);
    launchTick(g); // Fighting in the rift's own room.
    expect(b.rift).toBe(8);
    enterNode(g, g.dungeon.start);
    expect([a.rift, a.echo]).toEqual([undefined, true]);
    g.pickups = []; enterNode(g, a.id);
    expect([g.portal, g.pickups.length > 0]).toEqual([undefined, true]);
  });
  it('found late, still leave time to step through', () => {
    const g = start(), n = g.dungeon.nodes.find(o => o.kind === 'objective')!;
    Object.assign(n, { rift: 1, riftMax: 9, riftBy: 'launches' }); enterNode(g, n.id);
    expect(n.rift).toBe(4);
  });
});

describe('Two-socket parts', () => {
  const setup = () => {
    const g = start(); g.parts = []; g.foes = [];
    const board = g.table.board, mine = board.addAttachmentPoint(.5, .3)!, other = board.addAttachmentPoint(.7, .45)!, spare = board.addAttachmentPoint(.3, .5)!;
    return { g, mine, other, spare, p: addPart(g, 'rail', [mine, other], true) };
  };
  it('either end moves to another socket', () => {
    const { g, mine, other, spare, p } = setup();
    expect([p.spec.span, isPermanent(mine)]).toEqual([2, false]);
    buildDown(g, at(mine)); buildMove(g, at(spare)); buildUp(g, at(spare));
    expect(p.socks).toEqual([spare, other]);
    expect([mine.x, mine.y]).toEqual([.5, .3]);
    buildDown(g, at(other)); buildMove(g, at(mine)); buildUp(g, at(mine));
    expect(p.socks).toEqual([spare, mine]);
  });
  it('your own socket comes along into open space', () => {
    const { g, mine, other, p } = setup();
    buildDown(g, at(other)); buildMove(g, { x: 1.2, y: .62 }); buildUp(g, { x: 1.2, y: .62 });
    expect(p.socks).toEqual([mine, other]);
    expect(at(other).x).toBeCloseTo(1.2); expect(other.y).toBeCloseTo(.62);
  });
  it('a dungeon socket stays where it is', () => {
    const { g, mine, p } = setup(), round = g.table.board.attachmentPoints.find(s => isPermanent(s))!, was = { ...at(round) };
    p.socks = [mine, round];
    buildDown(g, at(round)); buildMove(g, { x: was.x + .03, y: was.y + .03 }); buildUp(g, was);
    expect(at(round)).toEqual(was);
  });
});

describe('Gauges', () => {
  it('measure a countdown from where it started', () => {
    const o = {};
    expect([share(o, 'a', 4), share(o, 'a', 1), share(o, 'a', 2), share(o, 'a', 0)]).toEqual([1, .25, 1, 0]);
  });
  it('follow weapons, items, passives and the ball', () => {
    const g = start({ ball: 5 }); enterNode(g, g.dungeon.nodes.find(n => n.kind === 'objective')!.id);
    pressLaunch(g); run(g, 1);
    g.cooldowns[0] = 2; expect(weaponGauge(g, 0).fill).toBe(0);
    g.cooldowns[0] = .5; expect(weaponGauge(g, 0).fill).toBeCloseTo(.75);
    giveActive(g, 'surge'); useActive(g, 0);
    expect(waiting(g, 0)).toMatchObject({ left: 5, by: 'flipper' });
    expect(chips(g).map(c => c.name)).toContain('Flipper Surge');
    givePassive(g, 'ratchet'); g.ratchet = 13;
    expect(passiveCounts(g)[0]).toMatchObject({ done: 3, of: 10 });
    for (let i = 0; i < 14; i++) { g.ball = i; for (g.ballTier = 0; g.ballTier < 6; g.ballTier++) { const o = ballGauge(g); if (o) { expect(o.fill).toBeGreaterThanOrEqual(0); expect(o.fill).toBeLessThanOrEqual(1); } } }
  });
  it('a fight thaws with its own clock', () => {
    const g = start(), n = g.dungeon.nodes.find(o => o.kind === 'objective')!;
    enterNode(g, n.id); g.time = 40; enterNode(g, g.dungeon.start); expect(g.time).toBe(0);
    enterNode(g, n.id); expect(g.time).toBe(40);
  });
});
