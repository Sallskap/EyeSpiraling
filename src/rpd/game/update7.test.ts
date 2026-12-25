import { describe, expect, it } from 'vitest';
import { SeededRng } from '../../core/Rng';
import { STEP, damageBall, live, pressLaunch, setBall, startGame, step, travel, type Config, type Game } from './engine';
import { DIRS, WAYS, makeDungeon, nodeOf, opposite, wayOf, type RoomKind } from './dungeon';
import { doorAt, REPAIR_PRICE, campfire, enterNode, equipSide, exitAt, finishRoom, touchDoors } from './rooms';
import { ACTIVES, giveActive, stash, useActive } from './items';
import { MAX_CHARGES, PIECE_ODDS, abilityDown, randomPiece } from './abilities';
import { claspDialog, hiddenDialog, offer, pick, workbench, strike, swapDialog, canSwap, type Dialog } from './npcs';
import { escalate, greedyDialog, prizeAt } from './greedy';
import { collect, rollDrop, type Drop } from './drops';
import { dropPachinko, laneOf } from './pachinko';
import { SKILLS, buySkill, newProfile, payThreshold, skillId } from './skills';
import { choosePart, buildDown, at } from './parts';
import { emit } from './weapons';
import { addBundle, makeBundle, tagDef } from './mods';

const start = (over: Partial<Config> = {}) => startGame({ character: 'randall', main: 0, sides: [0, 2], world: 1, level: 1, seed: 'u7', ...over });
const launch = (g: Game) => { if (g.ready) pressLaunch(g); for (let i = 0; i < 500 && !live(g); i++) step(g); };
const visit = (g: Game, kind: RoomKind, more: object = {}) => { const n = g.dungeon.nodes.find(x => ![g.dungeon.start, g.dungeon.boss, g.here.id].includes(x.id) && !x.from)!; Object.assign(n, { saved: undefined, cleared: false, used: false, seen: false, kind }, more); enterNode(g, n.id); return n; };

describe('A lost ball resets everything', () => {
  const charge = (g: Game) => {
    g.cooldowns = [9, 9, 9]; g.counts = [2, 2, 2]; g.charges = 0; g.hexCharges = 0; g.abilityCooldown = 5; g.recharge = 3; g.cracks = 2;
    for (const key of ['wrench', 'gutter', 'surge']) giveActive(g, key);
    g.actives.forEach(a => { a!.wait = 20; });
  };
  const fresh = (g: Game, who: Config['character']) => { expect(g.ready).toBe(true); expect([g.cooldowns, g.counts, g.charges, g.hexCharges, g.abilityCooldown, g.recharge, g.actives.map(a => a!.wait), g.cracks]).toEqual([[0, 0, 0], [0, 0, 0], MAX_CHARGES[who], 3, 0, 0, [0, 0, 0], 0]); };
  it.each(['randall', 'chester', 'paul'] as const)('for %s, by drain, reset or shatter', who => {
    for (const how of ['drain', 'reset', 'shatter', 'enemy']) {
      const g = start({ character: who }); visit(g, 'objective'); launch(g); charge(g);
      if (how === 'drain') { setBall(g, { x: .75, y: 1.03, vx: 0, vy: 1 }); for (let i = 0; i < 40 && !g.ready; i++) step(g); }
      if (how === 'reset') pressLaunch(g);
      if (how === 'shatter') { g.invulnerable = 0; damageBall(g); }
      // Shattered by a bullet partway through a step, with triggers still firing after it.
      if (how === 'enemy') { g.invulnerable = 0; const b = { x: g.table.ball.x * 1.5, y: g.table.ball.y }; for (let i = 0; i < 8; i++) g.bullets.push({ ...b, vx: 0, vy: 0, r: .1, damage: 0, type: 'Arc', icon: '', life: 1, hit: new Set() }); g.hexes.push({ x: .4, y: .2, life: 9, icon: '' }); g.shots.push({ x: .4, y: .2, vx: 0, vy: 0, r: .05, damage: 1, type: 'Arc', icon: '', life: 1, hit: new Set() }); step(g); }
      fresh(g, who); emit(g, 'bounce'); expect(g.counts).toEqual([0, 0, 0]);
    }
  });
  it('keeps the ability cooldown running while the ball waits', () => {
    const g = start({ character: 'chester' }); visit(g, 'objective'); abilityDown(g, { x: .6, y: .3 }); g.chess = undefined;
    expect(g.abilityCooldown).toBeGreaterThan(0); for (let i = 0; i < 1 / STEP; i++) step(g); expect(g.abilityCooldown).toBe(0);
  });
});

describe('Chess pieces', () => {
  it('come up rook and bishop, then pawn, then knight, then queen, and rarely a king', () => {
    const o = Object.fromEntries(PIECE_ODDS), g = start({ character: 'chester' }), got: Record<string, number> = {};
    expect(o.rook).toBe(o.bishop); expect(o.rook > o.pawn && o.pawn > o.knight && o.knight > o.queen && o.queen > 3 * o.king).toBe(true);
    for (let i = 0; i < 6000; i++) { const k = randomPiece(g); got[k] = (got[k] ?? 0) + 1; }
    for (const [k, w] of PIECE_ODDS) expect(got[k] / 60).toBeCloseTo(w, -1);
  });
});

describe('The turning map', () => {
  it('makes the way you walked up, and the room you left down', () => {
    const g = start();
    for (let i = 0; i < 60; i++) {
      const dir = DIRS.filter(d => exitAt(g, d) !== undefined && nodeOf(g.dungeon, exitAt(g, d)!).kind !== 'boss')[i % 2] ?? DIRS.find(d => exitAt(g, d) !== undefined && nodeOf(g.dungeon, exitAt(g, d)!).kind !== 'boss');
      expect(dir, 'never a dead end').toBeDefined();
      const was = g.here, way = wayOf(g.facing, dir!), side = !!was.from || !!nodeOf(g.dungeon, exitAt(g, dir!)!).from;
      g.phase = 'doors'; g.open = [...DIRS]; expect(travel(g, dir!)).toBe(true); g.dialog = undefined;
      if (!was.from) expect(g.facing).toBe(way);
      // What was left is now up; what is behind is the room just left, and has no door you can see.
      if (!side) { expect(g.here.exits[opposite(g.facing)]).toBe(was.id); expect(DIRS.map(d => wayOf(g.facing, d))).not.toContain(opposite(g.facing)); }
    }
  });
  it('gives every room two doors, so no turn back is ever needed', () => {
    for (let i = 0; i < 300; i++) { const d = makeDungeon(new SeededRng(`m${i}`), (['Tiny', 'Med', 'Huge'] as const)[i % 3]); for (const n of d.nodes) if (n.kind !== 'boss') expect(WAYS.filter(w => n.exits[w] !== undefined && n.exits[w] !== d.boss).length).toBeGreaterThanOrEqual(2); }
  });
  it('lets an Ancient Ghost leave a fight and find it frozen later', () => {
    const g = start({ ball: 8, tier: 5 }), room = visit(g, 'objective'); g.phase = 'calm'; room.saved = undefined; enterNode(g, room.id, 'kill'); launch(g); const foes = g.foes.length, dir = DIRS.find(d => exitAt(g, d) !== undefined && exitAt(g, d) !== g.dungeon.boss)!;
    g.foes[0].hp = 5; g.ballState.phasing = 1; setBall(g, { x: doorAt(g, dir).x, y: doorAt(g, dir).y });
    expect(touchDoors(g)).toBe(true); expect(g.here).not.toBe(room);
    enterNode(g, room.id); expect([g.phase, g.foes.length, g.foes[0].hp]).toEqual(['fight', foes, 5]);
  });
});

describe('Greedy Paths', () => {
  it('escalate for a growing prize until you cash out', () => {
    const g = start({ sides: [null, null] }); visit(g, 'greedy');
    expect([g.open, g.dialog!.options.length]).toEqual([[], 4]);
    const more = (label: string) => { const c = g.dialog!.options.find(o => o.label.includes(label)); if (!c) return false; pick(g, c); expect(g.phase).toBe('fight'); g.ready = false; g.waves = 0; g.foes = []; g.goal!.done = 999; finishRoom(g); return true; };
    more('Ambush'); expect([g.here.greed!.rank, g.open, g.dialog!.who]).toEqual([1, [], 'Greedy Path, rank 2 of 5']);
    const souls = g.souls, prize = prizeAt(g, 1); pick(g, g.dialog!.options[0]);
    expect([g.souls >= souls + prize.souls, g.open.length, g.here.cleared]).toEqual([true, 3, true]);
  });
  it('eats the prize when a Trap hurts you or a Trial runs out', () => {
    const g = start(); const node = visit(g, 'greedy'); node.greed = { rank: 2, stage: 0 };
    pick(g, greedyDialog(g).options.find(o => o.label.includes('Trap'))!); expect(g.parts.filter(p => p.spec.family === 'hex').length).toBeGreaterThan(0);
    g.hearts -= 2; finishRoom(g); expect(node.greed!.rank).toBe(1);
    node.greed!.stage = 0; pick(g, greedyDialog(g).options.find(o => o.label.includes('Trial'))!); g.failed = true; finishRoom(g); expect(node.greed!.rank).toBe(0);
  });
  it('runs each kind of escalation without breaking', () => {
    for (const how of ['trial', 'trap', 'ambush'] as const) for (const world of [1, 2] as const) { const g = start({ world, seed: how }); visit(g, 'event', { variant: 0 }); let won = false; escalate(g, how, 2, () => { won = true; }); launch(g); for (let i = 0; i < 240; i++) { step(g); g.hearts = 3; } g.phase = 'fight'; finishRoom(g); expect(won).toBe(true); }
  });
});

describe('Loot', () => {
  it('rolls every kind, and picks each one up', () => {
    const g = start(), kinds = new Set<string>();
    for (let i = 0; i < 400; i++) { const d = rollDrop(g, i % 6); kinds.add(d.kind); expect(collect(g, d)).not.toMatch(/undefined|NaN/); if (g.gear.length > 8) g.gear = []; }
    expect([...kinds].sort()).toEqual(['active', 'ball', 'bundle', 'consumable', 'main', 'passive', 'side']);
  });
  it('is collected by the ball, and swept up when the room is won', () => {
    const g = start({ sides: [null, null] }); visit(g, 'objective'); launch(g); const b = g.table.ball;
    const side: Drop = { kind: 'side', id: 3 }; g.pickups = [{ x: b.x * 1.5, y: b.y, vx: 0, vy: 0, value: 1, loot: side }]; step(g);
    expect([g.sides[0]?.id, g.pickups.length]).toEqual([3, 0]);
    g.pickups = [{ x: .3, y: .2, vx: 0, vy: 0, value: 1, loot: { kind: 'ball', id: 9 } }]; finishRoom(g); expect(g.gear).toEqual([{ kind: 'ball', id: 9 }]);
  });
  it('swaps gear in Calm Rooms and keeps what comes off, bundles included', () => {
    const g = start(); expect(canSwap(g)).toBe(true);
    g.bundles[0] = [{ name: 'x', flavor: '', tags: { light: 1 }, types: [], tier: 0 }]; g.gear = [{ kind: 'main', who: 'randall', id: 2 }];
    pick(g, swapDialog(g).options[0]); expect([g.main.id, g.bundles[0].length]).toEqual([2, 0]);
    strike(g, 0); expect([g.main.id, g.bundles[0].length]).toEqual([0, 1]);
    equipSide(g, 0, 5); expect(g.gear.some(x => x.kind === 'side' && x.id === 0)).toBe(true);
  });
});

describe('Pachinko', () => {
  it('drops into every lane, waits for the drop, and starts that level', () => {
    const lanes = new Set<number>();
    for (let i = 0; i < 40; i++) {
      const g = start({ seed: `p${i}` }); enterNode(g, g.dungeon.boss); g.foes = []; finishRoom(g); while (g.phase === 'reward') { g.phase = 'reward'; break; }
      (g as Game).picks = 1; const r = g.rewards[0]; void r; g.phase = 'reward'; g.rewards = []; skip(g);
      expect([g.phase, g.pachinko?.state]).toEqual(['paths', 'aim']);
      if (i < 10) { choosePart(g, 'bumper'); const open = g.table.board.attachmentPoints.find(s => !g.parts.some(p => p.socks.includes(s)))!; buildDown(g, at(open)); expect(g.parts.some(p => p.spec.key === 'bumper')).toBe(true); }
      for (let t = 0; t < i * 17; t++) step(g);
      const paths = g.paths; pressLaunch(g); dropPachinko(g);
      for (let t = 0; t < 25 / STEP && g.pachinko; t++) { step(g); if (g.pachinko?.state === 'done') lanes.add(g.pachinko.lane); }
      expect(g.pachinko, `run ${i} landed`).toBeUndefined(); expect(g.phase).toBe('calm');
      expect(paths.some(p => p.rift ? g.level === 1 : g.dungeon === p.dungeon) || g.level === 1).toBe(true);
    }
    expect([...lanes].sort()).toEqual([0, 1, 2]);
  });
  it('splits the board evenly', () => { const g = start(); g.paths = [1, 2, 3].map(() => ({ label: '', mods: {}, size: 'Tiny' as const })); expect([.2, .73, 1.3].map(x => laneOf(g, x))).toEqual([0, 1, 2]); });
});
import { skipReward } from './rooms';
const skip = (g: Game) => skipReward(g);

describe('The workbench', () => {
  it('charges a Curse for each Enchantment past the free ones, and uses your name', () => {
    const g = start(); let done = false; visit(g, 'event', { variant: 0 });
    g.dialog = workbench(g, { who: 'GodMachine', left: 1, goods: 3, bads: 2, free: 1, finish: () => { done = true; } });
    const press = (find: (l: string) => boolean) => pick(g, g.dialog!.options.find(o => find(o.label))!), first = () => pick(g, g.dialog!.options[0]);
    first(); expect(g.dialog!.options[0].label).toBe('Add another Enchantment');
    first(); expect(g.dialog!.line).toContain('asks for a Curse'); first(); first();
    press(l => l === 'Finish it'); (g.dialog as Dialog).input!.set('My Favourite'); press(l => l === 'Strike it');
    const made = g.gear[0]; expect(made.kind === 'bundle' && made.bundle.name).toBe('My Favourite');
    const tags = Object.keys(made.kind === 'bundle' ? made.bundle.tags : {}); expect([tags.filter(k => tagDef(k).curse).length, tags.filter(k => !tagDef(k).curse).length, done]).toEqual([1, 2, true]);
  });
});

describe('Skill Tree', () => {
  it('spends Spirits, caps skills, and changes the next run', () => {
    const p = newProfile(); p.spirits = 500; for (const s of SKILLS) for (let i = 0; i < 9; i++) buySkill(p, s);
    for (const s of SKILLS) expect(p.skills[skillId(s)]).toBe(s.max);
    const g = start({ skills: p.skills }); expect([g.charges, g.hexCharges, g.souls, g.tab.length > 0, g.actives[0]?.key]).toEqual([4, 5, 45, true, 'wrench']);
    p.spirits = 0; p.skills = {}; expect(buySkill(p, SKILLS[0])).toBe(false);
  });
  it('pays each character 1% of a Soul goal that climbs by 500', () => {
    const p = newProfile(); expect(payThreshold(p, 'paul', 499, 0)).toBeUndefined(); expect(payThreshold(p, 'paul', 500, 0)).toEqual({ goal: 500, spirits: 5 });
    expect([p.need.paul, p.need.randall, payThreshold(p, 'paul', 999, 1)]).toEqual([1000, undefined, undefined]);
  });
  it('counts Souls earned even after they are spent', () => { const g = start(); visit(g, 'objective'); launch(g); g.souls += 40; step(g); g.souls -= 30; step(g); g.souls += 5; step(g); expect(g.earned).toBe(45); });
});
it('actives still charge as before', () => { const g = start(); giveActive(g, ACTIVES[1].key); visit(g, 'objective'); launch(g); useActive(g, 0); expect(g.actives[0]!.wait).toBeGreaterThan(0); stash(g, 'jar'); });

describe('Rooms from the doc that were simplified', () => {
  it('sells extra bundle slots for Souls and a Curse, and the slot stays with the weapon', () => {
    const g = start(); g.souls = 100; const b = () => makeBundle(g.rng, { bounty: 1 });
    const fill = (tag: string) => addBundle(g, 0, makeBundle(g.rng, { [tag]: 1 }));
    expect(['lucky', 'homing', 'echo'].map(fill)).toEqual(['', '', '']); expect(addBundle(g, 0, b())).toContain('holds 3');
    pick(g, claspDialog(g).options[0]); expect(g.souls).toBe(90); expect(g.bundles[0].some(x => x.clasp && Object.keys(x.tags).every(k => tagDef(k).curse))).toBe(true);
    expect(fill('tough')).toBe(''); pick(g, claspDialog(g).options[0]); expect(g.souls).toBe(70); expect(claspDialog(g).options[0].off).toContain('5 bundles');
  });
  it('mends 1 crack free at a campfire, or all of them for Souls', () => {
    const g = start(); g.cracks = 2; g.souls = 20; visit(g, 'campfire'); campfire(g, ['patch', 'rest']); expect([g.cracks, g.souls]).toEqual([1, 20]);
    g.cracks = 2; visit(g, 'campfire'); campfire(g, ['mend', 'rest']); expect([g.cracks, g.souls]).toEqual([0, 20 - REPAIR_PRICE]);
  });
  it('lets you take two treasures in the deeper half of a world', () => {
    for (const [level, takes] of [[1, 1], [6, 2]]) { const g = start({ level }); visit(g, 'treasure'); const n = g.wares.length; for (let i = 1; i <= takes; i++) { offer(g, g.wares[0]); pick(g, g.dialog!.options[0]); expect(g.wares.length).toBe(i < takes ? n - i : 0); } expect(g.here.used).toBe(true); }
  });
  it('prices the Black Market in Souls, Spirits, Hearts and cracks', () => {
    const labels = (side: string) => { const g = start(); g.spirits = 5; g.souls = 500; visit(g, 'hidden', { hidden: 'Black Market', side }); return { g, o: hiddenDialog(g).options }; };
    const a = labels('A'); expect(a.o[0].label).toContain('Souls'); expect(a.o[2].label).toContain('2 Spirits'); pick(a.g, a.o[2]); expect(a.g.spirits).toBe(3);
    const b = labels('B'); expect(b.o[1].label).toContain('max Heart'); pick(b.g, b.o[2]); expect(b.g.cracks).toBe(2);
  });
});
