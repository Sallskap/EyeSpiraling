import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ENEMIES, W6_BOSSES, W6_ENEMIES, type World } from './data';
import { STEP, ball, bossesOf, brainOf, enterRoom, fire, loseHeart, pressLaunch, rollEnemy, setBall, startGame, step, summon, worldOf, type Config, type Game } from './engine';
import { type RoomKind } from './dungeon';
import { doorState, enterNode, layoutSockets, rounds } from './rooms';
import { confine, inside, isTall, type Shape } from './shape';
import { PATIENCE, addLoft, crowd, foldAway, land, linkWalls, middle, partner, swapFloors, through, wallsOf } from './fold';
import { addPart } from './parts';
import { fitRoom } from './course';
import { packRun, unpackRun } from './resume';

const start = (over: Partial<Config> = {}) => startGame({ character: 'randall', main: 0, sides: [0, 1], world: 6, level: 1, seed: 'six', free: true, ...over });
const run = (g: Game, secs: number, each?: () => void) => { for (let t = 0; t < secs; t += STEP) { step(g, STEP); each?.(); } };
const fly = (g: Game) => { g.ready = false; g.table.ballMode = 'PLAYFIELD'; };
const visit = (g: Game, kind: RoomKind, variant = 0) => { const n = g.dungeon.nodes.find(x => x.id !== g.dungeon.boss && x.id !== g.dungeon.start && x.id !== g.here.id && x.kind !== 'hidden')!; Object.assign(n, { kind, variant, saved: undefined, frozen: undefined, cleared: false }); enterNode(g, n.id); return g; };
const HALLS: Shape[] = ['square', 'pentagon', 'star', 'heart', 'ell', 'elr'];
/** An empty fight of a given outline: nothing in it but what a test puts there. */
const bare = (shape: Shape = 'square', up?: Shape, seed = 'b'): Game => {
  const g = start({ seed }); enterRoom(g, 1); foldAway(g); g.shape = shape; g.table.board.floors[1].splice(0); fitRoom(g);
  Object.assign(g, { foes: [], parts: [], hexes: [], walls: [], zones: [], targets: [], goal: { kind: 'kill', need: 1, done: 0, text: '' } }); layoutSockets(g, 12);
  if (up) addLoft(g, up, () => layoutSockets(g, 12));
  fly(g); setBall(g, { x: .735, y: .3, vx: 0, vy: 0 }); return g;
};
const dummy = (g: Game, x = .4, y = .4) => { const f = summon(g, ENEMIES[1], x, y); f.hp = f.maxHp = 1e9; f.stunned = 1e9; return f; };
const lifted = (seed = 'l') => { for (let i = 0; ; i++) { const g = visit(start({ seed: `${seed}${i}` }), 'objective'); if (g.loft && g.goal!.kind === 'kill') return g; } };

describe('Waves', () => {
  it('sends plain fights in waves from World 3 on, and only one before that', () => {
    for (const world of [1, 2, 3, 4, 5, 6] as World[]) for (const level of [1, 6]) {
      let kills = 0;
      for (let i = 0; i < 40; i++) {
        const g = visit(start({ world, level, seed: `w${i}` }), 'objective'), n = rounds(g); if (g.goal!.kind !== 'kill') continue;
        kills++; g.parts = []; g.table.board.floors[1].splice(0); if (world < 3) { expect(g.waves).toBe(0); expect(g.goal!.waves).toBeUndefined(); continue; }
        expect(n).toBeGreaterThan(1); expect(g.goal!.waves).toBe(n); fly(g); g.hearts = 99;
        for (let k = 1; k < n; k++) { g.foes = []; if (g.loft) g.loft.foes = []; setBall(g, { x: .735, y: .4, vx: 0, vy: 0 }); step(g); expect(g.phase).toBe('fight'); expect(g.waves).toBe(n - 1 - k); expect(crowd(g)).toBeGreaterThan(1); expect(g.message).toBe(`Wave ${k + 1} of ${n}`); }
        g.foes = []; if (g.loft) g.loft.foes = []; if (g.goal!.also) g.goal!.also.met = true; setBall(g, { x: .735, y: .4, vx: 0, vy: 0 }); step(g); expect(g.phase).not.toBe('fight');
      }
      expect(kills).toBeGreaterThan(0);
    }
  });
  it('keeps a Gauntlet longer than a plain fight', () => { for (const world of [1, 3, 4, 5, 6] as World[]) { const g = visit(start({ world }), 'gauntlet'); expect(g.goal!.waves).toBe(rounds(g) + 2); } });
});

describe('Walls that open onto each other', () => {
  it('has at least two walls to take away in every hall, all of them on the outline', () => {
    for (const shape of [...HALLS, 'triangle', 'ess', 'coil', 'fork'] as Shape[]) { const list = wallsOf(shape); expect(list.length, shape).toBeGreaterThanOrEqual(2); for (const e of list) { const m = middle(e); expect(inside(shape, { x: m.x + e.nx * .04, y: m.y + e.ny * .04 }, .03), shape).toBe(true); expect(Math.hypot(e.nx, e.ny)).toBeCloseTo(1); } }
  });
  it('carries speed through and turns the path with the walls, a quarter turn when they are perpendicular', () => {
    const g = bare(), [west, east, top] = wallsOf('square');
    g.links = [{ tone: 0, gaps: [west, east] }];
    const a = { x: .16, y: .3, vx: -.8, vy: .2 }; expect(through(g, a, .036, STEP)).toBe(east); expect(a.x).toBeGreaterThan(1.28); expect(a.y).toBeCloseTo(.3, 5); expect([a.vx, a.vy]).toEqual([expect.closeTo(-.8, 9), expect.closeTo(.2, 9)]);
    // In at the left wall, out of the ceiling: moving left becomes moving down.
    g.links = [{ tone: 0, gaps: [west, top] }];
    const b = { x: .16, y: .3, vx: -.8, vy: .2 }; expect(through(g, b, .036, STEP)).toBe(top); expect(b.vy).toBeCloseTo(.8); expect(Math.abs(b.vx)).toBeCloseTo(.2); expect(b.y).toBeLessThan(.12);
    const c = { x: .5, y: .08, vx: .1, vy: -.7 }; expect(through(g, c, .036, STEP)).toBe(west); expect(c.vx).toBeCloseTo(.7);
    // Not when it is leaving, not off to the side, and not while boarded up.
    expect(through(g, { x: .16, y: .3, vx: .8, vy: 0 }, .036, STEP)).toBeUndefined(); expect(through(g, { x: .5, y: .3, vx: -.8, vy: 0 }, .036, STEP)).toBeUndefined();
    g.links[0].shut = g.time + 1; expect(through(g, { x: .16, y: .3, vx: -.8, vy: .2 }, .036, STEP)).toBeUndefined();
    // Three in a ring run round in order.
    g.links = [{ tone: 0, gaps: [west, east, top] }]; expect([0, 1, 2].map(i => partner(g.links![0], i))).toEqual([east, top, west]);
  });
  it('lets the ball and everyone\'s shots through, in every hall, and never loses any of them', () => {
    let crossed = 0;
    for (const shape of HALLS) for (let seed = 0; seed < 4; seed++) {
      const g = bare(shape, undefined, `${shape}${seed}`); dummy(g, .735, .45); linkWalls(g); expect(g.links, shape).toBeDefined(); let was = ball(g);
      for (let k = 0; k < 8; k++) {
        setBall(g, { x: .735, y: .3, vx: Math.cos(k * .8 + seed) * 1.3, vy: Math.sin(k * .8 + seed) * 1.1 }); was = ball(g);
        run(g, 1.6, () => { g.hearts = 9; g.cracks = 0; if (g.ready) { fly(g); setBall(g, { x: .735, y: .3, vx: .9, vy: -.8 }); was = ball(g); } const b = ball(g); if (Math.hypot(b.x - was.x, b.y - was.y) > .25) crossed++; expect(b.y > .6 || inside(shape, b, .005), `${shape} ${b.x} ${b.y}`).toBe(true); was = b; });
      }
    }
    expect(crossed).toBeGreaterThan(20);
    const g = bare(); g.links = [{ tone: 0, gaps: wallsOf('square').slice(0, 2) }]; dummy(g, .9, .5);
    const make = () => ({ x: .3, y: .3, vx: -.8, vy: 0, icon: '', r: .02, life: 3, damage: 1, type: 'Void' as const, hit: new Set() });
    const s = make(), h = make(); g.shots.push(s as never); g.bullets.push(h as never); setBall(g, { x: .735, y: .56, vx: 0, vy: -.9 }); run(g, .5); expect(s.x).toBeGreaterThan(.8); expect(h.x).toBeGreaterThan(.8);
  });
  it('closes the walls again once the room is won, so the doors work', () => {
    const g = lifted(); g.links ??= [{ tone: 0, gaps: wallsOf(g.shape).slice(0, 2) }]; g.waves = 0; g.foes = []; g.loft!.foes = []; fly(g); setBall(g, { x: .735, y: .4 }); step(g);
    expect(g.phase).toBe('reward'); expect([g.links, g.loft, g.floor]).toEqual([undefined, undefined, 0]); g.phase = 'doors'; expect((['left', 'up', 'right'] as const).some(d => doorState(g, d) === 'open')).toBe(true);
  });
});

describe('Second floors', () => {
  it('puts one over most World 6 rooms, with a ladder up and enemies on both, and never leaves a room plain', () => {
    let two = 0, open = 0;
    for (let i = 0; i < 60; i++) {
      const g = visit(start({ seed: `r${i}` }), 'objective'); expect(!!g.loft || !!g.links || isTall(g.shape), `${i}`).toBe(true); if (g.links) open++;
      if (!g.loft) continue;
      two++; expect(isTall(g.shape)).toBe(false); expect(g.parts.some(p => p.spec.key === 'ladder'), `${i}`).toBe(true); expect(g.loft.parts.some(p => p.spec.key === 'drain')).toBe(false);
      expect(g.loft.foes.length + g.loft.targets.length, `${i} ${g.goal!.kind}`).toBeGreaterThan(0); for (const f of g.loft.foes) expect(inside(g.loft.shape, f, .02), `${g.loft.shape} ${f.def.name}`).toBe(true);
    }
    expect(two).toBeGreaterThan(25); expect(open).toBeGreaterThan(25);
    for (const world of [1, 3, 5] as World[]) for (let i = 0; i < 12; i++) { const g = visit(start({ world, seed: `n${i}` }), 'objective'); expect([g.loft, g.links]).toEqual([undefined, undefined]); }
  });
  it('Skylight Ladder: time waits while you choose, and you come out where you point', () => {
    const g = bare('square', 'pentagon'), s = g.table.board.attachmentPoints[0]; dummy(g); addPart(g, 'ladder', [s], false); step(g);
    setBall(g, { x: s.x * 1.5, y: s.y, vx: 0, vy: .1 }); run(g, .05); expect([g.floor, g.landing, g.shape]).toEqual([1, true, 'pentagon']); expect(g.foes).toHaveLength(0);
    const at = g.time; g.pointer = { x: .9, y: .4 }; run(g, 1); expect(g.time).toBe(at); expect(ball(g).x).toBeCloseTo(.9); expect(fire(g, 0)).toBeDefined();
    pressLaunch(g); expect([g.landing, g.ready]).toEqual([false, false]); run(g, .1); expect(Math.abs(ball(g).x - .9)).toBeLessThan(.05); expect(g.floor).toBe(1);
    // Pointing off the board still lands on it.
    const h = bare('star'), q = h.table.board.attachmentPoints[0]; dummy(h); addPart(h, 'ladder', [q], false); step(h); setBall(h, { x: q.x * 1.5, y: q.y, vx: 0, vy: 0 }); run(h, .05); expect([h.floor, h.landing]).toEqual([0, true]); land(h, { x: -3, y: -9 }); expect(inside('star', ball(h), .03)).toBe(true);
  });
  it('Runaway Lift: the other floor at random, or this one if there is no other', () => {
    const spots = new Set<string>();
    for (let i = 0; i < 12; i++) { const g = bare('square', 'square', `lift${i}`), s = g.table.board.attachmentPoints[0]; dummy(g); addPart(g, 'lift', [s], false); step(g); setBall(g, { x: s.x * 1.5, y: s.y, vx: 0, vy: 0 }); step(g); step(g); expect([g.floor, g.landing]).toEqual([1, false]); spots.add(`${Math.round(ball(g).x * 10)} ${Math.round(ball(g).y * 10)}`); }
    expect(spots.size).toBeGreaterThan(6);
    const g = bare('square'), s = g.table.board.attachmentPoints[0]; dummy(g); addPart(g, 'lift', [s], false); step(g); setBall(g, { x: s.x * 1.5, y: s.y, vx: 0, vy: 0 }); step(g); step(g); expect([g.floor, g.ready]).toEqual([0, false]);
  });
  it('keeps each floor as you left it, and falling from upstairs costs nothing', () => {
    const g = bare('square', 'heart'), low = dummy(g), was = g.table.board; g.shift = {}; step(g); step(g);
    expect(g.floor).toBe(1); expect(g.table.board).not.toBe(was); const high = dummy(g, .7, .4); low.hp = 500; const at = { x: low.x, y: low.y }, hearts = g.hearts; run(g, .3); expect({ x: low.x, y: low.y }).toEqual(at);
    setBall(g, { x: .735, y: .89, vx: 0, vy: 1 }); run(g, .1); expect([g.floor, g.hearts, g.ready]).toEqual([0, hearts, false]); expect(g.table.board).toBe(was); expect(g.foes).toEqual([low]); expect(g.loft!.foes).toEqual([high]); expect(ball(g).y).toBeLessThan(.3);
  });
  it('sends you back to the ground with a new ball when one is lost upstairs', () => {
    const g = bare('square', 'ell'); dummy(g); g.shift = {}; step(g); step(g); dummy(g); expect(g.floor).toBe(1); const hearts = g.hearts;
    loseHeart(g, 'Ball shattered'); step(g); expect([g.floor, g.ready, g.shape, g.hearts]).toEqual([0, true, 'square', hearts - 1]); pressLaunch(g); run(g, 1.2); expect(g.phase).toBe('fight'); expect(ball(g).y).toBeLessThan(1);
  });
  it('is only won once both floors are clear, and nobody is stranded up there', () => {
    const g = bare('square', 'square'); g.goal!.waves = undefined; swapFloors(g); const f = dummy(g); swapFloors(g); run(g, .5, () => setBall(g, { x: .735, y: .4, vx: 0, vy: 0 })); expect(g.phase).toBe('fight');
    run(g, PATIENCE, () => setBall(g, { x: .735, y: .4, vx: 0, vy: 0 })); expect(g.foes).toContain(f); expect(g.loft!.foes).toHaveLength(0); g.foes = []; setBall(g, { x: .735, y: .4 }); step(g); expect(g.phase).toBe('reward');
  });
  it('saves and comes back with both floors, even from a room left frozen', () => {
    const g = lifted('save'); fly(g); setBall(g, { x: .735, y: .3 }); run(g, 2); g.hearts = 5;
    const back = unpackRun(packRun(g)); for (let i = 0; i < 3; i++) step(back); expect(back.floor).toBe(0); expect(back.loft!.shape).toBe(g.floor ? g.shape : g.loft!.shape); expect(crowd(back)).toBe(crowd(g)); expect(back.links === undefined).toBe((g.floor ? g.loft!.links : g.links) === undefined);
    swapFloors(back); expect(back.table.board.attachmentPoints.length).toBeGreaterThan(5); swapFloors(back); pressLaunch(back); run(back, 2);
    const fight = lifted('ice'), here = fight.here.id, up = fight.loft!.shape, there = crowd(fight); fly(fight); fight.shift = {}; step(fight); step(fight); expect(fight.floor).toBe(1); const total = crowd(fight);
    enterNode(fight, fight.dungeon.start); expect([fight.loft, fight.floor]).toEqual([undefined, 0]); const again = unpackRun(packRun(fight)); enterNode(again, here); expect(again.loft!.shape).toBe(up); expect(crowd(again)).toBe(total); expect(there).toBeGreaterThan(1); fly(again); setBall(again, { x: .735, y: .3 }); run(again, 2);
  });
});

describe('World 6 roster', () => {
  it('has 12 enemies and 6 bosses with brains and art, and meets older ones too', () => {
    expect([W6_ENEMIES.length, W6_BOSSES.length]).toEqual([12, 6]); for (const f of [...W6_ENEMIES, ...W6_BOSSES]) { expect(brainOf(f.name), f.name).toBeDefined(); expect(existsSync(`public/assets/openmoji/${f.icon}.svg`), f.name).toBe(true); }
    expect(bossesOf(6).slice(0, 6)).toEqual([...W6_BOSSES]); const g = start(), seen = new Set<number>(); for (let i = 0; i < 400; i++) seen.add(worldOf(rollEnemy(g))); expect(seen.size).toBe(6);
  });
  it('runs every enemy and every boss, on every hall, with and without gaps and a second floor', () => {
    for (const def of [...W6_ENEMIES, ...W6_BOSSES]) for (const [i, shape] of HALLS.entries()) for (const extra of [true, false]) {
      const boss = W6_BOSSES.includes(def), g = bare(shape, extra ? HALLS[(i + 2) % 6] : undefined, `${def.name}${shape}`); g.level = boss ? [1, 3, 4, 5, 7, 8][i] : 5; g.hearts = 9; if (extra) linkWalls(g);
      const f = summon(g, def, .75, .28, boss), shots = new Set<unknown>(); f.hp = f.maxHp = 1e6; if (!boss) summon(g, W6_ENEMIES[9], .4, .3).hp = 1e6; let t = 0;
      run(g, 12, () => { t++; g.hearts = 9; g.cracks = 0; g.phase = 'fight'; if (g.ready) { fly(g); setBall(g, { x: .6, y: .3, vx: .5, vy: -.4 }); } if (boss && t === 700) f.hp = 3e5; for (const o of [...g.bullets, ...g.zones, ...g.tethers, ...g.walls]) shots.add(o); if (t % 160 === 0) setBall(g, { x: .4 + g.rng.next() * .6, y: .25, vx: .6, vy: -.3 }); if (t % 30 === 0) for (const o of g.foes) if (!o.dashes.length) { const p = { x: o.x, y: o.y }; confine(g.shape, p, 0); expect(Math.hypot(p.x - o.x, p.y - o.y), `${def.name} ${shape}`).toBeLessThan(.03); } });
      expect([...g.foes, ...g.loft?.foes ?? []], def.name).toContain(f); expect([f.x, f.y, ball(g).x, ball(g).y].every(Number.isFinite)).toBe(true); expect(shots.size, `${def.name} ${shape}`).toBeGreaterThan(1); expect(g.foes.length, def.name).toBeLessThan(26);
    }
  }, 200_000);
  it('sends bosses to the other floor when they are hurt, and followers after you', () => {
    const g = bare('square', 'pentagon'); g.level = 5; const f = summon(g, W6_BOSSES[0], .75, .26, true); run(g, .3); f.hp = f.maxHp * .6; run(g, .1); expect(g.foes).not.toContain(f); expect(g.loft!.foes).toContain(f); expect(g.phase).toBe('fight'); expect(inside('pentagon', f, .05)).toBe(true);
    const h = bare('square', 'square'), s = summon(h, W6_ENEMIES[1], .4, .3); s.hp = 1e6; h.shift = {}; run(h, .1); expect(h.floor).toBe(1); run(h, 2, () => { h.hearts = 9; h.cracks = 0; setBall(h, { x: 1.1, y: .4, vx: 0, vy: 0 }); }); expect(h.foes).toContain(s);
  });
  it('plays whole fights through with nobody at the flippers, and never sticks', () => {
    for (let i = 0; i < 16; i++) { const g = visit(start({ seed: `p${i}`, level: 1 + i % 8 }), (['objective', 'gauntlet', 'trap', 'overload', 'objective'] as const)[i % 5]); let still = 0, was = ball(g);
      run(g, 25, () => { g.hearts = 9; if (g.phase !== 'fight') return; if (g.landing) land(g, { x: .8, y: .3 }); if (g.ready) pressLaunch(g); const b = ball(g); still = Math.hypot(b.x - was.x, b.y - was.y) < 1e-6 ? still + STEP : 0; was = b; expect(still, `${i} ${g.shape}`).toBeLessThan(5); expect([b.x, b.y].every(Number.isFinite)).toBe(true); }); }
  }, 120_000);
});
