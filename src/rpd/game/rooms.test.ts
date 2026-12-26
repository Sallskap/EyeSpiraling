import { bubbleAt } from './minefield';
import { describe, expect, it } from 'vitest';
import { SeededRng } from '../../core/Rng';
import { STEP, ball, choosePath, chooseReward, enterRoom, live, pressLaunch, setBall, skipReward, startGame, step, travel, type Config, type Game } from './engine';
import { DIRS, HIDDEN, wayOf, KIND, SIZES, makeDungeon, routeTo, type RoomKind, type Size } from './dungeon';
import { doorAt, exitAt, doorState, enterNode, enterRift, finishRoom, pokeDoor } from './rooms';
import { ACTIVES, CONSUMABLES, PASSIVES, give, givePassive, stash, take, useActive, useConsumable } from './items';
import { EVENTS, offer, pick, pokeNpc, strike } from './npcs';
import { choosePart, buildDown, isPermanent, stockOf } from './parts';
import { makeBundle, randomBundle, randomMods } from './mods';

const start = (over: Partial<Config> = {}) => startGame({ character: 'randall', main: 0, sides: [null, null], world: 1, level: 1, seed: 'r', ...over });
const run = (g: Game, s: number) => { for (let i = 0; i < s / STEP; i++) { step(g); g.hearts = Math.max(g.hearts, 2); } };
const launch = (g: Game) => { if (g.ready) pressLaunch(g); for (let i = 0; i < 500 && !live(g) && !g.dialog; i++) step(g); };
/** Turn some room of the map into the one wanted, and walk in. */
const visit = (g: Game, kind: RoomKind, more: object = {}) => { const n = g.dungeon.nodes.find(x => x.id !== g.dungeon.start && x.id !== g.dungeon.boss && x.id !== g.here.id && x.kind !== 'hidden')!; Object.assign(n, { saved: undefined, cleared: false, used: false, seen: false, kind }, more); enterNode(g, n.id); return n; };
const finite = (g: Game, why: string) => expect([g.souls, g.score, g.hearts, g.table.ball.x, g.table.ball.y, ...g.foes.flatMap(f => [f.x, f.y, f.hp])].every(Number.isFinite), why).toBe(true);

describe('Dungeon maps', () => {
  it('keeps every room reachable from every other, at the right size', () => {
    for (const size of Object.keys(SIZES) as Size[]) for (let i = 0; i < 25; i++) {
      const d = makeDungeon(new SeededRng(`${size}${i}`), size), open = d.nodes.filter(n => !['hidden', 'boss'].includes(n.kind));
      expect(d.nodes.filter(n => n.kind !== 'hidden').length - 2).toBeGreaterThanOrEqual(SIZES[size][0]);
      expect(d.nodes.filter(n => n.kind !== 'hidden').length - 2).toBeLessThanOrEqual(SIZES[size][1]);
      for (const a of open) for (const to of [open[0].id, open[open.length - 1].id, d.boss]) expect(routeTo(d, a.id, to).length, `${size} ${a.id}>${to}`).toBeGreaterThan(0);
      for (const k of ['shop', 'forge', 'alchemy', 'campfire', 'treasure', 'event', 'objective']) expect(open.some(n => n.kind === k), k).toBe(true);
      expect(d.nodes.some(n => n.kind === 'hidden')).toBe(true);
    }
  });
});

describe('Rooms', () => {
  it('holds 8-10 sockets with 20-40% Hexes in World 1, and 10-15 with 30-50% in World 2', () => {
    for (const [world, lo, hi, a, b] of [[1, 8, 10, .2, .4], [2, 10, 15, .3, .5]] as const) {
      const counts = new Set<number>();
      for (let i = 0; i < 60; i++) {
        const g = start({ world, seed: `s${i}` }); visit(g, (['objective', 'trap', 'gauntlet', 'trial'] as const)[i % 4]);
        const socks = g.table.board.attachmentPoints.filter(isPermanent), hexed = socks.filter(s => g.parts.some(p => p.spec.family === 'hex' && p.socks.includes(s))).length;
        counts.add(socks.length);
        expect(socks.length).toBeGreaterThanOrEqual(lo); expect(socks.length).toBeLessThanOrEqual(hi);
        expect(hexed / socks.length).toBeGreaterThanOrEqual(a); expect(hexed / socks.length).toBeLessThanOrEqual(b);
      }
      expect(counts.size).toBe(hi - lo + 1);
    }
  });

  it('takes the ball through an open door, and keeps doors shut mid-fight', () => {
    const g = start(), dir = DIRS.find(d => exitAt(g, d) !== undefined)!, to = exitAt(g, dir)!;
    expect(doorState(g, dir)).toBe('open');
    launch(g);
    setBall(g, { x: doorAt(g, dir).x + (dir === 'left' ? .12 : dir === 'right' ? -.12 : 0), y: doorAt(g, dir).y + (dir === 'up' ? .12 : 0), vx: dir === 'left' ? -1 : dir === 'right' ? 1 : 0, vy: dir === 'up' ? -1 : 0 });
    run(g, .4);
    expect([g.here.id, g.ready]).toEqual([to, true]);
    visit(g, 'objective');
    for (const d of DIRS) if (exitAt(g, d) !== undefined) { expect(doorState(g, d)).toBe('locked'); expect(travel(g, d)).toBe(false); }
    g.foes = []; g.goal = { kind: 'kill', need: 1, done: 0, text: '' }; finishRoom(g); skipReward(g);
    const back = DIRS.find(d => exitAt(g, d) !== undefined)!, was = g.here.id, parts = g.parts.length;
    expect(pokeDoor(g, doorAt(g, back))).toBe(true);
    enterNode(g, was);
    expect([g.phase, g.parts.length]).toEqual(['doors', parts]);
  });

  it('breaks into Hidden Rooms after two hits', () => {
    const g = start(), host = g.dungeon.nodes.find(n => Object.keys(n.walls).length)!; enterNode(g, host.id);
    g.phase = 'calm'; g.foes = []; g.goal = undefined; g.parts = []; launch(g);
    const dir = DIRS.find(d => g.here.walls[wayOf(g.facing, d)])!, hidden = g.here.walls[wayOf(g.facing, dir)]!.to;
    for (let i = 0; i < 2; i++) { setBall(g, { x: doorAt(g, dir).x + (dir === 'left' ? .06 : dir === 'right' ? -.06 : 0), y: doorAt(g, dir).y + (dir === 'up' ? .06 : 0), vx: dir === 'left' ? -1 : dir === 'right' ? 1 : 0, vy: dir === 'up' ? -1 : 0 }); for (let k = 0; k < 8; k++) step(g); if (!i) run(g, .5); }
    expect(exitAt(g, dir) === hidden || g.here.id === hidden).toBe(true);
  });

  it('runs every room kind in both worlds without breaking', () => {
    for (const world of [1, 2] as const) for (const kind of Object.keys(KIND).filter(k => !['boss', 'hidden'].includes(k)) as RoomKind[]) for (let variant = 0; variant < 6; variant++) {
      const g = start({ world, level: 1 + variant, seed: `${kind}${variant}` }); visit(g, kind, { variant });
      g.dialog = undefined; if (g.phase === 'campfire') g.phase = 'calm';
      for (let i = 0; i < 3; i++) { launch(g); run(g, 2); g.dialog = undefined; if (['won', 'lost', 'reward'].includes(g.phase)) break; }
      finite(g, kind);
    }
  }, 60_000);

  it('can finish every objective', () => {
    const won = new Set<string>();
    for (let i = 0; i < 80; i++) {
      const g = start({ seed: `o${i}` }); visit(g, (['objective', 'gauntlet', 'trial', 'trap', 'game'] as const)[i % 5], { variant: i });
      const kind = g.goal!.kind; launch(g);
      for (let t = 0; t < 40 && g.phase === 'fight'; t++) {
        if (kind === 'pool') { for (const b of g.billiards) Object.assign(b, { x: .2, y: .14, vx: 0, vy: 0 }); } else if (kind === 'mines') { for (const [n, c] of g.minefield!.cells.entries()) if (!c.gone && !c.open && !c.mine && live(g)) { setBall(g, { ...bubbleAt(n), vx: 0, vy: 0 }); break; } } else g.foes = g.foes.filter(() => false);
        if (kind === 'score') g.score += 1000; if (g.targets[0] && live(g)) setBall(g, { ...g.targets[0] }); if (kind === 'survive') g.goal!.done += 5;
        step(g); if (!live(g)) launch(g); g.hearts = 3; g.invulnerable = 1;
      }
      if (g.phase !== 'fight') won.add(kind);
      expect(g.phase, `${kind} ${i}`).not.toBe('fight');
    }
    expect([...won].sort()).toEqual(['kill', 'king', 'mines', 'pool', 'score', 'survive', 'targets']);
  });

  it('pays a choice after a fight, then opens the doors, and paths after a boss', () => {
    const g = start(); enterRoom(g, 1); g.foes = []; g.ready = false; step(g);
    expect([g.phase, g.rewards.length >= 4]).toEqual(['reward', true]);
    chooseReward(g, g.rewards.find(r => r.kind === 'loot') ?? g.rewards[0]); expect(g.phase).toBe('doors');
    enterRoom(g, 4); g.foes = []; g.ready = false; step(g); chooseReward(g, { kind: 'ball' });
    expect([g.phase, g.paths[0].size, g.paths[2].rift]).toEqual(['paths', 'Tiny', true]);
    choosePath(g, 1); expect([g.level, g.phase, g.here.kind]).toEqual([2, 'calm', 'calm']);
    const map = g.dungeon.nodes.filter(n => n.kind !== 'hidden').map(n => `${n.col},${n.row}`).join(); enterRift(g);
    expect([g.level, g.dungeon.nodes.filter(n => n.kind !== 'hidden' && n.kind !== 'greedy').map(n => `${n.col},${n.row}`).join() === map]).toEqual([2, true]);
  });
});

describe('Items', () => {
  it('has 12 actives, 26 passives and 40 Invocations, each with its own key', () => {
    expect([ACTIVES.length, PASSIVES.length, CONSUMABLES.length]).toEqual([12, 26, 40]);
    expect(new Set([...ACTIVES, ...PASSIVES, ...CONSUMABLES].map(i => i.key)).size).toBe(78);
  });

  it('uses every active and Invocation in a live fight', () => {
    for (const d of ACTIVES) { const g = start({ seed: d.key }); visit(g, 'objective'); launch(g); run(g, .5); g.cracks = 2; g.score = 5000; give(g, { kind: 'active', key: d.key }); g.history = [{ x: .7, y: .3, vx: 0, vy: 0, cracks: 0 }]; if (!live(g)) launch(g); useActive(g, 0); expect(g.actives[0]!.wait, d.name).toBeGreaterThan(0); run(g, 1.5); finite(g, d.name); }
    const idle: string[] = [];
    for (const d of CONSUMABLES) { const g = start({ seed: d.key }); visit(g, 'gauntlet'); /* always has someone to hit */ launch(g); run(g, .4); if (!live(g)) launch(g); g.hearts = 1; g.cracks = 1; stash(g, 'jar'); stash(g, d.key); const n = g.tab.length, had = g.tab.find(s => s.key === d.key)!.n; useConsumable(g, d.key); if (g.message.includes('would do nothing')) idle.push(d.key); else expect(g.tab.length < n || (g.tab.find(s => s.key === d.key)?.n ?? 0) <= had, d.name).toBe(true); for (let i = 0; i < 100; i++) step(g); finite(g, d.name); }
    // These need something this room did not have.
    expect(idle.filter(k => !['flare', 'wedge', 'dust', 'die', 'seal'].includes(k))).toEqual([]);
  });

  it('runs with every passive held and levelled up', () => {
    const g = start({ sides: [0, 1] }); for (const p of PASSIVES) for (let i = 0; i <= p.cap; i++) givePassive(g, p.key);
    for (let i = 0; i < 4; i++) { visit(g, 'objective'); launch(g); run(g, 4); finite(g, 'passives'); }
    expect(ball(g)).toBeDefined();
  });

  it('caps the Invocation Tab at 8 kinds and 5 of each', () => {
    const g = start(); for (let i = 0; i < 9; i++) stash(g, 'jar'); expect(g.tab[0].n).toBe(5);
    for (const c of CONSUMABLES) stash(g, c.key); expect(g.tab).toHaveLength(8); take(g, 'jar'); expect(g.tab[0].n).toBe(4);
  });

  it('limits building to your supply when free build is off', () => {
    const g = start({ free: false }); visit(g, 'objective');
    expect([stockOf(g, 'socket'), Object.entries(g.supply).filter(([k]) => k !== 'socket').reduce((n, [, v]) => n + v, 0)]).toEqual([5, 5]);
    choosePart(g, 'spike'); expect(g.build.key).toBeUndefined();
    g.table.board.attachmentPoints.length = 3; choosePart(g, 'socket'); buildDown(g, { x: .5, y: .66 }); expect(stockOf(g, 'socket')).toBe(4);
  });
});

describe('Shopkeepers and events', () => {
  it('answers every option of every event and Hidden Room, rich or broke', () => {
    for (const rich of [true, false]) for (const [kind, list] of [['event', EVENTS.map((_, i) => ({ variant: i }))], ['hidden', HIDDEN.flatMap(hidden => ['A', 'B'].map(side => ({ hidden, side })))]] as const) for (const more of list) for (let i = 0; i < 6; i++) {
      const g = start({ seed: `${JSON.stringify(more)}${i}` }); g.souls = rich ? 500 : 0; if (rich) { stash(g, 'jar', 2); g.bundles[0].push(randomBundle(g, 3, 0)); g.bundles[4].push(makeBundle(g.rng, { homing: 1 }, undefined, 2)); }
      visit(g, kind, more); expect(g.dialog, JSON.stringify(more)).toBeDefined();
      const c = g.dialog!.options[i]; if (!c) continue;
      expect(c.label).not.toMatch(/undefined|NaN/); expect(c.hint ?? '').not.toMatch(/undefined|NaN/);
      pick(g, c); if (c.off) expect(g.dialog).toBeDefined(); g.dialog = undefined; launch(g); run(g, .5); finite(g, c.label); expect(g.message).not.toMatch(/undefined|NaN/);
    }
  });

  it('sells, forges and brews', () => {
    const g = start({ sides: [0, null] }); g.souls = 1000;
    visit(g, 'shop'); expect(g.wares.length).toBeGreaterThanOrEqual(7); expect(new Set(g.wares.map(w => `${w.x},${w.y}`)).size).toBe(g.wares.length);
    const w = g.wares.find(x => x.price > 0)!, n = g.wares.length; offer(g, w); pick(g, g.dialog!.options[0]); expect([g.souls, g.wares.length]).toEqual([1000 - w.price, n - 1]);
    expect(pokeNpc(g, g.npcs[0])).toBe(true); const old = g.wares; pick(g, g.dialog!.options[0]); expect(g.wares).not.toBe(old); g.dialog = undefined;
    visit(g, 'forge'); for (const x of [...g.wares]) { offer(g, x); pick(g, g.dialog!.options[0]); } expect(g.gear.length).toBeGreaterThan(3);
    const side = g.gear.findIndex(x => x.kind === 'side'); strike(g, side); expect(g.sides[1] || g.sides[0]!.tier).toBeTruthy();
    const b = g.gear.findIndex(x => x.kind === 'bundle'); strike(g, b); pick(g, g.dialog!.options[0]); expect(g.bundles[0].length + g.bundles[3].length).toBeGreaterThan(0);
    visit(g, 'alchemy'); offer(g, g.wares[0]); pick(g, g.dialog!.options[0]); expect(g.bundles[4]).toHaveLength(1);
    visit(g, 'treasure'); offer(g, g.wares[0]); pick(g, g.dialog!.options[0]); expect(g.wares).toHaveLength(0);
  });

  it('pauses the room and talks when the ball bumps a shopkeeper', () => {
    const g = start(); visit(g, 'shop'); g.wares = []; g.parts = []; launch(g);
    setBall(g, { x: g.npcs[0].x, y: g.npcs[0].y }); step(g);
    expect(g.dialog?.who).toBe('Nyarlathotep'); const t = g.time; run(g, .2); expect(g.time).toBe(t);
  });
});

describe('Randomize', () => {
  it('deals modifiers of the asked kinds and stacked tags', () => {
    const rng = new SeededRng('z'), g = start(); let stacked = 0;
    for (let i = 0; i < 40; i++) { expect(Object.keys(randomMods(rng, ['hyperBlessing', 'hyperJinx', 'meta'], 1))).toHaveLength(3); if (Object.values(randomBundle(g, 3, 0, true).tags).some(n => n > 1)) stacked++; }
    expect(stacked).toBeGreaterThan(15); expect(stacked).toBeLessThan(40);
  });
});
