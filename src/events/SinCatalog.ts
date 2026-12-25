/** Draevilth: seven sins for each patron, and seven for Homecoming. Level N plays with the first N. */
import type { CultKey } from '../meta/progress';

export const SIN_NAMES = ['Pride', 'Envy', 'Wrath', 'Sloth', 'Gluttony', 'Lust', 'Depression'] as const;
export type SinNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type SinKey = `${CultKey}${SinNumber}`;
export interface SinDef { readonly key: SinKey; readonly sin: string; readonly name: string; readonly text: string }
const TEXTS: Readonly<Record<CultKey, readonly (readonly [string, string])[]>> = {
  LILITH: [
    ['Gilded Lineage', 'One copy in each linked pair is crowned Firstborn. Click it first: clicking the other one wastes the click and takes 0.5 seconds off the target timer.'],
    ['Second Shadow', 'Every third target brings a phantom twin that shares its tags. It is slightly see-through. Clicking it gives you a Blight until the round ends.'],
    ['Blood Tithe', 'Letting a linked pair escape also corrupts 1/3 of a Heart. The corruption never takes a second Heart by itself.'],
    ['Stale Afterbirth', 'Click grace after a clear is halved, and the second copy of each pair takes 0.6 seconds to appear.'],
    ['All-Consuming Dower', 'Boons cost 20% more for each Boon you own, and every shop asks for 1 extra Blight unless you pay 15 Souls to sate the altar.'],
    ['Bonded Appetite', 'Clearing one copy pulls the other toward your cursor or finger ring. If it lands on another emoji, the two swap places.'],
    ['Hollow Cradle', 'Target time is 10% shorter, the first 3 clears of each round pay no Souls, and events cannot give you Hearts.'],
  ],
  CTHULHU: [
    ['Crowned Shell', 'The first hit on a bubble never pops it, whatever Boons you have.'],
    ['Rival Tide', 'Other emojis near the target wear false bubbles. Hover one, or click it once, and it bursts.'],
    ['Pressure Spike', 'A wrong click also takes 0.5 seconds off the target timer.'],
    ['Dead Water', 'After each hit, a bubbled target cannot be clicked for 0.35 seconds.'],
    ['Bloated Reef', 'With more than 25 Souls, every wave brings one more falsely bubbled emoji. Paid Boon rerolls cost 4 more Souls.'],
    ['Clinging Undertow', 'In the boss’s second phase, coral ties the target to its two nearest neighbours and drags them all toward the middle.'],
    ['Sunken Weight', 'Targets are 10% smaller, and dark for their first 1.5 seconds. Losing a Heart dims the scanner for the rest of the round.'],
  ],
  TECH: [
    ['Checksum Purity', 'A clear made more than 1 second after the scanner flash ends pays nothing extra from Boons or Omens.'],
    ['Mirrored Bus', 'Every 4 seconds, an emoji on the wrong half lights up for 0.6 seconds as if it were the target.'],
    ['Watchdog Snap', 'Letting a target escape locks your cursor for 0.75 seconds and takes 0.4 seconds off the next one.'],
    ['Baud Throttle', 'Scanner flashes come 0.3 seconds later, and targets grow in jerks.'],
    ['Over-Allocated Ledger', 'Leave a shop with Souls to spend, and every Boon left on the shelf becomes one more background emoji next round, up to 6.'],
    ['Magnetic Sector', 'Click within 120 px of a dividing line and the next targets appear bunched toward it.'],
    ['Dead Clock', 'Rounds pay no Souls at the end, and the scanner goes dark for 1 second in every 10.'],
  ],
  HASTUR: [
    ['Lead Billing', 'The odd one out starts in the middle of its group, then trades places with another after 1.2 seconds.'],
    ['Understudy', 'Each group gets one more decoy, in the odd one out’s color but from another subcategory.'],
    ['Mask Tear', 'A wrong click blanks the scanner for 1.5 seconds and smears the middle of the group.'],
    ['Curtain Drag', 'The scanner shows its clues one at a time: main, then subcategory, then color, 0.25 seconds apart.'],
    ['Ticket Scalper', 'Everything costs 25% more until you leave one shop without buying a Boon. Taking Blights never pays Souls.'],
    ['Spotlight Obsession', 'The rest of the group drifts slowly after your cursor or finger ring.'],
    ['Empty House', 'Hint arrows, rings and glows are gone. Souls earned in a round you finish on 1 Heart do not count for XP.'],
  ],
  BROTHERHOOD: [
    ['House Edge', 'The table starts you with 100 fewer points, and gives you 300 back instead of 400 when they run out.'],
    ['Crooked Socket', 'One Charm on your board scores like one of your Hexes until you hit it once.'],
    ['Double Drain', 'Once you lose a ball, points drain 25% faster for the rest of the round.'],
    ['Heavy Ball', 'The next ball takes 0.75 seconds longer to launch, and the flippers swing slower.'],
    ['Sunken Purse', 'For every 500 points left when a round ends, Boons cost 2 more Souls, up to 10, and the next round starts with one extra Hex.'],
    ['Tidal Pull', 'Losing a ball shakes the edge of the main field.'],
    ['Rusted Hull', 'Charms pay 25% less. Finish a round with 0 points and the next one starts with 1/3 of a Heart corrupted.'],
  ],
  NYARLATHOTEP: [
    ['Fool’s Guarantee', 'Every shop shows only Common and Uncommon Boons until you buy or reroll once.'],
    ['Mirror Stall', 'One Boon on the shelf is a fake of one you own. Its name is printed backwards. Buying it gives you a Blight instead.'],
    ['Auditor’s Cut', 'A wrong click corrupts 1/3 of a Heart more, at most once every 10 seconds, and no longer reveals a clue.'],
    ['Late Delivery', 'Shops open with one Boon missing until you reroll, and the boss’s Tuesday, Wednesday and Thursday last 1 second longer.'],
    ['Infinite Interest', 'Walk into a shop with more than 30 Souls and Nyarlathotep takes 20%, up to 15. Blight Bargain gives no discounts.'],
    ['Loaded Invitation', 'The Blights on offer glow, and trade places every 3 seconds.'],
    ['Flat Market', 'Refunds pay half, Down Payment gives back no Heart, and a run that does not win earns no XP.'],
  ],
  HOMECOMING: [
    ['Sovereign Gauntlet', 'Targets last 0.5 seconds less, but never under 4, and every patron opens with 2 cycles at once.'],
    ['Borrowed Sins', 'Each round borrows a Pride or an Envy from another patron.'],
    ['Overdrive Cascade', 'Patrons play their tricks 15% more often.'],
    ['Weary Pilgrimage', 'Click grace after a clear is halved.'],
    ['The Last Banquet', 'Taking what an event offers costs 10 Souls. Turning it down makes a Blight of every 20 Souls you hold, up to 3, until the next round ends.'],
    ['Sixfold Gravity', 'All six patrons crowd the field at once in the second phase and against Azathoth.'],
    ['Apogee Eclipse', 'Azathoth starts 10 seconds in, his last phase takes away 1 maximum Heart, and only beating him earns XP.'],
  ],
};
export const SINS = Object.fromEntries((Object.keys(TEXTS) as CultKey[]).map(cult => [cult, TEXTS[cult].map(([name, text], index) => ({ key: `${cult}${index + 1}` as SinKey, sin: SIN_NAMES[index]!, name, text }))])) as unknown as Readonly<Record<CultKey, readonly SinDef[]>>;
export const sinByKey = (key: SinKey): SinDef | undefined => Object.values(SINS).flat().find(item => item.key === key);
/** The sins of others that Homecoming's Envy can borrow. Each only turns up where it has something to act on; the two that live in shops stay home. */
export function borrowable(focus: CultKey, stack: readonly CultKey[]): SinKey[] {
  const needs: readonly (readonly [SinKey, CultKey | null])[] = [['LILITH1', 'LILITH'], ['LILITH2', null], ['CTHULHU1', 'CTHULHU'], ['CTHULHU2', null], ['TECH1', null], ['TECH2', 'TECH'], ['HASTUR1', 'HASTUR'], ['HASTUR2', 'HASTUR'], ['BROTHERHOOD1', 'BROTHERHOOD'], ['BROTHERHOOD2', 'BROTHERHOOD']];
  return needs.filter(([key, need]) => key.slice(0, -1) !== focus && (!need || stack.includes(need))).map(([key]) => key);
}
