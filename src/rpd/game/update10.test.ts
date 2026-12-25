import { describe, expect, it } from 'vitest';
import { SeededRng } from '../../core/Rng';
import { BALLS } from './data';
import { startGame, step, STEP, type Game } from './engine';
import { ballBounce, ballTime, grip, lootPull, steady } from './balls';
import { ball, dist, setBall } from './core';
import { THEMES, agree, refuse, scramble, startTalk } from './words';
import { VERSES } from './verses';
import { makeBundle } from './mods';
import { bagItems } from '../ui/overlays';

const named = (name: string) => BALLS.findIndex(b => b.name === name);
const flying = (name: string, tier: number): Game => {
  const g = startGame({ character: 'randall', main: 0, sides: [0, 1], world: 1, level: 1, seed: 'ten', free: true });
  g.ready = false; g.table.ballMode = 'PLAYFIELD'; g.balls = [named(name)]; g.ball = named(name); g.ballTier = tier; g.phase = 'fight';
  g.foes = []; g.bullets = []; g.hexes = []; g.pickups = []; g.parts = [];
  setBall(g, { x: .75, y: .4, vx: 0, vy: 0 });
  return g;
};
const rising = (list: number[]) => list.every((v, i) => !i || v > list[i - 1]);
const tiers = [0, 1, 2, 3, 4, 5];

describe('Basic', () => {
  it('is shoved around less and keeps its pace better every tier', () => {
    expect(rising([0, 1, 2, 3, 4].map(t => -steady(flying('Basic', t))))).toBe(true);
    const pace = [0, 1, 2, 3, 4].map(t => { const g = flying('Basic', t); setBall(g, { vx: .1, vy: 0 }); ballBounce(g, { x: .6, y: .4 }, 'wall'); return ball(g).vx; });
    expect(rising(pace)).toBe(true);
  });
  it('leans flipper shots toward an enemy, further every tier, and never changes their speed', () => {
    const lean = [0, 1, 2, 3, 4].map(t => {
      const g = flying('Basic', t), base = startGame({ character: 'randall', main: 0, sides: [0, 1], world: 1, level: 1, seed: 'ten', free: true }).foes[0];
      if (!base) return t; g.foes = [{ ...base, x: 1.1, y: .15 }]; setBall(g, { x: .6, y: .7, vx: 0, vy: -1 });
      ballBounce(g, { x: .6, y: .75 }, 'flipper'); expect(Math.hypot(ball(g).vx, ball(g).vy)).toBeCloseTo(1); return ball(g).vx;
    });
    expect(rising(lean)).toBe(true);
  });
});

describe('Magnet', () => {
  it('reaches for loose things harder every tier', () => {
    expect(rising(tiers.map(t => lootPull(flying('Magnet', t)).reach))).toBe(true); expect(rising(tiers.map(t => lootPull(flying('Magnet', t)).force))).toBe(true);
    const near = tiers.map(t => { const g = flying('Magnet', t); g.pickups = [{ x: .9, y: .4, vx: 0, vy: 0, value: 1 }]; for (let i = 0; i < 12; i++) step(g, STEP); return -(g.pickups[0] ? dist(g.pickups[0], { x: .75, y: .4 }) : 0); });
    expect(near[5]).toBeGreaterThan(near[0]);
  });
  it('pushes loose Hexes and shots away at every tier, and harder each time', () => {
    const moved = tiers.map(t => {
      const g = flying('Magnet', t); g.hexes = [{ x: .84, y: .4, icon: 'x', life: 9, r: .02 } as unknown as Game['hexes'][number]];
      const at = { ...g.hexes[0] }; for (let i = 0; i < 6; i++) { setBall(g, { x: .75, y: .4, vx: 0, vy: 0 }); step(g, STEP); }
      return (g.hexes[0]?.x ?? 9) - at.x;
    });
    expect(moved[0]).toBeGreaterThan(0); expect(rising(moved)).toBe(true);
  });
});

describe('Zippy', () => {
  it('runs on a faster clock, holds its momentum, and snaps harder every tier', () => {
    expect(rising(tiers.map(t => ballTime(flying('Zippy', t))))).toBe(true); expect(rising(tiers.map(t => -grip(flying('Zippy', t))))).toBe(true);
    expect(ballTime(flying('Dense', 4))).toBe(1); expect(grip(flying('Dense', 4))).toBe(1);
    const snap = tiers.map(t => { const g = flying('Zippy', t); setBall(g, { vx: .2, vy: 0 }); ballBounce(g, { x: .6, y: .4 }, 'wall'); return ball(g).vx; });
    expect(rising(snap)).toBe(true); expect(snap[0]).toBeGreaterThan(.5);
    const far = tiers.map(t => { const g = flying('Zippy', t); g.table.board.floors[1].length = 0; setBall(g, { x: .4, y: .3, vx: .3, vy: 0 }); for (let i = 0; i < 6; i++) step(g, STEP); return ball(g).x; });
    expect(rising(far)).toBe(true);
  });
});

describe('Word scrambler', () => {
  it('has plenty of verses, all different, and small enough to ship', () => {
    expect(new Set(VERSES).size).toBe(VERSES.length); expect(VERSES.length).toBeGreaterThan(170); expect(VERSES.join('').length).toBeLessThan(16_000);
    for (const verse of VERSES) { expect(verse, verse).toMatch(/^(\{A\}|[A-Z]).*\.$/); expect(verse.replace(/\{[nvaAh]\}/g, ''), verse).not.toMatch(/[{}]/); }
  });
  it('answers in words taken from the line being answered, short enough for the button', () => {
    const rng = new SeededRng('answers'); const glue = new Set('go on about the and a an yes it more please of course tell me i too am so like mm not no thank you would rather be keep your never stop anything but met leave out nothing today let lie'.split(' '));
    for (const name of Object.keys(THEMES)) for (let i = 0, talk = startTalk(rng, name); i < 60; i++, talk = i % 2 ? agree(rng, talk) : refuse(rng, talk)) for (const reply of [talk.yes, talk.no]) {
      const said = talk.line.toLowerCase().match(/[a-z-]+/g)!, own = reply.toLowerCase().match(/[a-z-]+/g)!;
      for (const w of own) expect(said.includes(w) || glue.has(w), `${reply} <- ${talk.line}`).toBe(true);
      expect(reply.length).toBeLessThanOrEqual(46); expect(talk.yes).not.toBe(talk.no);
    }
    expect(scramble(rng, [{ pool: THEMES.Dagon, weight: 1 }])).toMatch(/\.$/);
  });
  it('shows a bundle\'s name, Enchantments and verse while you point at it in the Bag', () => {
    const g = flying('Basic', 1), bundle = makeBundle(new SeededRng('b'), { edge: 1 }); g.gear = [{ kind: 'bundle', bundle } as Game['gear'][number]];
    const lines: string[] = []; bagItems((_x, _y, _w, _h, text) => { lines.push(...(Array.isArray(text) ? text : [text])); }, g, f => f, {}, `${bundle.name}. x`, () => undefined);
    const all = lines.join(' ');
    expect(all).toContain(bundle.name); for (const w of bundle.flavor.split(' ')) expect(all).toContain(w);
  });
});
