/** One line that belongs to one emoji. It names the emoji, draws on words written for its own small group, and never changes. */
import { SeededRng } from '../core/Rng';
import type { EmojiEntity } from '../data/emoji_taxonomy';
import { bank, scramble, type Pool } from '../rpd/game/words';

/** "nouns / verbs / adjectives" for each small group of the catalog. */
export const GROUP_WORDS: Readonly<Record<string, Pool>> = Object.fromEntries(Object.entries({
  'arts-crafts': 'easel canvas gallery needle frame smock masterpiece / dries frays unravels hangs blends stitches / unfinished hand-stitched framed abstract smudged patient',
  'award-medal': 'podium anthem ribbon mantelpiece speech runner-up shelf / gleams clinks wins tarnishes applauds dangles / hard-won gilded polished second-best well-earned heavy',
  event: 'invitation confetti garland firework gift-tag countdown midnight / sparkles pops unwraps glitters gathers fizzes / festive ribboned long-awaited glittery once-a-year noisy',
  game: 'dice-cup wild-card joystick high-score shuffle opponent tabletop / rolls respawns bluffs shuffles levels-up cheats / lucky two-player rigged pixelated undefeated borrowed',
  sport: 'scoreboard referee locker half-time crowd net trophy-case / bounces scores swings overtakes warms-up cheers / sweaty muddy offside record-breaking last-minute tied',
  'animal-amphibian': 'lily-pad puddle tadpole mudbank raindrop / croaks hops ribbits blinks leaps / slippery damp wide-eyed patient green',
  'animal-bird': 'nest feather birdbath worm treetop dawn telephone-wire / chirps swoops molts migrates struts pecks / feathered early southbound ruffled tuneful light',
  'animal-bug': 'leaf porch-light crumb garden antenna web thimble / buzzes crawls hums molts scuttles spins / tiny many-legged industrious iridescent unnoticed sticky',
  'animal-mammal': 'burrow paddock whisker pasture watering-hole snout blanket / grazes naps sniffs gallops snores prowls / furry well-fed drowsy stubborn curious wild',
  'animal-marine': 'reef trench kelp tide shipwreck bubble aquarium / dives surfaces glides ebbs circles drifts / briny deep moonlit streamlined salty patient',
  'animal-reptile': 'boulder sunbeam shell cave eggshell fossil swamp / basks slithers sheds hisses yawns waits / scaly cold-blooded ancient sun-warmed armoured unhurried',
  'plant-flower': 'bouquet vase petal bee windowsill love-letter meadow / blooms wilts opens sways blushes scatters / fragrant freshly-cut velvety short-lived dewy hopeful',
  'plant-other': 'flowerpot forest windbreak root sapling hedge compost / sprouts climbs rustles sheds photosynthesizes leans / leafy evergreen overwatered shady deep-rooted thorny',
  'hair-style': 'comb mirror barbershop hairpin breeze scarf / settles shines grows curls waits / tidy windswept freshly-styled soft new',
  'skin-tone': 'palette sunbeam swatch portrait gallery window / glows warms matches settles rests / warm soft sunlit careful natural',
  'climate-environment': 'weather-station wind-turbine glacier recycling-bin shoreline forecast barrel / melts recycles spins warms drips recovers / renewable fragile rising windswept sorted overdue',
  gardening: 'greenhouse flowerbed seed-packet earthworm watering-can spade allotment / digs sprouts trims composts waters blossoms / muddy freshly-planted green-thumbed early-rising raked tidy',
  healthcare: 'waiting-room clipboard check-up bandage pharmacy bedside appointment / mends rests recovers beeps listens heals / careful sterile well-rested gentle on-call steady',
  technology: 'server cable firmware prototype pixel login battery / reboots buffers updates syncs pings overheats / wireless beta-tested outdated encrypted glowing low-battery',
  'ui-element': 'cursor tooltip menu pop-up scrollbar tab loading-screen / clicks loads scrolls minimizes refreshes toggles / clickable greyed-out pinned default responsive hidden',
  'food-drink': 'jam-jar pantry lid spoon label cellar / sloshes settles ferments drips glows / sealed homemade mislabelled sticky shaken',
  'regional-indicator': 'alphabet postcard border sticker spelling-bee airport / spells waits pairs-up abbreviates travels / capital paired two-lettered boxed well-travelled',
  'subdivision-flag': 'town-square breeze pole balcony parade river / flutters ripples unfurls waves folds / windswept local sunlit bright neatly-folded',
  'symbol-other': 'margin typewriter footnote blueprint chalkboard pictogram / points repeats balances doubles leans / half-filled unlabelled geometric printed upside-down',
  'country-flag': 'breeze harbour stadium ferry balcony horizon postcard / flutters ripples unfurls waves billows / windswept bright faraway sunlit neatly-folded',
  flag: 'mast breeze signal parade starting-line rope / flutters snaps signals ripples unfurls / windswept hoisted bright weathered bold',
  dishware: 'cupboard tablecloth dinner-bell sink second-helping place-setting / clinks rattles serves dries stacks / chipped polished borrowed heirloom greasy matching',
  drink: 'coaster straw refill last-call saucer ice-cube toast / fizzes steeps spills chills steams clinks / bottomless piping-hot shaken overpriced frothy half-finished',
  'food-asian': 'chopstick lunchbox steam street-stall soy-sauce broth noodle / simmers steams rolls sizzles soaks / fragrant delicate slurpable freshly-steamed savoury bite-sized',
  'food-fruit': 'orchard fruit-bowl lunchbox pip picnic smoothie peel / ripens bruises drips dangles sweetens / juicy sun-ripened tangy hand-picked overripe crisp',
  'food-prepared': 'takeaway lunch-break napkin oven ketchup last-slice drive-through / sizzles melts crunches cools crumbles / cheesy greasy reheated extra-large golden shared',
  'food-sweet': 'sprinkle bakery wrapper birthday sweet-tooth crumb frosting / melts crumbles tempts sparkles sticks / sugary frosted secret-recipe sticky gift-wrapped guilty',
  'food-vegetable': 'stew garden cutting-board soup-pot farmers-market root salad / simmers sprouts crunches grows roasts / earthy freshly-dug leafy undercooked nutritious knobbly',
  'book-paper': 'bookmark chapter library dog-ear spine footnote margin / rustles unfolds yellows concludes lends / unread overdue well-thumbed annotated leather-bound half-finished',
  clothing: 'wardrobe hanger mirror hem dress-code laundry-day pocket / shrinks clashes sparkles wrinkles fits / stylish borrowed dry-clean-only oversized out-of-season tailored',
  computer: 'desk spreadsheet keyboard backup password office cable / hums crashes saves boots prints / obsolete password-protected dusty overclocked slow reliable',
  household: 'hallway cupboard landlord doormat drawer spare-room dust-bunny / creaks drips squeaks settles gathers-dust / second-hand flat-packed freshly-cleaned lived-in wobbly spotless',
  'light-video': 'projector matinee lens spotlight premiere remote-control shadow / flickers glows zooms rewinds rolls / black-and-white blurry overexposed dim widescreen classic',
  lock: 'keyhole diary vault doorstep secret spare-key / clicks jams guards opens rusts / double-checked rusty forgotten well-guarded bolted',
  mail: 'postage-stamp doorstep postcard envelope sorting-office inbox / arrives bounces waits forwards seals / undelivered hand-written express overdue unopened',
  medical: 'first-aid-kit cabinet label check-up spoonful pharmacist / helps rests soothes expires waits / sterile carefully-measured sealed gentle prescribed',
  money: 'wallet receipt piggy-bank tip-jar budget interest-rate mattress / grows vanishes jingles changes-hands adds-up / hard-earned counterfeit crumpled overdue tax-free spare',
  music: 'chorus tempo rehearsal playlist sound-check encore / hums loops fades harmonizes crescendos / catchy off-key remastered unplugged one-hit',
  'musical-instrument': 'orchestra solo music-stand bandstand reed encore busker / hums strums toots echoes improvises / brassy out-of-tune well-rehearsed jazzy loud mournful',
  office: 'deadline desk in-tray meeting stapler memo coffee-ring / files organizes jams piles-up reschedules / urgent colour-coded misfiled quarterly triplicate laminated',
  'other-object': 'museum shelf souvenir garden mantelpiece legend / waits watches rests endures gleams / weathered lucky mysterious hand-carved timeless',
  phone: 'voicemail dial-tone wrong-number signal ringtone call-centre / rings vibrates redials disconnects beeps / missed long-distance on-hold off-the-hook cordless',
  science: 'laboratory hypothesis beaker notebook starlight breakthrough / bubbles magnifies orbits detects reacts / peer-reviewed volatile microscopic repeatable groundbreaking',
  sound: 'announcement echo volume-knob siren neighbour silence / blares rings mutes echoes interrupts / deafening muffled crystal-clear polite unexpected',
  tool: 'toolbox workbench splinter blueprint rusty-nail apprentice / clanks tightens saws bends measures / heavy-duty borrowed never-returned rust-proof trusty adjustable',
  writing: 'inkwell margin first-draft signature notebook blank-page / smudges scribbles underlines runs-dry sketches / hand-written unfinished erasable elegant illegible',
  'cat-face': 'windowsill yarn sunbeam cardboard-box treat laser-dot / purrs naps pounces judges stretches / whiskered smug well-fed aloof midnight fluffy',
  emotion: 'comic-book daydream speech-bubble exclamation pillow whirlwind / pops floats swirls fades bursts / sudden cartoonish unspoken dizzy loud',
  'face-affection': 'valentine love-song blush butterfly secret-admirer bouquet / swoons sighs flutters melts beams / smitten rosy hand-written shameless tender',
  'face-concerned': 'deadline storm-cloud last-biscuit goodbye exam group-chat / sniffles sighs wobbles frets sinks / rainy overdue unread long lonely',
  'face-costume': 'costume-party spaceship haunted-house trapdoor midnight mask / cackles beeps haunts rattles invades / spooky homemade glow-in-the-dark unearthly battery-powered',
  'face-glasses': 'library sunset crossword poolside opera magazine / squints gleams studies polishes nods / well-read tinted sophisticated effortless sunny',
  'face-hand': 'secret riddle surprise group-hug plot-twist library / ponders hushes gasps salutes peeks / whispered puzzling well-kept unexpected half-solved',
  'face-hat': 'rodeo party-horn alibi saloon birthday moustache / tips celebrates sneaks yodels toots / suspicious ten-gallon confetti-covered fake festive',
  'face-negative': 'traffic-jam thundercloud stubbed-toe comment-section volcano tantrum / fumes steams scowls erupts mutters / red-hot unprintable grumpy short-fused theatrical',
  'face-neutral-skeptical': 'awkward-silence small-talk elevator excuse meeting raised-eyebrow / shrugs stares pauses blinks smirks / unconvinced deadpan unimpressed suspicious blank',
  'face-sleepy': 'pillow lullaby alarm-clock snooze-button blanket daydream / snores yawns drifts dozes sighs / drowsy moonlit five-more-minutes heavy-lidded cozy',
  'face-smiling': 'punchline good-news holiday sunbeam inside-joke photograph / giggles beams twinkles chuckles glows / contagious sunny toothy effortless wholesome',
  'face-tongue': 'ice-cream dare prank sour-candy photo-booth / wiggles teases blows-raspberries giggles drools / cheeky zany delicious immature sour',
  'face-unwell': 'tissue-box soup thermometer sick-day blanket hot-water-bottle / sneezes sniffles wobbles rests recovers / feverish woozy bedridden sympathetic warm',
  heart: 'love-letter mixtape valentine locket beat ribbon / flutters skips glows mends beats / true tender secondhand gift-wrapped enormous',
  'monkey-face': 'banana secret canopy spoiler branch / peeks hushes giggles swings covers / unseen unheard unspoken cheeky innocent',
  alphanum: 'signboard vending-machine shop-window sticker keyboard elevator / announces lights-up blinks abbreviates insists / all-caps boxed neon bold brand-new',
  arrow: 'signpost detour compass roundabout trail one-way-street / points turns returns leads loops / straight wrong-way unmistakable long-way-round restless',
  'av-symbol': 'remote-control mixtape intermission playlist rewind-button cinema / pauses skips loops ejects fades / on-repeat widescreen muted shuffled long-playing',
  currency: 'exchange-rate cash-register price-tag coin counter / rises falls trades totals rings / rounded-up expensive fluctuating exact',
  gender: 'doorway signpost badge chalkboard mural / stands welcomes points signals shines / bold clear open printed proud',
  geometric: 'protractor tile mosaic kite blueprint chessboard corner / tessellates rolls stacks aligns tilts / perfectly-even sharp-cornered solid minimalist lopsided',
  keycap: 'telephone keypad elevator password combination calculator / clicks beeps dials counts redials / well-worn numbered pressed-twice boxed lucky',
  math: 'equation remainder chalkboard homework abacus answer / adds-up divides balances cancels carries / solved irrational double-checked infinite rounded',
  'other-symbol': 'fine-print asterisk trademark rubber-stamp legend margin / approves sparkles certifies repeats checks-out / official registered decorative unexplained bold',
  punctuation: 'cliffhanger headline question pause telegram / shouts wonders insists trails-off interrupts / urgent rhetorical doubled unanswered dramatic',
  religion: 'candle courtyard garden window lantern dawn / glows rests shines quiets welcomes / quiet peaceful sunlit gentle time-honoured',
  'transport-sign': 'terminal arrivals-hall corridor turnstile suitcase departure-board / directs queues points flashes waits / illuminated well-signposted duty-free crowded clearly-marked',
  warning: 'barrier hazard-tape notice red-light rulebook / forbids flashes warns insists beeps / strictly-enforced laminated reflective serious unmissable',
  zodiac: 'horoscope constellation telescope birthday night-sky fortune / rises aligns twinkles retrogrades foretells / star-crossed written-in-the-stars lucky moonlit stubborn',
  hotel: 'lobby room-key check-out concierge minibar / dings waits rolls checks-in tips / five-star overpacked complimentary fully-booked',
  'place-building': 'doorbell scaffolding balcony lobby mortgage chimney rooftop / looms settles echoes opens-late creaks / brick-built newly-renovated historic draughty four-storey',
  'place-geographic': 'postcard trail summit campfire viewpoint tent horizon / erupts erodes stretches glows waits / windswept uncharted sun-baked remote snow-capped',
  'place-map': 'compass atlas passport coastline equator treasure / spins folds stretches turns points / uncharted well-travelled badly-folded round worldwide',
  'place-other': 'skyline carousel ticket-booth fog-horn streetlamp fairground / glimmers turns glows drifts lights-up / neon misty twilight bustling nostalgic',
  'place-religious': 'courtyard lantern garden morning archway window / glows welcomes rests quiets shines / quiet peaceful sunlit time-honoured open',
  'sky-weather': 'forecast umbrella weather-vane puddle horizon barometer / drizzles clears rumbles drifts glows waxes / overcast partly-sunny starlit blustery fifty-percent-chance silver',
  time: 'alarm-clock tea-break appointment snooze-button hourglass calendar / ticks chimes runs-late strikes winds-down / overdue on-the-dot five-minutes-fast unhurried borrowed',
  'transport-air': 'runway boarding-pass window-seat turbulence cloud jet-lag / departs hovers lands circles taxis / first-class delayed nonstop weightless high-altitude',
  'transport-ground': 'traffic-light parking-space roundabout toll-booth headlight commute / honks merges idles brakes overtakes / double-parked secondhand turbocharged rush-hour bumpy',
  'transport-water': 'harbour lighthouse anchor-chain deckhand horizon life-jacket / drifts docks sails bobs capsizes / seaworthy barnacled overbooked windblown maiden',
  /* People. These words are only ever about what is around them. */
  'body-parts': 'mirror sketchbook pillow doorway scarf sunbeam / glows rests echoes settles waits / soft sunlit familiar quiet warm',
  family: 'photo-album picnic-blanket porch-light kitchen-table song garden / glows gathers hums lingers settles / warm well-loved sunlit crowded framed',
  'hand-fingers-closed': 'doorbell drumroll high-five campfire team-huddle bell / rings echoes starts cheers lands / loud well-timed friendly quick bright',
  'hand-fingers-open': 'train-platform window curtain-call doorway breeze porch / closes departs glows opens echoes / long bright friendly slow sunlit',
  'hand-fingers-partial': 'punchline telephone bandstand photo-booth inside-joke / rings lands clicks echoes plays / well-timed loud lucky shared quick',
  'hand-prop': 'notebook mirror camera inkwell vanity postcard / clicks dries gleams shines waits / freshly-painted hand-written well-lit glossy blank',
  'hand-single-finger': 'signpost skyline bookshelf doorbell constellation map / rings glows waits unfolds lights-up / distant important labelled bright high',
  hands: 'curtain-call concert-hall contract doorway applause open-book / rises echoes closes glows begins / long thunderous signed warm quiet',
  person: 'park-bench bus-stop bookshop window street-corner umbrella / opens glows waits hums closes / quiet sunlit rainy familiar busy',
  'person-activity': 'pavement ballroom finish-line barbershop crosswalk jukebox / opens glows plays blinks hums / rain-washed busy long crowded early-morning',
  'person-fantasy': 'moonbeam spellbook castle-gate lagoon rooftop snowfall / shimmers creaks glows opens sparkles / enchanted far-off moonlit half-hidden legendary',
  'person-gesture': 'reception-desk whiteboard doorway phone-call plot-twist / rings opens ends flickers begins / long unexpected busy polite sudden',
  'person-resting': 'hammock bubble-bath quilt lake daybreak tea-kettle / steams sways cools glows whistles / quiet warm unhurried soft peaceful',
  'person-role': 'toolbox workshop night-shift front-desk coffee-cup classroom uniform-hook / opens hums steams clocks-out waits / busy well-organized early borrowed brightly-lit',
  'person-sport': 'finish-line stadium ski-lift tennis-court mountain-trail stopwatch / ticks opens echoes glows starts / sunlit muddy steep crowded record-breaking',
  'person-symbol': 'beach doorway notice-board streetlamp pathway / glows opens waits echoes / quiet long sandy moonlit',
}).map(([name, words]) => [name, bank(words)]));

const PLAIN = `Every {n} dreams of {x}.|{X} and one {a} {n}. That is the whole story.|When the {n} {v}, think of {x}.|Never leave {x} alone with a {a} {n}.|No {n} is complete without {x}.|Somewhere, a {a} {n} {v} for {x}.|First came the {n}. Then the {a} {n}. Then {x}.
Do not confuse {x} with a {a} {n}.|{X}: part {n}, part {n}, entirely {a}.|The {n} {v}, and {x} will hear about it.|Trade {x} for a {n}? Only a {a} one.|Behind {x}, a {a} {n} {v}.|Ask the {n} about {x}. It only {v}.|{X}, one {a} {n} short of a legend.|A {a} {n} {v}. Blame {x}.`;
/** For people, flags and faiths: only ever what is nearby, never what they are like. */
const GENTLE = `Look for {x} beside the {a} {n}.|{X}, just past the {a} {n}.|A {a} {n} {v} nearby. Here: {x}.|Between a {n} and a {a} {n}: {x}.|The {n} {v}, right on time for {x}.|Save the {a} {n} for {x}.|{X}, and somewhere close, a {n} that {v}.|Where the {a} {n} {v}: {x}.|One {a} {n}, one {n}, and {x}.|The {a} {n} {v}. Next in the picture: {x}.`;
const split = (text: string) => text.split(/[|\n]/).map(line => line.trim()).filter(Boolean), SHAPES = { plain: split(PLAIN), gentle: split(GENTLE) };
const GENTLE_GROUPS = new Set(['hair-style', 'skin-tone', 'subdivision-flag', 'country-flag', 'flag', 'gender', 'religion', 'place-religious', 'healthcare', 'medical', 'regional-indicator', 'other-object']);
const isGentle = (emoji: EmojiEntity) => emoji.openmojiGroup === 'people-body' || GENTLE_GROUPS.has(emoji.openmojiSubgroup) || /\b(man|woman|men|women|person|people|male|female|boy|girl)\b/i.test(emoji.annotation);

/** Its name as it sits inside a sentence. */
export function spoken(emoji: EmojiEntity): string {
  const [first, ...rest] = emoji.annotation.split(': '), more = rest.join(' ');
  if (first === 'flag' && more) return `the flag of ${more}`;
  if (first === 'keycap') return `the ${more} key`;
  if (emoji.openmojiSubgroup === 'zodiac' || /^(Santa|Mrs|ZZZ)/.test(first!) || /o’clock|-thirty/.test(first!)) return first!;
  if (/^(no |non-)/.test(first!)) return `the “${first}” sign`;
  if (/^(un)?locked/.test(first!)) return `the ${first!.replace(/^locked/, 'closed lock').replace(/^unlocked/, 'open lock')}`;
  if (first === 'foggy') return 'the foggy sky';
  if (first === 'star-struck') return 'the star-struck face';
  return `the ${first!.replace(/\s*\(.*\)$/, '').replace(/^the /i, '')}`;
}
const book = new WeakMap<readonly EmojiEntity[], Map<string, string>>();
/** Every emoji's line. Worked out together so that no two are the same. */
export function signatures(catalog: readonly EmojiEntity[]): ReadonlyMap<string, string> {
  const known = book.get(catalog); if (known) return known;
  const lines = new Map<string, string>(), used = new Set<string>();
  for (const emoji of catalog) {
    const rng = new SeededRng(`signature-${emoji.hexcode}`), words = GROUP_WORDS[emoji.openmojiSubgroup] ?? GROUP_WORDS['other-object']!, name = spoken(emoji);
    let line = '';
    do {
      const said = scramble(rng, [{ pool: words, weight: 1 }], isGentle(emoji) ? SHAPES.gentle : SHAPES.plain, false);
      line = said.replace('{X}', () => name[0]!.toUpperCase() + name.slice(1)).replace('{x}', () => name);
    } while (used.has(line));
    used.add(line); lines.set(emoji.hexcode, line);
  }
  book.set(catalog, lines); return lines;
}
