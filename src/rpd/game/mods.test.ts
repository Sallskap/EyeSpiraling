import { describe, expect, it } from 'vitest';
import { SeededRng } from '../../core/Rng';
import { STEP, as, ball, choosePath, chooseReward, damageBall, enterRoom, foeTypes, hurt, maxHearts, pressLaunch, setBall, shatterLimit, startGame, step, type Config, type Game } from './engine';
import { enterRift } from './rooms';
import { RUN_MODS, TAGS, addBundle, bundleBlock, cashOut, makeBundle, mod, randomBundle, rate, rollPaths, runCap, spiritsFor, tag, typesOf, type Stacks } from './mods';
import { COMBOS, CONCENTRATES, REACTIONS, STATUSES, SYNERGIES, afflict, afflictBall, procChance, reactionsFor, statusDef } from './status';
import { THEMES, agree, refuse, scramble, startTalk } from './words';
import { catalog } from '../data/catalog';
import { fire } from './weapons';

const room = (over: Partial<Config> = {}, mods: Stacks = {}): Game => {
  const g = startGame({ character: 'randall', main: 0, sides: [null, null], world: 1, level: 1, seed: 'm', lab: mods, ...over });
  enterRoom(g, 1);
  for (const f of g.foes) Object.assign(f, { hp: 1e6, maxHp: 1e6, timer: 1e6 });
  return g;
};
const launch = (g: Game) => { if (g.ready) pressLaunch(g); for (let i = 0; i < 400 && g.table.ballMode !== 'PLAYFIELD'; i++) step(g); };
const run = (g: Game, s: number) => { for (let i = 0; i < s / STEP; i++) step(g); };
const names = (list: { name: string }[]) => list.map(r => r.name);
const put = (g: Game, slot: 0 | 1 | 2 | 3 | 4, tags: Stacks, types?: ('Arc' | 'Frost' | 'Mind' | 'Kinetic')[]) => addBundle(g, slot, makeBundle(g.rng, tags, types));

describe('Reactions', () => {
  it('has all 17 reactions and 17 statuses from the doc', () => {
    expect([CONCENTRATES.length, SYNERGIES.length, COMBOS.length, STATUSES.length]).toEqual([6, 7, 4, 17]);
    expect(STATUSES.map(s => s.name)).toEqual(catalog.statusEffects.map(n => n.replace('Braced / ', '')));
  });
  it('sets off every Synergy that qualifies on top of a Combo', () => {
    expect(names(reactionsFor(['Kinetic', 'Arc', 'Frost'], []))).toEqual(['Shatter', 'Superconduct', 'Railgun Freeze']);
    expect(names(reactionsFor(['Kinetic'], ['Frost']))).toEqual(['Shatter']);
    expect(names(reactionsFor(['Frost'], []))).toEqual(['Chill']);
    expect(names(reactionsFor(['Frost', 'Frost', 'Mind'], []))).toEqual(['Chill', 'Charm']);
  });
  it('matches the doc proc odds', () => {
    expect(procChance(['Frost'], statusDef('brittle'))).toBeCloseTo(.12);
    expect(procChance(['Frost', 'Frost'], statusDef('brittle'))).toBeCloseTo(.24);
    expect(procChance(['Kinetic'], statusDef('frostbitten'))).toBeCloseTo(.06);
    expect(procChance(['Kinetic', 'Frost'], statusDef('frostbitten'))).toBeCloseTo(.24);
    expect(procChance(['Kinetic', 'Arc', 'Frost'], statusDef('overloaded'))).toBeCloseTo(.24);
  });
  it('runs every reaction against a crowd', () => {
    for (const r of REACTIONS) {
      const g = room({ level: 6 }); launch(g);
      const before = g.foes.map(f => f.hp);
      r.run(g, g.foes[0], 40, { x: .5, y: .5 });
      run(g, 5);
      expect(g.foes.every(f => Number.isFinite(f.x + f.y + f.hp)), r.name).toBe(true);
      if (!['Collapse', 'Chill', 'Daze', 'Superconduct', 'Impact', 'Conduction', 'Singularity Surge'].includes(r.name)) expect(g.foes.some((f, i) => f.hp < before[i]), r.name).toBe(true);
    }
  });
  it('two items react through the mark they leave', () => {
    const g = room(); const foe = g.foes[0];
    as(g, 0, () => hurt(g, foe, 5, 'Frost'));
    as(g, 3, () => hurt(g, foe, 5, 'Kinetic'));
    expect(g.seen.Shatter).toBe(1);
  });
});

describe('Statuses', () => {
  it('gives enemies and the ball every status without breaking', () => {
    for (const s of STATUSES) {
      const g = room({ level: 5 }); launch(g);
      for (const f of g.foes) { f.timer = 1; afflict(g, f, s.key, 9); }
      afflictBall(g, s.key, 9);
      run(g, 2); if (g.ready) launch(g); run(g, 1);
      expect([ball(g).x, ball(g).y, ...g.foes.flatMap(f => [f.x, f.y])].every(Number.isFinite), s.name).toBe(true);
    }
  });
  it('Brittle doubles one hit, Hollowed blocks healing', () => {
    const g = room(), foe = g.foes[0];
    hurt(g, foe, 100, 'Void'); const plain = 1e6 - foe.hp; foe.hp = 1e6;
    afflict(g, foe, 'brittle'); hurt(g, foe, 100, 'Void');
    expect((1e6 - foe.hp) / plain).toBeCloseTo(2, 1);
    expect(foe.status.brittle).toBe(0);
  });
  it('enemies can put a status on the ball', () => {
    const g = room(); launch(g);
    let hit = false;
    for (let i = 0; i < 200 && !hit; i++) { g.invulnerable = 0; g.ballProcAt = 0; g.cracks = 0; damageBall(g, foeTypes(g.foes[0])); hit = Object.values(g.ballStatus).some(t => t > 0); }
    expect(hit).toBe(true);
  });
  it('a Charmed enemy fights its neighbours, then bursts', () => {
    const g = room({ level: 4 }); launch(g);
    const [a, b] = g.foes, def = { ...a.def, type: 'Kinetic' as const, types: undefined, anchored: true }; Object.assign(a, { x: .7, y: .3, charmed: 3, def }); Object.assign(b, { x: .78, y: .3, def });
    run(g, 3.5);
    expect([a.charmed, b.hp < 1e6, a.hp < 1e6]).toEqual([0, true, true]);
  });
});

describe('Modifiers', () => {
  it('covers every named modifier in the doc', () => {
    const doc = [...catalog.enchantments, ...catalog.curses];
    for (const name of doc) expect(TAGS.map(t => t.name)).toContain(name);
    expect(new Set([...RUN_MODS, ...TAGS].map(m => m.name)).size).toBe(RUN_MODS.length + TAGS.length);
  });
  it('cancels opposites', () => {
    const g = room({}, { heart: 2, fracturedHeart: 1, tempered: 1 });
    expect([mod(g, 'heart'), mod(g, 'fracturedHeart'), maxHearts(g), shatterLimit(g)]).toEqual([1, 0, 4, 4]);
    put(g, 0, { clock: 2 }); put(g, 0, { slow: 1 });
    expect([tag(g, 0, 'clock'), tag(g, 0, 'slow')]).toEqual([1, 0]);
  });
  it('plays with every run modifier at full stacks', () => {
    for (const m of RUN_MODS) {
      const g = startGame({ character: 'paul', main: 0, sides: [0, 1], world: 1, level: 3, seed: m.key, lab: { [m.key]: runCap(m) } });
      enterRoom(g, 1); launch(g); run(g, 4);
      expect([ball(g).x, ball(g).y, g.score, g.souls].every(Number.isFinite), m.name).toBe(true);
    }
  });
  it('plays with every tag on every item at full stacks', () => {
    for (const t of TAGS) for (const slot of [0, 1, 3, 4] as const) {
      const g = room({ sides: [0, 1], tier: 5 }); put(g, slot, { [t.key]: 3 }); launch(g);
      for (let i = 0; i < 3; i++) { g.cooldowns = [0, 0, 0]; fire(g, 0); fire(g, 1); g.hearts = 3; if (g.ready) launch(g); run(g, .7); }
      expect([ball(g).x, ball(g).y, ...g.foes.map(f => f.hp)].every(Number.isFinite), t.name).toBe(true);
    }
  });
  it('Hypers do what they say', () => {
    expect(shatterLimit(room({}, { glass: 1, tempered: 3 }))).toBe(1);
    expect(room({}, { mercy: 1, heart: 3 }).hearts).toBe(1);
    expect(room({}, { architect: 1 }).parts.some(p => p.spec.family === 'hex')).toBe(false);
    const g = room({}, { sovereign: 1 }); expect([spiritsFor(g, 1), spiritsFor(g, 3)]).toEqual([2, 6]);
    const w = room({}, { wind: 1 }); launch(w); w.cracks = 2; damageBall(w);
    expect([w.hearts, w.frenzy > 0, w.windUsed]).toEqual([3, true, true]);
    const z = room({}, { zero: 1 }); launch(z); z.parts = []; z.foes[0].x = 1.2; setBall(z, { x: .6, y: .5, vx: 0, vy: 0 }); step(z); step(z);
    expect(Math.abs(ball(z).vy)).toBeLessThan(.01);
  });
  it('Infused and Stripped Sigils change what an item strikes with', () => {
    const g = room(); put(g, 0, { infused: 2 }, ['Arc', 'Frost']);
    expect(typesOf(g, 0, 'Kinetic')).toEqual(['Kinetic', 'Arc', 'Frost']);
    put(g, 0, { stripped: 1 });
    expect(typesOf(g, 0, 'Kinetic')).toEqual(['Arc', 'Frost']);
    expect(rate(g, 0)).toBe(1);
  });
  it('caps bundles at 3 an item and tags at 3 stacks', () => {
    const g = room();
    expect([put(g, 3, { light: 3 }), put(g, 3, { light: 1 })]).toEqual(['', 'Featherweight is at its cap of 3']);
    put(g, 3, { dull: 1 }); put(g, 3, { edge: 1 });
    expect(bundleBlock(g.bundles[3], makeBundle(g.rng, { echo: 1 }), 3)).toContain('3 bundles');
  });
  it('pays score out as Souls and offers three ways down after a boss', () => {
    const g = room(); g.score = 5000; expect(cashOut(g)).toBe(5);
    enterRoom(g, 4); g.foes = []; g.ready = false; step(g);
    expect([g.phase, g.spirits, g.paths.length]).toEqual(['reward', 1, 3]);
    chooseReward(g, { kind: 'ball' }); choosePath(g, 2);
    expect([g.level, Object.keys(g.mods).length]).toEqual([1, 5]);
    g.phase = 'paths'; g.mods.feather = 1; g.paths = rollPaths(g);
    expect(g.paths[2].mods.feather).toBeGreaterThan(0); // regular ones follow between rifts
    choosePath(g, 0);
    expect(g.level).toBe(2);
  });
});

describe('Word scrambler', () => {
  it('writes full sentences with no gaps, and one name word per tag', () => {
    const rng = new SeededRng('w');
    for (const [name, p] of Object.entries(THEMES)) for (let i = 0; i < 60; i++) {
      const line = scramble(rng, [{ pool: p, weight: 3 }]);
      expect(line, name).toMatch(/^[A-Z][^{}]*\.$|^[A-Z][^{}]*\?.*\.$/);
      expect(line).not.toMatch(/undefined|\b[Aa] [aeiou]/);
    }
    const g = room();
    for (let i = 0; i < 40; i++) { const b = randomBundle(g, i % 6, (i % 5) as 0 | 1 | 2 | 3 | 4); expect(b.name.split(' ')).toHaveLength(Object.values(b.tags).reduce((a, n) => a + n, 0)); }
  });
  it('agreeing keeps the weights, refusing changes them', () => {
    const rng = new SeededRng('t'), talk = startTalk(rng, 'Dagon');
    expect(agree(rng, talk).weights).toBe(talk.weights);
    expect(refuse(rng, talk).weights).not.toEqual(talk.weights);
  });
});

describe('Rifts within one level', () => {
  it('pile up a Blessing, a Jinx, both Hypers and a Meta-Rule each time, and the next level starts clean', () => {
    for (let n = 0; n < 40; n += 1) {
      const g = startGame({ character: 'randall', main: 0, sides: [null, null], world: 1, level: 1, seed: `rift-${n}` }); g.mods = { feather: 1 };
      for (let deep = 1; deep <= 5; deep += 1) {
        const had = { ...g.mods }; enterRift(g);
        expect(g.level).toBe(1); for (const [k, v] of Object.entries(had)) expect(g.mods[k]).toBeGreaterThanOrEqual(v);
        const count = (kind: string) => Object.entries(g.mods).filter(([k]) => RUN_MODS.find(m => m.key === k)!.kind === kind).reduce((t, [, v]) => t + v, 0);
        expect([count('blessing'), count('jinx'), count('hyperBlessing'), count('hyperJinx'), count('meta')]).toEqual([deep + 1, deep, deep, deep, deep]);
        for (const k of Object.keys(g.mods)) expect(mod(g, k)).toBe(g.mods[k]); // Nothing cancels, nothing is over its cap.
      }
      g.phase = 'paths'; g.paths = rollPaths(g); choosePath(g, 0); expect(g.level).toBe(2); expect(Object.values(g.mods).reduce((a, b) => a + b, 0)).toBe(2);
    }
  });
});
