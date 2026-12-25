/** Modifiers. Run-wide: Blessings, Jinxes, Hypers and Meta-Rules. On items or the player: Enchantments and Curses, in bundles. */
import type { ISeededRng } from '../../core/Rng';
import { RPD_TYPES, type RpdType } from '../data/registry';
import type { Dungeon, Size } from './dungeon';
import { itemBlock, itemRate, itemScore, pas, ranks } from './items';
import { bossSpiritPayout } from '../runtime/rules';
import { BALLS, FX, WEAPON_DAMAGE } from './data';
import { ball, blast, dist, fx, hurt, later, live, nearestFoe, setBall, type Foe, type Game, type Point, type Shot } from './core';
import { slotDef } from './weapons';
import { skill } from './skills';
import { describe, generatedName, pool, type Pool } from './words';

/* ------------------------------------------------------------ Run-wide */
export type RunKind = 'blessing' | 'jinx' | 'hyperBlessing' | 'hyperJinx' | 'meta';
export interface RunMod { key: string; name: string; kind: RunKind; tier: number; text: string; foil?: string; /** The system it waits for. */ needs?: string }
const B = (key: string, name: string, tier: number, text: string, foil?: string, needs?: string): RunMod => ({ key, name, kind: 'blessing', tier, text, foil, needs });
const J = (key: string, name: string, tier: number, text: string, foil?: string, needs?: string): RunMod => ({ key, name, kind: 'jinx', tier, text, foil, needs });
const H = (kind: RunKind) => (key: string, name: string, text: string, needs?: string): RunMod => ({ key, name, kind, tier: 5, text, needs });
const HB = H('hyperBlessing'), HJ = H('hyperJinx'), MR = H('meta');

export const RUN_MODS: readonly RunMod[] = [
  B('feather', 'Feather Gravity', 0, '-12% gravity', 'lead'), J('lead', 'Lead Gravity', 0, '+15% gravity', 'feather'),
  B('slick', 'Slick Rails', 1, '+10% ball speed', 'sticky'), J('sticky', 'Sticky Felt', 1, '-10% ball speed', 'slick'),
  B('tempered', 'Tempered Shell', 2, '+1 hit before the ball shatters', 'brittle'), J('brittle', 'Brittle Shell', 2, '-1 hit before the ball shatters', 'tempered'),
  B('steady', 'Steady Plunger', 0, '-15% launch bar speed', 'jittery'), J('jittery', 'Jittery Plunger', 0, '+20% launch bar speed', 'steady'),
  B('open', 'Open Pegboard', 1, '+1 personal socket', 'cramped'), J('cramped', 'Cramped Pegboard', 1, '-1 personal socket', 'open'),
  B('draw', 'Lucky Draw', 0, '+1 Charm in each room', 'thin'), J('thin', 'Thin Hand', 0, '-1 Charm in each room', 'draw'),
  B('softened', 'Softened Hexes', 2, '-1 Hex in each room', 'hardened'), J('hardened', 'Hardened Hexes', 2, '+1 Hex in each room', 'softened'),
  B('reach', 'Long Reach', 2, 'Lead and Glue wear off 30% sooner', 'fuse'), J('fuse', 'Short Fuse', 2, 'Lead and Glue last 40% longer', 'reach'),
  B('woven', 'Woven Spans', 3, '+15% chance of two-socket Charms'), J('tangled', 'Tangled Hazards', 3, '+15% chance of two-socket Hexes'),
  B('gilded', 'Gilded Pegs', 0, '+15% Charm points', 'tarnished'), J('tarnished', 'Tarnished Pegs', 0, '-15% Charm points', 'gilded'),
  B('siphon', 'Soul Siphon', 1, '+10% Souls from score', 'leak'), J('leak', 'Soul Leak', 1, '-10% Souls from score', 'siphon'),
  J('tithe', 'Tithe of Courage', 2, '+0.5x boss Spirits, score rooms ask 20% more'),
  B('scoreboard', 'Overclocked Scoreboard', 3, 'x1.5 score, and boss Spirits'),
  B('heart', 'Spare Heart', 2, '+1 Heart per room', 'fracturedHeart'), J('fracturedHeart', 'Fractured Heart', 2, '-1 Heart per room', 'heart'),
  B('reserves', 'Deep Reserves', 3, '+1 ability charge', 'drained'), J('drained', 'Drained Reserves', 3, '-1 ability charge', 'reserves'),
  B('swift', 'Swift Recovery', 1, '-20% ability cooldown', 'sluggishRecovery'), J('sluggishRecovery', 'Sluggish Recovery', 1, '+25% ability cooldown', 'swift'),
  J('restless', 'Restless Foes', 2, 'Enemies act 20% faster'),
  B('momentum', 'Glass Momentum', 1, '+10% ball damage per 3 bounces without a flipper'), B('echoTax', 'Echo Tax', 1, 'Every 5th enemy bursts with Souls'),
  B('quick', 'Quick Spring', 2, 'Cooldowns 15% faster in the upper half'), B('clean', 'Clean Exit', 2, 'No cracks this room: +1 Heart next room'),
  J('leadFeet', 'Lead Feet', 0, '-10% flipper snap for the first 10s'), J('rim', 'Brittle Rim', 1, 'Until you lose a Heart, 20% of cracks count double'),
  J('leaky', 'Leaky Pockets', 1, 'Lose 15% of Souls you did not pick up'), J('drift', 'Static Drift', 1, 'Enemies 8% faster if you linger by the flippers'),
  B('discount', "Patron's Discount", 0, '-10% prices', 'markup'), J('markup', "Merchant's Markup", 0, '+15% prices', 'discount'),
  B('loaded', 'Loaded Stock', 1, 'More of one item type in shops'), J('fickle', 'Fickle Stock', 1, 'Fewer bundles in shops'),
  B('wheel', 'Oiled Wheel', 2, 'Rerolls cost x1.5', 'reroll'), J('reroll', 'Double-Edged Reroll', 2, 'Rerolls cost x3', 'wheel'),
  B('pure', 'Pure Brewing', 2, '-15% potion curse chance', 'murky'), J('murky', 'Murky Brewing', 2, '+20% potion curse chance', 'pure'),
  J('blind', 'Blind Bargain', 3, 'Shop prices are hidden'),
  B('keen', 'Keen Eye', 1, 'Shows every room on the map', 'fog'), J('fog', 'Thick Fog', 1, 'Hides rooms next door', 'keen'),
  B('hollow', 'Hollow Walls', 0, 'More false walls', 'reinforced'), J('reinforced', 'Reinforced Walls', 0, 'Fewer false walls', 'hollow'),
  B('hairline', 'Hairline Fracture', 2, 'False walls open in 1 hit', 'masonry'), J('masonry', 'Thick Masonry', 2, 'False walls need +1 hit', 'hairline'),
  B('patient', 'Patient Rift', 2, 'Rifts stay open half again as long', 'fleeting'), J('fleeting', 'Fleeting Rift', 2, 'Rifts fade a third sooner', 'patient'),
  HB('architect', "Architect's Omniscience", 'No Hexes spawn, +3 personal sockets'), HB('sovereign', "Sovereign's Payout", 'Doubles boss Spirits'), HB('forge', 'Infinite Forge', 'Beating the boss upgrades a weapon free'),
  HB('supernova', 'Supernova Loop', 'Left wall, top, right wall in one launch: huge blast, cooldowns reset'), HB('wind', 'Second Wind Sovereign', 'Once a level, a shatter becomes a 4s golden frenzy'), HB('payday', 'Syndicate Payday', '+1 extra reward choice'),
  HJ('glass', 'Glass Ball Protocol', 'The ball shatters in 1 hit'), HJ('mercy', 'No Mercy', '1 Heart per room'), HJ('abyss', 'Tax of the Abyss', '+2 boss Spirits, prices double, 40% sellback'),
  HJ('cannon', 'Glass Cannon Pact', '+50% damage dealt, cracks count double'), HJ('hungry', 'Hungry Drain', 'Each drain adds 2 enemies to the next room'), HJ('collector', 'Debt Collector', 'Calm Rooms take 25% of your Souls unless you carry a Curse'),
  MR('mirror', 'Mirror Gravity', 'Gravity flips every 10s'), MR('inverted', 'Inverted Economy', 'Enemy Souls double, score pays none'), MR('chessboard', 'Chessboard Drift', 'Parts shift toward the centre after each ball'),
  MR('zero', 'Zero Gravity', 'No gravity in fights'), MR('clockwork', 'Overclocked Clockwork', 'Every timer runs 25% faster, theirs too'), MR('scrambler', "Scrambler's Market", 'Pointing at an offer no longer explains it. Prices drop 20%'),
  MR('twoway', 'Two-Way Door', 'Greedy Path chance locked at 50%'), MR('ab', 'A/B Flip', 'Hidden Rooms start B-Side'),
];
export const runMod = (key: string): RunMod => RUN_MODS.find(m => m.key === key)!;
export const runCap = (m: RunMod) => m.kind === 'blessing' || m.kind === 'jinx' ? 3 : 1;
export type Stacks = Record<string, number>;
/** Level, Lab, and anything a Wildcard ball switched on for a moment. */
const stacks = (g: Game, key: string) => (g.mods[key] ?? 0) + (g.lab[key] ?? 0) + (g.sworn[key] ?? 0) + (g.buff[`mod:${key}`] ? 1 : 0);
/** Stacks left after its opposite cancels it out. */
export function mod(g: Game, key: string): number {
  const own = stacks(g, key);
  if (!own) return 0;
  const m = runMod(key);
  return Math.min(runCap(m), Math.max(0, own - (m.foil ? stacks(g, m.foil) : 0)));
}
const net = (g: Game, good: string, bad: string) => mod(g, good) - mod(g, bad);
export const activeMods = (g: Game) => RUN_MODS.filter(m => stacks(g, m.key) > 0).map(m => ({ mod: m, n: stacks(g, m.key), cancelled: mod(g, m.key) === 0 }));

/** A random hand of one kind, stacks included, for the Lab. */
export function randomMods(rng: ISeededRng, kinds: readonly RunKind[], many: number): Stacks {
  const out: Stacks = {};
  for (const kind of kinds) {
    const list = RUN_MODS.filter(m => m.kind === kind && !m.needs);
    for (let i = 0; i < many; i++) { const m = list[Math.floor(rng.next() * list.length)]; out[m.key] = Math.min(runCap(m), (out[m.key] ?? 0) + 1 + (rng.next() < .3 ? 1 : 0)); }
  }
  return out;
}
/** A path onward: what the next level carries. */
export interface Path { label: string; rift?: boolean; mods: Stacks; size: Size; dungeon?: Dungeon; /** Which place in the boss order this path fights. */ bossAt?: number; /** Qualities the roadmap keeps to itself. */ unknown?: boolean }
export function rollPaths(g: Game): Path[] {
  const roll = (kind: RunKind) => { const list = RUN_MODS.filter(m => m.kind === kind && !m.needs); let i = Math.floor(g.rng.next() * list.length); if (g.rng.next() < .5) i = list.findIndex((m, k) => k >= i && m.tier < 2) >= 0 ? list.findIndex((m, k) => k >= i && m.tier < 2) : i; return list[i]; };
  const path = (goods: number, bads: number) => {
    const got = [...Array(goods).fill('blessing'), ...Array(bads).fill('jinx')].map(k => roll(k as RunKind)), mods: Stacks = {};
    got.forEach(m => { mods[m.key] = (mods[m.key] ?? 0) + 1; });
    return { label: got.map(m => m.name).join(' + '), mods };
  };
  // A rift adds one of each kind to everything this level already carries. Only leaving the level clears it.
  // It never deals what is already full, or the opposite of something you hold: that would take away instead of adding.
  const deep: Stacks = { ...g.mods }, rift = (['blessing', 'jinx', 'hyperBlessing', 'hyperJinx', 'meta'] as const).flatMap(kind => {
    const open = (m: RunMod) => (deep[m.key] ?? 0) < runCap(m) && !(m.foil && deep[m.foil]);
    let pick = roll(kind); for (let i = 0; i < 20 && !open(pick); i++) pick = roll(kind);
    if (!open(pick)) { const rest = RUN_MODS.filter(m => m.kind === kind && !m.needs && open(m)); if (!rest.length) return []; pick = rest[0]; }
    deep[pick.key] = (deep[pick.key] ?? 0) + 1;
    return [pick];
  });
  const size = (list: Size[]) => list[Math.floor(g.rng.next() * list.length)];
  return [{ ...path(1, 1), size: 'Tiny' }, { ...path(2, 2), size: size(['Small', 'Small', 'Med', 'Med', 'Large', 'Huge']) }, { label: `Rift: ${rift.map(m => m.name).join(' + ')}`, rift: true, size: g.dungeon?.size ?? 'Tiny', mods: deep }];
}

/* -------------------------------------------- Enchantments and Curses */
export interface TagDef { key: string; name: string; curse: boolean; tier: number; text: string; foil?: string; words: Pool; needs?: string; /** Set when it only works on one kind of item. */ on?: 'ball' | 'weapon' }
const E = (key: string, name: string, tier: number, text: string, words: string, foil?: string): TagDef => ({ key, name, curse: false, tier, text, foil, words: pool(words) });
const C = (key: string, name: string, tier: number, text: string, words: string, foil?: string, needs?: string): TagDef => ({ key, name, curse: true, tier, text, foil, words: pool(words), needs });
const BALL_ONLY = ['magnet', 'pull', 'repel', 'anchor', 'brimstone', 'polish', 'fragile', 'drain', 'core', 'blinded', 'undertow', 'blank'], WEAPON_ONLY = ['clock', 'slow', 'blunt'];
export const TAGS: readonly TagDef[] = ([
  E('edge', 'Gilded Edge', 0, 'Hits can shake out a Soul', 'coin edge crown gleam / gleams pays glints / golden rich polished'),
  E('light', 'Featherweight', 0, 'Faster shots, lighter ball', 'feather cloud kite breath / floats drifts lifts / light airy weightless', 'heavy'),
  E('echo', 'Echo Peg', 1, 'Hits repeat at 35%', 'echo canyon choir answer / repeats returns answers / doubled distant late'),
  E('tough', 'Reinforced', 1, 'Shrugs off some cracks', 'rivet hull grudge plate / holds braces endures / stubborn riveted thick', 'fragile'),
  E('bounty', 'Bountiful', 1, 'Hits knock loose Souls', 'pocket harvest orchard purse / spills ripens gives / full generous heavy'),
  E('homing', 'Homing', 2, 'Curves toward enemies', 'compass hound needle scent / follows seeks finds / loyal hungry knowing', 'erratic'),
  E('pierce', 'Piercing', 2, 'Passes through the first target', 'spear rumor needle window / pierces enters skewers / sharp thin certain', 'blunt'),
  E('magnet', 'Magnetized', 2, 'Souls drift to the ball', 'magnet iron orbit fingers / pulls gathers clings / sticky ferrous close', 'repel'),
  E('vampire', 'Vampiric', 3, 'Kills can mend cracks and corruption', 'fang throat supper vein / drinks mends sips / thirsty polite crimson', 'drain'),
  E('lucky', 'Lucky', 3, '+25% proc chances', 'clover die horseshoe star / wins leans smiles / lucky loaded kind', 'jinxed'),
  E('clock', 'Overclocked', 4, '+12% trigger rate', 'engine spark throttle fever / races burns overheats / frantic hot blurred', 'slow'),
  E('anchor', 'Anchored', 5, 'Hard to knock about', 'anchor root mountain keel / stays waits holds / still immovable deep', 'loose'),
  E('serrated', 'Serrated Edge', 1, 'Hits leave a bleed', 'saw tooth comb thorn / cuts drips tears / jagged red ragged'),
  E('pull', 'Magnet Pull', 1, 'Curves Souls toward the ball', 'thread tide leash moon / tugs bends beckons / gentle curved drawn'),
  E('brimstone', 'Brimstone Bounce', 2, 'Every 4th bounce erupts', 'brimstone match sermon ember / erupts scorches spits / sulfuric burning loud'),
  E('polish', "Warden's Polish", 2, 'Blocks the first hazard crack each room', 'warden varnish sentry lamp / guards shines refuses / spotless watchful waxed'),
  E('infused', 'Infused Sigil', 2, 'Adds a damage type', 'sigil dye seal ink / stains marks blends / infused second layered'),
  E('coated', 'Coated Bumper', 2, 'Coats struck Charms for 4s', 'coat glaze lacquer syrup / coats drips lingers / glossy dipped wet'),
  C('fragile', 'Fragile', 0, 'Some cracks count double', 'glass eggshell teacup rumor / splits chips breaks / thin nervous brittle', 'tough'),
  C('taxed', 'Taxed', 0, '-10% Souls', 'tax ledger toll clerk / nibbles owes collects / owed itemized greedy'),
  C('dull', 'Dull', 0, '-12% damage', 'thud pillow spoon butter / thuds mumbles yawns / blunt grey tired'),
  C('heavy', 'Heavy', 1, 'Slower shots, heavier ball', 'boulder boot suitcase lead / drags sinks trudges / leaden slow wide', 'light'),
  C('slow', 'Sluggish', 1, '-15% trigger rate', 'snail nap syrup queue / blinks delays dozes / late drowsy thick', 'clock'),
  C('erratic', 'Erratic', 2, 'Shots and bounces wander', 'squirrel static wasp hiccup / twitches swerves argues / jittery lost untrusting', 'homing'),
  C('repel', 'Repelling', 2, 'Pushes Souls away', 'shoulder allergy fence sneeze / avoids shoves declines / rude cold distant', 'magnet'),
  C('blunt', 'Blunt', 2, 'Shots never pierce', 'mallet doorknob elbow brick / bumps refuses stops / round pointless flat', 'pierce'),
  C('drain', 'Draining', 3, 'Hazards build Heart corruption', 'leech sink candle hole / drains empties sips / pale hollow leaking', 'vampire'),
  C('jinxed', 'Jinxed', 3, '-25% proc chances', 'ladder crow umbrella salt / trips curses crosses / unlucky black cracked', 'lucky'),
  C('burst', 'Volatile Tag', 4, 'Hits can burst and shove sockets', 'fuse seam bolt tantrum / unscrews pops ticks / unstable loose loud'),
  C('loose', 'Untethered', 5, 'Heavy hits tug the ball', 'balloon string hinge drift / slips wanders forgets / unmoored loose gone', 'anchor'),
  C('core', 'Heavy Core', 1, '-10% top speed until you clear a room without your main weapon', 'core stone stomach iron / settles sulks weighs / dense stuffed solemn'),
  C('blinded', 'Blinded Sight', 1, 'Hides enemy HP bars', 'blindfold fog curtain eyelid / hides dims covers / unseen milky shut'),
  C('booth', 'Toll Booth', 1, 'Active Items cost Souls', 'booth gate ticket coin / charges halts bills / paid striped narrow'),
  C('undertow', 'Magnetized Drain', 2, 'Extra pull near the drain with 2+ Curses', 'undertow pit gullet sewer / swallows tugs waits / downward hungry deep'),
  C('stripped', 'Stripped Sigil', 0, 'Removes a damage type', 'eraser scar blank peel / erases peels forgets / bare scraped missing'),
  C('blank', 'Blanking Residue', 2, 'Charms strip your next strike of its type', 'residue chalk soap ghost / wipes fades rinses / blank powdery absent'),
] as TagDef[]).map(t => ({ ...t, on: BALL_ONLY.includes(t.key) ? 'ball' : WEAPON_ONLY.includes(t.key) ? 'weapon' : undefined }));
export const tagDef = (key: string): TagDef => TAGS.find(t => t.key === key)!;
export const TAG_CAP = 3, BUNDLE_SLOTS = 3;
/** Which item: 0 main, 1 and 2 sides, 3 ball, 4 the player. 5 is the character ability, which only has the player's tags. */
export type Slot = 0 | 1 | 2 | 3 | 4 | 5;
export interface Bundle { name: string; flavor: string; tags: Stacks; types: RpdType[]; tier: number; /** Potions wear off after this many active rooms. */ rooms?: number; /** A clasp: a Curse taken on to open one more bundle slot. It takes no slot itself. */ clasp?: boolean }

const count = (list: readonly Bundle[] | undefined, key: string) => (list ?? []).reduce((n, b) => n + (b.tags[key] ?? 0), 0);
const raw = (g: Game, slot: Slot, key: string) => (slot === 4 || slot === 5 ? 0 : count(g.bundles[slot], key)) + count(g.bundles[4], key);
/** Stacks of a tag on an item, the player's included, after cancel-outs. */
export function tag(g: Game, slot: number | undefined, key: string): number {
  if (slot === undefined) return 0;
  const own = raw(g, slot as Slot, key);
  return own ? Math.max(0, own - (tagDef(key).foil ? raw(g, slot as Slot, tagDef(key).foil!) : 0)) : 0;
}
export const curseCount = (g: Game) => g.bundles.flat().reduce((n, b) => n + Object.entries(b.tags).reduce((m, [k, v]) => m + (tagDef(k).curse ? v : 0), 0), 0);

/** Build a bundle from chosen tags: one generated word per tag, and scrambled flavour from the same themes. */
export function makeBundle(rng: ISeededRng, tags: Stacks, types?: RpdType[], rooms?: number): Bundle {
  const keys = Object.entries(tags).flatMap(([k, n]) => Array<string>(n).fill(k)), pools = keys.map(k => tagDef(k).words);
  const wanted = tags.infused ?? 0;
  return {
    name: generatedName(rng, pools), flavor: describe(rng, pools.map(p => ({ pool: p, weight: 2 }))), tags,
    types: types ?? Array.from({ length: wanted }, () => RPD_TYPES[Math.floor(rng.next() * RPD_TYPES.length)]),
    tier: Math.max(...keys.map(k => tagDef(k).tier)), rooms,
  };
}
/** Roll a bundle for an item, or a potion for the player (slot 4). Only tags that work there can come up. */
export function randomBundle(g: Game, tier: number, slot: Slot, stacked = false): Bundle {
  const potion = slot === 4, usable = TAGS.filter(t => !t.needs && t.tier <= tier + 1 && (potion || !t.on || t.on === (slot === 3 ? 'ball' : 'weapon'))), tags: Stacks = {};
  const add = (curse: boolean) => { const list = usable.filter(t => t.curse === curse && !tags[t.key] && !(t.foil && tags[t.foil])); const t = list[Math.floor(g.rng.next() * list.length)]; if (t) tags[t.key] = 1; };
  // Tier first: it sets how many Enchantments and how likely a Curse is.
  const goods = [1, 1 + Math.round(g.rng.next()), 2, 2 + Math.round(g.rng.next()), 3, 3][tier];
  for (let i = 0; i < goods; i++) add(false);
  const risk = [.1, .25, .45, .65, .85, .85][tier] + (potion ? .2 * mod(g, 'murky') - .15 * mod(g, 'pure') : 0);
  if (g.rng.next() < risk) add(true);
  // Richer rolls can come up stacked, up to x3.
  const odds = stacked ? .55 : .06 + .06 * tier;
  for (const k of Object.keys(tags)) while (tags[k] < TAG_CAP && g.rng.next() < odds) tags[k]++;
  return makeBundle(g.rng, tags, undefined, potion ? 1 + tier : undefined);
}
export const CLASPS = 2;
export const slotsOn = (list: readonly Bundle[]): number => BUNDLE_SLOTS + list.filter(b => b.clasp).length;
/** Why a bundle cannot go on, or '' when it can. */
export function bundleBlock(list: readonly Bundle[], next: Bundle, slot: Slot): string {
  if (slot !== 4 && !next.clasp && list.filter(b => !b.clasp).length >= slotsOn(list)) return `This item holds ${slotsOn(list)} bundles`;
  for (const [k, n] of Object.entries(next.tags)) if (count(list, k) + n > TAG_CAP) return `${tagDef(k).name} is at its cap of ${TAG_CAP}`;
  return '';
}
export function addBundle(g: Game, slot: Slot, next: Bundle): string {
  const no = bundleBlock(g.bundles[slot], next, slot);
  if (!no) g.bundles[slot].push(next);
  return no;
}
/** Potions tick down in active rooms only. */
export function agePotions(g: Game): void {
  g.bundles[4] = g.bundles[4].filter(b => b.rooms === undefined || --b.rooms >= 0);
}

/* ------------------------------------------------------------- Effects */
const chance = (g: Game, p: number) => g.rng.next() < p;
/** Lucky and Jinxed lean on every random proc. */
export const luck = (g: Game, slot: number | undefined) => Math.max(.1, 1 + .25 * (tag(g, slot, 'lucky') - tag(g, slot, 'jinxed')));
export const itemTier = (g: Game, slot: number | undefined) => slot === 0 ? g.main.tier : slot === 1 || slot === 2 ? g.sides[slot - 1]?.tier ?? 0 : g.ballTier;

/** Every damage type an item strikes with, up to 3 of its own plus up to 2 from the player. */
export function typesOf(g: Game, slot: number | undefined, base: RpdType): RpdType[] {
  if (slot === undefined) return [base];
  let own: RpdType[] = [base];
  if (slot < 4) own.push(...g.bundles[slot].flatMap(b => b.types));
  own = own.slice(0, 3);
  const strip = tag(g, slot, 'stripped') + (slot === 3 && g.blanked ? 1 : 0);
  if (strip) own = own.slice(strip);
  if (slot === 3 && g.strike) own.push(g.strike);
  return [...own, ...g.bundles[4].flatMap(b => b.types).slice(0, 2)];
}

/** Faster or slower triggering, for timers and hit counts alike. */
export function rate(g: Game, slot: number): number {
  const own = 1 + .12 * tag(g, slot, 'clock') - .15 * tag(g, slot, 'slow');
  return Math.max(.4, own) * itemRate(g) * tempo(g);
}
/** Run-wide clock speed for your cooldowns. */
export const tempo = (g: Game) => (mod(g, 'clockwork') ? 1.25 : 1) * (mod(g, 'quick') && live(g) && ball(g).y < .42 ? 1 + .15 * mod(g, 'quick') : 1);
export const enemyTempo = (g: Game) => (1 + .2 * mod(g, 'restless')) * (mod(g, 'clockwork') ? 1.25 : 1) * (mod(g, 'drift') && g.linger > 4 ? 1.08 : 1);
export const abilityRate = (g: Game) => 1 / Math.max(.3, 1 - .2 * mod(g, 'swift') + .25 * mod(g, 'sluggishRecovery'));
export const chargeCap = (g: Game, base: number) => Math.max(1, base + net(g, 'reserves', 'drained'));
export const heartCap = (g: Game, base: number) => mod(g, 'mercy') ? 1 : Math.max(1, base + net(g, 'heart', 'fracturedHeart'));
export const shatterCap = (g: Game, base: number) => mod(g, 'glass') ? 1 : Math.max(1, base + net(g, 'tempered', 'brittle'));
export const socketCap = (g: Game, base: number) => Math.max(1, base + (pas(g, 'rung') >= 3 ? 1 : 0) + ranks(g, 'rung') + skill(g, 'rack') + net(g, 'open', 'cramped') + 3 * mod(g, 'architect'));
export const debuffTime = (g: Game) => Math.max(.2, 1 - .3 * mod(g, 'reach') + .4 * mod(g, 'fuse'));
export const barSpeed = (g: Game) => Math.max(.3, 1 - .15 * mod(g, 'steady') + .2 * mod(g, 'jittery'));

/** Damage the item's tags and the run add to a hit. */
export function damageScale(g: Game, slot: number | undefined): number {
  if (slot === undefined) return 1;
  return Math.max(.3, 1 - .12 * tag(g, slot, 'dull')) * (mod(g, 'cannon') ? 1.5 : 1) * (slot === 3 ? (1 + .1 * mod(g, 'momentum') * Math.floor(g.streak / 3)) * (1 + .1 * g.core) : 1);
}
export function scoreScale(g: Game, points: number, wide = false): number {
  if (points <= 0) return 1;
  if (mod(g, 'inverted')) return 0;
  return Math.max(.1, 1 + .15 * net(g, 'gilded', 'tarnished')) * 1.5 ** mod(g, 'scoreboard') * itemScore(g, wide) * (g.ballStatus.tainted > 0 ? .75 : 1);
}
/** Room score becomes Souls: the EyeSpiraling rate. */
export function cashOut(g: Game): number {
  if (mod(g, 'inverted')) return 0;
  return Math.floor(g.score / 1000 * Math.max(0, 1 + .1 * net(g, 'siphon', 'leak')));
}
export const soulScale = (g: Game) => (mod(g, 'inverted') ? 2 : 1) * Math.max(.1, 1 - .1 * [0, 1, 2, 3].reduce((n, s) => n + tag(g, s, 'taxed'), 0));
export const spiritsFor = (g: Game, bossNumber: number) => bossSpiritPayout(bossNumber, 2 * mod(g, 'abyss'), (1 + .5 * mod(g, 'tithe')) * 1.5 ** mod(g, 'scoreboard') * (mod(g, 'sovereign') ? 2 : 1));

/** Apply an item's tags to shots it just made. */
export function tuneShot(g: Game, s: Shot, slot: number): void {
  const pace = Math.max(.4, 1 + .12 * (tag(g, slot, 'light') - tag(g, slot, 'heavy')));
  s.vx *= pace; s.vy *= pace;
  if (tag(g, slot, 'tough')) s.life *= 1 + .25 * tag(g, slot, 'tough');
  if (tag(g, slot, 'pierce') && !s.pierce) s.pierces = (s.pierces ?? 0) + tag(g, slot, 'pierce');
  if (tag(g, slot, 'blunt') && s.damage) { s.pierce = false; s.pierces = 0; }
  const stray = tag(g, slot, 'erratic');
  if (stray) turnShot(s, (g.rng.next() - .5) * .5 * stray);
}
const turnShot = (s: Shot, by: number) => { const v = Math.hypot(s.vx, s.vy), a = Math.atan2(s.vy, s.vx) + by; s.vx = Math.cos(a) * v; s.vy = Math.sin(a) * v; };
export function steerShot(g: Game, s: Shot, dt: number): void {
  const n = tag(g, s.src, 'homing');
  if (n && s.damage && !s.home) {
    const foe = nearestFoe(g, s);
    if (foe && dist(foe, s) < .45) { const want = Math.atan2(foe.y - s.y, foe.x - s.x), now = Math.atan2(s.vy, s.vx), gap = Math.atan2(Math.sin(want - now), Math.cos(want - now)); turnShot(s, Math.max(-1, Math.min(1, gap)) * 3.5 * n * dt); }
  }
  // Coated Bumper paints the Charms its shots touch.
  if (tag(g, s.src, 'coated')) for (const p of g.parts) if (p.spec.family === 'charm' && dist({ x: p.x * 1.5, y: p.y }, s) < .05) p.coat = { type: s.type, until: g.time + 4 };
}

const dropSoul = (g: Game, at: Point) => g.pickups.push({ x: at.x, y: at.y, vx: (g.rng.next() - .5) * .4, vy: -.3, value: g.level });
/** On-hit tags. `dealt` is the damage that landed. */
export function tagHit(g: Game, foe: Foe, dealt: number, type: RpdType, slot: number): void {
  const lucky = luck(g, slot), near = { x: foe.x, y: foe.y }, n = (key: string) => tag(g, slot, key);
  if (n('edge') && chance(g, .1 * n('edge') * lucky)) dropSoul(g, near);
  if (n('bounty') && chance(g, .06 * n('bounty') * lucky)) { dropSoul(g, near); dropSoul(g, near); }
  if (n('serrated')) foe.dots.push({ left: 3, damage: 1 + itemTier(g, slot), type: 'Kinetic', t: 1 });
  if (n('echo')) later(g, .35, () => { if (g.foes.includes(foe)) quietly(g, () => hurt(g, foe, dealt * .35 * n('echo'), type)); });
  if (n('burst') && chance(g, .05 * n('burst') * lucky)) { quietly(g, () => blast(g, near, .14, dealt * .6, type, FX.ring, .6)); if (!tag(g, 3, 'anchor')) for (const s of g.table.board.attachmentPoints) { const dx = s.x * 1.5 - near.x, dy = s.y - near.y, d = Math.hypot(dx, dy); if (d > .01 && d < .16) { s.x = Math.max(.12, Math.min(.86, s.x + dx / d * .02)); s.y = Math.max(.12, Math.min(.66, s.y + dy / d * .02)); } } }
  if (n('loose') && dealt > 14 && live(g) && chance(g, .3 * n('loose'))) { const b = ball(g), a = g.rng.next() * 6.283; setBall(g, { vx: b.vx + Math.cos(a) * .4, vy: b.vy + Math.sin(a) * .4 }); }
  if (foe.hp <= 0 && n('vampire') && chance(g, .12 * n('vampire') * lucky)) { if (g.cracks > 0) g.cracks--; g.corruption = Math.max(0, g.corruption - 30); fx(g, ball(g).x, ball(g).y, FX.heal, .1, .6); }
}
/** Follow-up damage that must not set off more on-hit effects. */
export function quietly(g: Game, run: () => void): void { const was = g.quiet; g.quiet = true; run(); g.quiet = was; }

/** Per-step tag and run effects on the live ball. */
export function driveBall(g: Game, dt: number): void {
  const n = (key: string) => tag(g, 3, key), raw = g.table.ball;
  let pull = raw.ay ?? 1.05;
  pull *= Math.max(.2, 1 - .12 * mod(g, 'feather') + .15 * mod(g, 'lead')) * Math.max(.3, 1 - .06 * n('light') + .06 * n('heavy'));
  if (g.phase === 'fight') { if (mod(g, 'zero')) pull = 0; if (mod(g, 'mirror') && Math.floor(g.time / 10) % 2) pull *= -.55; }
  raw.ay = pull;
  const b = ball(g), v = Math.hypot(b.vx, b.vy);
  if (b.y > .68 && n('undertow') && curseCount(g) > 1) setBall(g, { vy: b.vy + .35 * n('undertow') * dt });
  const swift = net(g, 'slick', 'sticky');
  if (swift && v > .1 && v < 1.5) setBall(g, { vx: b.vx * (1 + .1 * swift * dt * 1.5), vy: b.vy * (1 + .1 * swift * dt * 1.5) });
  const top = 1.8 * (n('core') ? .9 ** n('core') * .75 : 9);
  if (v > top) setBall(g, { vx: b.vx * top / v, vy: b.vy * top / v });
  if (n('homing')) { const foe = nearestFoe(g, b); if (foe && dist(foe, b) < .4) { const d = dist(foe, b) || 1; setBall(g, { vx: ball(g).vx + (foe.x - b.x) / d * .7 * n('homing') * dt, vy: ball(g).vy + (foe.y - b.y) / d * .7 * n('homing') * dt }); } }
  // Static Drift watches how long the ball loiters low.
  g.linger = b.y > .62 ? g.linger + dt : 0;
  const reach = n('magnet') + .5 * n('pull') - n('repel');
  if (reach) for (const p of g.pickups) { const d = dist(p, b) || 1; if (d < .3) { p.vx += (b.x - p.x) / d * 1.6 * reach * dt; p.vy += (b.y - p.y) / d * 1.6 * reach * dt; } }
}
/** After every bounce of the real ball. */
export function tagBounce(g: Game, kind: string): void {
  const n = (key: string) => tag(g, 3, key), b = ball(g);
  g.streak = kind === 'flipper' ? 0 : g.streak + 1;
  if (n('erratic')) { const a = Math.atan2(b.vy, b.vx) + (g.rng.next() - .5) * .35 * n('erratic'), v = Math.hypot(b.vx, b.vy); setBall(g, { vx: Math.cos(a) * v, vy: Math.sin(a) * v }); }
  if (n('brimstone') && (g.ballState.brim = (g.ballState.brim ?? 0) + 1) % 4 === 0) quietly(g, () => blast(g, b, .12, [6, 9, 13, 18, 25, 35][g.ballTier] * .4 * n('brimstone'), BALLS[g.ball].type, '2604', .2));
  if (kind === 'flipper' && mod(g, 'leadFeet') && g.time < 10) setBall(g, { vx: b.vx * .9 ** mod(g, 'leadFeet'), vy: b.vy * .9 ** mod(g, 'leadFeet') });
  // Supernova Loop: left wall, ceiling, right wall in one launch.
  if (kind === 'wall' && mod(g, 'supernova')) {
    g.circuit |= b.y < .13 ? 2 : b.x < .75 ? 1 : 4;
    if (g.circuit === 7) { g.circuit = 0; quietly(g, () => blast(g, { x: .75, y: .4 }, 1, WEAPON_DAMAGE[g.main.tier] * 2, slotDef(g, 0)!.type, FX.ring)); g.cooldowns = [0, 0, 0]; g.counts = [0, 0, 0]; g.shake = .5; g.message = 'Supernova'; }
  }
}
/** What a crack costs after tags and Jinxes. 0 blocks it. */
export function crackCost(g: Game): number {
  if (itemBlock(g)) return 0;
  if (tag(g, 3, 'polish') && !g.polished) { g.polished = true; fx(g, ball(g).x, ball(g).y, FX.shield, .12, .6); return 0; }
  if (tag(g, 3, 'tough') && chance(g, .2 * tag(g, 3, 'tough'))) { fx(g, ball(g).x, ball(g).y, FX.shield, .08, .4); return 0; }
  let cost = mod(g, 'cannon') ? 2 : 1;
  if (chance(g, .2 * tag(g, 3, 'fragile') + (g.unhurt ? .2 * mod(g, 'rim') : 0) + (g.ballStatus.fractured > 0 ? .3 : 0))) cost++;
  g.corruption += 12 * tag(g, 3, 'drain');
  return cost;
}
