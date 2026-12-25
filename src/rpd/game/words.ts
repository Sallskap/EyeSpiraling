/** Word scrambler: dream-logic lines built from weighted themes. Every pool and sentence shape here is written for RPD. */
import type { ISeededRng } from '../../core/Rng';
import { NO, VERSES, YES } from './verses';

export interface Pool { n: readonly string[]; v: readonly string[]; a: readonly string[] }
/** "nouns / verbs / adjectives", space separated. */
export const pool = (spec: string): Pool => { const [n, v, a] = spec.split('/').map(s => s.trim().split(/\s+/)); return { n, v, a }; };

/** The same, for words of more than one part: "porch-light" and "lights-up" come out with a space, adjectives keep their hyphen. */
export const bank = (spec: string): Pool => { const { n, v, a } = pool(spec); return { n: n.map(one => /-(up|in|out|through)$/.test(one) ? one : one.replace(/-/g, ' ')), v: v.map(one => one.replace(/-/g, ' ')), a }; };
/** Loose words from the rest of the game, so any line can wander. */
const STRAY = pool('plunger toad bell socket gutter peg jester kiln wisp beetle rail moth bishop triangle marble flipper lantern pendulum urn cabinet spoon ladder postman hat orchard turnip staircase violin / bounces drains hums rolls tilts wobbles swallows rings forgets clatters knocks blushes unfolds coughs migrates / tilted brass sleeping round borrowed upstairs damp numbered crooked patient overdue wooden second-hand feathered lukewarm');
const HOW = ['softly', 'twice', 'sideways', 'politely', 'forever', 'indoors', 'backwards', 'almost', 'underneath', 'again', 'on purpose', 'in reverse', 'by candlelight', 'for free', 'without blinking', 'in the walls', 'one tooth at a time', 'before breakfast'];

/** The Patrons and the Event Room templates. Patrons lean toward their own cult, its boss, and the ends of EyeSpiraling. */
export const THEMES: Record<string, Pool> = {
  Lilith: pool('mirror blood cradle night copy rib garden daughter lullaby moth twin / copies feeds whispers sheds keeps bleeds multiplies nurses hatches / velvet motherless red doubled nocturnal tender unborn hungry'),
  Cthulhu: pool('tide dream eye city chapel fathom wall tentacle star pillar tomb / dreams sinks gazes stirs uncurls peers yawns surfaces waits / drowned angled sleeping vast green abyssal patient cyclopean'),
  GodMachine: pool('gear anvil sermon piston solder bolt engine lever altar circuit cog / forges grinds computes stamps welds counts ticks recites overheats / holy oiled exact electric tireless humming calibrated sacred'),
  Hastur: pool('robe sign mask lake theatre bottle yellow curtain crown puppet encore / unmasks performs pours signs dims rehearses bows prompts vanishes / tattered golden unnamed pale scripted applauded threadbare rehearsed'),
  Dagon: pool('hull brine tide net keel barnacle depth lighthouse eel trawler shell / floods tempers hauls salts drags anchors surges beckons corrodes / salted heavy scaled tidal rusted briny sunken webbed'),
  Nyarlathotep: pool('coin deal face crowd receipt pocket smile contract sphinx puppet rumour / sells haggles grins trades borrows winks bargains bows multiplies / crawling smiling priced thousandfold polite charming forged ancient'),
  'The Cracked Shrine': pool('blood stone toll fracture offering vessel candle saint splinter bowl / demands cracks tithes hums opens bleeds listens forgives / hollow owed humming split chipped thirsty devout'),
  'The Loaded Table': pool('dice debt wager luck booth coin ace deck dealer marker / doubles rolls cheats flips owes bluffs folds collects / crooked rigged double loud marked reckless velvet'),
  'The Quiet Workbench': pool('glue solder patch polish lamp thread nail ruler kettle vice / mends steadies patches cools sews sands measures whistles / calm warm steady small tidy sanded gentle'),
  'The Melting Pot': pool('mold ember alloy crucible slag swap ladle ingot fume spoon / melts twists swaps glows pours simmers hisses blends / molten unstable strange bright runny golden undecided'),
  'The Skill Shot': pool('target arrow ring angle breath thread bullseye feather string moment / lands misses whistles waits lines whispers aims settles / narrow clean steady single perfect held impossible'),
  'The Haunted Table': pool('candle draught chair hand cupboard knock planchette veil portrait guest / tilts moans lingers taps leans rattles weeps rearranges / cold empty watched crooked draughty uninvited faded'),
  'The Static Room': pool('static mirror whisper door teeth payphone receiver channel hallway wallpaper / rings blinks watches answers buzzes dials hisses repeats / wrong wet flickering unplugged dead backwards familiar'),
  'The Motherless Cradle': pool('cradle eggshell nurse nest yolk bonnet twin blanket rattle womb / hatches nurses rocks swaddles splits hums broods doubles / motherless doubled warm unborn speckled hushed small tender'),
  'The Drowned Font': pool('basin fathom seat ripple faucet puddle chapel sponge drain minnow / leans swallows fills drips waits soaks gurgles sinks / brimming patient drowned clear deep courteous cold level'),
  'The Blind Press': pool('press piston tray rivet stencil shift foreman stamp thumb conveyor / stamps counts presses punches measures clocks flattens repeats / oiled exact blind punctual flat identical unattended warm'),
  'The Unlit Stage': pool('curtain understudy script audience spotlight prompter mask applause balcony act / rehearses bows forgets enters whispers applauds overacts exits / tattered applauded unlit second breathless rehearsed painted late'),
  'The Tide Scale': pool('anchor ballast pan scale kelp debt sailor pebble ledger moon / hauls sinks balances weighs lends drags settles returns / salted heavy even iron owed black level sunken'),
  'The Smiling Till': pool('receipt clause till signature coupon refund face counter penny customer / grins haggles rings signs charges itemizes winks refunds / priced polite blank final smiling overdue valued fine'),
  'The Long Table': pool('chair homecoming gravy cousin seventh candle toast photograph doorbell leftover / remembers passes carves embraces waits gathers toasts saves / seventh warm fond missing familiar crowded late empty'),
};

export interface Weighted { pool: Pool; weight: number }
const pick = <T>(rng: ISeededRng, list: readonly T[]): T => list[Math.floor(rng.next() * list.length)];

/** One word, usually on theme. */
export function word(rng: ISeededRng, themes: readonly Weighted[], kind: keyof Pool, wander = true): string {
  const total = themes.reduce((n, t) => n + t.weight, 0);
  let roll = rng.next() * (total * (wander ? 1.25 : 1) || 1);
  for (const t of themes) if ((roll -= t.weight) < 0) return pick(rng, t.pool[kind]);
  return pick(rng, STRAY[kind]);
}
type Used = Record<keyof Pool, string[]>;
const tidy = (line: string) => line.replace(/\b([Aa]) (?=[aeiou])/g, '$1n ').replace(/\b([Aa])n (?=[^aeiou\W]|one\b|once\b|unique|univers|unicorn|use)/g, '$1 ');
const capital = (word: string) => word[0].toUpperCase() + word.slice(1);
function compose(rng: ISeededRng, themes: readonly Weighted[], shape = pick(rng, VERSES), before?: Used, wander = true): { line: string; used: Used } {
  const seen = new Set<string>(), used: Used = { n: [], v: [], a: [] };
  const line = shape.replace(/\{([nvaAh])\}/g, (_, slot: string) => {
    if (slot === 'h') return pick(rng, HOW);
    const kind = slot.toLowerCase() as keyof Pool;
    let found = '';
    // A longer speech keeps coming back to things it already said.
    if (before?.[kind].length && rng.next() < .4) { found = pick(rng, before[kind]); if (seen.has(found)) found = ''; }
    for (let i = 0; i < 12 && (!found || seen.has(found)); i++) found = word(rng, themes, kind, wander);
    seen.add(found); used[kind].push(found);
    return slot === 'A' ? capital(found) : found;
  });
  return { line: tidy(line), used };
}
/** A scrambled sentence. The same word never lands twice in a line. */
export function scramble(rng: ISeededRng, themes: readonly Weighted[], shapes: readonly string[] = VERSES, /** Now and then a word from somewhere else. */ wander = true): string { return compose(rng, themes, pick(rng, shapes), undefined, wander).line; }
/** Several verses strung together. No sentence shape repeats, and later verses pick up words from earlier ones. */
function chain(rng: ISeededRng, themes: readonly Weighted[], lo: number, hi: number): { verses: string[]; used: Used } {
  const n = lo + Math.floor(rng.next() * (hi - lo + 1)), shapes = new Set<string>(), used: Used = { n: [], v: [], a: [] }, verses: string[] = [];
  while (shapes.size < n) {
    const shape = pick(rng, VERSES);
    if (shapes.has(shape)) continue;
    shapes.add(shape);
    const next = compose(rng, themes, shape, used);
    verses.push(next.line);
    for (const kind of ['n', 'v', 'a'] as const) used[kind].push(...next.used[kind]);
  }
  return { verses, used };
}
/** Someone talking: 3 to 7 verses. */
export const SPEECH = [3, 7] as const;
export const speak = (rng: ISeededRng, themes: readonly Weighted[], lo: number = SPEECH[0], hi: number = SPEECH[1]): string => chain(rng, themes, lo, hi).verses.join(' ');
/** What a thing is like: 2 or 3 verses. */
export const describe = (rng: ISeededRng, themes: readonly Weighted[]): string => chain(rng, themes, 2, 3).verses.join(' ');
/** An answer built only from words in the line it answers. */
function answer(rng: ISeededRng, shapes: readonly string[], used: Used): string {
  const fits = shapes.filter(shape => [...shape.matchAll(/\{(\w)\}/g)].every(([, slot]) => used[slot.toLowerCase() as keyof Pool].length));
  return tidy(pick(rng, fits).replace(/\{(\w)\}/g, (_, slot: string) => { const found = pick(rng, used[slot.toLowerCase() as keyof Pool]); return slot === 'A' ? capital(found) : found; }));
}
/** One word per modifier, drawn from that modifier's own words. */
export function generatedName(rng: ISeededRng, pools: readonly Pool[]): string {
  const used = new Set<string>();
  return pools.map((p, i) => {
    // End on a noun, so a name reads like a thing.
    const kind: keyof Pool = i === pools.length - 1 ? 'n' : pick(rng, ['a', 'a', 'n', 'v'] as const);
    let found = '';
    for (let k = 0; k < 8 && (!found || used.has(found)); k++) found = pick(rng, p[kind]);
    used.add(found);
    return found[0].toUpperCase() + found.slice(1);
  }).join(' ');
}

/** The side-by-side dialogue box. Agreeing keeps the tone; refusing scrambles it. Both answers pick up words from what was just said. */
export interface Talk { about: string; weights: Weighted[]; line: string; yes: string; no: string }
const say = (rng: ISeededRng, about: string, weights: Weighted[]): Talk => { const { verses, used } = chain(rng, weights, ...SPEECH), line = verses.join(' '); return { about, weights, line, yes: answer(rng, YES, used), no: answer(rng, NO, used) }; };
export function startTalk(rng: ISeededRng, about: string): Talk { return say(rng, about, [{ pool: THEMES[about], weight: 3 }]); }
export function agree(rng: ISeededRng, talk: Talk): Talk { return say(rng, talk.about, talk.weights); }
export function refuse(rng: ISeededRng, talk: Talk): Talk {
  const names = Object.keys(THEMES);
  // Their own theme never leaves entirely; two others barge in with random weight.
  return say(rng, talk.about, [{ pool: THEMES[talk.about], weight: .5 + rng.next() }, ...[0, 1].map(() => ({ pool: THEMES[pick(rng, names)], weight: rng.next() * 2 }))]);
}
