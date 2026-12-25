/** The emoji index: what each emoji counts as, and a scrambled line for each of its categories. */
import { SeededRng } from '../core/Rng';
import type { EmojiEntity } from '../data/emoji_taxonomy';
import { pool, scramble, type Pool, type Weighted } from '../rpd/game/words';

export const MAIN_WORDS: Readonly<Record<string, Pool>> = {
  Humanity: pool('neighbour heartbeat handshake nickname elbow daydream echo promise audience birthday / waves blinks remembers waits hums wonders laughs listens / curious gentle familiar awake ticklish hopeful sleepy unrepeatable'),
  Nature: pool('moss antler pebble burrow riverbank acorn thicket feather puddle dawn / rustles sprouts burrows blooms migrates molts drizzles thaws / mossy feral dewy untamed barefoot leafy seasonal patient'),
  Food: pool('crumb spoon gravy oven picnic napkin sauce pantry second-helping garnish / simmers melts drips rises crunches cools garnishes ferments / buttery crisp leftover salted sticky golden underbaked generous'),
  Society: pool('lamppost queue timetable suburb plaza elevator mailbox bridge rumour balcony / commutes queues rushes detours honks schedules arrives reroutes / crowded punctual municipal one-way overdue civic neon scenic'),
  Activity: pool('whistle scoreboard confetti trophy rematch warm-up ticket teammate encore dice / cheers scores juggles practices spins wins celebrates forfeits / breathless undefeated playful tied ambitious last-minute festive sporting'),
  Object: pool('drawer hinge button gadget lid spring manual warranty toolbox lightbulb / clicks jams dangles unfolds beeps rattles collects creaks / misplaced borrowed handy rusty adjustable unlabelled spare sturdy'),
  Symbol: pool('meaning margin arrow legend footnote code glyph riddle exit asterisk / means points repeats implies signals loops stands decodes / literal cryptic bold official underlined universal upside-down unexplained'),
  Flag: pool('breeze pole anthem ribbon parade horizon stitching ferry postcard map / flutters unfurls salutes ripples waves travels folds billows / windswept proud striped faraway hoisted ceremonial crisp homeward'),
};
export const SUB_WORDS: Readonly<Record<string, Pool>> = {
  'Face / Emotion': pool('grin sigh blush eyebrow giggle pout mood yawn / grins sulks beams winks sniffles swoons fumes chuckles / smitten bashful giddy grumpy speechless overjoyed dramatic'),
  Parts: pool('knuckle thumbprint earlobe toe shoulder fingertip kneecap whisker / points wiggles stretches cracks tingles grips tickles / ticklish left nimble spare double-jointed bendy important'),
  Human: pool('passerby stranger friend visitor somebody houseguest name-tag alias / arrives introduces nods wanders returns hesitates smiles / polite unnamed early lost ordinary mysterious well-rested'),
  'Full-Figure': pool('shadow silhouette posture stride doorway mirror pedestal coat / strolls stands leans kneels sprints poses balances / tall upright brisk statuesque poised full-length unhurried'),
  Position: pool('gesture signal wave shrug pointer pose salute angle / gestures points shrugs waves claps signals bows / emphatic silent raised crossed rehearsed sideways expressive'),
  Occupation: pool('uniform apron shift payslip toolbox badge clipboard overtime / clocks-in fixes mends serves files delivers inspects / diligent overqualified certified tireless on-call professional freelance'),
  'Age / Era': pool('birthday calendar heirloom decade photograph cake yesterday reunion / remembers ages grows reminisces outlasts counts ripens / youthful vintage timeless overdue ancient newborn once-upon-a-time'),
  Animal: pool('paw snout tail burrow whisker nest howl saddle / prowls sniffs purrs pounces gallops naps snuffles / furry nocturnal wild drowsy loyal untrained four-legged'),
  Plant: pool('petal root stem greenhouse pollen vine seed flowerpot / sprouts climbs blooms wilts photosynthesizes unfurls leans / leafy thorny sunlit overwatered fragrant evergreen shy'),
  Sea: pool('current reef tide shell anchor lagoon foam fathom / drifts surfaces sinks swims ebbs bubbles glides / briny deep barnacled moonlit salty weightless uncharted'),
  Land: pool('ridge valley footpath boulder canyon doorstep field landmark / erodes stretches rises crumbles settles rolls waits / dusty steep wide-open grounded sunbaked remote paved'),
  Sky: pool('cloud updraft horizon thunder kite moonrise rainbow draught / floats darkens drizzles clears soars glows drifts / overcast weightless breezy starlit stormy pale lofty'),
  Natural: pool('ember raindrop crystal mineral season spark frost gust / crackles thaws flickers grows freezes settles glimmers / raw elemental unpolished wild icy free-range pure'),
  Artificial: pool('circuit factory blueprint plastic screw conveyor prototype plug / whirrs assembles overheats recharges malfunctions blinks reboots / manufactured shiny synthetic wired prefabricated new-in-box precise'),
  Myth: pool('oracle spell labyrinth talisman prophecy torch relic riddle / enchants foretells vanishes curses guards awakens shimmers / legendary forbidden immortal enchanted fated half-remembered horned'),
  Fable: pool('lantern moral crossroads storyteller wolf slipper beanstalk ending / begins wishes tricks learns outwits promises exaggerates / clever once-upon boastful wise make-believe cautionary third'),
  'Space / Sci-fi': pool('orbit comet airlock antenna crater wormhole module gravity / orbits launches beams docks collides transmits hovers / lunar pressurized interstellar unidentified distant retro-futuristic silent'),
  Seasonal: pool('snowfall harvest wreath lantern costume sunburn solstice leftovers / decorates twinkles thaws celebrates wraps gathers returns / festive frosty once-a-year glittering cozy ribboned golden'),
  Sign: pool('warning notice exit crosswalk arrow label rule placard / forbids allows points flashes permits instructs insists / mandatory laminated reflective official expired illuminated unmistakable'),
  Double: pool('twin echo pair reflection duet copy sequel match / repeats mirrors matches doubles pairs answers splits / identical second inseparable symmetrical two-for-one simultaneous rhyming'),
  Sport: pool('referee sprint goalpost medal stopwatch jersey overtime half-time / sprints dribbles tackles serves vaults stretches rallies / sweaty agile undefeated benched offside competitive photo-finish'),
  Hazard: pool('siren spill fuse alarm caution goggles skull barrier / leaks sizzles explodes warns smoulders contaminates ticks / flammable radioactive slippery unstable toxic volatile corrosive'),
  Wearable: pool('button sleeve zipper hem pocket buckle wardrobe lace / fits shrinks clashes sparkles unravels matches wrinkles / stylish oversized borrowed dry-clean-only sequined snug out-of-fashion'),
  Container: pool('lid shelf label cork handle bottom drawer contents / holds spills seals leaks stores overflows rattles / airtight half-empty stackable mislabelled bottomless refillable sealed'),
  'Vehicle / Transport': pool('wheel ticket engine luggage detour platform headlight horn / departs honks brakes boards idles merges arrives / delayed turbocharged express double-parked first-class nonstop bumpy'),
  'Sound / Music': pool('chorus tempo echo string headphone rehearsal melody drumroll / hums strums echoes crescendos rings improvises loops / offbeat loud unplugged harmonic muffled catchy one-hit'),
};
/** Colors talk about colored things, never about people. */
export const COLOR_WORDS: Readonly<Record<string, Pool>> = {
  Yellow: pool('lemon sunflower canary taxi butter raincoat pencil / glows ripens squeezes beams shines / zesty sunny bright buttery highlighted'),
  Red: pool('cherry brick stoplight rose ruby chilli curtain / burns stops flares simmers rusts / scarlet hot urgent ripe velvet'),
  Green: pool('fern emerald pickle pond clover avocado traffic-light / sprouts grows goes creeps ripens / minty mossy unripe lucky fresh'),
  Orange: pool('pumpkin tangerine traffic-cone marigold sunset apricot basketball / peels glows bounces ripens warns / tangy autumnal citrus toasted loud'),
  Pink: pool('flamingo bubblegum peony grapefruit neon seashell candyfloss / blushes pops fizzes floats sweetens / rosy sugary fluffy pastel cheeky'),
  Blue: pool('sapphire denim blueberry lagoon ink kingfisher swimming-pool / ripples cools fades drifts splashes / cobalt faded icy deep midnight'),
  Purple: pool('amethyst plum lavender velvet grape twilight violet / deepens ripens shimmers reigns steeps / royal dusky fragrant magical overripe'),
  Black: pool('inkwell licorice piano-key top-hat midnight chalkboard coal / absorbs shines writes hides outlines / glossy inky formal bottomless elegant'),
  White: pool('snowdrift blank-page porcelain chalk cloud milk salt / drifts reflects settles erases blankets / crisp untouched powdery freshly-washed blank'),
  Brown: pool('acorn cinnamon teapot cardboard-box driftwood chocolate walnut / toasts creaks steeps rustles bakes / roasted earthy wooden caramelized well-worn'),
  Grey: pool('pebble fog pavement drizzle paperclip slate moth-wing / drizzles overcasts settles blurs weathers / misty concrete undecided soft-spoken steely'),
  'Multi-color': pool('kaleidoscope confetti patchwork parrot paint-tray mosaic marble / swirls clashes blends sparkles refuses-to-choose / dappled assorted prismatic mismatched festive'),
};
const SHAPES = `The {a} {n} {v} {h}.|{A} {n}, {a} {n}. It {v}.|Every {n} {v} eventually.|Half {n}, half {n}, entirely {a}.|First the {n} {v}. Then the {n} {v}.|It {v} when nobody is a {n}.|Ask the {n} about the {n}.
It says {n} on the label. Inside, it {v}.|One {n} {v}. The other {n} only {v}.|No {n} is this {a} {h}.|There are three kinds of {n}. This is the {a} one.|A {n} is a {n} that {v} {h}.|The {n} {v}. The {n} takes notes.
Somewhere a {a} {n} {v}.|Known to the {n} as "the {a} one".|Best kept near a {a} {n}.|{A} until the {n} {v}.|If the {n} {v}, look for the {a} {n}.|Not quite a {n}, not quite a {n}. It {v}.|Comes with one {a} {n} and no {n}.`.split(/[|\n]/).map(line => line.trim()).filter(Boolean);

export interface Lore { readonly kind: 'MAIN' | 'SUB' | 'COLOR'; readonly name: string; readonly line: string }
const SMALL = new Set(['the', 'a', 'an', 'of', 'and', 'with', 'in', 'on', 'for', 'no', 'not', 'button', 'symbol', 'type', 'sign', 'tone', 'skin']);
/** Its own name, as words to talk with. People and flags are left out: a scrambler has no business describing either. */
function ownWords(emoji: EmojiEntity): string[] {
  if (emoji.primaryCategories.some(one => one === 'Humanity' || one === 'Flag') || /person|people|man|woman|famil|flag/i.test(`${emoji.annotation} ${emoji.openmojiSubgroup}`)) return [];
  return [...new Set(emoji.annotation.toLowerCase().split(':')[0]!.split(/[^a-z-]+/).filter(word => word.length > 2 && !SMALL.has(word)))].slice(-2);
}
/** One line per category. The weights are drawn anew for every seed, so the same emoji leans a different way on each visit. */
export function emojiLore(emoji: EmojiEntity, seed: string): Lore[] {
  const rng = new SeededRng(`${emoji.hexcode}:${seed}`), said = new Set<string>(), own = ownWords(emoji);
  const all = [...emoji.primaryCategories.map(name => ({ kind: 'MAIN' as const, name, pool: MAIN_WORDS[name] })), ...emoji.subCategories.map(name => ({ kind: 'SUB' as const, name, pool: SUB_WORDS[name] })), ...emoji.colorCategories.map(name => ({ kind: 'COLOR' as const, name, pool: COLOR_WORDS[name] }))];
  return all.flatMap(({ kind, name, pool: words }) => {
    if (!words) return [];
    // Mostly about its own category. How much the emoji's name and its other categories leak in is the part that rerolls.
    const themes: Weighted[] = [{ pool: words, weight: 4 + rng.next() * 6 }, ...all.filter(other => other.pool && other.name !== name).map(other => ({ pool: other.pool!, weight: rng.next() * 1.5 }))];
    if (own.length) themes.push({ pool: { ...words, n: own }, weight: rng.next() * 5 });
    let line = scramble(rng, themes, SHAPES); for (let tries = 0; said.has(line) && tries < 8; tries += 1) line = scramble(rng, themes, SHAPES);
    said.add(line); return [{ kind, name, line }];
  });
}
/** Everything typed has to be found, in the name, the tags or the categories. */
export function searchEmojis(catalog: readonly EmojiEntity[], text: string, main = '', sub = '', color = ''): EmojiEntity[] {
  const words = text.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return catalog.filter(item => (!main || (item.primaryCategories as string[]).includes(main)) && (!sub || (item.subCategories as string[]).includes(sub)) && (!color || (item.colorCategories as string[]).includes(color))
    && (!words.length || item.character === text.trim() || (hay => words.every(word => hay.includes(word)))([item.annotation, ...item.tags, ...item.primaryCategories, ...item.subCategories, ...item.colorCategories].join(' ').toLowerCase())));
}
