/** The 70 events: 10 for each patron and 10 for Homecoming, half of them before a round and half after one. */
import type { ModifierTier } from '../modifiers/ModifierHooks';
import type { Clue, RoundPerks, ShopPerks } from './perks';

export type EventPool = 'LILITH' | 'CTHULHU' | 'TECH' | 'HASTUR' | 'BROTHERHOOD' | 'NYARLATHOTEP' | 'HOMECOMING';
export type EventKind = 'altar' | 'choice' | 'omen';
export interface Item { readonly id: string; readonly label: string; readonly text?: string }
/** What an event can reach. The app hands one in, so an event never touches the game directly. */
export interface EventDesk {
  readonly souls: number; readonly pinball: boolean; readonly nextShop: boolean; /** The coming round is the last one. */ readonly finale: boolean;
  addSouls(n: number): void; round(perks: RoundPerks): void; shop(perks: ShopPerks): void;
  owned(kind: 'boon' | 'blight'): Item[]; worth(boon: string): number; remove(kind: 'boon' | 'blight', id: string): void;
  /** Hands over a random Boon of one of these tiers. Answers with its name. */
  gain(tiers: readonly ModifierTier[]): string; copy(boon: string): string; tierOf(kind: 'boon' | 'blight', id: string): ModifierTier;
  /** Trades one for a random other. `shift` moves the tier. */ swap(kind: 'boon' | 'blight', id: string, shift?: number): string;
  /** Others of the same tier. */ like(blight: string, count: number): Item[]; put(blight: string, instead: string): string;
  shelve(kind: 'boon' | 'blight', id: string): void; escrow(boon: string): void; guard(clue: Clue): void; foresee(): string[];
  socket(): string; charm(type?: string): string; charms(count: number): Item[]; addHex(): string; hexes(): Item[]; dropHex(id: string): void;
}
export interface Ask { readonly prompt: string; readonly count?: number; items(desk: EventDesk, picked: readonly string[]): Item[] }
export interface EventOption { readonly text: string; readonly asks?: readonly Ask[]; /** Why it cannot be taken. */ off?(desk: EventDesk): string | undefined; run(desk: EventDesk, picked: readonly string[]): string | void }
export interface EventDef { readonly id: number; readonly pool: EventPool; readonly when: 'pre' | 'post'; readonly kind: EventKind; readonly name: string; /** "nouns / verbs / adjectives" */ readonly bank: string; readonly text: string; readonly pick: number; readonly options: readonly EventOption[] }

const which = (kind: 'boon' | 'blight', prompt: string, filter: (desk: EventDesk, id: string) => boolean = () => true): Ask => ({ prompt, items: desk => desk.owned(kind).filter(item => filter(desk, item.id)) });
const none = (kind: 'boon' | 'blight', filter?: (desk: EventDesk, id: string) => boolean) => (desk: EventDesk) => desk.owned(kind).some(item => !filter || filter(desk, item.id)) ? undefined : kind === 'boon' ? 'You have no Boon for this' : 'You have no Blight';
const cost = (n: number) => (desk: EventDesk) => desk.souls < n ? `Needs ${n} Souls` : undefined;
const lastShop = (desk: EventDesk) => desk.nextShop ? undefined : 'There is no shop after this';
/* The prizes that turn up again and again. */
const souls = (n: number): EventOption => ({ text: `+${n} Souls`, run: desk => { desk.addSouls(n); return `+${n} Souls`; } });
const time = (ms: number, when: string): EventOption => ({ text: `+${ms / 1000} second${ms === 1000 ? '' : 's'} of target time ${when}`, run: desk => desk.round({ targetMs: ms }) });
const perk = (text: string, perks: RoundPerks): EventOption => ({ text, run: desk => desk.round(perks) });
const shop = (text: string, perks: ShopPerks): EventOption => ({ text, off: lastShop, run: desk => desk.shop(perks) });
const reroll = shop('1 free reroll', { rerolls: 1 }), offer = shop('+1 Boon offer in the next shop', { boons: 1 }), white = (when: string) => perk(`+1 temporary Heart ${when}`, { white: 1 });
const swapBlight: EventOption = { text: 'Swap 1 Blight for another of its tier', off: none('blight'), asks: [which('blight', 'Which Blight?')], run: (desk, [id]) => `Swapped for ${desk.swap('blight', id!)}` };
const charm: EventOption = { text: '1 random Charm', run: desk => `${desk.charm()} for your board` };
const NEXT = 'next round', NOW = 'this round';

type Row = readonly [id: number, when: 'pre' | 'post', kind: EventKind, name: string, bank: string, text: string, options: readonly EventOption[] | EventOption['run'], pick?: number, more?: Partial<EventOption>];
/** An altar or an omen has one answer. A choice asks for two. */
const pool = (name: EventPool, rows: readonly Row[]): EventDef[] => rows.map(([id, when, kind, title, bank, text, options, pick = 2, more]) => ({ id, pool: name, when, kind, name: title, bank, text,
  pick: kind === 'choice' ? pick : 1, options: typeof options === 'function' ? [{ text, run: options, ...more }] : options }));
const omen = () => undefined;

export const EVENTS: readonly EventDef[] = [
  ...pool('LILITH', [
    [1, 'pre', 'altar', 'Tithe of Flesh', 'rib tithe / parts offers / tender owed', 'Start this round with 1 fewer Heart. Gain a Rare Boon and remove 1 Blight.', (d, [id]) => { d.round({ hearts: -1 }); d.remove('blight', id!); return `Gained ${d.gain(['Rare'])}`; }, 1, { asks: [which('blight', 'Which Blight goes?')], off: none('blight') }],
    [2, 'pre', 'choice', 'Suture Ledger', 'suture needle / stitches tugs / red neat', 'Pick 2 of 3.', [time(1500, NOW), perk('Every 2nd clear pays +1 Soul this round', { secondSouls: 1 }), perk('The first 3 waves only need 1 copy cleared', { oneCopy: 3 })]],
    [3, 'pre', 'choice', 'Dower Split', 'dowry chest / divides promises / velvet halved', 'Pick 2 of 4.', [{ text: 'A random Boon, Common or Uncommon', run: d => `Gained ${d.gain(['Common', 'Uncommon'])}` }, offer, swapBlight, souls(10)]],
    [4, 'pre', 'omen', 'Spore Tithe', 'spore petal / drifts settles / pale hungry', 'The first target to expire each round costs no Heart. You get a temporary Blight until the round ends instead.', omen],
    [5, 'pre', 'omen', 'Fecund Lineage', 'daughter lineage / inherits echoes / twin restless', 'Clear both linked copies within 1 second for +1 Soul, up to 8 a round.', omen],
    [6, 'post', 'altar', 'Reclaim the Dower', 'heirloom drawer / returns forgives / folded overdue', 'Give up 1 Boon. Remove 1 Blight and get back the Boon’s full price in Souls.', (d, [boon, blight]) => { const paid = d.worth(boon!); d.remove('boon', boon!); d.remove('blight', blight!); d.addSouls(paid); return `+${paid} Souls`; }, 1, { asks: [which('boon', 'Which Boon do you give up?'), which('blight', 'Which Blight goes with it?')], off: d => none('boon')(d) ?? none('blight')(d) }],
    [7, 'post', 'choice', 'Blood Ballot', 'ballot thimble / votes drips / crimson counted', 'Pick 2 of 3.', [white(NEXT), reroll, shop('Your next Boon costs half', { half: 1 })]],
    [8, 'post', 'choice', 'Orphan Escrow', 'orphan envelope / waits signs / sealed unborn', 'Pick 2 of 4.', [souls(10), offer, time(500, NEXT), { text: 'Swap 1 Boon for a random one a tier higher', off: none('boon', (d, id) => d.tierOf('boon', id) !== 'Ancient'), asks: [which('boon', 'Which Boon moves up?', (d, id) => d.tierOf('boon', id) !== 'Ancient')], run: (d, [id]) => `Swapped for ${d.swap('boon', id!, 1)}` }]],
    [9, 'post', 'omen', 'Scar Tissue', 'scar bandage / itches remembers / silver raised', 'Every 8th clear pays +1 Soul for each Blight you hold, up to 3.', omen],
    [10, 'post', 'omen', 'Swarm Memory', 'swarm hallway / hums recalls / crowded nocturnal', 'Every 10th clear lends you a random Boon until the next 10th clear. In Lilith’s boss, the first 3 temporary Blights are also skipped.', omen],
  ]),
  ...pool('CTHULHU', [
    [11, 'pre', 'altar', 'Low-Tide Bargain', 'sandbar bucket / recedes bares / low glistening', 'This round you have 3 seconds less target time. Each clear pays +1 Soul, and your first hit on a target counts twice.', d => d.round({ targetMs: -3000, clearSouls: 1, extraPop: 1 })],
    [12, 'pre', 'choice', 'Conduit Pact', 'conduit pipe / carries gurgles / deep narrow', 'Pick 2 of 3.', [perk('Every 3rd target arrives one hit from clearing this round', { third: 1 }), perk('The first wrong click this round costs nothing', { freeWrong: 1 }), souls(8)]],
    [13, 'pre', 'choice', 'Foam Calibration', 'foam gauge / fizzes measures / soapy level', 'Pick 2 of 4.', [time(1000, NOW), perk('Popping a bubble highlights a target for 1 second this round', { popGlow: 1 }), souls(10), swapBlight]],
    [14, 'pre', 'omen', 'Brine Mist', 'mist lantern / thickens hides / briny soft', 'After each clear, every background emoji fades to half strength for 0.7 seconds.', omen],
    [15, 'pre', 'omen', 'Spiral Current', 'current rudder / circles pulls / dizzy round', 'Clears near the edge of the field pay +1 Soul, up to 5 a round.', omen],
    [16, 'post', 'altar', 'Pearl Toll', 'pearl oyster / closes glows / swallowed milky', 'Start the next round with 1 fewer Heart. Gain 30 Souls now, before the shop.', d => { d.round({ hearts: -1 }); d.addSouls(30); return '+30 Souls'; }],
    [17, 'post', 'choice', 'Shell Settlement', 'shell deed / hinges agrees / ribbed private', 'Pick 2 of 3.', [white(NEXT), shop('Take 1 fewer Blight in the next shop', { blights: -1 }), offer]],
    [18, 'post', 'choice', 'Reef Survey', 'reef compass / maps branches / charted coloured', 'Pick 2 of 4.', [perk('Scanners also show the main category next round', { mainClue: 1 }), souls(8), perk('The next round’s first 5 targets glow as they appear', { glow: 5 }), time(500, NEXT)]],
    [19, 'post', 'omen', 'Undertow Residue', 'undertow residue / drags lingers / silted slow', 'Once a round, 10 clears in a row without a mistake bring back 1 lost Heart.', omen],
    [20, 'post', 'omen', 'Coral Bloom', 'coral garden / blooms spreads / pink sharp', 'Every 8th clear, the next target arrives one hit from clearing.', omen],
  ]),
  ...pool('TECH', [
    [21, 'pre', 'altar', 'Calibration Oath', 'meter oath / drains steadies / exact sworn', 'A meter drains all round and clears refill it. Finish without it emptying for +20 Souls. Each time it empties, 1/3 of a Heart is corrupted and it refills.', d => d.round({ meter: 1 })],
    [22, 'pre', 'choice', 'Bus Routing', 'bus timetable / departs reroutes / punctual numbered', 'Pick 2 of 3.', [perk('The scanner flash lasts 0.3 seconds longer this round', { flashMs: 300 }), perk('The first wrong click costs 1 second, not a Heart', { wrongSecond: 1 }), souls(8)]],
    [23, 'pre', 'choice', 'Pin Budget', 'pin budget / allocates clicks / metal tight', 'Pick 2 of 4.', [perk('The half that holds the target lights up at each spawn this round', { halfGlow: 1 }), time(500, NOW), perk('5 fewer background emojis this round', { ambient: -5 }), souls(10)]],
    [24, 'pre', 'omen', 'Clock Desync', 'clock hiccup / skips lags / early wrong', 'Every 10 seconds, a target appears 1 second before its clue. Clear it before the clue shows for 5 Souls.', omen],
    [25, 'pre', 'omen', 'Wireframe Habit', 'wireframe habit / outlines repeats / hollow tidy', 'Every 10 clears in a row without a wrong click pay 3 Souls.', omen],
    [26, 'post', 'altar', 'Watchdog Handshake', 'watchdog handshake / barks verifies / loyal wired', 'Pay 15 Souls. Switch off 1 Blight of your choice for the next round.', (d, [id]) => { d.addSouls(-15); d.shelve('blight', id!); }, 1, { asks: [which('blight', 'Which Blight sleeps?')], off: d => cost(15)(d) ?? none('blight')(d) }],
    [27, 'post', 'choice', 'Kernel Dump', 'kernel dump / spills unpacks / raw warm', 'Pick 2 of 3.', [{ text: '+15 Souls now, and take 1 extra Blight in the next shop', run: d => { d.addSouls(15); d.shop({ blights: 1 }); return '+15 Souls'; } }, reroll, shop('Your next Boon costs 4 less', { minus: 4 })]],
    [28, 'post', 'choice', 'Checksum Split', 'checksum ribbon / adds splits / even proven', 'Pick 2 of 4.', [souls(8), { text: 'Swap 1 Blight for your pick of 3 in its tier', off: none('blight'), asks: [which('blight', 'Which Blight?'), { prompt: 'Swap it for which?', items: (d, [id]) => d.like(id!, 3) }], run: (d, [id, other]) => `Swapped for ${d.put(id!, other!)}` }, shop('One Boon in the next shop is a tier higher', { tierUp: 1 }), perk('The scanner flash lasts 0.3 seconds longer next round', { flashMs: 300 })]],
    [29, 'post', 'omen', 'Strobe Residual', 'strobe retina / burns blinks / white leftover', 'When the scanner goes blank, a faint afterimage stays for 0.4 seconds.', omen],
    [30, 'post', 'omen', 'Overclocked Bus', 'engine throttle / races overheats / frantic oiled', 'Clear a target within 2 seconds and the next one lasts 0.5 seconds longer.', omen],
  ]),
  ...pool('HASTUR', [
    [31, 'pre', 'altar', 'Masquerade Summons', 'rival glove / mimics races / gilded borrowed', 'A rival cursor hunts your targets this round, 1 second behind you. Out-clear it for +25 Souls. Lose and you start the next round with 1/3 of a Heart corrupted.', d => d.round({ rival: 1 })],
    [32, 'pre', 'choice', 'Stage Rigging', 'rope pulley / hoists creaks / offstage knotted', 'Pick 2 of 3.', [perk('Every 4th group has no decoy this round', { noDecoy: 1 }), time(1000, NOW), souls(8)]],
    [33, 'pre', 'choice', 'Gaze Framing', 'gaze frame / frames stares / unnamed centred', 'Pick 2 of 4.', [perk('1 group member is highlighted at each spawn this round', { member: 1 }), perk('Groups are 2 emojis smaller this round', { trim: 2 }), souls(10), reroll]],
    [34, 'pre', 'omen', 'Curtain Draft', 'draft curtain / sways parts / cold yellow', 'Find the odd one out within 3 seconds and the next group is 2 emojis smaller.', omen],
    [35, 'pre', 'omen', 'Inverted Stage', 'ceiling stage / tips inverts / upside-down painted', 'Once a round, a wrong click sweeps every decoy away and costs nothing.', omen],
    [36, 'post', 'altar', 'Curtain Tax', 'ticket usher / tears charges / stamped formal', 'Pay 20 Souls. Pick main, sub or color. That clue can never be hidden or scrambled for the rest of the run.', (d, [id]) => { d.addSouls(-20); d.guard(id as Clue); }, 1, { asks: [{ prompt: 'Which clue do you keep?', items: () => [{ id: 'MAIN', label: 'Main category' }, { id: 'SUB', label: 'Sub category' }, { id: 'COLOR', label: 'Color' }] }], off: cost(20) }],
    [37, 'post', 'choice', 'Mirror Verdict', 'verdict mirror / rules reflects / solemn reversed', 'Pick 2 of 3.', [souls(12), swapBlight, time(1000, NEXT)]],
    [38, 'post', 'choice', 'Mask Rack', 'mask rack / hangs chooses / spare tattered', 'Pick 2 of 4.', [white(NEXT), { text: 'Swap 1 Boon for a random one of its tier, +5 Souls', off: none('boon'), asks: [which('boon', 'Which mask?')], run: (d, [id]) => { d.addSouls(5); return `Swapped for ${d.swap('boon', id!)}`; } }, reroll, souls(8)]],
    [39, 'post', 'omen', 'Afterimage Bleed', 'afterimage stain / bleeds trails / blurred golden', 'After each clear, wrong clicks are ignored for half a second.', omen],
    [40, 'post', 'omen', 'Whispered Script', 'script prompter / whispers mouths / rehearsed faint', 'Every 5th group, the odd one out wobbles for a second. In Hastur’s boss, clues also last 0.35 seconds longer.', omen],
  ]),
  ...pool('BROTHERHOOD', [
    [41, 'pre', 'altar', 'Side-Board Wager', 'wager board / bets rattles / salted chalked', 'Score 4,000 Pinball points this round for +25 Souls. Fall short and you start the next round with 1/3 of a Heart corrupted.', d => d.round({ pinWager: 1 })],
    [42, 'pre', 'choice', 'Socket Polarity', 'socket magnet / flips clicks / polar rusted', 'Pick 2 of 3.', [{ text: '1 extra socket on your board', run: d => d.socket() }, perk('+200 Pinball points this round', { pinPoints: 200 }), souls(8)]],
    [43, 'pre', 'choice', 'Buffer Trade', 'barrel dock / trades loads / heavy bartered', 'Pick 2 of 4.', [souls(10), { text: '+1 Hex on your board and +20 Souls', run: d => { d.addSouls(20); return `${d.addHex()} is on your board. +20 Souls`; } }, charm, perk('The ball relaunches twice as fast this round', { pinFast: 1 })]],
    [44, 'pre', 'omen', 'Slag Overflow', 'slag gutter / overflows cools / molten thick', 'The first drain each round costs no Heart.', omen],
    [45, 'pre', 'omen', 'Hexed Till', 'hex till / rings turns / crooked friendly', 'Each round, 1 random Hex on your board turns friendly and pays 150 points a hit.', omen],
    [46, 'post', 'altar', 'Foundry Buffer', 'foundry apron / hammers pours / sooty glowing', 'Start the next round with 1 fewer Heart. Pick 2 of 4 Charms.', (d, ids) => { d.round({ hearts: -1 }); return `Forged ${ids.map(id => d.charm(id)).join(' and ')}`; }, 1, { asks: [{ prompt: 'Which 2 Charms?', count: 2, items: d => d.charms(4) }] }],
    [47, 'post', 'choice', 'Charter Recall', 'charter bell / recalls tolls / drowned signed', 'Pick 2 of 3.', [souls(12), charm, { text: 'Remove 1 Hex from your board', off: d => d.hexes().length ? undefined : 'Your board has no Hex', asks: [{ prompt: 'Which Hex goes?', items: d => d.hexes() }], run: (d, [id]) => d.dropHex(id!) }]],
    [48, 'post', 'choice', 'Rivet Check', 'rivet hull / checks holds / riveted damp', 'Pick 2 of 4.', [perk('+300 Pinball points next round', { pinPoints: 300 }), reroll, perk('The first drain next round relaunches at once', { pinInstant: 1 }), time(1000, NEXT)]],
    [49, 'post', 'omen', 'Rivet Tolerance', 'bolt chain / links endures / stubborn tidal', 'Every 5 Charm hits without a drain pay 1 Soul, up to 6 a round.', omen],
    [50, 'post', 'omen', 'Conduit Fatigue', 'cable eel / tires sags / frayed electric', 'Each clear adds 50 Pinball points. In Dagon’s boss, the phase 2 drain grows half as much.', omen],
  ]),
  ...pool('NYARLATHOTEP', [
    [51, 'pre', 'altar', 'Broker’s Advance', 'advance briefcase / lends smiles / prompt unread', 'Take 30 Souls now. The first target to expire this round takes 20 back.', d => { d.addSouls(30); d.round({ broker: 20 }); return '+30 Souls'; }],
    [52, 'pre', 'choice', 'Calendar Clause', 'calendar clause / postpones circles / fine-print thirteenth', 'Pick 2 of 3.', [shop('The next shop’s first 2 rerolls are free', { rerolls: 2 }), time(1000, NOW), { text: 'See the next shop’s Boons now', off: lastShop, run: d => `Next shop: ${d.foresee().join(', ')}` }]],
    [53, 'pre', 'choice', 'Broker’s Terms', 'signature fountain-pen / insists initials / generous binding', 'Pick 2 of 4.', [souls(10), perk('A random Mythic Boon for this round only', { tempMythic: 1 }), perk('Wrong clicks reveal 2 clues this round', { reveal2: 1 }), reroll]],
    [54, 'pre', 'omen', 'Loaded Dice', 'knucklebone sleeve / rolls cheats / loaded lucky', 'The first wrong click each round reveals a clue and corrupts nothing.', omen],
    [55, 'pre', 'omen', 'Shifting Calendar', 'weekday weathervane / shifts swaps / borrowed odd', 'On odd rounds, the first 10 clears pay +1 Soul. Before even rounds, Boons cost 2 less.', omen],
    [56, 'post', 'altar', 'Blind Escrow', 'escrow blindfold / locks doubles / trusting dark', 'Lock 1 Boon away for the next round. It comes back with a random Boon of the same tier.', (d, [id]) => d.escrow(id!), 1, { asks: [which('boon', 'Which Boon do you lock away?')], off: d => none('boon')(d) ?? (d.finale ? 'There is no round after the next one' : undefined) }],
    [57, 'post', 'choice', 'Tithe Settlement', 'settlement envelope / settles splits / discreet round', 'Pick 2 of 3.', [souls(12), swapBlight, offer]],
    [58, 'post', 'choice', 'Market Hedge', 'hedge stall / hedges sprouts / trimmed cautious', 'Pick 2 of 4.', [perk('Next round you lose at most 1 Heart every 3 seconds', { guard: 1 }), souls(10), { text: 'Sell 1 Boon for its full price', off: none('boon'), asks: [which('boon', 'Which Boon do you sell?')], run: (d, [id]) => { const paid = d.worth(id!); d.remove('boon', id!); d.addSouls(paid); return `+${paid} Souls`; } }, reroll]],
    [59, 'post', 'omen', 'Midnight Reroll', 'midnight clockface / chimes reshuffles / late expensive', 'Your first reroll in each shop always shows 1 Boon a tier higher.', omen],
    [60, 'post', 'omen', 'Broker’s Debt', 'debt handkerchief / compounds forgives / polite endless', 'Each Blight you take in a shop pays 2 Souls.', omen],
  ]),
  ...pool('HOMECOMING', [
    [61, 'pre', 'altar', 'Red Convergence', 'convergence doorway / gathers reddens / scarlet crowded', 'Start this round with 1 fewer Heart. Gain 25 Souls and +1.5 seconds of target time this round.', d => { d.round({ hearts: -1, targetMs: 1500 }); d.addSouls(25); return '+25 Souls'; }],
    [62, 'pre', 'choice', 'Trench & Bus', 'trench bus / idles descends / flooded late', 'Pick 2 of 3.', [time(500, NOW), perk('The boss’s rules wait 8 seconds this round', { bossWait: 8000 }), souls(10)]],
    [63, 'pre', 'choice', 'Convergence Split', 'crossroads fork / forks merges / shared divided', 'Pick 2 of 4.', [souls(12), swapBlight, perk('A random Rare Boon for this round only', { tempRare: 1 }), white(NOW)]],
    [64, 'pre', 'omen', 'Blank Script', 'page silence / erases pauses / blank unspoken', 'The first boss trick each round is skipped. Popups count.', omen],
    [65, 'pre', 'omen', 'Apogee Resonance', 'apogee tuning-fork / resonates peaks / distant ringing', 'One mistake can never cost more than 1 Heart, in Homecoming and against Azathoth.', omen],
    [66, 'post', 'altar', 'High-Mains Covenant', 'covenant fusebox / hums binds / live holy', 'Pay 30 Souls. Remove 1 Blight and take 1 fewer in the next shop.', (d, [id]) => { d.addSouls(-30); d.remove('blight', id!); d.shop({ blights: -1 }); }, 1, { asks: [which('blight', 'Which Blight goes?')], off: d => cost(30)(d) ?? none('blight')(d) }],
    [67, 'post', 'choice', 'Crawling Bill', 'bill staircase / crawls totals / folded thousandfold', 'Pick 2 of 3.', [souls(15), perk('The next boss’s tricks come half as often', { bossHalf: 1 }), time(500, NEXT)]],
    [68, 'post', 'choice', 'Finale Audit', 'finale auditor / counts applauds / final itemised', 'Pick 2 of 4.', [souls(12), { text: 'Copy 1 Boon you own, up to Rare', off: none('boon', (d, id) => ['Common', 'Uncommon', 'Rare'].includes(d.tierOf('boon', id))), asks: [which('boon', 'Which Boon?', (d, id) => ['Common', 'Uncommon', 'Rare'].includes(d.tierOf('boon', id)))], run: (d, [id]) => d.copy(id!) }, swapBlight, white(NEXT)]],
    [69, 'post', 'omen', 'Crawling Inventory', 'satchel moth / rummages multiplies / stuffed wriggling', 'At the start of each round, 1 random Boon you own counts as 1 extra copy.', omen],
    [70, 'post', 'omen', 'Last Rites', 'candle threshold / dims welcomes / last homeward', 'Each Homecoming round starts with 5 seconds already gone. Azathoth starts with 10 gone.', omen],
  ]),
];
export const eventById = (id: number | undefined): EventDef | undefined => EVENTS.find(event => event.id === id);
/** Omens turn up early, so each one has rounds left to matter in. */
export const OMENS_UNTIL = 3;
/** Enough answers for what it asks. */
export const playable = (event: EventDef, desk: EventDesk): boolean => event.options.filter(option => !option.off?.(desk)).length >= event.pick;
export function drawEvent(pool: EventPool, when: 'pre' | 'post', round: number, seen: readonly number[], desk: EventDesk, random: () => number): EventDef | undefined {
  const open = EVENTS.filter(event => event.pool === pool && event.when === when && !seen.includes(event.id) && (event.kind !== 'omen' || round <= OMENS_UNTIL) && playable(event, desk));
  return open[Math.floor(random() * open.length)];
}
