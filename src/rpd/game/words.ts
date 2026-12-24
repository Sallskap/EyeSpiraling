/** Word scrambler: dream-logic lines built from weighted themes. Every pool and sentence shape here is written for RPD. */
import type { ISeededRng } from '../../core/Rng';

export interface Pool { n: readonly string[]; v: readonly string[]; a: readonly string[] }
/** "nouns / verbs / adjectives", space separated. */
export const pool = (spec: string): Pool => { const [n, v, a] = spec.split('/').map(s => s.trim().split(/\s+/)); return { n, v, a }; };

/** Loose words from the rest of the game, so any line can wander. */
const STRAY = pool('plunger toad bell socket gutter peg jester kiln wisp beetle rail moth bishop triangle marble flipper lantern pendulum urn cabinet / bounces drains hums rolls tilts wobbles swallows rings forgets clatters / tilted brass sleeping round borrowed upstairs damp numbered crooked patient');
const HOW = ['softly', 'twice', 'sideways', 'politely', 'forever', 'indoors', 'backwards', 'almost', 'underneath', 'again'];

/** The Patrons and the Event Room templates. Patrons lean toward their own cult, its boss, and the ends of EyeSpiraling. */
export const THEMES: Record<string, Pool> = {
  Lilith: pool('mirror blood cradle night copy rib garden / copies feeds whispers sheds keeps bleeds / velvet motherless red doubled nocturnal'),
  Cthulhu: pool('tide dream eye city chapel fathom wall / dreams sinks gazes stirs uncurls peers / drowned angled sleeping vast green'),
  GodMachine: pool('gear anvil sermon piston solder bolt engine / forges grinds computes stamps welds counts / holy oiled exact electric tireless'),
  Hastur: pool('robe sign mask lake theatre bottle yellow / unmasks performs pours signs dims rehearses / tattered golden unnamed pale scripted'),
  Dagon: pool('hull brine tide net keel barnacle depth / floods tempers hauls salts drags anchors / salted heavy scaled tidal rusted'),
  Nyarlathotep: pool('coin deal face crowd receipt pocket smile / sells haggles grins trades borrows winks / crawling smiling priced thousandfold polite'),
  'The Cracked Shrine': pool('blood stone toll fracture offering vessel / demands cracks tithes hums opens / hollow owed humming split'),
  'The Loaded Table': pool('dice debt wager luck booth coin / doubles rolls cheats flips owes / crooked rigged double loud'),
  'The Quiet Workbench': pool('glue solder patch polish lamp thread / mends steadies patches cools sews / calm warm steady small'),
  'The Melting Pot': pool('mold ember alloy crucible slag swap / melts twists swaps glows pours / molten unstable strange bright'),
  'The Skill Shot': pool('target arrow ring angle breath thread / lands misses whistles waits lines / narrow clean steady single'),
  'The Haunted Table': pool('candle draught chair hand cupboard knock / tilts moans lingers taps leans / cold empty watched crooked'),
  'The Static Room': pool('static mirror whisper door teeth payphone / rings blinks watches answers buzzes / wrong wet flickering unplugged'),
};

const SHAPES = [
  'The {a} {n} {v} the {n}.', '{A} {n}, {a} {n}. It {v} {h}.', 'Every {n} {v} {h}, says the {n}.', 'My {n} {v} when your {n} {v}.',
  'There is a {n} in the {a} {n}. It {v}.', 'Who {v} the {n}? The {n} {v}.', 'It {v}, it {v}, it is only a {n}.', 'No {n} is {a} {h}.', 'The {n} was {a} before the {n} {v}.', 'Never trust a {n} that {v} {h}.',
  'I left my {n} in the {n}. It {v} now.', '{A} {n} {v} so the {n} can sleep.', 'Have you met the {n}? It {v} {h}.', 'First the {n} {v}. Then the {n} {v}. Then you.',
  'If the {n} {v}, count your {a} {n}.', 'You smell like {a} {n}.', 'Only {a} things may {h} become a {n}.', 'The {n} is not {a}. The {n} is {a}.',
  'Somewhere a {n} {v}, and it is about you.', 'Bring me one {n}, two {a} {n}, no questions.', 'Under every {n}, {a} {n}. Under that, me.', 'A {n} {v} {h}. We do not discuss it.',
  'What {v} at night? {A} {n}.', 'The {a} {n} and the {a} {n} are the same {n}.', 'I was {a} once. Then the {n} {v}.', 'Your {n} called. It {v} {h}.',
  '{A}, {a}, {a}: these are the names of the {n}.', 'Hush. The {n} {v}.', 'Everyone here is {a}, even the {n}.', 'This {n} {v} {h}, like its {n} before it.',
  'Please keep the {n} {a}. It {v} otherwise.', 'One {n} {v}. The other {n} only {v}.', 'There was a {n}. There was {a} {n}. There was dinner.', 'My favourite {n} is the one that {v} {h}.',
  'It used to be a {n}. Now it {v} for a {n}.', 'Take the {n}. Leave the {a} {n}.', 'Smells of {n}, {v} like a {n}.', 'Do not let the {n} see it. The {n} {v}.', 'Comes with one {a} {n} and no {n}.', 'Is it a {n}? It {v} {h}. Fine.',
  'My cousin had a {a} {n}. It {v}. We miss him.', 'Warning: {n} may become {a}.', 'A {a} {n} for a {a} {n}. Fair is fair.', 'It {v} when nobody is a {n}.', 'Ask the {n} about the {n}. Ask {h}.', 'Half {n}, half {n}, entirely {a}.',
  'Someone taught this {n} to be {a}.', 'The {n} {v}. The {n} takes notes.', 'Keep it away from {n}, {n} and anything {a}.', 'You will need a {a} {n}. You already have one.',
];
export interface Weighted { pool: Pool; weight: number }
const pick = <T>(rng: ISeededRng, list: readonly T[]): T => list[Math.floor(rng.next() * list.length)];

/** One word, usually on theme. */
export function word(rng: ISeededRng, themes: readonly Weighted[], kind: keyof Pool): string {
  const total = themes.reduce((n, t) => n + t.weight, 0);
  let roll = rng.next() * (total * 1.25 || 1);
  for (const t of themes) if ((roll -= t.weight) < 0) return pick(rng, t.pool[kind]);
  return pick(rng, STRAY[kind]);
}
/** A scrambled sentence. The same word never lands twice in a line. */
export function scramble(rng: ISeededRng, themes: readonly Weighted[]): string {
  const used = new Set<string>();
  const line = pick(rng, SHAPES).replace(/\{(\w)\}/g, (_, slot: string) => {
    if (slot === 'h') return pick(rng, HOW);
    let found = '';
    for (let i = 0; i < 12 && (!found || used.has(found)); i++) found = word(rng, themes, slot.toLowerCase() as keyof Pool);
    used.add(found);
    return slot === 'A' ? found[0].toUpperCase() + found.slice(1) : found;
  });
  return line.replace(/\b([Aa]) (?=[aeiou])/g, '$1n ').replace(/\b([Aa])n (?=[^aeiou\W])/g, '$1 ');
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

/** The side-by-side dialogue box. Agreeing keeps the tone; refusing scrambles it. */
export interface Talk { about: string; weights: Weighted[]; line: string }
export function startTalk(rng: ISeededRng, about: string): Talk {
  const weights = [{ pool: THEMES[about], weight: 3 }];
  return { about, weights, line: scramble(rng, weights) };
}
export function agree(rng: ISeededRng, talk: Talk): Talk { return { ...talk, line: scramble(rng, talk.weights) }; }
export function refuse(rng: ISeededRng, talk: Talk): Talk {
  const names = Object.keys(THEMES);
  // Their own theme never leaves entirely; two others barge in with random weight.
  const weights = [{ pool: THEMES[talk.about], weight: .5 + rng.next() }, ...[0, 1].map(() => ({ pool: THEMES[pick(rng, names)], weight: rng.next() * 2 }))];
  return { ...talk, weights, line: scramble(rng, weights) };
}
