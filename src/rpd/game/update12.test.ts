import { beforeEach, describe, expect, it } from 'vitest';
import { STEP, ball, enterRoom, finishRoom, pressLaunch, setBall, startGame, step, type Config, type Game } from './engine';
import { decode, encode } from './save';
import { costsHeart, lastHeart, packRun, saveRun, takeRun, unpackRun } from './resume';
import { enterNode } from './rooms';
import { EVENTS, pick } from './npcs';
import { PinballBoard } from '../../mechanics/PinballBoard';
import { SeededRng } from '../../core/Rng';
import type { HiddenRoom, RoomKind } from './dungeon';
import { BALLS, SIDE_WEAPONS } from './data';
import { flavor } from './flavor';
import { weaponSummary } from './weapons';
import { quitItems } from '../ui/menus';

const start = (over: Partial<Config> = {}) => startGame({ character: 'randall', main: 0, sides: [0, 1], world: 1, level: 2, seed: 'twelve', free: false, ...over });
const run = (g: Game, secs: number) => { for (let t = 0; t < secs; t += STEP) step(g, STEP); };
const launch = (g: Game) => { pressLaunch(g); for (let i = 0; i < 400 && g.table.ballMode !== 'PLAYFIELD'; i++) step(g, STEP); };
const visit = (g: Game, kind: RoomKind, extra: object = {}) => { const n = g.dungeon.nodes.find(o => o.id !== g.here.id && o.kind !== 'boss')!; Object.assign(n, { kind, saved: undefined, frozen: undefined, used: false, cleared: false }, extra); enterNode(g, n.id); return n; };
/** Everything about the room and the run that you could notice. */
const view = (g: Game) => JSON.parse(JSON.stringify({ phase: g.phase, here: g.here.id, hearts: g.hearts, cracks: g.cracks, souls: g.souls, spirits: g.spirits, tier: g.ballTier, main: g.main, sides: g.sides, tab: g.tab, gear: g.gear, supply: g.supply, goal: g.goal, mods: g.mods, order: g.bossOrder, shape: g.shape, facing: g.facing, open: g.open, charges: g.charges, ready: g.ready,
  foes: g.foes.map(f => [f.def.name, f.x, f.y, f.hp, f.maxHp]), parts: g.parts.map(p => [p.spec.key, p.x, p.y, p.rot, p.mine]), sockets: g.table.board.attachmentPoints.map(s => [s.id, s.x, s.y]), wares: g.wares.map(w => [w.name, w.price, w.x, w.y]), npcs: g.npcs.map(n => [n.who, n.x, n.y]), rewards: g.rewards, targets: g.targets, nodes: g.dungeon.nodes.map(n => [n.kind, n.seen, n.known, n.cleared, n.used, n.rift, n.exits, n.walls]) }));

const box = new Map<string, string>();
beforeEach(() => { box.clear(); (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => { box.set(k, v); }, removeItem: (k: string) => { box.delete(k); } }; });

describe('Saving a run', () => {
  it('writes webs of objects that point at each other', () => {
    const a: Record<string, unknown> = { n: Infinity, set: new Set([1]), map: new Map([['k', [1, 2]]]), rng: new SeededRng('x'), board: new PinballBoard(), f: () => 1 }; a.self = a; (a.rng as SeededRng).next();
    const next = Object.assign(new SeededRng(0), a.rng).next(), b = decode(encode(a)) as typeof a;
    expect([b.self === b, b.n, (b.set as Set<number>).has(1), (b.map as Map<string, number[]>).get('k'), 'f' in b]).toEqual([true, Infinity, true, [1, 2], false]);
    expect((b.rng as SeededRng).next()).toBe(next); expect(b.board).toBeInstanceOf(PinballBoard);
  });
  it('comes back before a launch exactly as it was, with no Heart taken', () => {
    for (const world of [1, 2, 3] as const) for (let s = 0; s < 6; s++) {
      const g = start({ world, seed: `p${s}`, character: (['randall', 'chester', 'paul'] as const)[s % 3] }); enterRoom(g, s % 2 ? 4 : 1); g.cracks = 1; g.charges = 1;
      expect(costsHeart(g)).toBe(false);
      const h = unpackRun(packRun(g)); expect(view(h)).toEqual(view(g)); expect(h.ready).toBe(true);
      expect(h.parts.every(p => p.socks.every(k => h.table.board.attachmentPoints.includes(k)))).toBe(true);
      // And from there it plays out the same.
      for (const o of [g, h]) { launch(o); run(o, 1); } expect(view(h)).toEqual(view(g));
    }
  });
  it('takes one Heart, and the ball, if you left while it was in play', () => {
    const g = start(); enterRoom(g, 1); launch(g); g.foes[0].hp -= 3; const foes = g.foes.map(f => f.hp); expect(costsHeart(g)).toBe(true);
    const h = unpackRun(packRun(g)); expect([h.hearts, h.ready, h.phase, h.here.id]).toEqual([g.hearts - 1, true, 'fight', g.here.id]); expect(h.foes.map(f => f.hp)).toEqual(foes);
    g.hearts = 1; expect(lastHeart(g)).toBe(true); expect(unpackRun(packRun(g)).phase).toBe('lost');
    const calm = start(); launch(calm); expect(costsHeart(calm)).toBe(false); const back = unpackRun(packRun(calm)); expect([back.hearts, back.ready, back.phase]).toEqual([calm.hearts, true, 'calm']);
  });
  it('keeps shops, people and rerolls working, even in rooms you walked out of', () => {
    for (const kind of ['shop', 'forge', 'alchemy', 'treasure'] as const) {
      const g = start(); g.souls = 500; const node = visit(g, kind), h = unpackRun(packRun(g));
      expect(view(h)).toEqual(view(g)); expect(h.wares.length).toBeGreaterThan(1);
      for (const w of h.wares) expect(typeof w.buy(h), w.name).toBe('string');
      for (const n of h.npcs) expect(n.open(h).options).toBeDefined();
      h.reroll!(h); expect(h.wares.length).toBeGreaterThan(1);
      enterNode(g, g.dungeon.start); const far = unpackRun(packRun(g)); enterNode(far, node.id); expect(far.wares.map(w => w.name)).toEqual(((g.dungeon.nodes[node.id] ?? node).saved as Game).wares.map(w => w.name));
      expect(typeof far.wares[0].buy(far)).toBe('string'); for (const n of far.npcs) expect(n.open(far).who).toBeTruthy();
    }
    const g = start(); enterRoom(g, 1); g.foes = []; finishRoom(g); expect(g.phase).toBe('reward'); const h = unpackRun(packRun(g)); expect(h.rewards).toEqual(g.rewards); h.reroll!(h); expect(h.rewards.length).toBeGreaterThan(0);
  });
  it('still pays the prize you were fighting for in special rooms', () => {
    const rooms: [RoomKind, object][] = [...EVENTS.map((_, i): [RoomKind, object] => ['event', { variant: i }]), ['event', { mini: true }], ['greedy', { variant: 1 }], ['forge', {}], ...(['Vault', 'Rush Room', 'Mirror Gallery'] as HiddenRoom[]).flatMap((hidden): [RoomKind, object][] => (['A', 'B'] as const).map(side => ['hidden', { hidden, side, variant: 2 }]))];
    let fights = 0;
    for (const [kind, extra] of rooms) {
      const at = (): Game => { const g = start(); g.souls = 60; visit(g, kind, extra); return g; };
      const people = at().npcs.length;
      for (let who = 0; who < people; who++) for (let i = 0; i < at().npcs[who].open(at()).options.length; i++) {
        const g = at(); g.dialog = g.npcs[who].open(g); if (g.dialog.options[i].off) continue; pick(g, g.dialog.options[i]); if (!g.onWin) continue;
        fights++; expect(g.challenge, kind).toBeDefined();
        const h = unpackRun(packRun(g)); expect(view(h)).toEqual(view(g));
        for (const o of [g, h]) { o.foes = []; o.targets = []; o.rush = 0; o.waves = 0; finishRoom(o); }
        expect(view(h), `${kind} ${JSON.stringify(extra)} ${i}`).toEqual(view(g)); expect(h.message).toBe(g.message); expect(h.challenge).toBeUndefined();
        expect(h.here).toBe(h.dungeon.nodes.find(n => n.id === h.here.id));
      }
    }
    expect(fights).toBeGreaterThan(12);
  });
  it('has one slot, used once, small enough to store, and shrugs off a broken save', () => {
    const g = start({ world: 3, level: 8 }); for (const n of g.dungeon.nodes.filter(o => o.kind !== 'boss')) enterNode(g, n.id);
    expect(saveRun(g, 1)).toBe(true); expect(box.get('rpd-run')!.length).toBeLessThan(1_500_000);
    const kept = takeRun()!; expect([kept.paid, view(kept.g)]).toEqual([1, view(g)]); expect(takeRun()).toBeUndefined();
    box.set('rpd-run', '{"v":1,"run":"nonsense"}'); expect(takeRun()).toBeUndefined(); expect(box.size).toBe(0);
  });
  it('survives being saved over and over, mid-fight, in every world', () => {
    for (const world of [1, 2, 3] as const) for (let s = 0; s < 4; s++) { let g = start({ world, level: 5, seed: `z${s}` }); enterRoom(g, s % 2 ? 4 : 1); for (let i = 0; i < 5; i++) { g.hearts = 3; if (g.phase !== 'fight') break; launch(g); if (g.table.ballMode === 'PLAYFIELD') setBall(g, { x: .6, y: .5, vx: .5, vy: -.9 }); run(g, 2); g = unpackRun(packRun(g)); expect(g.ready).toBe(true); } expect(Number.isFinite(ball(g).x)).toBe(true); }
  });
  it('asks first, and says who will be sad', () => {
    const lines = (g: Game) => { const out: string[] = []; quitItems((_x, _y, _w, _h, l) => { out.push(...(Array.isArray(l) ? l : [l])); }, g, '', { save: () => {}, drop: () => {}, keep: () => {} }); return out.join('|'); };
    const g = start({ character: 'paul' }); enterRoom(g, 1); expect(lines(g)).toContain('This makes Paul sad ):'); expect(lines(g)).not.toContain('Heart');
    launch(g); expect(lines(g)).toContain('costs 1 Heart'); g.hearts = 1; expect(lines(g)).toContain('ends the run');
  });
});

describe('Tooltips', () => {
  it('start every sentence with a capital, and only the quote on Zippy shouts', () => {
    for (const key of [...BALLS.map(b => `${b.name} ball`), ...SIDE_WEAPONS.map(w => w.name), 'skeleton', 'coil']) { expect(flavor(key), key).not.toBe(''); expect(flavor(key), key).not.toMatch(/(^|[.?!]\s+)[a-z]/); }
    const zippy = BALLS.find(b => b.name === 'Zippy')!; expect(flavor('Zippy ball')).toBe(flavor('Zippy ball').toUpperCase()); expect(zippy.hint).not.toBe(zippy.hint.toUpperCase());
    for (const w of SIDE_WEAPONS) expect(weaponSummary(w, 0)[0]).toBe(weaponSummary(w, 0)[0].toUpperCase());
  });
});
