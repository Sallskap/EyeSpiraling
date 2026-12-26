import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ALL_ICONS, TOP, W4_BOSSES, W5_BOSSES, W5_ENEMIES } from './data';
import { STEP, ball, bossesOf, brainOf, enterRoom, pressLaunch, radius, rollEnemy, setBall, spawnTable, startGame, step, summon, worldOf, type Config, type Game } from './engine';
import { DIRS, KIND, type RoomKind } from './dungeon';
import { doorAt, enterNode, layoutSockets, touchDoors } from './rooms';
import { TALL, alongCourse, alongWall, bendsOf, confine, courseAt, courseLength, deckOf, decksOf, entry, inside, isTall, topOf, trace, type Shape } from './shape';
import { buildStations, fitRoom, liftsOf, stationsOf } from './course';
import { addPart } from './parts';
import { packRun, unpackRun } from './resume';

const start = (over: Partial<Config> = {}) => startGame({ character: 'randall', main: 0, sides: [0, 1], world: 5, level: 1, seed: 'five', free: true, ...over });
const run = (g: Game, secs: number, each?: () => void) => { for (let t = 0; t < secs; t += STEP) { step(g, STEP); each?.(); } };
const fly = (g: Game) => { g.ready = false; g.table.ballMode = 'PLAYFIELD'; };
const arena = (shape: Shape, level: number, seed = 'a'): Game => {
  const g = start({ level, seed }); enterRoom(g, 1); g.shape = shape; g.table.board.floors[1].splice(0); fitRoom(g); buildStations(g);
  Object.assign(g, { foes: [], parts: [], hexes: [], walls: [], zones: [], targets: [], gates: undefined, wave: undefined, relic: undefined, relay: undefined, goal: { kind: 'kill', need: 1, done: 0, text: '' } }); layoutSockets(g, 18);
  fly(g); setBall(g, { x: .735, y: decksOf(shape)[0].y, vx: .3, vy: -.2 }); return g;
};
const visit = (g: Game, kind: RoomKind, variant = 0) => { const n = g.dungeon.nodes.find(x => x.id !== g.dungeon.boss && x.id !== g.dungeon.start && x.id !== g.here.id && x.kind !== 'hidden')!; Object.assign(n, { kind, variant, saved: undefined, frozen: undefined, cleared: false, seen: false }); enterNode(g, n.id); return g; };

describe('World 5 rosters', () => {
  it('has 30 enemies of 5 or 6 archetypes and 2 types, and 24 bosses of 7 to 10 and 3, with brains and art', () => {
    expect([W5_ENEMIES.length, W5_BOSSES.length]).toEqual([30, 24]);
    for (const e of W5_ENEMIES) { expect([5, 6], e.name).toContain(e.moves.length); expect(new Set([e.type, e.also]).size, e.name).toBe(2); }
    for (const b of W5_BOSSES) { expect(b.moves.length, b.name).toBeGreaterThanOrEqual(7); expect(b.moves.length, b.name).toBeLessThanOrEqual(10); expect(new Set([b.type, b.also, b.third]).size, b.name).toBe(3); }
    for (const f of [...W5_ENEMIES, ...W5_BOSSES]) { expect(brainOf(f.name), f.name).toBeDefined(); expect(new Set(f.moves).size).toBe(f.moves.length); }
    for (const code of ALL_ICONS) expect(existsSync(`public/assets/openmoji/${code}.svg`), code).toBe(true);
    expect(bossesOf(5).slice(0, 24)).toEqual([...W5_BOSSES]); expect(spawnTable(5).find(e => worldOf(e.def) === 1)!.weight).toBeCloseTo(.522, 3);
    const g = start(), seen = new Set<number>(); for (let i = 0; i < 300; i++) seen.add(worldOf(rollEnemy(g))); expect([...seen].sort()).toEqual([1, 2, 3, 4, 5]);
  });
  it('runs every enemy on every course, and on a plain board', () => {
    for (const def of W5_ENEMIES) for (const shape of [...TALL, 'square'] as Shape[]) {
      const g = arena(shape, 5, def.name), low = decksOf(shape).length - 1, d = decksOf(shape)[Math.min(1, low)]; for (const [i, key] of ['bumper', 'flipper', 'kicker'].entries()) addPart(g, key, [g.table.board.attachmentPoints[i]], true);
      summon(g, def, .5, d.y); summon(g, W5_ENEMIES[2], .95, d.y); let t = 0;
      run(g, 8, () => { t++; g.hearts = 3; g.cracks = 0; if (g.phase !== 'fight') return; if (g.ready) { pressLaunch(g); fly(g); setBall(g, { x: .735, y: d.y, vx: .4, vy: -.3 }); } const f = g.foes.find(o => o.def === def); if (t % 90 === 0 && f) setBall(g, { x: f.x, y: f.y + radius(f) + .015, vx: 0, vy: -.9 }); });
      expect(g.foes.every(f => [f.x, f.y, f.hp].every(Number.isFinite)), def.name).toBe(true); expect(g.foes.filter(f => !f.mem.riding && !f.dashes.length).every(f => inside(g.shape, f, 0)), `${def.name} ${shape}`).toBe(true);
      expect([ball(g).x, ball(g).y].every(Number.isFinite)).toBe(true); expect(g.foes.length, def.name).toBeLessThan(26);
    }
  }, 120_000);
  it('runs every boss through P1 to P8, and each phase brings more than the first', () => {
    for (const def of W5_BOSSES) {
      const load: number[] = [];
      for (let level = 1; level <= 8; level++) {
        const shape = TALL[level % 5], g = arena(shape, level, `${def.name}${level}`), k = decksOf(shape).length - 2, boss = summon(g, def, .75, decksOf(shape)[k].y, true); boss.hp = boss.maxHp = 1e6;
        const shots = new Set<unknown>(); let busy = 0, t = 0;
        run(g, 14, () => { t++; g.hearts = 3; g.cracks = 0; g.ready = false; g.phase = 'fight'; fly(g); boss.hp = 1e6; if (t % 200 === 0) { const d = decksOf(shape)[deckOf(shape, boss)]; setBall(g, { x: .5, y: d.y, vx: .4, vy: -.3 }); } for (const o of [...g.bullets, ...g.zones.filter(z => z.icon !== '26A0'), ...g.tethers.filter(o => o.kind !== 'aim' && o.kind !== 'web'), ...g.hexes, ...g.walls, ...g.foes.filter(f => f !== boss)]) shots.add(o); busy = Math.max(busy, g.bullets.length + g.foes.length); });
        load.push(shots.size);
        expect(g.foes.includes(boss), `${def.name} P${level}`).toBe(true); expect([boss.x, boss.y].every(Number.isFinite)).toBe(true); expect(inside(shape, boss, .02), `${def.name} P${level} ${shape} ${boss.x} ${boss.y}`).toBe(true);
        expect(busy, `${def.name} P${level}`).toBeLessThan(100); expect(shots.size, `${def.name} P${level} does something`).toBeGreaterThan(2);
      }
      expect((load[5] + load[6] + load[7]) / 3, `${def.name} ${load}`).toBeGreaterThan((load[0] + load[1] + load[2]) / 3 * 1.4);
    }
  }, 200_000);
  it('sends dual-stage bosses round the bend at half health, from P5 only', () => {
    for (const level of [4, 5]) { const g = arena('ess', level), b = summon(g, W5_BOSSES[0], .75, decksOf('ess')[1].y, true); run(g, .5, () => { g.cracks = 0; }); const was = deckOf('ess', b); b.hp = b.maxHp * .45; run(g, 6, () => { g.cracks = 0; g.hearts = 3; b.hp = b.maxHp * .45; }); expect([was, deckOf('ess', b)]).toEqual([1, level > 4 ? 2 : 1]); }
  });
});

describe('World 5 courses', () => {
  it('keeps sockets, doors, spawns, bends and lifts inside every course, and hands the ceiling back afterwards', () => {
    const seen = new Set<Shape>();
    for (let i = 0; i < 60; i++) {
      const g = start({ seed: `s${i}` }); expect([g.shape, TOP]).toEqual(['square', .085]); enterRoom(g, 1); seen.add(g.shape); expect(isTall(g.shape)).toBe(true); expect(TOP).toBe(topOf(g.shape));
      const spots = g.table.board.attachmentPoints.map(s => ({ x: s.x * 1.5, y: s.y })); expect(spots.every(s => inside(g.shape, s, .05))).toBe(true); expect(spots.length, g.shape).toBeGreaterThanOrEqual(15);
      expect(new Set(spots.map(s => deckOf(g.shape, s))).size, g.shape).toBe(decksOf(g.shape).length);
      expect(g.foes.every(f => inside(g.shape, f, .02)), g.shape).toBe(true); expect(DIRS.every(d => inside(g.shape, doorAt(g, d), 0)), g.shape).toBe(true); expect(stationsOf(g).length).toBe(bendsOf(g.shape).length);
      expect(new Set(g.foes.map(f => deckOf(g.shape, f))).size).toBeGreaterThan(1);
    }
    expect([...seen].sort()).toEqual([...TALL].sort());
    for (const shape of TALL) {
      expect(inside(shape, entry(shape), .029), shape).toBe(true); const L = courseLength(shape); expect(L).toBeGreaterThan(2.5);
      for (let i = 0; i <= 80; i++) { expect(inside(shape, alongWall(shape, i / 80), .01), `${shape} ${i}`).toBe(true); const s = L * i / 80, p = alongCourse(shape, s); expect(inside(shape, p, .03), `${shape} ${i} ${p.x} ${p.y}`).toBe(true); expect(Math.abs(courseAt(shape, p) - s), `${shape} ${i}`).toBeLessThan(.35); }
      for (const l of liftsOf(shape)) { expect(inside(shape, l, .05)).toBe(true); expect(deckOf(shape, l)).toBe(l.deck); }
      for (let i = 0; i < 300; i++) { const p = { x: Math.random() * 1.5, y: topOf(shape) + Math.random() * (.6 - topOf(shape)) }; confine(shape, p, .095); expect(inside(shape, p, .085), `${shape} ${p.x} ${p.y}`).toBe(true); }
      decksOf(shape).forEach((d, k) => { expect(deckOf(shape, d), `${shape} ${k}`).toBe(k); for (let a = 0; a < 6.28; a += .2) { const hit = trace(shape, d, a); expect(inside(shape, { x: hit.x, y: Math.min(hit.y, .58) }, -.02), `${shape} ${a}`).toBe(true); } });
    }
  });
  it('lets every ball run all the way down without leaving or stalling', () => {
    for (const shape of TALL) for (let seed = 0; seed < 5; seed++) {
      const g = arena(shape, 1, `f${seed}`); summon(g, W5_ENEMIES[2], .3, .4).hp = 1e9; let still = 0, worst = 0, deepest = 0, drained = false; setBall(g, { ...entry(shape), vx: -.3 - seed * .2, vy: 0 });
      run(g, 25, () => { g.hearts = 3; g.cracks = 0; if (g.ready) { drained = true; return; } if (drained) return; const b = ball(g); expect(inside(shape, b, .012), `${shape} ${b.x} ${b.y}`).toBe(true); deepest = Math.max(deepest, deckOf(shape, b)); still = Math.hypot(b.vx, b.vy) < .04 ? still + STEP : 0; worst = Math.max(worst, still); });
      expect(deepest, `${shape} ${seed}`).toBe(decksOf(shape).length - 1); expect(worst, `${shape} ${seed}`).toBeLessThan(2.6);
    }
  });
  it('kicks the ball back up from the small flippers, and carries it up a floor in a lift', () => {
    for (const shape of TALL) for (const b of bendsOf(shape)) {
      const g = arena(shape, 1); g.foes = []; g.parts = []; g.goal = undefined; const side = b.side === 'left' ? 1 : -1; let best = 9;
      for (const wait of [.1, .15, .2, .25, .3]) { fly(g); g.table.releaseFlipper(b.side); run(g, .3); setBall(g, { x: b.pivot.x + side * .06, y: b.pivot.y - .06, vx: side * .15, vy: 0 }); run(g, wait); g.table.pressFlipper(b.side); run(g, .5, () => { best = Math.min(best, ball(g).y); }); }
      expect(b.pivot.y - best, `${shape} ${b.deck}`).toBeGreaterThan(.22);
    }
    for (const shape of TALL) for (const l of liftsOf(shape)) { const g = arena(shape, 1); g.goal = undefined; setBall(g, { x: l.x, y: l.y, vx: 0, vy: -.1 }); step(g); expect(deckOf(shape, ball(g)), shape).toBe(l.deck - 1); }
  });
  it('can reach every door', () => { for (const shape of TALL) for (const dir of DIRS) { const g = start(); g.shape = shape; fitRoom(g); const door = doorAt(g, dir), at = { x: door.x, y: door.y }; g.phase = 'calm'; for (const w of ['north', 'east', 'south', 'west'] as const) g.here.exits[w] ??= 1; g.open = [...DIRS]; confine(shape, at, .026); setBall(g, at); expect(touchDoors(g), `${shape} ${dir}`).toBe(true); } });
  it('gives visiting bosses a World 4 board, and its own a course', () => { for (let i = 0; i < 40; i++) { const g = start({ seed: `b${i}` }); enterRoom(g, 4); const own = worldOf(g.foes.find(f => f.boss)!.def) === 5; expect(isTall(g.shape)).toBe(own); } expect(bossesOf(5)).toContain(W4_BOSSES[0]); });
});

describe('World 5 rooms and dual objectives', () => {
  it('deals the new rooms from World 5 on, never before', () => {
    const kinds = (world: 4 | 5) => new Set(Array.from({ length: 12 }, (_, i) => start({ world, seed: `k${i}` })).flatMap(g => g.dungeon.nodes.map(n => n.kind)));
    for (const k of ['relay', 'chase'] as const) { expect(kinds(5).has(k)).toBe(true); expect(kinds(4).has(k)).toBe(false); expect(KIND[k].safe).toBe(false); } expect(kinds(5).has('split')).toBe(true);
  });
  const touch = (g: Game, p: { x: number; y: number }) => { fly(g); g.invulnerable = 9; setBall(g, { x: p.x, y: p.y, vx: 0, vy: 0 }); step(g); };
  it('asks for two things in every plain fight, and opens only once both are done, in either order', () => {
    const pairs = new Set<string>();
    for (let i = 0; i < 40; i++) { const g = visit(start({ seed: `d${i}` }), 'objective'); expect(g.goal!.also, `${i}`).toBeDefined(); pairs.add(`${g.goal!.kind}+${g.goal!.also!.kind}`); if (g.goal!.kind === 'targets') expect(g.targets.length).toBeGreaterThan(2); }
    expect(pairs.size).toBeGreaterThan(8);
    const of = (move: string) => { for (let i = 0; ; i++) { const g = visit(start({ seed: `m${i}` }), 'objective'); if (g.goal!.kind === 'kill' && g.goal!.also!.kind === move) return g; } };
    let g = of('gates'); g.foes = []; g.waves = 0; fly(g); setBall(g, { x: .735, y: .5 }); step(g); expect([g.phase, g.goal!.met]).toEqual(['fight', true]); for (const o of [...g.gates!]) touch(g, o); expect(g.phase).not.toBe('fight');
    g = of('gates'); for (const f of g.foes) f.hp = 1e9; for (const o of [...g.gates!]) touch(g, o); expect([g.phase, g.goal!.also!.met]).toEqual(['fight', true]); g.foes = []; g.waves = 0; step(g); expect(g.phase).not.toBe('fight');
    g = of('relic'); expect(deckOf(g.shape, g.relic!.home)).toBe(0); expect(deckOf(g.shape, g.relic!.pocket)).toBe(decksOf(g.shape).length - 1);
  });
  it('Chase: light every gate ahead of the wave, or it carries you back to the start', () => {
    let g = visit(start(), 'chase'); expect(g.goal!.kind).toBe('outrun'); for (const o of [...g.gates!]) touch(g, o); expect(g.phase).not.toBe('fight');
    g = visit(start({ seed: 'late' }), 'chase'); g.foes = []; g.respawn = 999; fly(g); setBall(g, { x: .735, y: .4, vx: 0, vy: 0 }); g.wave!.s = courseLength(g.shape); g.wave!.wait = 0; step(g); expect(g.wave!.s).toBe(0); expect(deckOf(g.shape, ball(g))).toBe(0); expect(g.gates!.some(o => o.shut || o.lit)).toBe(false);
    g.wave!.wait = 0; g.wave!.s = courseAt(g.shape, ball(g)) + .3; g.invulnerable = 0; g.shield = 0; const was = g.cracks; step(g); expect(g.cracks).toBeGreaterThan(was);
  });
  it('Relay: checkpoints go in order and the next launch starts from the last one', () => {
    const g = visit(start(), 'relay'); for (const f of g.foes) f.hp = 1e9; expect(g.zones.filter(z => z.kind === 'haste').length).toBeGreaterThan(4);
    touch(g, g.gates![1]); expect(g.gates!.map(o => o.lit).includes(true)).toBe(false); touch(g, g.gates![0]); touch(g, g.gates![1]); expect(g.gates!.filter(o => o.lit)).toHaveLength(2);
    pressLaunch(g); expect(g.ready).toBe(true); pressLaunch(g); run(g, .1); for (let i = 0; i < 400 && g.table.ballMode === 'LAUNCHER'; i++) step(g); expect(Math.hypot(ball(g).x - g.gates![1].x, ball(g).y - g.gates![1].y)).toBeLessThan(.06);
  });
  it('saves and comes back mid-course', () => { for (const kind of ['relay', 'chase', 'split', 'objective'] as const) { const g = visit(start(), kind); const back = unpackRun(packRun(g)); expect(JSON.stringify([back.shape, back.goal, back.gates, back.wave, back.relay, back.caches])).toBe(JSON.stringify([g.shape, g.goal, g.gates, g.wave, g.relay, g.caches])); expect(stationsOf(back).length).toBe(bendsOf(g.shape).length); } });
});
