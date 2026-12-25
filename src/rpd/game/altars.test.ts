import { describe, expect, it } from 'vitest';
import { STEP, enterRoom, finishRoom, loseHeart, maxHearts, pressLaunch, startGame, step, type Config, type Game } from './engine';
import { ALTAR_NAMES, type Altar } from './altarTexts';
import { EVENTS, pick } from './npcs';
import { choosePath, enterCalm, enterNode } from './rooms';
import { packRun, unpackRun } from './resume';
import { mod, makeBundle, runMod, tagDef } from './mods';
import { consumable, givePassive, pas, passive, stash } from './items';
import { wrap } from '../ui/screens';
import { told } from '../ui/overlays';

const start = (over: Partial<Config> = {}) => startGame({ character: 'randall', main: 0, sides: [0, 1], world: 2, level: 2, seed: 'altar', free: false, ...over });
const visit = (g: Game, kind: string, extra: object = {}) => { const n = g.dungeon.nodes.find(o => o.id !== g.here.id && o.kind !== 'boss')!; Object.assign(n, { kind, saved: undefined, frozen: undefined, used: false, cleared: false, mini: false }, extra); enterNode(g, n.id); return n; };
const at = (name: Altar, g = start()) => { let v = EVENTS.indexOf(name); while (v % 7 === 0) v += EVENTS.length; visit(g, 'event', { variant: v }); expect(g.dialog!.who).toBe(name); return g; };
const choose = (g: Game, label: string) => { const c = g.dialog!.options.find(o => o.label.startsWith(label))!; expect(c, label).toBeDefined(); expect(c.off, label).toBeUndefined(); pick(g, c); return c; };
const supply = (g: Game) => Object.entries(g.supply).filter(([k]) => k !== 'socket').reduce((n, [, v]) => n + v, 0);
const hexes = (g: Game) => g.parts.filter(p => p.spec.family === 'hex').length;

describe('Altars', () => {
  it('can all turn up, the Long Table only from World 2', () => {
    for (const world of [1, 2] as const) { const met = new Set<string>(); for (let v = 1; v < 400; v++) { if (v % 7 === 0) continue; const g = start({ world }); if (v > 60) break; visit(g, 'event', { variant: v }); met.add(g.dialog!.who); } expect(ALTAR_NAMES.filter(n => met.has(n)).length).toBe(world === 1 ? 6 : 7); }
  });
  it('walks away clean from every altar, and only once', () => { for (const name of ALTAR_NAMES) { const g = at(name); choose(g, 'Walk away'); expect(g.here.used).toBe(true); expect(g.dialog).toBeUndefined(); expect(g.npcs[0].open(g).options).toHaveLength(0); } });
  it('Cradle: a Heart evens out your weapons, Souls bring Charms and a Hex, a consumable splits', () => {
    let g = start(); g.main.tier = 4; const hearts = maxHearts(g); at('The Motherless Cradle', g); choose(g, 'Feed'); expect([Math.max(...g.sides.map(s => s!.tier)), maxHearts(g), g.bundles[4].length]).toEqual([4, hearts - 1, 1]);
    g = start(); g.souls = 30; at('The Motherless Cradle', g); choose(g, 'Pay the nurse'); visit(g, 'objective'); expect([g.souls, supply(g)]).toEqual([5, 8]); visit(g, 'objective', {}); expect(supply(g)).toBe(5);
    g = start(); g.tab = []; stash(g, 'flask'); at('The Motherless Cradle', g); choose(g, 'Leave'); { const c = g.tab.filter(t => consumable(t.key)); expect(c.reduce((n, t) => n + t.n, 0)).toBe(2); expect(c.every(t => consumable(t.key)!.tier === 0)).toBe(true); }
  });
  it('Font: pegs, Hexes and keepsakes', () => {
    let g = at('The Drowned Font'); choose(g, 'Sink a peg'); expect(mod(g, 'cramped')).toBe(1); expect(Object.keys(g.passives).some(k => passive(k).tier === 4)).toBe(true);
    visit(g, 'objective'); expect(g.ballStatus.frostbitten).toBeGreaterThan(0); enterCalm(g, 3); expect(mod(g, 'cramped')).toBe(1);
    const count = (dry: boolean) => { const h = start(); h.souls = 20; at('The Drowned Font', h); if (dry) choose(h, 'Pour'); visit(h, 'objective'); return hexes(h); }; expect(count(true)).toBeLessThan(count(false));
    g = start(); g.passives = {}; givePassive(g, 'rung'); at('The Drowned Font', g); choose(g, 'Drown'); choose(g, 'Extra Rung'); expect(pas(g, 'rung')).toBe(0); expect(Object.keys(g.passives).map(k => passive(k).tier)).toEqual([2]);
  });
  it('Press: feeds on a weapon, moves a bundle, swaps a tool', () => {
    let g = at('The Blind Press'); choose(g, 'Feed it'); pick(g, g.dialog!.options[0]); expect(g.dialog!.options).toHaveLength(3); pick(g, g.dialog!.options[0]);
    expect([g.sides[0], g.here.used]).toEqual([null, true]); expect(Object.keys(g.bundles[0].at(-1)!.tags).every(k => tagDef(k).tier >= 3)).toBe(true); expect(g.bundles[4][0].tags.slow).toBe(1);
    g = start(); g.spirits = 2; g.bundles[0].push(makeBundle(g.rng, { homing: 1 })); at('The Blind Press', g); choose(g, 'Buy an hour'); pick(g, g.dialog!.options[0]); pick(g, g.dialog!.options[0]); expect([g.spirits, g.bundles[0].length, g.bundles[1].length]).toEqual([0, 0, 1]);
    g = start(); g.actives = [{ key: 'magnet', wait: 0 }, null, null]; if (g.actives[0]) { at('The Blind Press', g); const c = g.dialog!.options[2]; expect(c.label).toBe('Swap a tool'); }
  });
  it('Stage: lends three Legendaries and gives yours back, with a prop to keep for a clean show', () => {
    for (const clean of [true, false]) {
      let g = start(); g.bundles[0].push(makeBundle(g.rng, { homing: 1 })); const mine = JSON.stringify([g.main, g.sides, g.bundles]); at('The Unlit Stage', g); choose(g, 'Play the lead');
      expect([g.phase, g.main.tier, g.sides.map(s => s!.tier), g.cracks]).toEqual(['fight', 4, [4, 4], 1]);
      g = unpackRun(packRun(g)); expect(g.lent).toBeDefined();
      pressLaunch(g); for (let i = 0; i < 60; i++) step(g, STEP); if (!clean) loseHeart(g, 'Drained');
      finishRoom(g); expect(JSON.stringify([g.main, g.sides, g.bundles])).toBe(mine); expect(g.lent).toBeUndefined(); expect(g.wares).toHaveLength(clean ? 3 : 0);
      if (clean) { expect(g.wares[0].buy(g)).toBe(''); expect(g.gear.at(-1)).toMatchObject({ tier: 4 }); }
    }
    const g = start(); g.souls = 20; at('The Unlit Stage', g); expect(told(g, false)).toBe(false); choose(g, 'Buy a ticket'); expect(told(g, false)).toBe(true); enterCalm(g, 3); expect(told(g, false)).toBe(false);
    const h = start(); h.bundles[0].push(makeBundle(h.rng, { homing: 1, dull: 1 })); at('The Unlit Stage', h); choose(h, 'Swap masks'); pick(h, h.dialog!.options[0]); const tags = h.bundles[0][0].tags; expect(tags.dull).toBe(1); expect(tags.homing).toBeUndefined(); expect(Object.keys(tags).filter(k => !tagDef(k).curse).map(k => tagDef(k).tier)).toEqual([tagDef('homing').tier]);
  });
  it('Scale: empties your hands for two fights, and pays back at the boss', () => {
    let g = at('The Tide Scale'); const souls = g.souls; choose(g, 'Empty'); expect(g.souls).toBe(souls + 40); for (const left of [1, 0]) { visit(g, 'objective'); expect([supply(g), g.vows.empty]).toEqual([0, left]); } visit(g, 'objective'); expect(supply(g)).toBe(5);
    g = start(); g.souls = 30; at('The Tide Scale', g); choose(g, 'Lend'); visit(g, 'objective'); loseHeart(g, 'Ball shattered'); expect(g.vows.tide).toBe(60); g.phase = 'doors'; enterRoom(g, 4); const before = g.souls; finishRoom(g); expect(g.souls).toBeGreaterThanOrEqual(before + 60); expect(g.vows.tide).toBeUndefined();
    g = start(); g.tab = []; stash(g, 'lint', 2); at('The Tide Scale', g); choose(g, 'Trade'); expect(g.tab.flatMap(t => consumable(t.key)?.tier ?? [])).toEqual([2]);
  });
  it('Till: shows the prize, hides the price, and forgets a Jinx', () => {
    const bills = new Set<string>();
    for (let s = 0; s < 30; s++) { const g = start({ seed: `till${s}` }); g.souls = 50; at('The Smiling Till', g); const c = g.dialog!.options[0]; if (c.off) continue; pick(g, c); bills.add(g.message.split('says: ')[1]); }
    expect([...bills].sort()).toEqual(['1 max Heart', '2 cracks', 'every Soul']);
    const g = start(); g.spirits = 2; g.sworn.lead = 1; at('The Smiling Till', g); choose(g, 'Pay off'); choose(g, runMod('lead').name); expect([mod(g, 'lead'), mod(g, 'markup'), g.spirits]).toEqual([0, 1, 0]);
  });
  it('Long Table: the bad half ends with the level and the good half stays', () => {
    let g = at('The Long Table'); choose(g, 'Sit down'); const good = Object.keys(g.sworn)[0], bad = Object.keys(g.mods).find(k => runMod(k).kind === 'hyperJinx')!; expect(runMod(good).kind).toBe('hyperBlessing');
    g.phase = 'doors'; enterRoom(g, 4); finishRoom(g); while (g.phase === 'reward') { g.rewards = []; g.picks = 1; g.phase = 'paths'; } g.phase = 'paths'; choosePath(g, 0); expect([mod(g, good), mod(g, bad)]).toEqual([1, 0]);
    g = start(); g.spirits = 3; at('The Long Table', g); choose(g, 'Raise'); enterRoom(g, 4); expect(g.foes.find(f => f.boss)!.hp / g.foes.find(f => f.boss)!.maxHp).toBeCloseTo(.85, 1);
    g = start(); g.passives = {}; for (let i = 0; i < 5; i++) givePassive(g, 'rung'); givePassive(g, 'goldcore'); at('The Long Table', g); choose(g, 'Everything'); expect(Object.keys(g.passives)).not.toContain('rung'); expect(Object.keys(g.passives).map(k => passive(k).tier).sort()).toEqual([passive('rung').tier, 4].sort()); expect(Object.keys(g.sworn)).toHaveLength(1);
  });
  it('never says more than an answer can hold', () => { for (const name of ALTAR_NAMES) for (let s = 0; s < 60; s++) { const g = at(name, start({ seed: `w${s}` })); for (const o of g.dialog!.options) expect(wrap(o.hint ?? '', 74).length, o.hint).toBeLessThanOrEqual(2); } });
});
