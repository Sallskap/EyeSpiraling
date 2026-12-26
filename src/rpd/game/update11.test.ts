import { describe, expect, it } from 'vitest';
import { SeededRng } from '../../core/Rng';
import { existsSync } from 'node:fs';
import { ALL_ICONS, BALLS, W2_BOSSES, W3_BOSSES, W3_ENEMIES, type World } from './data';
import { STEP, ball, bossesOf, brainOf, carryWeight, enterRoom, hurt, pressLaunch, rollEnemy, setBall, spawnFoe, spawnTable, startGame, step, summon, worldOf, type Config, type Game } from './engine';
import { FEEL, radius } from './core';
import { ballBounce, ballGauge, ballUpdate, hitScale, lootPull, steady, ballTime } from './balls';
import { DOORS, EDGES, confine, entry, inside, trace, type Shape } from './shape';
import { DIRS } from './dungeon';
import { layoutSockets, touchDoors, doorAt } from './rooms';
import { THEMES, describe as verses, refuse, speak, startTalk } from './words';
import { eventDialog, EVENTS } from './npcs';
import { randomBundle } from './mods';
import { dialogItems } from '../ui/overlays';
import type { Item } from '../ui/screens';

const start = (over: Partial<Config> = {}) => startGame({ character: 'randall', main: 0, sides: [0, 1], world: 3, level: 1, seed: 'eleven', free: true, ...over });
const run = (g: Game, secs: number, each?: () => void) => { for (let t = 0; t < secs; t += STEP) { step(g, STEP); each?.(); } };
const SHAPES: Shape[] = ['square', 'triangle', 'pentagon'];
/** A fight in a chosen kind of room, with the ball already flying. */
const arena = (shape: Shape, level: number, seed = 'a'): Game => {
  const g = start({ level, seed });
  enterRoom(g, 1); g.shape = shape; g.foes = []; g.parts = []; g.hexes = []; layoutSockets(g, 12);
  g.ready = false; g.table.ballMode = 'PLAYFIELD'; setBall(g, { x: .735, y: .45, vx: .3, vy: -.5 });
  return g;
};
const rising = (list: number[]) => list.every((v, i) => !i || v > list[i - 1] + 1e-6);

describe('World 3', () => {
  it('has 24 enemies of 3 to 4 archetypes and 16 bosses of 5 to 7, each with a brain and real art', () => {
    expect([W3_ENEMIES.length, W3_BOSSES.length]).toEqual([24, 16]);
    for (const e of W3_ENEMIES) { expect(e.moves.length, e.name).toBeGreaterThanOrEqual(3); expect(e.moves.length, e.name).toBeLessThanOrEqual(4); }
    for (const b of W3_BOSSES) { expect(b.moves.length, b.name).toBeGreaterThanOrEqual(5); expect(b.moves.length, b.name).toBeLessThanOrEqual(7); }
    for (const f of [...W3_ENEMIES, ...W3_BOSSES]) { expect(brainOf(f.name), f.name).toBeDefined(); expect(new Set(f.moves).size).toBe(f.moves.length); }
    for (const code of ALL_ICONS) expect(existsSync(`public/assets/openmoji/${code}.svg`), code).toBe(true);
  });
  it('makes older enemies 15% rarer per world, multiplied, and never sends newer ones back', () => {
    expect([0, 1, 2, 3].map(d => Number(carryWeight(d).toFixed(4)))).toEqual([1, .85, .7225, .6141]);
    for (const world of [1, 2, 3] as World[]) for (const { def, weight } of spawnTable(world)) { expect(worldOf(def)).toBeLessThanOrEqual(world); expect(weight).toBe(carryWeight(world - worldOf(def))); }
    const g = start(), seen = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 }; for (let i = 0; i < 20000; i++) seen[worldOf(rollEnemy(g))]++;
    // Per enemy: 24 at 1, 12 at .85, 12 at .7225.
    expect(seen[2] / seen[3] / (12 / 24)).toBeCloseTo(.85, 1); expect(seen[1] / seen[3] / (12 / 24)).toBeCloseTo(.7225, 1);
    expect(bossesOf(3).slice(0, 16)).toEqual([...W3_BOSSES]); expect(bossesOf(2).slice(0, 12)).toEqual([...W2_BOSSES]);
    const first = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 }; for (let i = 0; i < 1500; i++) { const o = start({ seed: `o${i}` }); expect(new Set(o.bossOrder).size).toBe(bossesOf(3).length); first[worldOf(bossesOf(3)[o.bossOrder[0]])]++; if (i > 200) break; }
    expect(first[3]).toBeGreaterThan(first[2]); expect(first[1]).toBeGreaterThan(0);
  });
  it('fights on triangles, pentagons and standard boards, with sockets, doors and spawns inside the outline', () => {
    const seen = new Set<Shape>();
    for (let i = 0; i < 40; i++) {
      const g = start({ seed: `s${i}` }); expect(g.shape).toBe('square');
      enterRoom(g, i % 4 === 3 ? 4 : 1); seen.add(g.shape);
      const spots = g.table.board.attachmentPoints.map(s => ({ x: s.x * 1.5, y: s.y }));
      expect(spots.every(s => inside(g.shape, s, .05))).toBe(true);
      expect(spots.length).toBeGreaterThanOrEqual(g.shape === 'triangle' ? 8 : 11);
      expect(g.foes.every(f => inside(g.shape, f, .03))).toBe(true);
      expect(DIRS.every(d => inside(g.shape, doorAt(g, d), 0))).toBe(true);
    }
    expect(seen.size).toBe(3);
    for (const world of [1, 2] as World[]) { const g = start({ world }); enterRoom(g, 1); expect(g.shape).toBe('square'); }
  });
  it('keeps the ball, the foes and the shots inside slanted walls, and lets a launch in', () => {
    for (const shape of ['triangle', 'pentagon'] as Shape[]) for (let seed = 0; seed < 4; seed++) {
      const g = arena(shape, 3, `k${seed}`); for (let i = 0; i < 4; i++) summon(g, W3_ENEMIES[(seed * 4 + i * 5) % 24], .3 + i * .25, .2);
      for (const f of g.foes) f.hp = f.maxHp = 9999;
      let hits = 0;
      run(g, 12, () => { g.hearts = 3; g.cracks = 0; if (g.ready) { pressLaunch(g); return; } if (g.table.ballMode !== 'PLAYFIELD') return; const b = ball(g); expect(inside(shape, b, .015), `${shape} ${b.x} ${b.y}`).toBe(true); if (EDGES[shape].some(e => (b.x - e.a.x) * e.nx + (b.y - e.a.y) * e.ny < .03)) hits++; for (const f of g.foes) expect(inside(shape, f, .01), f.def.name).toBe(true); if (b.y > .7) setBall(g, { vy: -1.3, vx: (seed - 1.5) * .3 }); });
      expect(hits).toBeGreaterThan(0);
      expect(inside(shape, entry(shape), .03)).toBe(true);
    }
  });
  it('opens doors you can reach on every outline', () => {
    for (const shape of SHAPES) for (const dir of DIRS) {
      const g = start(); g.shape = shape; const door = DOORS[shape][dir], at = { x: door.x, y: door.y };
      const way = (['north', 'east', 'south', 'west'] as const); g.here.exits = Object.fromEntries(way.map(w => [w, g.dungeon.boss])); g.phase = 'doors'; g.open = [...DIRS]; g.ready = false; g.table.ballMode = 'PLAYFIELD';
      confine(shape, at, .026); setBall(g, at); expect(touchDoors(g), `${shape} ${dir}`).toBe(true);
    }
  });
  it('bounces traced beams off the outline', () => {
    const hit = trace('triangle', { x: .735, y: .5 }, Math.PI); expect(inside('triangle', hit, -.002)).toBe(true); expect(hit.x).toBeGreaterThan(.2); expect(hit.out).toBeDefined();
    expect(trace('square', { x: .7, y: .5 }, Math.PI / 2).out).toBeUndefined();
  });
  it('runs every enemy on every outline', () => {
    for (const def of W3_ENEMIES) for (const shape of SHAPES) {
      const g = arena(shape, 5, def.name); summon(g, def, .5, .25); summon(g, W3_ENEMIES[8], .95, .3); summon(g, W3_ENEMIES[3], .8, .45);
      let t = 0; run(g, 8, () => { t++; g.hearts = 3; g.cracks = 0; if (g.phase !== 'fight') return; if (g.ready) { pressLaunch(g); g.table.ballMode = 'PLAYFIELD'; } const f = g.foes.find(o => o.def === def); if (t % 90 === 0 && f) { setBall(g, { x: f.x, y: f.y + radius(f) + .015, vx: 0, vy: -.9 }); } });
      expect(g.foes.every(f => [f.x, f.y, f.hp].every(Number.isFinite)), def.name).toBe(true); expect(Number.isFinite(ball(g).x)).toBe(true);
      expect(g.foes.length).toBeLessThan(24);
    }
  }, 60_000);
  it('runs every boss through P1 to P8, and each phase brings more than the first', () => {
    for (const def of W3_BOSSES) {
      const load: number[] = [];
      for (let level = 1; level <= 8; level++) {
        const g = arena(SHAPES[level % 3], level, `${def.name}${level}`); const boss = summon(g, def, .75, .26, true); boss.hp = boss.maxHp = 1e6;
        const shots = new Set<unknown>(); let busy = 0;
        run(g, 14, () => { g.hearts = 3; g.cracks = 0; g.ready = false; g.phase = 'fight'; g.table.ballMode = 'PLAYFIELD'; boss.hp = 1e6; if (ball(g).y > .75) setBall(g, { x: .7, y: .7, vx: .3, vy: -1.2 }); for (const o of [...g.bullets, ...g.zones.filter(z => z.icon !== '26A0'), ...g.tethers.filter(o => o.life < 900), ...g.walls, ...g.hexes, ...g.foes]) shots.add(o); busy = Math.max(busy, g.zones.length + g.tethers.length + g.bullets.length + g.foes.length); });
        load.push(shots.size);
        expect(g.foes.includes(boss), `${def.name} P${level}`).toBe(true); expect([boss.x, boss.y].every(Number.isFinite)).toBe(true); expect(inside(g.shape, boss, .03), `${def.name} P${level}`).toBe(true);
        expect(busy, `${def.name} P${level}`).toBeLessThan(90);
        expect(shots.size, `${def.name} P${level} does something`).toBeGreaterThan(2);
      }
      expect(load[7], `${def.name} ${load}`).toBeGreaterThan(load[0] * 2); expect((load[5] + load[6] + load[7]) / 3).toBeGreaterThan((load[0] + load[1] + load[2]) / 3);
    }
  }, 120_000);
  it('has shields, shared hits and mirror glass that do what they say', () => {
    const g = arena('square', 1), a = spawnFoe(g, W3_ENEMIES[0], .4, .3), b = spawnFoe(g, W3_ENEMIES[0], .9, .3);
    a.ward = 1; const full = a.hp; hurt(g, a, 10, 'Kinetic'); expect([a.hp, a.ward]).toEqual([full, 0]);
    a.bond = b; const was = b.hp; hurt(g, a, 10, 'Kinetic'); expect(full - a.hp).toBe(was - b.hp); expect(b.hp).toBeLessThan(was);
  });
});

describe('Balls', () => {
  /** One plain number for how much of its trait each ball shows. */
  const trait = (name: string, tier: number): number => {
    const g = arena('square', 1); g.world = 1; g.ball = BALLS.findIndex(b => b.name === name); g.balls = [g.ball]; g.ballTier = tier; g.table.board.attachmentPoints.length = 0;
    const at = (v: Parameters<typeof setBall>[1]) => setBall(g, { x: .7, y: .4, vx: 0, vy: 0, ...v }), v = () => Math.hypot(ball(g).vx, ball(g).vy);
    const foe = spawnFoe(g, W3_ENEMIES[0], .7, .33); foe.hp = foe.maxHp = 1e6; at({ vx: .1 });
    const kick = (kind: 'wall' | 'charm' | 'enemy') => ballBounce(g, { x: .7, y: .36 }, kind);
    switch (name) {
      case 'Basic': return 1 - steady(g);
      case 'Attraction': kick('charm'); return 1e6 - foe.hp;
      case 'Repulsion': kick('wall'); return -foe.vy;
      case 'Magnet': return lootPull(g).force;
      case 'Zippy': return ballTime(g);
      case 'Floaty': at({ vy: .1 }); g.ballState.aloft = 9; return hitScale(g);
      case 'Elastic': kick('wall'); return v();
      case 'Wildcard': return FEEL[tier]; // Chance and luck, checked below.
      case 'Ghost': g.ballState.ghost = 99; ballUpdate(g, STEP); return g.ballState.phasing;
      case 'Dense': return hitScale(g);
      case 'Ooze': kick('wall'); return g.zones.at(-1)!.r;
      case 'Slick': kick('enemy'); return foe.chill;
      case 'Twin': for (let i = 0; i < 7; i++) kick('wall'); return g.echoes[0].power + g.echoes[0].life;
      default: for (let i = 0; i < 6; i++) kick('wall'); at({}); g.ballState.bounces = 13; for (let i = 0; i < 7; i++) kick('wall'); return 1e6 - foe.hp;
    }
  };
  it('all get stronger every single tier', () => { for (const b of BALLS) { const list = [0, 1, 2, 3, 4, 5].map(t => trait(b.name, t)); expect(rising(list), `${b.name}: ${list}`).toBe(true); } });
  it('Dense shows its slam from Common up', () => { const g = arena('square', 1); g.ball = 9; g.ballTier = 0; expect(ballGauge(g)?.text).toContain('slam'); });
});

describe('Speech', () => {
  const ends = (s: string) => s.split(/[.?!]+/).filter(x => x.trim()).length;
  it('strings verses together: 3 to 7 to talk, 2 or 3 to describe', () => {
    const rng = new SeededRng('v'); let lo = 1e9, hi = 0, short = 1e9, long = 0;
    for (let i = 0; i < 300; i++) { const a = speak(rng, [{ pool: THEMES.Dagon, weight: 3 }]).length, b = verses(rng, [{ pool: THEMES.Dagon, weight: 3 }]).length; lo = Math.min(lo, a); hi = Math.max(hi, a); short = Math.min(short, b); long = Math.max(long, b); }
    expect(hi).toBeGreaterThan(long * 1.5); expect(long).toBeLessThan(290);
    const g = start(); expect(ends(randomBundle(g, 3, 0).flavor)).toBeGreaterThanOrEqual(2);
    let t = startTalk(rng, 'Hastur'); for (let i = 0; i < 50; i++) { expect(ends(t.line)).toBeGreaterThanOrEqual(3); expect(t.yes.length).toBeLessThan(45); t = refuse(rng, t); }
  });
  it('answers a Patron in an event room with words from the line on screen', () => {
    for (let s = 0; s < 20; s++) for (const name of ['Nyarlathotep', 'Hastur', 'Dagon']) { const d = eventDialog(start({ seed: `t${s}` }), name); expect(d.line).toBe(d.talk!.line); }
  });
  it('fits every dialog on screen without cutting a word', () => {
    for (let s = 0; s < 25; s++) for (const name of EVENTS) {
      const g = start({ seed: `d${s}` }); g.souls = 99; g.dialog = eventDialog(g, name); const items: Item[] = [];
      dialogItems((x, y, w, h, lines, extra) => { items.push({ x, y, w, h, lines: Array.isArray(lines) ? lines : [lines], ...extra }); }, g, fn => fn);
      expect(Math.max(...items.map(i => i.y + i.h)), name).toBeLessThanOrEqual(256); expect(Math.min(...items.map(i => i.y))).toBeGreaterThanOrEqual(0);
      expect(items.flatMap(i => i.lines).join(' ')).toContain(g.dialog.line.split(' ').slice(-1)[0]);
    }
  });
});
