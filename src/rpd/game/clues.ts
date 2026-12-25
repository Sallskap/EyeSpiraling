/** Scrambled clues. Anything on offer talks in riddles until you point at it. The riddle is not random:
 *  its words come from what the thing does, so a careful reader can guess. */
import { SeededRng } from '../../core/Rng';
import { THEMES, describe, generatedName, pool, scramble, speak, type Pool } from './words';

/** What to look for in a description, and the words that leak out when it is there. */
const LEAKS: [RegExp, Pool][] = [
  [/heart|mend|crack|repair|patch|shatter/i, pool('bandage stitch rib pulse porcelain nurse teacup / heals knits closes flinches mends / tender whole bruised careful')],
  [/soul|spirit|price|sell|free|\bpays?\b/i, pool('coin purse till ledger wallet tooth magpie / jingles owes counts spends pockets / golden owed shiny thrifty')],
  [/cooldown|faster|timer|second|\d+s\b|clock/i, pool('clock kettle train heartbeat calendar noon / hurries ticks races arrives boils / early late breathless punctual')],
  [/shield|block|bullet|guard|resist|barrier/i, pool('umbrella turtle door helmet hedge knight / shrugs stands refuses covers waits / stubborn iron polite thick')],
  [/flipper|launch|plunger/i, pool('salmon elbow spring gate paddle slingshot / leaps snaps kicks flings shoves / springy wound eager loud')],
  [/charm|bumper|point|score|combo/i, pool('trumpet carnival bell balloon prize parade / dings cheers sparkles doubles applauds / jolly bright noisy generous')],
  [/hex|curse|jinx|corrupt/i, pool('crow nail well thorn shadow splinter / whispers bites itches curdles follows / sour crooked unlucky patient')],
  [/enem|boss|damage|hits? |foe|ambush|fight|weapon/i, pool('wasp hammer duel quarrel anvil storm / stings strikes barks argues charges / angry sharp red heavy')],
  [/bundle|enchant|forge|tier|rank/i, pool('ribbon parcel recipe ladder crown furnace / climbs glows wraps rises hums / layered royal molten taller')],
  [/potion|drink|brew/i, pool('soup kettle bubble straw cauldron fog / fizzes simmers sloshes burps steeps / murky fizzy warm suspicious')],
  [/map|room|door|hidden|reveal|show/i, pool('keyhole attic lantern corridor compass moth / peeks opens remembers wanders knocks / secret folded lit nearby')],
  [/socket|charge|part|peg/i, pool('button drawer plug magnet hook puzzle / clicks fits borrows turns attaches / square spare round loose')],
  [/random|anything|coin flip|wager|gamble|nothing|lane|relic/i, pool('dice raffle sock envelope rumour wheel / guesses spins shrugs lies grins / blind lucky wild folded')],
  [/kinetic/i, pool('brick boot marble / thumps rolls bowls / blunt round')], [/void/i, pool('hole absence cellar / swallows forgets empties / hollow endless')],
  [/\barc\b|spark|shock/i, pool('socket static eel wire / crackles jumps buzzes / charged blue')], [/frost|ice|chill/i, pool('igloo icicle freezer penguin / shivers freezes creaks / cold brittle')],
  [/blight|toxic|acid|spore/i, pool('mushroom swamp cheese / festers drips spreads / green mouldy')], [/mind|charm(ed)?\b|confus/i, pool('dream choir spiral / hums forgets believes / pink sleepy')],
];
const themes = (about: string) => {
  const found = LEAKS.filter(([sign]) => sign.test(about)).slice(0, 3).map(([, p]) => ({ pool: p, weight: 3 }));
  if (found.length) return found;
  const all = Object.values(THEMES);
  return [{ pool: all[[...about].reduce((n, c) => n + c.charCodeAt(0), 0) % all.length], weight: 3 }];
};
const kept = new Map<string, string>();
const keep = (key: string, make: () => string): string => { if (kept.size > 500) kept.clear(); let had = kept.get(key); if (had === undefined) kept.set(key, had = make()); return had; };
/** A sentence about something without saying what it is. The same seed always says the same thing. */
export const clue = (seed: string, about: string): string => keep(`c${seed}|${about}`, () => scramble(new SeededRng(`${seed}|${about}`), themes(about)));
/** The same, at description length: 2 or 3 verses. */
export const clues = (seed: string, about: string): string => keep(`d${seed}|${about}`, () => describe(new SeededRng(`${seed}|${about}`), themes(about)));
/** Someone going on about it. `lo` to `hi` verses. */
export const ramble = (seed: string, about: string, lo = 2, hi = 6): string => keep(`r${seed}|${about}`, () => speak(new SeededRng(`${seed}|${about}`), themes(about), lo, hi));
/** A made-up name for something lying around. */
export const alias = (seed: string, about: string): string => keep(`a${seed}|${about}`, () => { const t = themes(about); return generatedName(new SeededRng(`${seed}|${about}`), [t[0].pool, (t[1] ?? t[0]).pool]); });
/** The price stays readable even when nothing else does. */
export const priceIn = (label: string): string => /(?:: |for )((?:\d+ (?:Souls|Spirits|max Hearts?|cracks?|left))(?: or nothing)?)$/.exec(label)?.[1] ?? '';
