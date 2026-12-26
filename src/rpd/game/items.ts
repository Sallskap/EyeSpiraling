/** Chants (active items), Sigils (passive items) and Invocations (consumables), with everything they do. */

import { FX } from './data';
import { LEFT, RIGHT, TOP, ball, blast, clamp, dist, fx, hurt, live, maxHearts, nearestFoe, setBall, type Game } from './core';
import { CHARMS, addPart, at, partSpec, proc, removePart, syncParts } from './parts';
import { STATUSES, noStatus } from './status';
import { fire, slotDef } from './weapons';
import { finishRoom, nearTargets, openWall, revealHidden, warpRandom, unlockDoors } from './rooms';
import { routeTo } from './dungeon';

export const PRICE = [6, 10, 16, 26, 40, 60] as const;
interface Base { key: string; name: string; icon: string; tier: number; text: string }

/* ------------------------------------------------------------ Actives */
export type Charge = 'time' | 'bounce' | 'flipper' | 'hit';
export interface ActiveDef extends Base { charge: Charge; need: number; /** `k` is how many tiers it has gone up. */ use: (g: Game, k: number) => string | false }
const A = (key: string, name: string, icon: string, tier: number, charge: Charge, need: number, text: string, use: ActiveDef['use']): ActiveDef => ({ key, name, icon, tier, charge, need, text, use });
export const ACTIVES: readonly ActiveDef[] = [
  A('wrench', 'Pocket Wrench', '1F527', 0, 'time', 12, 'Repairs 1 crack', (g, k) => { if (!g.cracks) return false; const n = Math.min(g.cracks, 1 + Math.floor((k + 1) / 2)); g.cracks -= n; return n > 1 ? `Mended ${n} cracks` : 'Mended a crack'; }),
  A('gutter', 'Gutter Magnet', '1F9F2', 0, 'bounce', 6, 'Pulls loose Souls straight to the ball', (g, k) => { g.buff.vacuum = .8 + .3 * k; return 'Pulling'; }),
  A('brake', 'Panic Brake', '1F6D1', 0, 'time', 8, 'Freezes the ball 0.6s, then launches it up', (g, k) => { if (!live(g)) return false; g.buff.brake = .6; if (k) g.invulnerable = Math.max(g.invulnerable, .6 + .25 * k); return 'Braking'; }),
  A('surge', 'Flipper Surge', '1F504', 1, 'flipper', 5, '3s of 1.35x flipper hits that clear bullets', (g, k) => { g.buff.surge = 3 + .7 * k; return 'Flippers surging'; }),
  A('barrier', 'Bumper Barrier', '1F9F1', 1, 'time', 14, 'Guards the drain for 4s or 2 hits', (g, k) => { g.buff.barrier = 4 + k; g.guard = 2 + k; return 'Drain guarded'; }),
  A('shotclock', 'Shot Clock', '1F3AF', 1, 'hit', 8, 'Enemy shots and hazards at half speed for 3s', (g, k) => { g.buff.slowmo = 3 + .8 * k; return 'Shots slowed'; }),
  A('pop', 'Socket Pop', '1F9E8', 2, 'bounce', 10, 'Shockwave that shoves enemies and sets off nearby Charms', (g, k) => { const b = ball(g), r = .3 + .04 * k; blast(g, b, r, Math.round(14 * 1.35 ** k), 'Kinetic', FX.ring, .9 + .15 * k); for (const p of g.parts.filter(q => q.spec.family === 'charm' && dist(at(q), b) < r)) proc(g, p); g.shake = .2; return 'Pop'; }),
  A('tape', 'Emergency Tape', '1F9EA', 2, 'time', 25, 'Repairs every crack, 1.5s of immunity', (g, k) => { g.cracks = 0; g.invulnerable = Math.max(g.invulnerable, 1.5 + .7 * k); return 'Taped up'; }),
  A('pocketwarp', 'Pocket Warp', '1F300', 2, 'bounce', 12, 'Teleports to the nearest Charm at full speed', (g, k) => { if (!live(g)) return false; const b = ball(g), to = g.parts.filter(p => p.spec.family === 'charm').map(at).filter(p => dist(p, b) > .12).sort((x, y) => dist(x, b) - dist(y, b))[0] ?? { x: .735, y: .35 }; fx(g, b.x, b.y, FX.suction, .12); setBall(g, { x: to.x, y: Math.max(TOP + .03, to.y - .06) }); if (k) blast(g, to, .12 + .03 * k, 12 * k, 'Void', FX.suction, .4); return 'Warped'; }),
  A('coil', 'Overclock Coil', '26A1', 3, 'time', 20, 'Resets every weapon cooldown', (g, k) => { g.cooldowns = [0, 0, 0]; if (k) g.buff.chip = Math.max(g.buff.chip ?? 0, 3 * k); return 'Weapons ready'; }),
  A('scorevault', 'Score Vault', '1F48E', 4, 'hit', 15, 'Banks 20% of your score; break the orb next room for 1.5x', (g, k) => { const cut = Math.floor(g.score * .2); if (!cut) return false; g.score -= cut; g.banked += Math.floor(cut * (1.5 + .5 * k)); return `Banked ${cut}00`; }),
  A('rewind', 'Last-Second Plunger', '23F3', 5, 'time', 45, 'Rewinds ball and cracks 3s', g => { const then = g.history[0]; if (!then || !live(g)) return false; g.table.ball.x = then.x; g.table.ball.y = then.y; g.table.ball.vx = then.vx; g.table.ball.vy = then.vy; g.cracks = Math.min(g.cracks, then.cracks); g.clockLeft += 3; g.history = []; return 'Rewound'; }),
];

/* ----------------------------------------------------------- Passives */
export interface PassiveDef extends Base { cap: number; up: string }
const P = (key: string, name: string, icon: string, tier: number, cap: number, text: string, up: string): PassiveDef => ({ key, name, icon, tier, cap, text, up });
export const PASSIVES: readonly PassiveDef[] = [
  P('washers', 'Brass Washers', '1F529', 0, 3, '+6% Charm score, points for wall hits', 'Walls keep your speed'),
  P('rag', 'Microfiber Rag', '1F9FD', 0, 3, '+5% glide speed', 'Slow scrapes rarely crack'),
  P('bandaid', 'Spare Band-Aid', '1FA79', 0, 3, 'Repairs 1 crack at each room start', 'And 1 on clearing'),
  P('penny', 'Lucky Penny', '1FA99', 0, 3, '+8% Souls', '15% chance a pickup doubles'),
  P('chalk', 'Chalk Dust', '1F3AF', 0, 3, 'Wider full-power launch', 'Full power launches burst'),
  P('feet', 'Rubber Feet', '1F6DE', 0, 3, '-8% knockback taken', 'Longer grace after a hit'),
  P('cell', 'Capacitor Cell', '1F50B', 1, 3, '-7% timed item cooldowns', 'Using one speeds the others'),
  P('ratchet', 'Ratchet Gear', '2699', 1, 3, 'Every 10 bounces, +1 item charge', 'Every 7 bounces, and it scores'),
  P('siderail', 'Side-Rail Magnets', '1F9F2', 1, 3, '+15% pickup range', 'Pickups always drift in'),
  P('rung', 'Extra Rung', '1FA9C', 1, 3, '+1 personal socket at x3', 'One more for good'),
  P('finish', 'Clean Finish', '1F9FC', 1, 3, 'No cracks: +10% room score', 'And 5 Souls'),
  P('tapspring', 'Double-Tap Spring', '1F501', 1, 3, 'First flipper hit is 10% harder', 'First 3 flipper hits'),
  P('lacquer', 'Thick Lacquer', '1F6E1', 2, 2, '10% crack resist; at x2 one free block a room', 'The block comes back each wave'),
  P('protractor', 'Protractor', '1F4D0', 2, 2, 'Shows the launch path', 'Marks the first Charm on it'),
  P('sticker', 'Compound Sticker', '1F4B0', 2, 2, '+10% sell price, cheaper rerolls', '1 free reroll a shop'),
  P('streak', 'Hot Streak', '1F525', 2, 2, 'Charm hits in a row add 4% score each', 'Keep half when you reset'),
  P('kit', 'Spare Socket Kit', '1F9E9', 2, 2, '+15% score from two-socket Charms', '+15% more'),
  P('frame', 'Light Frame', '1FAB6', 2, 2, '+12% speed, 6% more knockback', 'No downside, and A/D steer in the air'),
  P('trigger', 'Hair-Trigger Dial', '23F1', 3, 2, '-12% weapon cooldowns', 'Firing nudges the ball faster'),
  P('cushion', 'Velvet Cushion', '1F451', 3, 2, '25% chance to bounce out of the drain', 'Better odds, brief safety'),
  P('echoglass', 'Echo Glass', '1F52E', 3, 2, 'Every 8th Charm hit pings twice', 'Every 6th, and its neighbour'),
  P('crate', "Collector's Crate", '1F4E6', 3, 2, '+1 reward choice', 'Better loot in rewards'),
  P('skeleton', 'Skeleton Key', '1F5DD', 4, 1, 'Reveals 1 Hidden Room a level', 'Reveals them all, and rifts'),
  P('goldcore', 'Golden Bumper Core', '1F48E', 4, 1, 'Every 3rd room, a Hex becomes a Charm', 'Every 2nd room'),
  P('perpetual', 'Perpetual Motion Ring', '1F30C', 5, 1, 'The ball never loses its last momentum', ''),
  P('heartbeat', 'Second Heartbeat', '1FAC0', 5, 1, 'Once a level, a fatal hit restores 2 Hearts instead', ''),
];
export const passive = (key: string): PassiveDef => PASSIVES.find(p => p.key === key)!;
/** Total stacks held, and whether it has levelled up a tier. */
export const pas = (g: Game, key: string): number => g.passives[key] ?? 0;
export const up = (g: Game, key: string): boolean => pas(g, key) > passive(key).cap;
/** Tiers gained since you found it. Every perk below the first line of a passive scales with this. */
export const ranks = (g: Game, key: string) => passiveTier(g, key) - passive(key).tier;
/** Copies still needed for the next tier, or 0 at the top. */
export const toNext = (g: Game, key: string) => passiveTier(g, key) >= 5 ? 0 : passive(key).cap * (ranks(g, key) + 1) + 1 - pas(g, key);
export const passiveTier = (g: Game, key: string) => Math.min(5, passive(key).tier + Math.floor(Math.max(0, pas(g, key) - 1) / passive(key).cap));
export function givePassive(g: Game, key: string): void {
  const d = passive(key), most = d.cap * (6 - d.tier);
  g.passives[key] = Math.min(most, pas(g, key) + 1);
}
export function giveActive(g: Game, key: string): boolean {
  const i = g.actives.indexOf(null);
  if (i < 0) return false;
  g.actives[i] = { key, wait: 0 };
  return true;
}

/* -------------------------------------------------------- Invocations */
export interface ConsumableDef extends Base { use: (g: Game) => string | false }
const C = (key: string, name: string, icon: string, tier: number, text: string, use: ConsumableDef['use']): ConsumableDef => ({ key, name, icon, tier, text, use });
const souls = (n: number) => (g: Game) => { g.souls += n; return `+${n} Souls`; };
const heal = (g: Game, n: number): string | false => { if (g.hearts >= maxHearts(g)) return false; g.hearts = Math.min(maxHearts(g), g.hearts + n); return 'Heart restored'; };
const room = (key: string, text: string) => (g: Game) => { g.buff[key] = 9999; return text; };
export const CONSUMABLES: readonly ConsumableDef[] = [
  C('mend', 'Mend Vial', '1FA79', 0, '+1 Heart', g => heal(g, 1)),
  C('jar', 'Soul Jar', '1FAD9', 0, '+10 Souls', souls(10)),
  C('recall', 'Recall Coin', '1FA99', 0, 'Refreshes weapon cooldowns and charges', g => { g.cooldowns = [0, 0, 0]; g.counts = g.counts.map(() => 99); return 'Weapons refreshed'; }),
  C('flare', 'Exit Flare', '1F9E8', 0, 'Clears enemy-made Hexes', g => { if (!g.hexes.length) return false; g.hexes = []; return 'Hexes cleared'; }),
  C('dust', 'Chalk Dust Pouch', '1F9C2', 0, 'Reveals Hidden Rooms here and next door', g => revealHidden(g, true) ? 'A wall sounds hollow' : 'Nothing hidden nearby'),
  C('spring', 'Rusty Spring', '1F504', 0, 'The next wall hit kicks hard', g => { g.buff.kick = 9999; return 'Spring loaded'; }),
  C('pocketmagnet', 'Pocket Magnet', '1F9F2', 0, 'Pulls in loose Souls', g => { g.buff.vacuum = 1.5; return 'Pulling'; }),
  C('wedge', 'Timer Wedge', '23F3', 0, '+10s on a room timer', g => { if (g.goal?.kind !== 'survive' && !g.clockLeft) return false; if (g.clockLeft) g.clockLeft += 10; else g.goal!.done += 5; return 'Time added'; }),
  C('pebble', 'Glint Pebble', '2728', 0, '18 damage to the nearest enemy', g => { const f = nearestFoe(g, ball(g)); if (!f) return false; hurt(g, f, 18, f.def.type === 'Kinetic' ? 'Void' : 'Kinetic'); return 'Ping'; }),
  C('grease', 'Grease Drop', '1F4A7', 0, 'Faster ball for 10s', g => { g.buff.grease = 10; return 'Greased'; }),
  C('washer', 'Heavy Washer', '1F529', 0, 'Shoves harder for 12s', g => { g.buff.weighty = 12; return 'Heavier'; }),
  C('ticket', 'Score Ticket', '1F39F', 0, '+2000 score', g => { g.score += 2000; return '+200000'; }),
  C('lint', 'Lint Puff', '2601', 0, 'Clears smoke, ink and slow fields', g => { g.zones = g.zones.filter(z => !['slow', 'ink', 'mist', 'void', 'chill'].includes(z.kind)); g.tethers = g.tethers.filter(t => t.kind !== 'ink'); return 'Air cleared'; }),
  C('sparepeg', 'Spare Peg', '1F4CC', 0, 'Drops a bumper where the ball is', g => { if (!live(g)) return false; const b = ball(g), s = g.table.board.addAttachmentPoint(clamp(b.x, LEFT + .05, RIGHT - .05) / 1.5, clamp(b.y - .1, TOP + .06, .68)); if (!s) return false; addPart(g, 'bumper', [s], true); return 'Peg placed'; }),
  C('bell', 'Tiny Bell', '1F514', 0, 'Points out targets and hollow walls', g => { g.buff.bell = 6; nearTargets(g); return 'Ding'; }),
  C('socketkey', 'Socket Key', '1F5DD', 1, 'Opens a false wall or a locked exit', g => openWall(g) ? 'The wall gives way' : unlockDoors(g, 1) ? 'An exit unlocks' : false),
  C('flask', 'Full Heart Flask', '2764', 1, 'Restores every Heart', g => heal(g, 9)),
  C('satchel', 'Soul Satchel', '1F4B0', 1, '+25 Souls', souls(25)),
  C('sponge', 'Hex Sponge', '1F9FD', 1, 'Absorbs the next Hex hit', room('sponge', 'Sponge ready')),
  C('tonic', 'Bounce Tonic', '1F3BE', 1, 'Bouncier everything this room', room('tonic', 'Bouncy')),
  C('coolant', 'Coolant Can', '2744', 1, '-25% weapon cooldowns this room', room('coolant', 'Cooled')),
  C('lantern', 'Lantern Oil', '1F3EE', 1, 'Darkness and ink cannot touch you this room', room('lantern', 'Lit')),
  C('compass', 'Compass Needle', '1F9ED', 1, 'Marks the way to the boss', g => { const way = routeTo(g.dungeon, g.here.id, g.dungeon.boss, g.facing); g.dungeon.nodes.forEach(n => { n.marked = way.includes(n.id); if (n.marked) n.known = true; }); return `Boss in ${way.length - 1} rooms`; }),
  C('slip', 'Duplicate Slip', '1F9FE', 1, 'Copies a Common Invocation you hold', g => { const t = g.tab.find(s => consumable(s.key)?.tier === 0); return t && stash(g, t.key) ? `Copied ${consumable(t.key)!.name}` : false; }),
  C('damprag', 'Damp Rag', '1F9FB', 1, 'Wipes statuses off the ball', g => { g.ballStatus = noStatus(); g.heavy = 0; return 'Clean'; }),
  C('coffer', 'Soul Coffer', '1F4E6', 2, '+60 Souls', souls(60)),
  C('cloak', 'Phantom Cloak', '1F47B', 2, 'Phase through harm for 3s', g => { g.ballState.phasing = 3; return 'Phasing'; }),
  C('die', 'Reroll Die', '1F3B2', 2, 'Rerolls what this room offers', g => { if (!g.reroll) return false; g.reroll(g); return 'Rerolled'; }),
  C('chip', 'Overclock Chip', '1F4DF', 2, '+25% weapon rate this room', room('chip', 'Overclocked')),
  C('seal', 'Banish Seal', '1F6AB', 2, 'Removes one Hex from the room', g => { const h = g.parts.filter(p => p.spec.family === 'hex').sort((x, y) => dist(at(x), ball(g)) - dist(at(y), ball(g)))[0]; if (!h) return false; removePart(g, h); return `${h.spec.name} banished`; }),
  C('hook', 'Tether Hook', '1FA9D', 2, 'Brings the ball back to the launcher for free', g => { if (g.ready) return false; g.rescue = true; return 'Hooked'; }),
  C('heartstone', 'Heartstone', '1F496', 3, '+1 overflow Heart this room', g => { g.hearts++; return 'Extra Heart'; }),
  C('ward', 'Shatter Ward', '1F6E1', 3, 'Blocks the next crack', g => { g.shield = 1; return 'Warded'; }),
  C('whistle', 'Void Whistle', '1F573', 3, 'Warps you to a random room', g => { if (g.here.kind === 'boss') return false; g.escape = () => warpRandom(g); return 'Whoosh'; }),
  C('midas', 'Midas Stamp', '1F451', 3, 'Double Souls this room', room('midas', 'Everything glitters')),
  C('masterkey', 'Master Key', '1F511', 4, 'Unlocks every door and false wall here', g => { const a = openWall(g), b = unlockDoors(g, 3); return a || b ? 'All open' : false; }),
  C('chrono', 'Chrono Glass', '231B', 4, 'Freezes enemies, shots and traps for 4s', g => { g.buff.chrono = 4; return 'Time holds still'; }),
  C('token', 'Double-Down Token', '1F3B0', 4, 'Pick 2 rewards this room', room('token', 'Double down')),
  C('prism', 'Astral Prism', '1F52E', 5, 'Fires every weapon at once', g => { if (!live(g)) return false; for (let s = 0; s < 3; s++) if (slotDef(g, s)) { g.cooldowns[s] = 0; fire(g, s, 2); } g.cooldowns = [0, 0, 0]; return 'Everything fires'; }),
  C('decree', "Sovereign's Decree", '1F4DC', 5, 'Completes the room', g => { if (g.phase !== 'fight' || g.here.kind === 'boss') return false; g.foes = []; g.escape = () => finishRoom(g); return 'So decreed'; }),
];
export const consumable = (key: string): ConsumableDef | undefined => CONSUMABLES.find(c => c.key === key);
export const TAB_SLOTS = 8, TAB_STACK = 5;
/** What an Invocation Tab slot holds: an Invocation, a Charm to place, or spare sockets. */
export function tabInfo(key: string): Base {
  if (key === 'socket') return { key, name: 'Personal socket', icon: '1F536', tier: 0, text: 'Place it while building' };
  if (key.startsWith('part:')) { const s = partSpec(key.slice(5)); return { key, name: s.name, icon: s.icon, tier: s.span === 2 ? 1 : 0, text: s.hint }; }
  return consumable(key)!;
}
export function stash(g: Game, key: string, n = 1): boolean {
  const held = g.tab.find(s => s.key === key), cap = consumable(key) ? TAB_STACK : 99;
  if (held) { if (held.n >= cap) return false; held.n = Math.min(cap, held.n + n); return true; }
  if (g.tab.length >= TAB_SLOTS) return false;
  g.tab.push({ key, n });
  return true;
}
export function take(g: Game, key: string): void {
  const held = g.tab.find(s => s.key === key);
  if (held && --held.n <= 0) g.tab = g.tab.filter(s => s !== held);
}
export function useConsumable(g: Game, key: string): void {
  const def = consumable(key);
  if (!def || !g.tab.some(s => s.key === key)) return;
  const said = def.use(g);
  if (said === false) { g.message = `${def.name} would do nothing now`; return; }
  take(g, key);
  g.message = `${def.name}: ${said}`;
}

/* ------------------------------------------------------------- Timing */
type Held = { key: string; tier?: number };
const activeDef = (a: Held) => ACTIVES.find(d => d.key === a.key)!;
export const activeTier = (a: Held) => a.tier ?? activeDef(a).tier;
const activeRanks = (a: Held) => activeTier(a) - activeDef(a).tier;
/** Each tier charges 8% faster and does more. */
export const need = (g: Game, a: Held) => { const d = activeDef(a), n = d.need * .92 ** activeRanks(a); return d.charge === 'time' ? n * Math.max(.4, 1 - .07 * pas(g, 'cell')) : Math.max(1, Math.round(n)); };
/** What a carried Chant says about itself. */
export const activeText = (a: Held): string => { const k = activeRanks(a); return `${activeDef(a).text}${k ? `. Up ${k} tier${k > 1 ? 's' : ''}: stronger, and ${Math.round((1 - .92 ** k) * 100)}% quicker to charge` : ''}${activeTier(a) < 5 ? '. Another copy ranks it up' : ''}`; };
/** Ready fraction, 0 to 1. */
export const readiness = (g: Game, i: number) => { const a = g.actives[i]; return a ? 1 - Math.max(0, a.wait) / need(g, a) : 0; };
/** What a Chant still waits for: seconds, or hits of its own kind. */
export const waiting = (g: Game, i: number) => { const a = g.actives[i], d = a && ACTIVES.find(x => x.key === a.key)!; return a && d ? { left: Math.max(0, Math.ceil(a.wait)), by: d.charge, of: need(g, a) } : undefined; };
export function useActive(g: Game, i: number): void {
  const a = g.actives[i], d = a && ACTIVES.find(x => x.key === a.key)!;
  if (!a || !d || a.wait > 0 || g.phase === 'lost' || g.phase === 'won') return;
  const toll = g.bundles.flat().reduce((n, b) => n + (b.tags.booth ?? 0), 0);
  const said = d.use(g, activeRanks(a));
  if (said === false) { g.message = `${d.name} would do nothing now`; return; }
  a.wait = need(g, a);
  // Toll Booth: pay up, or wait longer.
  if (toll) { if (g.souls >= 3 * toll) g.souls -= 3 * toll; else a.wait *= 1.3; }
  if (up(g, 'cell')) for (const o of g.actives) if (o && o !== a && ACTIVES.find(x => x.key === o.key)!.charge === 'time') o.wait = Math.max(0, o.wait - .3 * pas(g, 'cell'));
  g.message = `${d.name}: ${said}`;
}
export function chargeActives(g: Game, kind: Charge, by = 1): void {
  for (const a of g.actives) if (a && a.wait > 0 && ACTIVES.find(d => d.key === a.key)!.charge === kind) a.wait -= by;
}

export function tickItems(g: Game, dt: number): void {
  chargeActives(g, 'time', dt);
  for (const k of Object.keys(g.buff)) if ((g.buff[k] -= dt) <= 0) { if (k === 'brake' && live(g)) setBall(g, { vx: 0, vy: -1 }); delete g.buff[k]; }
  if (!live(g)) return;
  // A haunted table keeps laying hands on the ball.
  if (g.buff.haunt && Math.floor(g.time / 4) !== Math.floor((g.time - dt) / 4)) { const all = STATUSES; g.ballStatus[all[Math.floor(g.rng.next() * all.length)].key] = 3; }
  const b = ball(g), v = Math.hypot(b.vx, b.vy), scale = (k: number) => setBall(g, { vx: ball(g).vx * k, vy: ball(g).vy * k });
  if (g.buff.brake) setBall(g, { vx: 0, vy: 0 });
  const glide = .05 * pas(g, 'rag') + .12 * pas(g, 'frame') + (g.buff.grease ? .35 : 0);
  if (glide && v > .1 && v < 1.5) scale(1 + glide * dt);
  // Light Frame, levelled: hold a flipper key to lean the ball in the air.
  if (up(g, 'frame') && b.y < .66) setBall(g, { vx: ball(g).vx + ((g.table.rightFlipper ? 1 : 0) - (g.table.leftFlipper ? 1 : 0)) * (.5 + .2 * ranks(g, 'frame')) * dt });
  if (pas(g, 'perpetual') && v < .4 && v > .001 && !g.buff.brake) scale(Math.min(1.1, .4 / v));
  // The drain guard.
  if (g.buff.barrier && b.y > .845 && b.vy > 0) { setBall(g, { y: .84, vy: -Math.max(.9, b.vy) }); fx(g, b.x, .86, FX.plate, .1); if (--g.guard <= 0) delete g.buff.barrier; }
  if (g.orb && dist(g.orb, b) < .06) { g.score += g.banked; fx(g, g.orb.x, g.orb.y, FX.gleam, .2, .6, `+${g.banked}00`); g.banked = 0; g.orb = undefined; }
  // Three seconds of memory for the Last-Second Plunger.
  if ((g.sampleAt -= dt) <= 0) { g.sampleAt = .1; const r = g.table.ball; g.history.push({ x: r.x, y: r.y, vx: r.vx, vy: r.vy, cracks: g.cracks }); if (g.history.length > 30) g.history.shift(); }
}
const ratchetEvery = (g: Game) => [10, 7, 6, 5, 4][ranks(g, 'ratchet')], echoEvery = (g: Game) => [8, 6, 5][ranks(g, 'echoglass')];
/** Item reactions to a bounce of the real ball. */
export function itemBounce(g: Game, kind: string): void {
  const b = ball(g), push = (k: number) => setBall(g, { vx: ball(g).vx * k, vy: ball(g).vy * k });
  chargeActives(g, 'bounce');
  if (kind === 'flipper') {
    chargeActives(g, 'flipper');
    if (g.buff.surge) { push(1.35); g.bullets = g.bullets.filter(s => dist(s, b) > .3); fx(g, b.x, b.y, FX.ring, .3, .25); }
    if (pas(g, 'frame')) push(1 + .06 * pas(g, 'frame'));
    if (pas(g, 'tapspring') && g.flips < 1 + 2 * ranks(g, 'tapspring')) push(1 + .1 * pas(g, 'tapspring'));
    g.flips++;
  }
  if (kind === 'enemy' || kind === 'charm') chargeActives(g, 'hit');
  if (kind === 'wall') { if (pas(g, 'washers')) { g.score += 10 * pas(g, 'washers'); if (up(g, 'washers')) push(1.02 + .02 * ranks(g, 'washers')); } if (g.buff.kick) { delete g.buff.kick; push(1.7); fx(g, b.x, b.y, FX.ring, .16); } }
  if (g.buff.tonic) push(1.06);
  const every = ratchetEvery(g);
  if (pas(g, 'ratchet') && ++g.ratchet % every === 0) { for (const k of ['bounce', 'flipper', 'hit'] as const) chargeActives(g, k, pas(g, 'ratchet')); if (up(g, 'ratchet')) g.score += 50 * ranks(g, 'ratchet'); }
  if (kind === 'charm') {
    g.hot++;
    const beat = echoEvery(g);
    if (pas(g, 'echoglass') && ++g.pings % beat === 0) { const near = g.parts.filter(p => p.spec.family === 'charm').sort((x, y) => dist(at(x), b) - dist(at(y), b)); near.slice(0, 1 + ranks(g, 'echoglass')).forEach(p => proc(g, p)); }
  }
}
/** Passives that count toward something, for the gauges. */
export function passiveCounts(g: Game): { key: string; done: number; of: number; text: string }[] {
  const list: { key: string; done: number; of: number; text: string }[] = [], add = (key: string, done: number, of: number, text: string) => { if (pas(g, key)) list.push({ key, done, of, text }); };
  const ring = ratchetEvery(g), beat = echoEvery(g), core = up(g, 'goldcore') ? 2 : 3;
  add('ratchet', g.ratchet % ring, ring, 'bounces');
  add('echoglass', g.pings % beat, beat, 'Charm hits');
  add('goldcore', g.cored % core, core, 'fights');
  if (pas(g, 'lacquer') >= 2) add('lacquer', g.lacquered ? 0 : 1, 1, g.lacquered ? 'used this room' : 'ready');
  add('heartbeat', g.beatUsed ? 0 : 1, 1, g.beatUsed ? 'used this level' : 'ready');
  return list;
}
/** Score from passives. `wide` marks a two-socket Charm. */
export const itemScore = (g: Game, wide = false) => (1 + .06 * pas(g, 'washers')) * (1 + (pas(g, 'streak') ? Math.min(1.5, .04 * pas(g, 'streak') * g.hot) : 0)) * (wide ? 1 + .15 * pas(g, 'kit') * (1 + .5 * ranks(g, 'kit')) : 1);
export const itemSouls = (g: Game) => (1 + .08 * pas(g, 'penny')) * (g.buff.midas ? 2 : 1);
export const itemRate = (g: Game) => (1 + .14 * pas(g, 'trigger')) * (g.buff.coolant ? 1.33 : 1) * (g.buff.chip ? 1.25 : 1);
export const itemSteady = (g: Game) => Math.max(.2, 1 - .08 * pas(g, 'feet') + (up(g, 'frame') ? 0 : .06 * pas(g, 'frame')));
/** Chances that an item stops a crack outright. */
export function itemBlock(g: Game): boolean {
  const b = ball(g), slow = Math.hypot(b.vx, b.vy) < .5;
  const lacquer = pas(g, 'lacquer');
  if (lacquer >= 2 && !g.lacquered) { g.lacquered = true; fx(g, b.x, b.y, FX.shield, .1, .5); return true; }
  return g.rng.next() < .1 * lacquer + (up(g, 'rag') && slow ? .25 + .1 * ranks(g, 'rag') : 0);
}
/** The ball is about to drain. True when something catches it. */
export function catchDrain(g: Game): boolean {
  const n = pas(g, 'cushion');
  if (!n || g.rng.next() >= Math.min(.92, .25 * Math.min(n, 3) + .06 * Math.max(0, n - 3))) return false;
  setBall(g, { x: clamp(ball(g).x, .4, 1.05), y: .8, vx: (g.rng.next() - .5) * .4, vy: -1.2 });
  if (up(g, 'cushion')) g.invulnerable = 1 + .5 * ranks(g, 'cushion');
  fx(g, ball(g).x, .82, FX.ring, .16);
  return true;
}

/** Called as a room begins, and again as it is won. */
export function roomStart(g: Game, active: boolean): void {
  if (pas(g, 'bandaid')) g.cracks = Math.max(0, g.cracks - 1 - Math.floor((pas(g, 'bandaid') - 1) / 2));
  if (active) Object.assign(g.buff, g.next), g.next = {};
  if (active && pas(g, 'goldcore') && ++g.cored % (up(g, 'goldcore') ? 2 : 3) === 0) {
    const h = g.parts.find(p => p.spec.family === 'hex' && p.spec.span === 1);
    if (h) { const s = h.socks; removePart(g, h); addPart(g, CHARMS[Math.floor(g.rng.next() * 6)].key, s, false); syncParts(g); }
  }
  if (g.banked && active) g.orb = { x: .4 + g.rng.next() * .65, y: .2 + g.rng.next() * .25 };
}
export function roomWon(g: Game): void {
  g.cracks = Math.max(0, g.cracks - ranks(g, 'bandaid'));
  if (pas(g, 'finish') && !g.cracked) { g.score = Math.round(g.score * (1 + .1 * pas(g, 'finish'))); g.souls += 5 * ranks(g, 'finish'); }
}

/* --------------------------------------------------------------- Loot */
/** Pick an item near a tier. Fickle and Loaded Stock lean on `like`. */
export function rollLoot<T extends { tier: number }>(g: Game, list: readonly T[], tier: number): T {
  const total = list.reduce((n, i) => n + weight(i.tier, tier), 0);
  let roll = g.rng.next() * total;
  return list.find(i => (roll -= weight(i.tier, tier)) < 0) ?? list[list.length - 1];
}
const weight = (t: number, want: number) => t > want + 1 ? .04 : [1, .8, .5, .3, .2, .1][Math.abs(t - want)] ?? .1;
export type Loot = { kind: 'consumable' | 'passive' | 'active'; key: string } | { kind: 'bundle' };
/** What players call each kind. */
export const LOOT_NAME = { consumable: 'Invocation', passive: 'Sigil', active: 'Chant' } as const;
export const lootInfo = (l: Exclude<Loot, { kind: 'bundle' }>): Base => l.kind === 'consumable' ? consumable(l.key)! : l.kind === 'passive' ? passive(l.key) : ACTIVES.find(a => a.key === l.key)!;
export function randomLoot(g: Game, tier: number, kind?: 'consumable' | 'passive' | 'active'): Exclude<Loot, { kind: 'bundle' }> {
  const roll = g.rng.next(), k = kind ?? (roll < .4 ? 'consumable' : roll < .8 ? 'passive' : 'active');
  return { kind: k, key: rollLoot<Base>(g, k === 'consumable' ? CONSUMABLES : k === 'passive' ? PASSIVES : ACTIVES, tier).key };
}
/** Hand an item over. Returns why not, or ''. */
export function give(g: Game, l: Exclude<Loot, { kind: 'bundle' }>): string {
  if (l.kind === 'passive') { givePassive(g, l.key); return ''; }
  if (l.kind === 'active') {
    // A second copy ranks up the one you carry.
    const held = g.actives.find(a => a?.key === l.key);
    if (held) { const tier = activeTier(held); if (tier >= 5) return 'Yours is already Ancient'; held.tier = tier + 1; held.wait = 0; return ''; }
    return giveActive(g, l.key) ? '' : 'All 3 Chant slots are full';
  }
  if (g.tab.some(s => s.key === l.key && s.n >= TAB_STACK)) return `You already hold ${TAB_STACK} of those`;
  // No free slot: it waits, and you are asked what to throw away.
  if (!stash(g, l.key)) (g.surplus ??= []).push(l.key);
  return '';
}
