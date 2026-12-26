import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ALL_ICONS, W4_BOSSES, W4_ENEMIES } from './data';
import { STEP, ball, bossesOf, brainOf, enterRoom, foeTypes, pressLaunch, radius, rollEnemy, setBall, spawnTable, startGame, step, summon, worldOf, type Config, type Game } from './engine';
import { DIRS, KIND, type RoomKind } from './dungeon';
import { DOWN, fallAt } from './gravity';
import { doorAt, enterNode, layoutSockets, touchDoors, type GoalKind, begin } from './rooms';
import { DOORS, EDGES, alongWall, confine, entry, inside, trace, type Shape } from './shape';
import { addPart } from './parts';
import { packRun, unpackRun } from './resume';

const SHAPES: Shape[] = ['star', 'heart', 'circle', 'ell', 'elr'];
const start = (over: Partial<Config> = {}) => startGame({ character: 'randall', main: 0, sides: [0, 1], world: 4, level: 1, seed: 'four', free: true, ...over });
const run = (g: Game, secs: number, each?: () => void) => { for (let t = 0; t < secs; t += STEP) { step(g, STEP); each?.(); } };
const arena = (shape: Shape, level: number, seed = 'a'): Game => {
  const g = start({ level, seed }); enterRoom(g, 1); g.shape = shape; g.foes = []; g.parts = []; g.hexes = []; g.walls = []; g.zones = []; layoutSockets(g, 11);
  g.ready = false; g.table.ballMode = 'PLAYFIELD'; setBall(g, { x: .735, y: .45, vx: .3, vy: -.5 }); return g;
};
const visit = (g: Game, kind: RoomKind, variant = 0) => { const n = g.dungeon.nodes.find(x => x.id !== g.dungeon.boss && x.id !== g.dungeon.start && x.id !== g.here.id && x.kind !== 'hidden')!; Object.assign(n, { kind, variant, saved: undefined, frozen: undefined, cleared: false, seen: false }); enterNode(g, n.id); return g; };
const fly = (g: Game) => { g.ready = false; g.table.ballMode = 'PLAYFIELD'; };

describe('World 4 rosters', () => {
  it('has 24 enemies of 4 archetypes and 2 types, and 16 bosses of 5 to 7 and 2 or 3, with brains and art', () => {
    expect([W4_ENEMIES.length, W4_BOSSES.length]).toEqual([24, 16]);
    for (const e of W4_ENEMIES) { expect(e.moves.length, e.name).toBe(4); expect(new Set([e.type, e.also]).size, e.name).toBe(2); }
    for (const b of W4_BOSSES) { expect(b.moves.length, b.name).toBeGreaterThanOrEqual(5); expect(b.moves.length, b.name).toBeLessThanOrEqual(7); expect([2, 3]).toContain(new Set([b.type, b.also, b.third].filter(Boolean)).size); }
    for (const f of [...W4_ENEMIES, ...W4_BOSSES]) { expect(brainOf(f.name), f.name).toBeDefined(); expect(new Set(f.moves).size).toBe(f.moves.length); }
    expect([...W4_ENEMIES, ...W4_BOSSES].filter(f => f.type === 'Mind').length).toBeGreaterThan(4);
    for (const code of ALL_ICONS) expect(existsSync(`public/assets/openmoji/${code}.svg`), code).toBe(true);
    expect(bossesOf(4).slice(0, 16)).toEqual([...W4_BOSSES]); expect(spawnTable(4).find(e => worldOf(e.def) === 1)!.weight).toBeCloseTo(.614, 3); expect(start().bossOrder.length).toBe(bossesOf(4).length);
    const g = start(); for (let i = 0; i < 200; i++) expect(worldOf(rollEnemy(g))).toBeLessThanOrEqual(4);
  });
  it('runs every enemy on every outline', () => {
    for (const def of W4_ENEMIES) for (const shape of SHAPES) {
      const g = arena(shape, 5, def.name); for (const [i, key] of ['bumper', 'flipper', 'kicker'].entries()) addPart(g, key, [g.table.board.attachmentPoints[i]], true);
      summon(g, def, .5, .25); summon(g, W4_ENEMIES[4], .95, .3); let t = 0;
      run(g, 9, () => { t++; g.hearts = 3; g.cracks = 0; if (g.phase !== 'fight') return; if (g.ready) { pressLaunch(g); g.table.ballMode = 'PLAYFIELD'; setBall(g, { x: .735, y: .4, vx: .4, vy: -.6 }); } const f = g.foes.find(o => o.def === def); if (t % 90 === 0 && f) setBall(g, { x: f.x, y: f.y + radius(f) + .015, vx: 0, vy: -.9 }); });
      expect(g.foes.every(f => [f.x, f.y, f.hp].every(Number.isFinite)), def.name).toBe(true); expect([ball(g).x, ball(g).y].every(Number.isFinite)).toBe(true); expect(g.foes.length, def.name).toBeLessThan(24);
    }
  }, 90_000);
  it('runs every boss through P1 to P8, and each phase brings more than the first', () => {
    for (const def of W4_BOSSES) {
      const load: number[] = [];
      for (let level = 1; level <= 8; level++) {
        const g = arena(SHAPES[level % 5], level, `${def.name}${level}`), boss = summon(g, def, .75, .26, true); boss.hp = boss.maxHp = 1e6;
        const shots = new Set<unknown>(); let busy = 0;
        run(g, 14, () => { g.hearts = 3; g.cracks = 0; g.ready = false; g.phase = 'fight'; g.table.ballMode = 'PLAYFIELD'; boss.hp = 1e6; if (ball(g).y > .75) setBall(g, { x: .7, y: .68, vx: .3, vy: -1.2 }); for (const o of [...g.bullets, ...g.zones.filter(z => z.icon !== '26A0'), ...g.tethers.filter(o => o.kind !== 'aim'), ...g.hexes, ...g.foes.filter(f => f !== boss)]) shots.add(o); busy = Math.max(busy, g.bullets.length + g.foes.length); });
        load.push(shots.size);
        expect(g.foes.includes(boss), `${def.name} P${level}`).toBe(true); expect([boss.x, boss.y].every(Number.isFinite)).toBe(true); expect(inside(g.shape, boss, .03), `${def.name} P${level}`).toBe(true);
        expect(busy, `${def.name} P${level}`).toBeLessThan(90); expect(shots.size, `${def.name} P${level} does something`).toBeGreaterThan(2);
      }
      expect(load[7], `${def.name} ${load}`).toBeGreaterThan(load[0] * 1.8); expect((load[5] + load[6] + load[7]) / 3, `${def.name} ${load}`).toBeGreaterThan((load[0] + load[1] + load[2]) / 3);
    }
  }, 160_000);
});

describe('World 4 boards', () => {
  it('keeps sockets, doors, spawns, the launch and the ball inside every outline', () => {
    const seen = new Set<Shape>();
    for (let i = 0; i < 60; i++) {
      const g = start({ seed: `s${i}` }); expect(g.shape).toBe('square'); enterRoom(g, i % 4 === 3 ? 4 : 1); seen.add(g.shape);
      const spots = g.table.board.attachmentPoints.map(s => ({ x: s.x * 1.5, y: s.y })); expect(spots.every(s => inside(g.shape, s, .05))).toBe(true); expect(spots.length, g.shape).toBeGreaterThanOrEqual(8);
      expect(g.foes.every(f => inside(g.shape, f, .03)), g.shape).toBe(true); expect(DIRS.every(d => inside(g.shape, doorAt(g, d), 0)), g.shape).toBe(true);
    }
    expect([...seen].sort()).toEqual([...SHAPES].sort());
    for (const shape of SHAPES) {
      expect(inside(shape, entry(shape), .029), shape).toBe(true);
      for (let i = 0; i <= 40; i++) { const p = alongWall(shape, i / 40); expect(inside(shape, p, .01), `${shape} ${i}`).toBe(true); }
      for (let i = 0; i < 300; i++) { const p = { x: Math.random() * 1.5, y: Math.random() * .6 }; confine(shape, p, .095); expect(inside(shape, p, .09), `${shape} ${p.x} ${p.y}`).toBe(true); }
      for (let a = 0; a < 6.28; a += .2) { const hit = trace(shape, { x: shape === 'ell' ? .45 : shape === 'elr' ? 1.02 : .735, y: .4 }, a); expect(inside(shape, { x: hit.x, y: Math.min(hit.y, .58) }, -.02), `${shape} ${a}`).toBe(true); }
      expect(EDGES[shape].length).toBeGreaterThan(4);
    }
  });
  it('lets every ball fly without leaving or stalling', () => {
    for (const shape of SHAPES) for (let seed = 0; seed < 5; seed++) {
      const g = arena(shape, 1, `f${seed}`); let still = 0, worst = 0;
      run(g, 14, () => { g.hearts = 3; g.cracks = 0; if (g.ready) { pressLaunch(g); return; } if (g.table.ballMode !== 'PLAYFIELD') return; const b = ball(g); expect(inside(shape, b, .012), `${shape} ${b.x} ${b.y}`).toBe(true); if (b.y > .72) setBall(g, { vy: -1.1, vx: (seed - 2) * .25 }); still = Math.hypot(b.vx, b.vy) < .05 ? still + STEP : 0; worst = Math.max(worst, still); });
      expect(worst, `${shape} ${seed}`).toBeLessThan(2.6);
    }
  });
  it('can reach every door', () => { for (const shape of SHAPES) for (const dir of DIRS) { const g = start(); g.shape = shape; const door = DOORS[shape][dir], at = { x: door.x, y: door.y }; g.phase = 'calm'; for (const w of ['north', 'east', 'south', 'west'] as const) g.here.exits[w] ??= 1; g.open = [...DIRS]; confine(shape, at, .026); setBall(g, at); expect(touchDoors(g), `${shape} ${dir}`).toBe(true); } });
  it('leans the ball round the bend, and straight down everywhere else', () => {
    const g = arena('ell', 1); g.goal = undefined; setBall(g, { x: 1.2, y: .42, vx: 0, vy: 0 }); run(g, .4); expect(ball(g).vx).toBeLessThan(-.15);
    expect(fallAt(g, { x: .4, y: .3 })).toBeUndefined(); const old = startGame({ character: 'randall', main: 0, sides: [null, null], world: 1, level: 1 }); enterRoom(old, 1); expect(fallAt(old, { x: .3, y: .2 })).toBeUndefined();
  });
});

describe('World 4 rooms and objectives', () => {
  it('deals the new rooms from World 4 on, never before', () => {
    const kinds = (world: 1 | 3 | 4) => new Set(Array.from({ length: 12 }, (_, i) => start({ world, seed: `k${i}` })).flatMap(g => g.dungeon.nodes.map(n => n.kind)));
    for (const k of ['drift', 'split', 'overload'] as const) { expect(kinds(4).has(k)).toBe(true); expect(kinds(3).has(k)).toBe(false); expect(KIND[k].safe).toBe(false); }
  });
  const goal = (kind: GoalKind) => { const g = start(); enterRoom(g, 1); g.foes = []; begin(g, kind, 3); g.foes = []; g.bullets = []; g.respawn = 999; fly(g); return g; };
  it('Flip: each switch rights its own column, and the last one opens the doors', () => {
    const g = goal('switches'); expect(g.targets.length).toBeGreaterThanOrEqual(3); let left = g.targets.length;
    while (g.targets.length) { const t = g.targets[0]; setBall(g, { ...t, vx: 0, vy: 0 }); step(g); left--; expect(g.targets.length).toBe(left); const s = g.sections!.find(o => t.x >= o.x && t.x <= o.x + o.w)!; expect(s.angle).toBe(DOWN); }
    expect(g.phase).not.toBe('fight');
  });
  it('Circuit: nodes stay lit for one flight only', () => {
    const g = goal('link'), n = g.goal!.need; setBall(g, { ...g.targets[0], vx: 0, vy: 0 }); step(g); expect(g.goal!.done).toBe(1); pressLaunch(g); expect(g.goal!.lit).toEqual([]);
    fly(g); for (const t of [...g.targets]) { setBall(g, { ...t, vx: 0, vy: 0 }); step(g); } expect([g.goal?.done ?? n, g.phase === 'fight']).toEqual([n, false]);
  });
  it('Relic: the ball knocks it, bullets crack it, and the pocket takes it', () => {
    const g = goal('relic'), r = g.relic!; g.parts = []; g.table.board.floors[1].splice(0); r.x = .7; r.y = .4; setBall(g, { x: .62, y: .4, vx: .8, vy: 0 }); run(g, .2); expect(r.vx).toBeGreaterThan(.2);
    r.hits = 1; g.bullets.push({ x: r.x, y: r.y, vx: 0, vy: 0, r: .02, damage: 0, type: 'Arc', icon: '', life: 1, hit: new Set() }); r.at = 0; setBall(g, { x: 1.2, y: .3, vx: 0, vy: 0 }); step(g); expect([r.hits, Math.hypot(r.x - r.home.x, r.y - r.home.y) < .02]).toEqual([3, true]);
    Object.assign(r, { x: r.pocket.x + .08, y: r.pocket.y, vx: 0, vy: 0 }); run(g, 2.5); expect(g.phase).not.toBe('fight');
  });
  it('Purge: corrupt sockets break without cracking the ball', () => {
    const g = goal('purge'), n = g.goal!.need; expect(n).toBeGreaterThanOrEqual(3); g.invulnerable = 0;
    for (const h of [...g.hexes].filter(o => o.soft)) { setBall(g, { x: h.x, y: h.y, vx: 0, vy: 0 }); step(g); } expect([g.cracks, g.phase === 'fight']).toEqual([0, false]);
  });
  it('Drift, Split-Path and Overload rooms do what they say', () => {
    let g = visit(start(), 'drift', 0); expect(g.sections!.some(s => s.swing)).toBe(true); g = visit(start(), 'drift', 1); expect(g.goal!.kind).toBe('switches');
    g = visit(start(), 'split'); expect(['heart', 'star']).toContain(g.shape); expect(g.caches).toHaveLength(2); const souls = g.caches!.find(c => c.kind === 'souls')!, had = g.souls; fly(g); g.foes.forEach(f => { f.hp = 1e9; }); setBall(g, { x: souls.x, y: souls.y, vx: 0, vy: 0 }); step(g); expect(g.souls).toBeGreaterThan(had); expect(g.caches).toHaveLength(1); setBall(g, { x: .735, y: .55, vx: 0, vy: 0 }); g.time += 7; step(g); expect(g.caches).toHaveLength(0);
    g = visit(start(), 'overload'); fly(g); step(g); g.score += 200_000; step(g); expect(g.goal!.paid).toBe(1); expect(g.pickups.some(p => p.loot)).toBe(true);
  });
  it('saves and comes back mid-objective', () => { for (const kind of ['switches', 'relic', 'purge', 'link'] as const) { const g = goal(kind); g.ready = true; const back = unpackRun(packRun(g)); expect(JSON.stringify([back.goal, back.sections, back.relic, back.targets.length])).toBe(JSON.stringify([g.goal, g.sections, g.relic, g.targets.length])); } });
  it('gives two-typed enemies a second reaction from World 4', () => { const g = arena('circle', 1), f = summon(g, W4_ENEMIES[1], .7, .3); expect(foeTypes(f)).toEqual(['Kinetic', 'Frost']); });
});
