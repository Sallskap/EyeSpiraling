/** Everything that changes how a round is played: each patron's own mode, the side games, and what their bosses do. */
import type { CultId } from '../core/RoundEngine';
import { BOSS_BLUEPRINTS, type PatronId } from '../mechanics/BossBlueprint';
import { minaOpen, type CultKey, type MetaSave } from '../meta/progress';
import type { Scene, Step, Task } from './scenes';

export type MechanicKind = 'MODE' | 'SIDE GAME' | 'BOSS';
export interface BossSetup {
  readonly cycles?: readonly string[]; readonly patrons: Readonly<Partial<Record<PatronId, 1 | 2>>>; readonly phase?: 1 | 2;
  /** Every new target brings one: until it is gone, or for good. */ readonly blights?: 'temporary' | 'permanent';
  /** Dagon's table runs beside the field and loses this many points a second. */ readonly drain?: number;
  /** Pinball rules for a cycle that lives on the table. */ readonly table?: 'signs' | 'charms';
  /** Now and then a trick from any boss. */ readonly tricks?: boolean; readonly blank?: boolean;
}
export interface MechanicScene extends Scene { readonly boss?: BossSetup; readonly tentacles?: boolean; readonly puzzle?: boolean }
export interface Mechanic { readonly id: string; readonly name: string; readonly text: string; readonly kind: MechanicKind; /** Opens with this patron. Null is there from the start. */ readonly home: CultKey | null; readonly scene: MechanicScene }

const step = (task: Task, n: number, say: string): Step => ({ task, n, say });
const on = (cults: readonly CultId[], steps: readonly Step[], more: Partial<MechanicScene> = {}): MechanicScene => ({ cults, steps, place: 'field', ...more });
const mode = (id: string, name: string, home: CultKey | null, text: string, scene: MechanicScene, kind: MechanicKind = 'MODE'): Mechanic => ({ id: `MODE_${id}`, name, home, text, kind, scene });

const MODES: readonly Mechanic[] = [
  mode('PICTURE', 'Picture Scanner', null, 'The scanner shows an emoji. Find it on the field and click it before its time runs out.', on([], [step('clear', 3, 'Look at the scanner, then click that emoji. Do it 3 times.')])),
  mode('GRACE', 'Down, Up and Grace', null, 'Pushing down is a click, and letting go is a click too. For 0.2 seconds after a click the next one does not count: that is grace, and it shows a dashed gold ring.', on([], [step('grace', 3, 'Click a target quickly. The dashed gold ring as you let go is grace. See it 3 times.'), step('clear', 2, 'Now hold the button down for a moment before letting go. That second click is real.')])),
  mode('MISTAKES', 'Mistakes and Hearts', null, 'Clicking the wrong emoji or letting a target escape costs a Heart. Out of Hearts, the round is lost.', on([], [step('wrong', 1, 'Click a wrong emoji and watch your Hearts.'), step('escape', 1, 'Now let a target run out.'), step('clear', 1, 'Clear one the right way.')])),
  mode('SHOP', 'The Shop', null, 'Between rounds you spend Souls on Boons, which help, and have to take a few Blights, which do not.', { cults: [], place: 'shop', steps: [step('buy', 1, 'Buy a Boon.'), step('blight', 1, 'Take a Blight.'), step('reroll', 1, 'Reroll the Boons for new ones.')] }),
  mode('TRICKS', 'Boss Tricks', null, 'Every patron ends in a boss. On top of their own rules, bosses play small tricks on you while you work.', on([], [step('watch', 12, 'A trick comes every few seconds. Its name shows on the field.'), step('clear', 2, 'Clear 2 targets.')], { boss: { patrons: {}, tricks: true } }), 'BOSS'),
  mode('PAIRS', 'Linked Pairs', 'LILITH', 'Targets come in twos. The wave is only over when every copy is cleared.', on(['LILITH'], [step('clear', 6, 'Find and click both copies, 3 times over.')])),
  mode('BUBBLES', 'Bubble Pop', 'CTHULHU', 'A target takes two clicks: the first puts it in a bubble, the next one pops it. Every hit pays.', on(['CTHULHU'], [step('clear', 3, 'Click the target, then pop its bubble. Clear 3.')])),
  mode('SPLIT', 'Spot the Difference', 'TECH', 'The field is two halves with the same emojis. Only one half has the target, and the scanner shows it for a moment.', on(['TECH'], [step('clear', 3, 'Watch the scanner flash, then compare the halves. Clear 3 targets.')])),
  mode('ODD', 'Odd One Out', 'HASTUR', 'A group of emojis shares its tags. The target is the one that does not fit.', on(['HASTUR'], [step('clear', 3, 'Read what the group shares, then click the one that breaks the rule. Clear 3.')])),
  mode('CATEGORY', 'Category Mode', 'NYARLATHOTEP', 'The scanner names categories instead of showing a picture. A wrong click costs you, but gives away the next category.', on(['NYARLATHOTEP'], [step('wrong', 1, 'Guess wrong once: the scanner says more.'), step('clear', 2, 'Clear 2 targets by their categories.')])),
  mode('CHESS', 'Chess Beside the Round', 'BROTHERHOOD', 'A chess board opens next to the field. Your targets are the enemy’s clock.', on([], [step('chess', 2, 'Play 2 chess moves.'), step('clear', 2, 'Clear targets until the enemy answers.')], { with: ['CHESTER_S_FAVORITE_GAME'] }), 'SIDE GAME'),
  mode('POOL', 'Pool Beside the Round', 'BROTHERHOOD', 'A pool table opens next to the field. Drag back from the cue ball and let go to shoot.', on([], [step('pool', 2, 'Take 2 shots.'), step('clear', 1, 'Clear a target.')], { with: ['PAUL_S_FAVORITE_GAME'] }), 'SIDE GAME'),
  mode('MINES', 'Bubble Minefield Beside the Round', 'BROTHERHOOD', 'Mina’s bubbles float up next to the field, and some are mines. Each number counts the mines touching it. Pop everything else.', on([], [step('mines', 3, 'Pop 3 bubbles.'), step('clear', 1, 'Clear a target.')], { with: ['MINA_S_FAVORITE_GAME'] }), 'SIDE GAME'),
  mode('PINBALL', 'Pinball', 'BROTHERHOOD', 'Keep the ball up with A and D, or the two buttons. Charms pay points and Hexes take them.', { cults: [], place: 'pinball', steps: [step('pinball', 5, 'Hit things 5 times.')] }, 'SIDE GAME'),
  mode('STACKED', 'Stacked Patrons', 'HOMECOMING', 'In Homecoming the modes add up. This one is linked pairs, in bubbles, on a split field.', on(['LILITH', 'CTHULHU', 'TECH'], [step('clear', 4, 'Clear 4 targets with all three at once.')])),
];

const BOSS_HOME: Readonly<Record<Exclude<PatronId, 'Azathoth'>, readonly [CultKey, CultId, string]>> = { LoL: ['LILITH', 'LILITH', 'Lilith'], CoC: ['CTHULHU', 'CTHULHU', 'Cthulhu'], ToT: ['TECH', 'TECH', 'The God-Machine'], CoH: ['HASTUR', 'HASTUR', 'Hastur'], TB: ['BROTHERHOOD', 'BROTHERHOOD', 'Dagon'], NN: ['NYARLATHOTEP', 'NYARLATHOTEP', 'Nyarlathotep'] };
const clear = (n: number, say = `Clear ${n} targets.`) => step('clear', n, say), watch = (n: number, say: string) => step('watch', n, say);
/** What to do about each boss rule. */
const CYCLE_STEPS: Readonly<Record<string, readonly Step[]>> = {
  'cohort-quota': [clear(6, 'Be quick: clear whole waves fast and count how they grow.')],
  'cross-cult-ledger': [clear(2, 'Clear 2 targets and look at your Blights.'), step('wrong', 1, 'Now click a wrong emoji and look at your Boons.')],
  'ambient-spill': [clear(3, 'Clear 3 targets with as few clicks as you can.')],
  'tithe-conversion': [clear(2, 'Every clear takes one temporary Blight off the list.'), step('wrong', 1, 'A wrong click adds one that stays.')],
  'bubble-accretion': [watch(3, 'Wait, and the bubble gets thicker.'), clear(2, 'Now pop your way through 2 of them.')],
  'spiral-undertow': [watch(5, 'Follow one emoji. At the edge it comes back on the other side.'), clear(2)],
  'tidal-sweep': [watch(8, 'A faint lane shows where the coral will be. Do not click on it.'), clear(2, 'Clear 2 targets between sweeps.')],
  'held-pressure': [clear(3, 'A ring around the target means press and hold until it fills.')],
  'peppering-squids': [watch(8, 'Squids drop as lines of coral.'), clear(2, 'Clear 2 targets without a wrong click.')],
  'monochro-manic': [clear(3, 'Everything looks alike. Check the small details.')],
  'scan-strobe': [watch(5, 'The scanner blinks in Morse code. Read it in the gaps.'), clear(2)],
  'the-sun': [watch(9, 'Keep your cursor or finger ring out of the turning beam.'), clear(1, 'Clear a target.')],
  'clock-skew': [watch(6, 'Watch the target timer speed up and slow down.'), clear(2)],
  'pin-cycle': [watch(9, 'One part of the field is locked. Drag its bar across to open it early.'), clear(2, 'Clear 2 targets between pins.')],
  'inverted-spotlight': [step('hover', 1, 'Rest your cursor or finger on one of the outliers until it flips.'), clear(3, 'Click the flipped one first, then the others.')],
  'category-ladder': [clear(3, 'The closer an emoji matches the clue, the less likely it is the target.')],
  'decoy-inversion': [clear(3, 'Click the one that would normally be the trap.')],
  'tethered-arrows': [clear(2, 'Drag the arrow onto its target. Then the target can be clicked.')],
  'collapse-bloom': [clear(3, 'Wait until the target grows back, then click its middle.')],
  'ambush-targets': [clear(3, 'Targets hide among the others. Look for the green rings.')],
  'circle-hex-agon': [step('pinball', 4, 'Plus is minus. Hit 4 things and watch the points.')],
  'rule-flip': [watch(6, 'Do nothing. Here, letting a target go is the right move.'), step('wrong', 1, 'Now click a background emoji: it helps you.')],
  'circle-hex-again': [step('pinball', 3, 'Charms pay nothing now, but Hexes still bite. See it happen 3 times.')],
  'rule-shift': [step('chess', 2, 'Pieces move like other pieces now. Pick one up to see where it can go, and play 2 moves.')],
  weekend: [clear(4, 'Take the ones with a gold aura. Think twice about the sickly ones.')],
  tuesday: [clear(4, 'About half of these will pay nothing.')],
  thursday: [clear(3, 'Souls come faster here. A crossed-out Boon or Blight is off for a moment.')],
  monday: [step('wrong', 2, 'A clue takes 2 wrong clicks now.'), clear(1, 'Clear a target. It pays nothing.')],
  wednesday: [watch(3, 'Your lists are crossed out: those are off. Others you cannot see work in their place.'), clear(2)],
  friday: [clear(3, 'Triple Souls. Do not get hit.')],
};
const CYCLE_WITH: Readonly<Record<string, readonly string[]>> = { 'tithe-conversion': ['STEADY_HAND', 'SOUL_LEDGER', 'SOUL_TITHE', 'SOUL_TITHE'], 'held-pressure': [], 'rule-shift': ['CHESTER_S_FAVORITE_GAME'], 'circle-hex-again': [], tuesday: ['BRISK_DECAY'], thursday: ['STEADY_HAND', 'BRISK_DECAY'], monday: ['BRISK_DECAY'], wednesday: ['STEADY_HAND', 'BRISK_DECAY'], friday: ['STEADY_HAND'] };
/** The rule that lasts a whole phase, under the timed ones. */
const PHASES: readonly (readonly [Exclude<PatronId, 'Azathoth'>, 1 | 2, MechanicScene])[] = [
  ['LoL', 1, on(['LILITH'], [clear(4, 'Each target brings a Blight in ( ) and takes it along when it goes. Clear 4.')], { boss: { patrons: { LoL: 1 }, blights: 'temporary' } })],
  ['LoL', 2, on(['LILITH'], [clear(4, 'These Blights do not leave. Clear 4 targets and watch the list grow.')], { boss: { patrons: { LoL: 2 }, phase: 2, blights: 'permanent' } })],
  ['CoC', 1, on(['CTHULHU'], [watch(4, 'Watch emojis get wrapped in tentacles.'), clear(3, 'Clear 3 free targets. If your Heart gets caught, click the Heart.')], { tentacles: true, boss: { patrons: { CoC: 1 } } })],
  ['CoC', 2, on(['CTHULHU'], [watch(4, 'Coral now runs between the wrapped emojis.'), clear(3, 'Clear 3 targets without touching the coral.')], { tentacles: true, boss: { patrons: { CoC: 2 }, phase: 2 } })],
  ['ToT', 1, on(['TECH'], [clear(3, 'No color to go by. Look for the shape.')], { boss: { patrons: { ToT: 1 } } })],
  ['ToT', 2, on(['TECH'], [clear(3, 'The scanner only says left or right. Compare the two halves.')], { boss: { patrons: { ToT: 2 }, phase: 2 } })],
  ['CoH', 1, on(['HASTUR'], [clear(3, 'The scanner shows one of the group. Work out what they share, then click the odd one.')], { boss: { patrons: { CoH: 1 } } })],
  ['CoH', 2, on(['HASTUR'], [clear(2, 'The clue is gone after a second. Clear 2 targets.'), watch(9, 'Now wait for the whole field to turn over.'), clear(1, 'Clear one like this.')], { boss: { patrons: { CoH: 2 }, phase: 2 } })],
  ['TB', 1, on(['BROTHERHOOD'], [watch(4, 'The points beside the field run down.'), clear(3, 'Every target you clear adds 100.')], { boss: { patrons: { TB: 1 }, drain: 20 } })],
  ['TB', 2, on(['BROTHERHOOD'], [clear(5, 'Twice the drain. Keep clearing to stay above 0.')], { boss: { patrons: { TB: 2 }, phase: 2, drain: 40 } })],
  ['NN', 1, { cults: ['NYARLATHOTEP'], place: 'shop', steps: [step('blight', 2, 'Your 2 Blights are gone. Pick 2 new ones.')] }],
  ['NN', 2, on(['NYARLATHOTEP'], [watch(3, 'The scanner is blank. You came with Steady Hand and Brisk Decay: look at the lists now.'), step('wrong', 1, 'Guess.'), clear(1, 'Clear a target. The time it has left is your best hint: targets grow.')], { with: ['STEADY_HAND', 'BRISK_DECAY'], boss: { patrons: { NN: 2 }, phase: 2, blank: true } })],
];
const bossName = (id: string) => `BOSS_${id.toUpperCase().replace(/-/g, '_')}`;
const BOSSES: readonly Mechanic[] = (Object.keys(BOSS_HOME) as Exclude<PatronId, 'Azathoth'>[]).flatMap(patron => {
  const [home, cult] = BOSS_HOME[patron];
  return BOSS_BLUEPRINTS[patron].phases.flatMap((phase, index): Mechanic[] => {
    const at = (index + 1) as 1 | 2, whole = PHASES.find(([who, which]) => who === patron && which === at);
    return [...(whole ? [{ id: bossName(`${patron}_${at}`), name: phase.title, text: phase.rule, kind: 'BOSS' as const, home, scene: whole[2] }] : []), ...phase.cycles.map(cycle => {
      const table = cycle.id === 'circle-hex-agon' ? 'signs' as const : cycle.id === 'circle-hex-again' ? 'charms' as const : undefined, side = patron === 'TB';
      return { id: bossName(cycle.id), name: cycle.label, text: cycle.text ?? '', kind: 'BOSS' as const, home, scene: { cults: side ? [] : [cult], place: table ? 'pinball' as const : 'field' as const, steps: CYCLE_STEPS[cycle.id]!, with: CYCLE_WITH[cycle.id], boss: { cycles: [cycle.id], patrons: patron === 'CoH' ? { CoH: at } : {}, phase: at, table } } };
    })];
  });
});
const PRISON: Mechanic = { id: 'BOSS_PUZZLE_PRISON', name: 'Puzzle Prison', kind: 'BOSS', home: 'TECH', text: 'Halfway through, the God-Machine cuts the field into tiles and mixes them up.', scene: on(['TECH'], [step('puzzle', 1, 'Drag the tiles until the picture is whole again.'), clear(1, 'Clear a target.')], { puzzle: true }) };
const court = (n: number, title: string, text: string, cults: CultId[], patrons: BossSetup['patrons'], cycles: string[]): Mechanic => ({ id: `BOSS_AZATHOTH_${n}`, name: title, text, kind: 'BOSS', home: 'HOMECOMING', scene: on(cults, [clear(n === 3 ? 2 : 3, `Clear ${n === 3 ? 2 : 3} targets with ${['two', 'three', 'all six'][n - 1]} at once.`)], { boss: { patrons, cycles } }) });
const AZATHOTH: readonly Mechanic[] = [
  court(1, 'Alternating Court', 'Azathoth sends two bosses at a time. In the real fight the pair changes every 5 seconds.', ['LILITH', 'CTHULHU'], { LoL: 1, CoC: 1 }, ['cohort-quota', 'spiral-undertow']),
  court(2, 'Tri-Patron Convergence', 'Now three at a time. In the real fight they change every 10 seconds.', ['LILITH', 'CTHULHU', 'TECH'], { LoL: 1, CoC: 1, ToT: 1 }, ['cohort-quota', 'tidal-sweep', 'clock-skew']),
  court(3, 'Blind Idiot Apogee', 'All six bosses at once.', ['LILITH', 'CTHULHU', 'TECH', 'HASTUR', 'BROTHERHOOD', 'NYARLATHOTEP'], { LoL: 1, CoC: 1, ToT: 1, CoH: 1, TB: 1, NN: 1 }, ['clock-skew', 'spiral-undertow']),
];
export const MECHANICS: readonly Mechanic[] = [...MODES, ...BOSSES, PRISON, ...AZATHOTH];
export const mechanicOf = (id: string): Mechanic | undefined => MECHANICS.find(one => one.id === id);
export const mechanicOpen = (meta: MetaSave, item: Mechanic): boolean => (item.home === null || meta.cults[item.home].unlocked) && (item.id !== 'MODE_MINES' || minaOpen(meta));
