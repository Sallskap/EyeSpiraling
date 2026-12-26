/** RPD run flow and frame update. Wraps the shared pinball model and never edits it. */
import { pinballPartFlipperSegment } from '../../mechanics/PinballBoard';
import { PINBALL_GEOMETRY, PinballWidget, pinballFlipperSegment } from '../../minigames/PinballWidget';
import { SeededRng } from '../../core/Rng';
import type { RpdType } from '../data/registry';
import { levelEscalation } from '../runtime/rules';
import { BALLS, BALL_DAMAGE, BOSSES, ENEMIES, FX, SIDE_WEAPONS, W2_BOSSES, W2_ENEMIES, W3_BOSSES, W3_ENEMIES, W4_BOSSES, W4_ENEMIES, W5_BOSSES, W5_ENEMIES, W6_BOSSES, W6_ENEMIES, type FoeDef, type World } from './data';
import { ARMOR } from './armor';
import { FEEL, FLOOR, LEFT, RIGHT, TOP, as, ball, blast, clamp, dist, dragBall, freeSockets, fx, foeTypes, freshFoe, hurt, knock, live, maxHearts, nearestFoe, placedParts, radius, scaled, segmentDistance, setBall, shatterLimit, type Config, type Foe, type Game, type Shot } from './core';
import { emit, updateDisc, updateTurretsAndMinions } from './weapons';
import { RECHARGE, mostCharges, mostHexes, updatePieces } from './abilities';
import { ballBounce, ballHurt, ballStart, ballTime, ballUpdate, grip, hitScale, phasing, lootPull, shove, steady } from './balls';
import { releaseCatch, syncParts, updateParts } from './parts';
import { catchDrain, itemSouls, pas, ranks, tickItems, up } from './items';
import { askAboutSurplus } from './fullbag';
import { bend } from './gravity';
import { enterCalm, finishRoom, launchTick, touchDoors, updateGoal, wellWarp } from './rooms';
import { updateNpcs } from './npcs';
import { dropPachinko, stepPachinko } from './pachinko';
import { collect, dropLoot, dropInfo } from './drops';
import { skill, startKit } from './skills';
import { CHESS_BRAINS, updatePool } from './gamerooms';
import { loseTry, updateMinefield } from './minefield';
import { abilityRate, barSpeed, chargeCap, crackCost, driveBall, enemyTempo, mod, soulScale, steerShot, tag, tempo } from './mods';
import { foePace, foeTempo, foeWall, misfires, noStatus, threatenBall, tickBall, tickFoe } from './status';
import { ENEMY_BRAINS } from './enemies';
import { BOSS_BRAINS } from './bosses';
import { BOSS2_BRAINS } from './bosses2';
import { ENEMY3_BRAINS } from './enemies3';
import { BOSS3_BRAINS } from './bosses3';
import { ENEMY4_BRAINS } from './enemies4';
import { BOSS4_BRAINS } from './bosses4';
import { ENEMY5_BRAINS } from './enemies5';
import { BOSS5_BRAINS } from './bosses5';
import { BRAINS6 } from './world6';
import { land, restless, through, updateFloors } from './fold';
import { confine, deckOf, isTall, rebound } from './shape';
import { deckAir, fitRoom, relaunchCourse, startOf, stationsOf, updateCourse } from './course';
import { field, mites, placeWall, tether, blink, type Brain, type Ctx } from './moves';

export * from './core';
export { campfire, choosePath, chooseReward, enterCalm, enterNode, enterRoom, finishRoom, skipReward, travel, type Reward } from './rooms';
export { fire, pressClock, slotDef, weaponSummary, PERSISTENT } from './weapons';
export { pinballFlipperSegment, ARMOR };
export const STEP = 1 / 120;

/** Gathered on first use, once every file has loaded. */
let brains: Record<string, Brain> | undefined;
export const brainOf = (name: string): Brain | undefined => (brains ??= { ...ENEMY_BRAINS, ...BOSS_BRAINS, ...BOSS2_BRAINS, ...ENEMY3_BRAINS, ...BOSS3_BRAINS, ...ENEMY4_BRAINS, ...BOSS4_BRAINS, ...ENEMY5_BRAINS, ...BOSS5_BRAINS, ...BRAINS6, ...CHESS_BRAINS })[name];
export const enemiesOf = (world: World): readonly FoeDef[] => [ENEMIES, W2_ENEMIES, W3_ENEMIES, W4_ENEMIES, W5_ENEMIES, W6_ENEMIES][world - 1];
/** This world's own bosses first, then the ones that followed you down. */
const BOSS_POOL: Record<World, readonly FoeDef[]> = { 1: BOSSES, 2: [...W2_BOSSES, ...BOSSES], 3: [...W3_BOSSES, ...W2_BOSSES, ...BOSSES], 4: [...W4_BOSSES, ...W3_BOSSES, ...W2_BOSSES, ...BOSSES], 5: [...W5_BOSSES, ...W4_BOSSES, ...W3_BOSSES, ...W2_BOSSES, ...BOSSES], 6: [...W6_BOSSES, ...W5_BOSSES, ...W4_BOSSES, ...W3_BOSSES, ...W2_BOSSES, ...BOSSES] };
export const bossesOf = (world: World) => BOSS_POOL[world];
/** Anything from an earlier world is 15% rarer for each world it has travelled, multiplied. */
export const carryWeight = (worldsAway: number) => .85 ** worldsAway;
const homeOf = new Map<FoeDef, World>(([[ENEMIES, BOSSES], [W2_ENEMIES, W2_BOSSES], [W3_ENEMIES, W3_BOSSES], [W4_ENEMIES, W4_BOSSES], [W5_ENEMIES, W5_BOSSES], [W6_ENEMIES, W6_BOSSES]] as const).flatMap((lists, i) => lists.flat().map(def => [def, i + 1 as World] as const)));
export const worldOf = (def: FoeDef): World => homeOf.get(def) ?? 1;
/** Every enemy that can turn up in a world, with its weight. */
export const spawnTable = (world: World) => ([1, 2, 3, 4, 5, 6] as const).filter(w => w <= world).flatMap(w => enemiesOf(w).map(def => ({ def, weight: carryWeight(world - w) })));
export function rollEnemy(g: Game): FoeDef {
  const table = spawnTable(g.world);
  let roll = g.rng.next() * table.reduce((n, e) => n + e.weight, 0);
  return (table.find(e => (roll -= e.weight) < 0) ?? table[0]).def;
}
/** Every cooldown, charge, timer and trigger count comes back with a fresh ball. */
function refresh(g: Game): void {
  for (const a of g.actives) if (a) a.wait = 0;
  for (const p of g.pieces) p.invulnerable = 0;
  // Repair Pegs recharge, knocked-down targets stand up, Glue lets go.
  for (const p of g.parts) { p.t = 0; p.down = [false, false, false]; if (p.spec.key !== 'oneway') p.armed = false; }
  g.cooldowns = [0, 0, 0];
  g.counts = [0, 0, 0];
  g.charges = chargeCap(g, mostCharges(g));
  g.hexCharges = mostHexes(g);
  g.recharge = g.abilityCooldown = 0;
  g.carry = g.chess = g.cue = undefined;
  g.clock = 0;
  g.later = [];
  ballStart(g);
}

/** Ancient Basic is a different ball every launch: one you own, or any at all if Basic is all you have. */
function rollBall(g: Game): void {
  const chosen = g.balls.at(-1)!;
  g.ball = chosen;
  if (BALLS[chosen].name !== 'Basic' || g.ballTier < 5) return;
  const owned = g.balls.filter(b => b !== chosen), pool = owned.length ? owned : BALLS.map((_, i) => i).filter(i => i !== chosen);
  g.ball = pool[Math.floor(g.rng.next() * pool.length)];
}

/** New launcher ball on the same board. Nothing relaunches until the player asks. */
export function reload(g: Game): void {
  g.table = new PinballWidget(50_000, g.table.board, g.rng);
  g.ready = true;
  g.caught = undefined; g.build = {}; g.combo = g.heavy = 0; g.trail = [];
  for (const p of g.parts) { p.armed = p.inside = false; p.at = -9; }
  if (g.goal?.kind === 'link') g.goal.lit = [];
  g.tilt = undefined; g.jammed = 0; g.landing = false;
  // Every launch is from the ground. The floors change over once this step is done.
  g.shift = g.floor ? { reset: true } : undefined;
  relaunchCourse(g);
  if (mod(g, 'chessboard')) driftSockets(g);
  g.ballStatus = noStatus(); g.ghosts = []; g.circuit = 0; g.streak = 0; g.linger = 0;
  rollBall(g);
  refresh(g);
}
/** Chessboard Drift: everything edges toward the middle, never onto its neighbour. */
function driftSockets(g: Game): void {
  const all = g.table.board.attachmentPoints;
  for (const s of all) {
    const x = s.x + (.49 - s.x) * .22, y = s.y + (.34 - s.y) * .22;
    if (!all.some(o => o !== s && Math.hypot((o.x - x) * 1.5, o.y - y) < .085)) { s.x = x; s.y = y; }
  }
  syncParts(g);
}

export function loseHeart(g: Game, why: string): void {
  g.hot = up(g, 'streak') && why === 'Ball reset' ? Math.floor(g.hot * Math.min(.9, .35 + .15 * ranks(g, 'streak'))) : 0;
  // A drain just ends the Pool table.
  if (g.phase === 'fight' && g.goal?.kind === 'pool') { reload(g); finishRoom(g); return; }
  // The Bubble Minefield counts tries instead of Hearts.
  if (g.phase === 'fight' && g.goal?.kind === 'mines') { reload(g); loseTry(g, why); return; }
  if (g.phase === 'fight') {
    g.hearts -= 1;
    g.cracks = 0; // Any Heart loss gives a clean ball.
    g.unhurt = false; g.cracked = true;
    if (why === 'Ball shattered' && g.vows.tide) g.vows.tide = Math.max(0, g.vows.tide - 10);
    if (why === 'Drained' && mod(g, 'hungry')) g.extraFoes = Math.min(4, g.extraFoes + 2);
    g.message = why;
    if (g.hearts <= 0 && pas(g, 'heartbeat') && !g.beatUsed) { g.beatUsed = true; g.hearts = Math.min(2, maxHearts(g)); g.hexes = []; g.bullets = []; g.zones = []; g.message = 'A second heartbeat'; }
    if (g.hearts <= 0) g.phase = 'lost';
  }
  reload(g);
}

/** The ball takes a hit. `types` are the attacker's, and may leave a status on it. */
export function damageBall(g: Game, types: readonly RpdType[] = []): void {
  if (g.invulnerable > 0 || g.frenzy > 0 || phasing(g)) return;
  g.invulnerable = 1 + (up(g, 'feet') ? .35 + .15 * ranks(g, 'feet') : 0);
  threatenBall(g, types);
  if (g.shield > 0) { g.shield = 0; fx(g, ball(g).x, ball(g).y, FX.shield, .1); return; }
  const cost = crackCost(g);
  if (!cost) return;
  g.cracks += cost; g.cracked = true;
  ballHurt(g);
  if (g.corruption >= 100) { g.corruption = 0; if (g.phase === 'fight') { loseHeart(g, 'Heart corrupted'); return; } }
  if (g.cracks < shatterLimit(g)) return;
  if (mod(g, 'wind') && !g.windUsed) { g.windUsed = true; g.frenzy = 4; g.cracks = Math.max(0, shatterLimit(g) - 1); g.message = 'Second wind'; return; }
  if (g.phase === 'fight') loseHeart(g, 'Ball shattered');
  else { g.cracks = 0; reload(g); }
}

const context = (g: Game, f: Foe): Ctx => ({ g, f, damageBall: game => { if (f.charmed <= 0) damageBall(game, foeTypes(f)); }, spawn: (def, x, y) => spawnFoe(g, def, x, y) });

export function spawnFoe(g: Game, def: FoeDef, x: number, y: number, boss = false): Foe {
  const scale = levelEscalation(g.level, g.world - 1);
  const hp = Math.ceil(def.hp * (boss ? scale.bossHp : scale.enemyHp));
  const spot = { x, y };
  confine(g.shape, spot, boss ? .095 : .055);
  const foe: Foe = { def, ...spot, vx: 0, vy: 0, hp, maxHp: hp, boss, splits: 0, timer: 1.2 + g.rng.next(), turn: 0, hitAt: 0, lastHit: -9, dashes: [], pull: 0, hidden: 0, frozen: 0, stunned: 0, vulnerable: 0, tacks: 0, phase: g.rng.next() * 6, mem: {}, ...freshFoe() };
  g.foes.push(foe);
  return foe;
}

/** Spawn a room's enemy. Bumpers start attached to a free socket. */
export function summon(g: Game, def: FoeDef, x: number, y: number, boss = false): Foe {
  if (def.anchored) {
    const spot = freeSockets(g).filter(s => s.y < .5 && !g.foes.some(f => dist(f, s) < .12)).sort((a, b) => dist(a, { x, y }) - dist(b, { x, y }))[0];
    if (spot) ({ x, y } = spot);
  }
  const foe = spawnFoe(g, def, x, y, boss);
  brainOf(def.name)?.init?.(context(g, foe));
  return foe;
}

export function clearRoom(g: Game): void {
  Object.assign(g, { challenge: undefined, bubbles: undefined, minefield: undefined, foes: [], shots: [], bullets: [], zones: [], walls: [], tethers: [], effects: [], hexes: [], pieces: [], turrets: [], minions: [], echoes: [], disc: undefined, later: [], time: 0, ready: true, invulnerable: 0, shield: 0, message: '', sections: undefined, tilt: undefined, relic: undefined, caches: undefined, gates: undefined, wave: undefined, relay: undefined, jammed: undefined, lastFoe: undefined, healedRoom: false, ballState: {}, parts: [], build: {}, caught: undefined, combo: 0, heavy: 0, warp: false, score: 0, pickups: [], trail: [], shake: 0, src: undefined, quiet: false, strike: undefined, blanked: false, ballStatus: noStatus(), ballProcAt: 0, ghosts: [], streak: 0, linger: 0, circuit: 0, polished: false, unhurt: true, cracked: false, frenzy: 0, usedMain: false, offer: undefined, goal: undefined, trial: undefined, clockLeft: 0, failed: false, targets: [], respawn: 4, rush: 0, rushed: 0, onWin: undefined, billiards: [], rewards: [], reroll: undefined, dialog: undefined, wares: [], npcs: [], rerolls: 0, pot: 0, forged: 0, buff: {}, portal: undefined, wallAt: -9, orb: undefined, lastCharm: undefined, pachinko: undefined, history: [], sampleAt: 0, flips: 0, hot: 0, lacquered: false, links: undefined, loft: undefined, floor: 0, shift: undefined, landing: false, saving: false, rescue: false, waves: 0 });
  g.hearts = maxHearts(g);
  rollBall(g);
  refresh(g);
}

export function startGame(config: Config): Game {
  const rng = new SeededRng(config.seed ?? 'rpd');
  // A weighted shuffle: a visiting boss is less likely to land early.
  const bossOrder = bossesOf(config.world).map((def, i) => ({ i, key: rng.next() ** (1 / carryWeight(config.world - worldOf(def))) })).sort((a, b) => b.key - a.key).map(o => o.i);
  // Starting deeper for a playtest grants the tiers a run would have earned.
  const earned = config.tier ?? Math.floor((config.level - 1) / 2);
  const chosen = config.ball ?? 0;
  const g = {
    ball: chosen, balls: [chosen], shape: 'square', ballState: {}, echoes: [], healedRoom: false, clock: 0,
    character: config.character, world: config.world, level: config.level, rng, bossOrder, cracks: 0, ballTier: earned,
    main: { id: config.main, tier: earned },
    sides: [0, 1].map(i => { const id = config.sides[i]; return id === null || id === undefined ? null : { id, tier: Math.max(SIDE_WEAPONS[id].start, earned) }; }),
    parts: [], nextPart: 1, souls: 0, mods: {}, sworn: {}, vows: {}, lab: config.lab ?? {}, bundles: (config.bundles ?? [[], [], [], [], []]).map(list => list.map(b => ({ ...b, tags: { ...b.tags } }))), paths: [],
    corruption: 0, spirits: 0, bossesBeaten: 0, bonusHeart: 0, depth: 0, open: [], gear: [], core: 0, scars: 0, actives: [null, null, null], passives: {}, tab: [], buff: {}, next: {}, guard: 0, banked: 0, pings: 0, ratchet: 0, cored: 0, supply: {}, free: config.free ?? true, skills: config.skills ?? {}, earned: 0, purse: 0, facing: 'north', extraFoes: 0, kills: 0, seen: {}, note: '', ballStatus: noStatus(), power: .5, charge: 0, launchPower: 1, pointer: { x: .75, y: .2 }, still: { x: 0, y: 0, t: 0 },
  } as unknown as Game;
  startKit(g);
  g.purse = g.souls;
  enterCalm(g, config.level);
  return g;
}

export function pressLaunch(g: Game): void {
  if (g.phase === 'paths') { dropPachinko(g); return; }
  if (!['calm', 'fight', 'reward', 'doors'].includes(g.phase)) return;
  if (g.landing) { land(g); return; }
  if (g.caught) { releaseCatch(g); g.build = {}; return; }
  if (g.ready) { g.ready = false; g.build = {}; g.message = ''; g.launchPower = Math.min(1, g.power + .05 * pas(g, 'chalk')); g.still.t = 0; g.flips = 0; launchTick(g); }
  else loseHeart(g, 'Ball reset');
}

function bury(g: Game): void {
  const dead = g.foes.filter(f => f.hp <= 0);
  for (const foe of dead) {
    const owner = foe.owner && g.foes.includes(foe.owner) ? foe.owner : undefined;
    if (foe.decoy) {
      // Faded decoys just vanish; a broken Mirror Golem shield moves the monolith.
      if (foe.fade !== undefined && foe.fade <= 0) continue;
      fx(g, foe.x, foe.y, FX.mirror, .1);
      if (foe.mem.snap && owner) { blink(context(g, owner), { x: foe.x, y: foe.y }); const b = ball(g); tether(g, 'mirror', { life: 2.5, a: { x: clamp(b.x - .25, LEFT, RIGHT), y: clamp(b.y - .1, TOP, FLOOR) }, b: { x: clamp(b.x + .25, LEFT, RIGHT), y: clamp(b.y - .1, TOP, FLOOR) }, owner }); }
      continue;
    }
    fx(g, foe.x, foe.y, FX.flash, .12);
    // Defeated enemies drop Souls.
    g.kills++;
    if (g.frenzy > 0) g.cracks = Math.max(0, g.cracks - 1);
    for (let i = 0; i < (foe.boss ? 8 : foe.mite ? 1 : 3) + (mod(g, 'echoTax') && g.kills % 5 === 0 ? 6 : 0); i++) g.pickups.push({ x: foe.x, y: foe.y, vx: (g.rng.next() - .5) * .5, vy: -g.rng.next() * .4, value: g.level });
    if (!foe.mite) dropLoot(g, foe);
    if (foe.mite) { if (foe.splits > 0) mites(context(g, foe), { count: 2, hp: Math.max(4, Math.ceil(foe.maxHp * .6)), splits: foe.splits - 1, cap: 12, icon: foe.icon }); }
    // Shatter and Rupture finish a Mite Pod before it can split.
    else if (!(foe.shatter && foe.def.name === 'Mite Pod')) brainOf(foe.def.name)?.death?.(context(g, foe), g.level);
  }
  g.foes = g.foes.filter(f => f.hp > 0);
  // A boss takes its spawns with it.
  if (g.phase === 'fight' && g.here.kind === 'boss' && !g.foes.some(f => f.boss) && !g.loft?.foes.some(f => f.boss)) { g.foes = []; if (g.loft) g.loft.foes = []; }
}

function moveFoe(g: Game, foe: Foe, dt: number): void {
  const dash = foe.dashes[0];
  if (dash) {
    // The landing spot must be one this foe fits in, or it would never arrive.
    confine(g.shape, dash, radius(foe) + .012);
    dash.t -= dt;
    if (dash.t > 0) return;
    dash.wire ??= { x: foe.x, y: foe.y };
    const dx = dash.x - foe.x, dy = dash.y - foe.y, d = Math.hypot(dx, dy), step = (dash.speed ?? 1.3) * (foe.status.frostbitten > 0 ? .55 : 1) * dt;
    fx(g, foe.x, foe.y, FX.trail, .06, .25);
    if (live(g) && !phasing(g) && dist(foe, ball(g)) < radius(foe) + g.table.ball.radius) { if (foe.charmed > 0) { /* on your side for now */ } else if (dash.graze) dragBall(g, grip(g) * 6 * dt); else damageBall(g, foeTypes(foe)); }
    if (dash.trail && g.rng.next() < dt * 14) field(g, { x: foe.x, y: foe.y }, dash.trail, .07, 2.5, FX.frost);
    if (d > step) { foe.x += dx / d * step; foe.y += dy / d * step; return; }
    foe.x = dash.x; foe.y = dash.y; foe.dashes.shift(); dash.done?.();
    return;
  }
  if (!foe.def.anchored && !foe.mem.segment) {
    const t = g.time + foe.phase, fly = foe.def.flies;
    foe.vx += Math.cos(t * (fly ? 1.7 : .7)) * (fly ? .4 : .08) * dt;
    foe.vy += Math.sin(t * (fly ? 2.9 : .9)) * (fly ? .3 : .08) * dt;
    // Ground enemies bump into parts; fliers pass over them.
    if (!fly) for (const p of placedParts(g)) { const at = { x: p.x * 1.5, y: p.y }, d = dist(foe, at) || 1, reach = radius(foe) + .025; if (d < reach) { foe.x = at.x + (foe.x - at.x) / d * reach; foe.y = at.y + (foe.y - at.y) / d * reach; foe.vx *= -.5; foe.vy *= -.5; } }
  }
  // Drag only: knocked enemies settle where they land, with no snap back to a peg.
  foe.vx *= 1 - 1.8 * dt; foe.vy *= 1 - 1.8 * dt;
  const pace = levelEscalation(g.level, g.world - 1).moveSpeed * foePace(g, foe) * enemyTempo(g), speed = Math.hypot(foe.vx, foe.vy);
  if (foe.x < LEFT + .055 || foe.x > RIGHT - .055 || foe.y < TOP + .055 || foe.y > FLOOR - .005) foeWall(g, foe, speed);
  foe.x += foe.vx * dt * pace; foe.y += foe.vy * dt * pace;
  if (foe.x < LEFT + .05 || foe.x > RIGHT - .05) { foe.vx *= -1; foe.x = clamp(foe.x, LEFT + .05, RIGHT - .05); }
  if (foe.y < TOP + .05 || foe.y > FLOOR) { foe.vy *= -1; foe.y = clamp(foe.y, TOP + .05, FLOOR); }
  const edge = confine(g.shape, foe, radius(foe) + .01);
  if (edge) { foeWall(g, foe, speed); rebound(edge, foe); }
}

function updateFoes(g: Game, dt: number): void {
  const pace = levelEscalation(g.level, g.world - 1).moveSpeed;
  for (const foe of [...g.foes]) {
    for (const key of ['hidden', 'vulnerable'] as const) foe[key] = Math.max(0, foe[key] - dt);
    if (foe.fade !== undefined && (foe.fade -= dt) <= 0) { foe.hp = 0; continue; }
    foe.shatter = false;
    tickFoe(g, foe, dt);
    if (foe.hp <= 0) continue;
    if (foe.frozen > 0) { foe.frozen -= dt; continue; }
    moveFoe(g, foe, dt);
    const brain = foe.decoy || foe.mite ? undefined : brainOf(foe.def.name);
    const c = context(g, foe);
    // Ancient Chess Clock: attack cooldowns freeze, then bite on expiry.
    if (foe.stunned > 0) { foe.stunned -= dt; if (foe.stunned <= 0) hurt(g, foe, foe.mem.chime ?? 0, 'Mind'); }
    else if (foe.locked <= 0 && foe.charmed <= 0) {
      brain?.tick?.(c, dt, g.level);
      if (!g.foes.includes(foe)) continue; // Gone to the other floor.
      // A leap between floors passes through the shelf.
      if (!isTall(g.shape) || !foe.dashes.length) confine(g.shape, foe, radius(foe) + .01);
      if (brain?.act && (foe.timer -= dt * foeTempo(g, foe) * enemyTempo(g)) <= 0) {
        const every = typeof brain.every === 'function' ? brain.every(g.level) : brain.every ?? 4;
        foe.timer = every / pace;
        if (misfires(g, foe)) fx(g, foe.x, foe.y - radius(foe), FX.trail, .07, .5);
        else brain.act(c, foe.turn++, g.level);
      }
    }
    if (foe.pull > 0 && live(g)) {
      foe.pull -= dt;
      setBall(g, { x: foe.x, y: foe.y + radius(foe), vx: 0, vy: 0 });
      if (foe.pull <= 0) { foe.sling?.(); foe.sling = undefined; }
    }
  }
}

function ballHits(g: Game): void {
  if (phasing(g)) {
    // A phasing Ghost chills whatever it passes through, harder every tier.
    for (const foe of g.foes) if (dist(ball(g), foe) < radius(foe) + .02 && g.time >= foe.hitAt) { as(g, 3, () => hurt(g, foe, BALL_DAMAGE[g.ballTier] * FEEL[g.ballTier] / 2, 'Void', false, ball(g))); foe.hitAt = g.time + .3; }
    return;
  }
  for (const foe of g.foes) {
    const b = ball(g), d = dist(b, foe), reach = radius(foe) + g.table.ball.radius;
    if (d >= reach || foe.pull > 0 || foe.hidden > .3 || foe.mem.riding) continue;
    const nx = d ? (b.x - foe.x) / d : 0, ny = d ? (b.y - foe.y) / d : -1;
    const along = b.vx * nx + b.vy * ny, kick = (foe.def.anchored ? .65 : .4) * steady(g);
    const impulse = Math.max(0, kick - along);
    setBall(g, { x: foe.x + nx * reach, y: foe.y + ny * reach, vx: b.vx + impulse * nx, vy: b.vy + impulse * ny });
    if (g.time < foe.hitAt) continue;
    emit(g, 'bounce');
    if (foe.charmed <= 0) threatenBall(g, foeTypes(foe));
    as(g, 3, () => hurt(g, foe, BALL_DAMAGE[g.ballTier] * hitScale(g), BALLS[g.ball].type, false, b));
    if (!foe.decoy && !foe.mite) brainOf(foe.def.name)?.ballHit?.(context(g, foe), ny, g.level);
    const push = .25 * shove(g);
    knock(foe, -nx * push, -ny * push);
    foe.lastHit = g.time; foe.hitAt = g.time + .25;
    ballBounce(g, foe, 'enemy');
  }
}

function updateWalls(g: Game, dt: number): void {
  for (const w of g.walls) {
    w.life -= dt;
    if (w.owner && !g.foes.includes(w.owner)) { w.life = 0; continue; }
    placeWall(w, g.time);
    if (w.flicker && Math.sin(g.time * 3 + w.angle * 2) > .5) continue;
    const a = { x: w.x1, y: w.y1 }, c = { x: w.x2, y: w.y2 }, b = ball(g);
    const touch = () => { if (g.time >= w.at) { if (w.hits < 99) w.hits -= 1; w.at = g.time + .25; emit(g, 'bounce'); } };
    if (live(g) && !phasing(g) && segmentDistance(b, a, c) < g.table.ball.radius + .008) {
      const dx = c.x - a.x, dy = c.y - a.y, len = Math.hypot(dx, dy);
      let nx = -dy / len, ny = dx / len;
      if ((b.x - a.x) * nx + (b.y - a.y) * ny < 0) { nx = -nx; ny = -ny; }
      const along = b.vx * nx + b.vy * ny;
      // Ancient Dense smashes straight through breakable plates.
      if ((g.ball === 9 && g.ballTier >= 5 || tag(g, 3, 'pierce')) && w.hits < 99) w.hits = 0;
      else {
        if (along < 0) setBall(g, { vx: b.vx - 1.8 * along * nx, vy: b.vy - 1.8 * along * ny });
        setBall(g, { x: b.x + nx * .006, y: b.y + ny * .006 });
        touch();
        ballBounce(g, { x: b.x - nx * .05, y: b.y - ny * .05 }, 'plate');
      }
    }
    for (const s of g.shots) if (!s.pierce && s.damage && segmentDistance(s, a, c) < s.r) {
      touch();
      if (!w.glass) { s.life = 0; continue; }
      // Uncracked glass sends the shot back the way it bounces.
      const dx = c.x - a.x, dy = c.y - a.y, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len, along = s.vx * nx + s.vy * ny;
      s.vx -= 2 * along * nx; s.vy -= 2 * along * ny; s.x += s.vx * dt * 2; s.y += s.vy * dt * 2; s.home = undefined;
    }
  }
  const broken = g.walls.filter(w => w.hits <= 0);
  g.walls = g.walls.filter(w => w.hits > 0 && w.life > 0);
  for (const w of broken) { fx(g, (w.x1 + w.x2) / 2, (w.y1 + w.y2) / 2, FX.plate, .11); w.onBreak?.(); }
}

function updateHazards(g: Game, dt: number): void {
  for (const t of g.tethers) {
    t.life -= dt;
    if (t.owner && !g.foes.includes(t.owner)) { t.life = 0; continue; }
    if (!live(g) || phasing(g) || t.life <= 0) continue;
    const b = ball(g);
    // A leash holds the ball itself and reels it in.
    if (t.kind === 'leash') { t.b = b; const d = dist(t.a, b) || 1; if (d > .06) setBall(g, { vx: b.vx + (t.a.x - b.x) / d * 1.7 * grip(g) * dt, vy: b.vy + (t.a.y - b.y) / d * 1.7 * grip(g) * dt }); continue; }
    if (segmentDistance(b, t.a, t.b) > .025) continue;
    if (t.kind === 'shock') { if (g.time >= t.at) damageBall(g, t.owner ? foeTypes(t.owner) : ['Arc']); }
    else if (t.kind === 'ink') { if (!g.buff.lantern) dragBall(g, grip(g) * 3 * dt); }
    else if (t.kind === 'frost') dragBall(g, grip(g) * 1.8 * dt);
    else if (t.kind === 'mirror' && g.time >= t.at) {
      t.at = g.time + .4;
      const dx = t.b.x - t.a.x, dy = t.b.y - t.a.y, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len, along = b.vx * nx + b.vy * ny;
      setBall(g, { vx: b.vx - 2 * along * nx, vy: b.vy - 2 * along * ny });
      fx(g, b.x, b.y, FX.flash, .08);
    } else if ((t.kind === 'repair' || t.kind === 'leech') && g.time >= t.at) {
      t.at = g.time + 1.5;
      if (t.kind === 'repair') dragBall(g, grip(g) * .2);
      t.onPass?.();
    }
  }
  g.tethers = g.tethers.filter(t => t.life > 0);

  for (const h of [...g.hexes]) {
    h.life -= dt;
    if (g.carry?.kind === 'hex' && g.carry.hex === h) continue;
    const popped = () => { h.life = 0; emit(g, 'hex'); h.onPop?.(); };
    if (live(g) && !phasing(g) && dist(h, ball(g)) < .025 + g.table.ball.radius) {
      const v = ball(g);
      setBall(g, { vx: (v.x - h.x) * 14, vy: (v.y - h.y) * 14 });
      if (!h.soft) damageBall(g, h.owner ? foeTypes(h.owner) : []); popped();
    }
    for (const s of g.shots) if (s.damage && h.life > 0 && dist(h, s) < .03 + s.r) { popped(); if (!s.pierce) s.life = 0; }
  }
  g.hexes = g.hexes.filter(h => h.life > 0);
}

function updateShot(g: Game, s: Shot, dt: number): void {
    steerShot(g, s, dt);
    s.life -= dt;
    s.onTick?.(s, dt);
    if (s.home) {
      const target = s.home === 'ball' ? ball(g) : g.foes.includes(s.home) ? s.home : nearestFoe(g, s);
      if (target) { const d = dist(s, target) || 1, speed = s.home === 'ball' ? .35 : .8; s.vx = (target.x - s.x) / d * speed; s.vy = (target.y - s.y) / d * speed; if (s.home === 'ball' && d < .05) s.life = 0; }
    }
    s.x += s.vx * dt; s.y += s.vy * dt;
    if (s.grow) s.r += s.grow * dt;
    if (g.links && through(g, s, .012, dt)) s.hit.clear();
    const slope = confine(g.shape, s);
    const side = s.x < LEFT || s.x > RIGHT || !!slope, top = s.y < TOP, bottom = s.y > .92;
    if (side || top || bottom) {
      s.onWall?.(s);
      if (s.bounce && !bottom && (s.bounces === undefined || s.bounces-- > 0)) {
        if (slope) rebound(slope, s); else if (side) { s.vx *= -1; s.x = clamp(s.x, LEFT, RIGHT); } else { s.vy *= -1; s.y = TOP; }
        if (s.boost) { s.vx *= 1.15; s.vy *= 1.15; s.damage *= 1.15; }
        s.hit.clear();
      } else s.life = 0;
    }
    for (const foe of g.foes) {
      if (s.life <= 0 && !side && !top) break;
      if (!s.damage || foe.hidden > .3 || s.hit.has(foe) || dist(s, foe) > radius(foe) + s.r) continue;
      s.hit.add(foe);
      hurt(g, foe, s.damage, s.type, false, s);
      s.onHit?.(foe);
      if (s.knock) knock(foe, s.vx * s.knock, s.vy * s.knock);
      if (!s.pierce && !(s.pierces && s.pierces-- > 0)) { s.life = 0; break; }
    }
    if (s.eats || s.slow) for (const bullet of g.bullets) if (dist(s, bullet) < s.r + bullet.r + .01) {
      if (s.eats) { bullet.life = 0; s.life = 0; s.ate = bullet.from; }
      else if (!s.hit.has(bullet)) { s.hit.add(bullet); bullet.vx *= s.slow!; bullet.vy *= s.slow!; }
    }
}

function updateShots(g: Game, dt: number): void {
  for (const s of g.shots) as(g, s.src, () => updateShot(g, s, dt));
  const ended = g.shots.filter(s => s.life <= 0);
  g.shots = g.shots.filter(s => s.life > 0);
  ended.forEach(s => as(g, s.src, () => s.onEnd?.(s)));
}

/** Below the walls, the board narrows to the flippers. */
function pastRail(p: { x: number; y: number }): boolean {
  const { leftGuide: [a, z], rightGuide: [c, d] } = PINBALL_GEOMETRY, k = (p.y - a[1]) / (z[1] - a[1]);
  return k > 0 && k < 1.2 && (p.x < (a[0] + (z[0] - a[0]) * Math.min(1, k)) * 1.5 || p.x > (c[0] + (d[0] - c[0]) * Math.min(1, k)) * 1.5);
}
function updateBullets(g: Game, dt: number): void {
  // A frozen (Ancient Slick) bullet neither moves nor hurts.
  if ((g.ballState.freeze ?? 0) > 0) return;
  const done: Shot[] = [];
  for (const s of g.bullets) {
    s.life -= dt; s.onTick?.(s, dt); s.x += s.vx * dt; s.y += s.vy * dt;
    if (live(g) && !phasing(g) && dist(s, ball(g)) < s.r + g.table.ball.radius) {
      if (s.slow) dragBall(g, grip(g) * .3);
      if (!s.soft) { s.life = 0; damageBall(g, s.from ? foeTypes(s.from) : [s.type]); }
    }
    if (g.links) through(g, s, .012, dt);
    // Hostile fire stops at the cabinet walls too.
    if (s.x < LEFT || s.x > RIGHT || s.y >= .92 || s.y <= TOP || pastRail(s) || confine(g.shape, s)) s.life = 0;
    if (s.life <= 0) done.push(s);
  }
  g.bullets = g.bullets.filter(s => !done.includes(s));
  done.forEach(s => s.onEnd?.(s));
}

function reflect(g: Game, z: Game['zones'][number]): void {
  for (const s of g.bullets) if (s.life > 0 && dist(z, s) < z.r) {
    s.life = 0;
    // Ancient Pinball Flipper splits each reflected bullet in two.
    for (const k of z.ancient ? [-.18, .18] : [0]) g.shots.push({ ...s, icon: FX.white, vx: -s.vx + k, vy: -s.vy - k / 2, damage: z.damage, type: z.type, life: 2, soft: false, onEnd: undefined, onTick: undefined, hit: new Set() });
  }
  g.bullets = g.bullets.filter(s => s.life > 0);
}

function updateZone(g: Game, z: Game['zones'][number], dt: number): void {
    z.life -= dt; z.age += dt; z.tick -= dt;
    if (z.follow) { if (!g.foes.includes(z.follow)) { z.life = 0; return; } z.x = z.follow.x; z.y = z.follow.y; }
    if (z.kind === 'ring' || z.kind === 'slash' || z.kind === 'suck' || z.kind === 'tilt') return;
    if (z.kind === 'wave') {
      const reach = z.r * Math.min(1, z.age / .25);
      const inside = (p: { x: number; y: number }) => dist(z, p) < reach && Math.cos(Math.atan2(p.y - z.y, p.x - z.x) - z.angle!) > .7;
      for (const foe of g.foes) if (!z.hit!.has(foe) && inside(foe)) { z.hit!.add(foe); hurt(g, foe, z.damage, z.type, false, z); if (z.ancient) { foe.stunned = 1.5; foe.mem.chime = z.damage; fx(g, foe.x, foe.y, FX.dial, .1, 1.2); } }
      for (const s of g.bullets) if (!z.hit!.has(s) && inside(s)) { z.hit!.add(s); s.vx *= .4; s.vy *= .4; }
      return;
    }
    if (z.kind === 'lane') {
      if (z.damage) for (const foe of g.foes) {
        const a = { x: z.x, y: z.y }, b = { x: z.x2!, y: z.y2! };
        if (segmentDistance(foe, a, b) > z.r + radius(foe)) continue;
        const len = dist(a, b) || 1;
        knock(foe, (b.x - a.x) / len * 1.2 * dt, (b.y - a.y) / len * 1.2 * dt);
        if (g.time >= foe.hitAt) { hurt(g, foe, z.damage, z.type); foe.hitAt = g.time + .4; }
      }
      return;
    }
    const inside = live(g) && !phasing(g) && dist(z, ball(g)) < z.r;
    // Pulsing fields breathe: their sting is only on the high half of the beat.
    const beating = !z.pulse || Math.sin(z.age * z.pulse) > -.2;
    if (z.kind === 'slow' || z.kind === 'chill') { if (inside && beating) dragBall(g, grip(g) * 1.8 * dt); if (!z.damage) return; }
    if (z.kind === 'haste') { if (inside) { const b = ball(g), v = Math.hypot(b.vx, b.vy); if (v < 1.35) dragBall(g, -1.6 * dt); } return; }
    // A mirror zone turns the ball's sideways travel and spin around, once each time it enters.
    if (z.kind === 'flip') { if (inside && !z.hit?.has('ball')) { z.hit = new Set(['ball']); const b = ball(g); setBall(g, { vx: -b.vx }); g.table.ball.spin *= -1; fx(g, b.x, b.y, FX.flash, .08); } else if (!inside && z.hit && dist(z, ball(g)) > z.r + .03) z.hit = undefined; return; }
    if (z.kind === 'void') { if (inside) dragBall(g, grip(g) * 2.4 * dt); return; }
    if (z.kind === 'burn') { if (inside) damageBall(g, ['Blight']); return; }
    if (z.kind === 'static') { if (inside && beating && z.age > .35) damageBall(g, ['Arc']); return; }
    if (z.kind === 'gravity' && inside) { const b = ball(g); setBall(g, { vx: b.vx + (z.x - b.x) * 6 * dt, vy: b.vy + (z.y - b.y) * 6 * dt }); }
    if (z.kind === 'rack' && z.rare) z.r = Math.max(.05, z.r - .05 * dt);
    // A gravity knot flings your own shots through faster.
    if (z.kind === 'knot') for (const s of g.shots) if (!s.home && dist(s, z) < z.r) { const k = 1 + 1.6 * dt; if (Math.hypot(s.vx, s.vy) < 2.2) { s.vx *= k; s.vy *= k; } }
    const pulls = z.kind === 'gravity' || z.kind === 'pocket' || z.kind === 'knot';
    const beat = z.tick <= 0;
    if (beat) z.tick = .5;
    for (const foe of g.foes) {
      const d = dist(z, foe);
      if (d > z.r + radius(foe)) continue;
      if (pulls) knock(foe, (z.x - foe.x) * 5 * dt, (z.y - foe.y) * 5 * dt);
      // The rack traps whatever is inside it.
      if (z.kind === 'rack' && d > z.r * .7) { foe.x = z.x + (foe.x - z.x) / d * z.r * .7; foe.y = z.y + (foe.y - z.y) / d * z.r * .7; foe.vx *= .3; foe.vy *= .3; }
      // Eldritch Bloom: slowed, muddled and rotting.
      if (z.kind === 'bloom') { foe.chill = Math.max(foe.chill, .4); foe.fever = Math.max(foe.fever, .6); foe.vx *= 1 - 3 * dt; foe.vy *= 1 - 3 * dt; }
      if (z.kind === 'ink') foe.frozen = Math.max(foe.frozen, dt * .5);
      if (z.kind === 'acid' && z.ancient) foe.vulnerable = .2;
      if (beat && z.damage) {
        hurt(g, foe, z.damage, z.type, false, z);
        if (z.kind === 'swing') knock(foe, (foe.x - z.x) * 3, (foe.y - z.y) * 3);
        if (z.kind === 'mist' && z.ancient && foe.hp <= 0) g.zones.push({ ...z, x: foe.x, y: foe.y, life: 2, tick: .5 });
      }
    }
    if (z.kind === 'pocket') for (const bullet of g.bullets) {
      const d = dist(z, bullet);
      if (d < z.r) { bullet.vx += (z.x - bullet.x) * 8 * dt; bullet.vy += (z.y - bullet.y) * 8 * dt; }
      if (d < .04) {
        const other = z.ancient ? g.zones.find(o => o !== z && o.kind === 'pocket') : undefined;
        if (other) blast(g, other, .14, z.damage, 'Arc', FX.zap);
        bullet.life = 0; g.bullets = g.bullets.filter(s => s !== bullet);
      }
    }
    if (z.kind === 'swing') reflect(g, z);
}

function updateZones(g: Game, dt: number): void {
  for (const z of [...g.zones]) as(g, z.src, () => updateZone(g, z, dt));
  const ended = g.zones.filter(z => z.life <= 0);
  g.zones = g.zones.filter(z => z.life > 0);
  ended.forEach(z => as(g, z.src, () => z.onEnd?.()));
}

function updatePickups(g: Game, dt: number): void {
  for (const p of g.pickups) {
    p.vx *= 1 - 1.5 * dt; p.vy = p.vy * (1 - 1.5 * dt) + .1 * dt;
    if (live(g)) { const b = ball(g), d = dist(p, b) || 1, base = lootPull(g), pull = g.buff.vacuum ? { reach: 9, force: 9 } : up(g, 'siderail') ? { reach: Math.max(.25 + .1 * ranks(g, 'siderail'), base.reach), force: base.force + .5 * ranks(g, 'siderail') } : { reach: base.reach * (1 + .15 * pas(g, 'siderail')), force: base.force }; if (d < pull.reach) { p.vx += (b.x - p.x) / d * pull.force * dt; p.vy += (b.y - p.y) / d * pull.force * dt; } if (p.loot) { if (d < .05 && g.time - (p.at ?? -9) > 1) { p.at = g.time; const said = collect(g, p.loot); p.value = 0; g.message = said; fx(g, p.x, p.y, dropInfo(p.loot).icon, .12, .8, dropInfo(p.loot).name); } } else if (d < .045) { g.souls += Math.max(1, Math.round(p.value * soulScale(g) * itemSouls(g) * (up(g, 'penny') && g.rng.next() < .15 * ranks(g, 'penny') ? 2 : 1))); p.value = 0; fx(g, p.x, p.y, FX.flash, .05, .3); } }
    p.x = clamp(p.x + p.vx * dt, LEFT, RIGHT); p.y = clamp(p.y + p.vy * dt, TOP, .74);
    confine(g.shape, p, .02);
  }
  g.pickups = g.pickups.filter(p => p.value > 0);
  jostle(g);
}
/** Drops bounce off each other, so a pile spreads out and each one can be seen. Souls are too small to bother. */
const DROP = .03;
function jostle(g: Game): void {
  const drops = g.pickups.filter(p => p.loot);
  for (let i = 0; i < drops.length; i++) for (let j = i + 1; j < drops.length; j++) {
    const a = drops[i], b = drops[j], d = dist(a, b);
    if (d >= DROP * 2) continue;
    // Two in exactly the same place part sideways.
    const nx = d > 1e-6 ? (b.x - a.x) / d : 1, ny = d > 1e-6 ? (b.y - a.y) / d : 0, push = (DROP * 2 - d) / 2, into = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
    if (into > 0) { const k = into * .9; a.vx -= k * nx; a.vy -= k * ny; b.vx += k * nx; b.vy += k * ny; }
  }
  for (const p of drops) { p.x = clamp(p.x, LEFT, RIGHT); p.y = clamp(p.y, TOP, .74); confine(g.shape, p, .02); }
}

export function step(g: Game, dt = STEP): void {
  const flying = !g.ready;
  advance(g, dt);
  // A ball lost partway through a step: whatever the rest of the step charged up is wiped too.
  if (flying && g.ready) refresh(g);
  if (g.souls > g.purse) g.earned += g.souls - g.purse;
  g.purse = g.souls;
}
/** How much of a head-on hit the walls give back. */
const BOUNCE = .55;
function advance(g: Game, dt: number): void {
  // Warps and early exits wait until no step is half done.
  fitRoom(g);
  if (g.escape) { const go = g.escape; g.escape = undefined; go(g); return; }
  if (g.surplus?.length) askAboutSurplus(g);
  if (g.phase === 'paths' && !g.dialog) { stepPachinko(g, dt); return; }
  if (['campfire', 'paths', 'won', 'lost'].includes(g.phase) || g.chess || g.dialog) return; // Check it Mate and conversations pause time.
  if (g.rescue) { g.rescue = false; reload(g); return; }
  if (updateFloors(g)) return; // Choosing where to come out pauses time.
  g.effects.forEach(e => e.life -= dt);
  g.effects = g.effects.filter(e => e.life > 0);
  g.shake = Math.max(0, g.shake - dt);
  if (g.caught) return; // A Magnetic Catch pauses the room for building.
  if (g.ready) { g.abilityCooldown = Math.max(0, g.abilityCooldown - dt * abilityRate(g)); g.charge += dt * barSpeed(g); g.power = .35 + .65 * Math.abs(Math.sin(g.charge * 2)); return; }
  g.time += dt;
  g.invulnerable = Math.max(0, g.invulnerable - dt);
  g.frenzy = Math.max(0, g.frenzy - dt);
  g.abilityCooldown = Math.max(0, g.abilityCooldown - dt * abilityRate(g));
  g.cooldowns = g.cooldowns.map(c => Math.max(0, c - dt * tempo(g)));
  const recharge = RECHARGE[g.character];
  if (recharge && g.charges < chargeCap(g, mostCharges(g)) && (g.recharge += dt * abilityRate(g) * (1 + .2 * skill(g, 'chalked'))) >= scaled(recharge, g.ballTier)) { g.recharge = 0; g.charges++; }

  const before = ball(g), mode = g.table.ballMode;
  ballUpdate(g, dt);
  driveBall(g, dt);
  tickBall(g, dt);
  tickItems(g, dt);
  if (g.escape) return;
  syncParts(g);
  // Upstairs there is no drain: the way out is down.
  if (g.floor && live(g) && ball(g).y > .9) { g.shift ??= { at: { x: ball(g).x, y: .12 } }; return; }
  if (g.links && live(g)) { const b = ball(g), at = { x: b.x, y: b.y }; if (through(g, b, .036, dt)) { setBall(g, b); g.still = { x: b.x, y: b.y, t: 0 }; fx(g, at.x, at.y, FX.flash, .08, .25); fx(g, b.x, b.y, FX.flash, .1, .3); } }
  // Velvet Cushion gets one try each time the ball falls.
  if (live(g) && ball(g).y > .93 && !g.saving) { g.saving = true; catchDrain(g); } else if (ball(g).y < .75) g.saving = false;
  bend(g, dt);
  const into = ball(g), out = live(g);
  g.table.tick(dt * 1000 * (live(g) ? ballTime(g) : 1));
  // The shared table's walls soak up a hit. Here they throw the ball back as hard as the slanted ones do.
  let flat: 'side' | 'top' | undefined;
  if (out && live(g)) {
    const b = ball(g), soaked = (was: number, now: number) => Math.abs(was) > .04 && Math.abs(now) < .015; // Gravity has already nudged it by now.
    if ((into.vx < 0 ? b.x < LEFT + .05 : b.x > RIGHT - .05) && soaked(into.vx, b.vx)) { setBall(g, { vx: -BOUNCE * into.vx }); if (Math.abs(into.vx) > .08) flat = 'side'; }
    if (into.vy < 0 && b.y < TOP + .05 && soaked(into.vy, b.vy)) { setBall(g, { vy: -BOUNCE * into.vy }); if (into.vy < -.08) flat ??= 'top'; }
  }
  // Slanted walls belong to the room, not to the shared table.
  let slope: ReturnType<typeof confine>;
  if (g.shape !== 'square' && live(g)) {
    if (mode === 'LAUNCHER') setBall(g, startOf(g));
    const b = ball(g);
    slope = confine(g.shape, b, .026);
    if (slope) { const fast = b.vx * slope.nx + b.vy * slope.ny < -.08; rebound(slope, b, BOUNCE); setBall(g, b); if (!fast) slope = undefined; }
  }
  if (g.table.consumeHeartLosses() > 0) { loseHeart(g, 'Drained'); return; }
  if (mode === 'LAUNCHER' && g.table.ballMode === 'PLAYFIELD') setBall(g, { vx: -(.2 + .9 * g.launchPower) * (up(g, 'chalk') && g.launchPower > .97 ? 1.25 + .1 * ranks(g, 'chalk') : 1) });

  // A Hex Sponge soaks up one hit.
  updateParts(g, dt, h => { if (h.buff.sponge) { delete h.buff.sponge; h.message = 'The sponge soaked it up'; } else damageBall(h); });
  if (g.ready || g.caught) return;
  updateCourse(g, dt);
  if (g.wave?.hit) { g.wave.hit = false; damageBall(g, ['Void']); if (g.ready) return; }
  if (live(g) && touchDoors(g)) return;
  if (g.warp) { g.warp = false; if (wellWarp(g)) return; }
  updatePickups(g, dt);
  if (live(g)) {
    const b = ball(g);
    if (b.y > .68 && before.vy > 0 && b.vy < -.05) { if (g.heavy > 0) setBall(g, { vy: b.vy * .75 }); emit(g, 'flipper'); emit(g, 'bounce'); ballBounce(g, { x: b.x, y: b.y + .05 }, 'flipper'); }
    // The small flippers at the bends count as flippers too.
    else if (before.vy > -.05 && b.vy < -.08 && stationsOf(g).some(p => { const s = pinballPartFlipperSegment(p, p.flipperSide === 'left' ? g.table.leftFlipperProgress : g.table.rightFlipperProgress)!; return p.placed && segmentDistance(b, { x: s[0] * 1.5, y: s[1] }, { x: s[2] * 1.5, y: s[3] }) < .045; })) { emit(g, 'flipper'); emit(g, 'bounce'); ballBounce(g, { x: b.x, y: b.y + .05 }, 'flipper'); }
    if (slope) { emit(g, 'wall'); emit(g, 'bounce'); ballBounce(g, { x: b.x - slope.nx * .04, y: b.y - slope.ny * .04 }, 'wall'); }
    else if (flat) { emit(g, 'wall'); emit(g, 'bounce'); ballBounce(g, flat === 'side' ? { x: b.x < .75 ? LEFT : RIGHT, y: b.y } : { x: b.x, y: TOP }, 'wall'); }
    ballHits(g);
    // Wildcard asked for a new enemy.
    if (g.ballState.spawn) { summon(g, rollEnemy(g), .75, .2); g.ballState.spawn = 0; }
  }

  for (const item of g.later) item.t -= dt;
  const due = g.later.filter(i => i.t <= 0);
  g.later = g.later.filter(i => i.t > 0);
  due.forEach(i => i.run());

  if (!g.buff.chrono) { updateFoes(g, dt); updateBullets(g, g.buff.slowmo ? dt / 2 : dt); }
  updateNpcs(g, dt);
  updatePool(g, dt);
  updateMinefield(g, dt);
  updateWalls(g, dt);
  updateHazards(g, dt);
  updateZones(g, dt);
  as(g, 5, () => updatePieces(g, dt));
  updateTurretsAndMinions(g, dt);
  updateDisc(g, dt);
  updateShots(g, dt);
  bury(g);
  restless(g, dt);
  updateGoal(g, dt);
  if (g.phase === 'reward') return;

  // Whatever shoved the ball this step, it never ends one behind a slanted wall.
  if (g.shape !== 'square' && live(g)) { const b = ball(g), at = { x: b.x, y: b.y }; if (confine(g.shape, at, .02)) setBall(g, at); }

  // Stuck-ball rescue: more than 4s in one spot.
  if (live(g) && !g.foes.some(f => f.pull > 0)) {
    const now = ball(g);
    if (dist(now, g.still) > .04) g.still = { x: now.x, y: now.y, t: 0 };
    else if ((g.still.t += dt) > 4) { { const at = isTall(g.shape) ? deckAir(g, deckOf(g.shape, now)) : { x: .35 + g.rng.next() * .8, y: .15 }; confine(g.shape, at, .04); setBall(g, { ...at, vx: .2, vy: -.1 }); } g.still.t = 0; }
  }
}
