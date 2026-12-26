/** What the patrons say from the scanner, and what Nyarl says from behind the counter. Edit the words here.
 *  All of it is PLACEHOLDER text. Each list can be as long as you like; one line is picked per round. */
import type { GameState } from '../core/GameStateMachine';
import type { PatronKey } from '../meta/progress';

export type PortraitKey = PatronKey | 'AZATHOTH';
/** Being looked at in the menu, a shop, a round, a round on the last Heart, a boss, and the two endings. */
export type PatronMood = 'greet' | 'shop' | 'round' | 'danger' | 'boss' | 'won' | 'lost';

export const portraitSrc = (key: PortraitKey): string => `/assets/story/patron-${key.toLowerCase()}.svg`;
export const NYARL_SHOP_ART = '/assets/story/nyarl-shop.svg';

export const PATRON_LINES: Readonly<Record<PortraitKey, Readonly<Record<PatronMood, readonly string[]>>>> = {
  LILITH: {
    greet: ['There you are. Are you staying this time?', 'Wipe your feet. The little ones are sleeping.'],
    shop: ['Buy something warm, dear.', 'Take your time. They will still be here.'],
    round: ['Look closely. A mother always knows which one is wrong.', 'Gently, now. They copy everything you do.'],
    danger: ['You are bleeding on the crib, dear.', 'One Heart left. Hold my hand.'],
    boss: ['Come to me, then.', 'You wanted to meet the mother.'],
    won: ['I am so proud of you.', 'Go on. Before I change my mind.'],
    lost: ['Shh. It is only bedtime.', 'You will like it in here.'],
  },
  CTHULHU: {
    greet: ['Hiii. Oh my god, you came back.', 'I saved you a spot. It is slightly damp.'],
    shop: ['Get the cute one. Trust me.', 'Treat yourself, you nearly drowned.'],
    round: ['Bubbles are just rude if you think about it.', 'You are doing amazing, sweetie.'],
    danger: ['Um, you are leaking.', 'Do not cry. You will add to the water.'],
    boss: ['Do not take this personally.', 'I got up for this. Be impressed.'],
    won: ['Okay, that was actually iconic.', 'Text me when you reach the surface.'],
    lost: ['Aww. Sink pretty.', 'We can still be friends down here.'],
  },
  TECH: {
    greet: ['USER DETECTED. SMILE FOR YOUR BADGE.', 'YOU HAVE BEEN AWAY FOR TOO LONG.'],
    shop: ['PURCHASES IMPROVE YOU.', 'YOUR SESSION WILL NOT EXPIRE. EVER.'],
    round: ['FIND THE ERROR. DO NOT BE THE ERROR.', 'YOUR CLICKS ARE BEING RECORDED FOR QUALITY.'],
    danger: ['WARNING: LOW HEART. PLEASE INSERT HEART.', 'BACKING UP USER. JUST IN CASE.'],
    boss: ['UPDATE REQUIRED. DO NOT TURN YOURSELF OFF.', 'YOU ARE NOW TALKING TO THE MANAGER.'],
    won: ['UNEXPECTED RESULT. SAVING ANYWAY.', 'YOU MAY KEEP YOUR DIFFERENCES.'],
    lost: ['USER HAS STOPPED RESPONDING.', 'THANK YOU FOR YOUR DATA.'],
  },
  HASTUR: {
    greet: ['Your seat is in the front row.', 'Have you read the play? No? Good.'],
    shop: ['Choose your costume.', 'There is an interval. Do not leave the building.'],
    round: ['One of them has forgotten its lines.', 'Watch the ones who are not clapping.'],
    danger: ['How dramatic. Do go on.', 'The hero always bleeds in this scene.'],
    boss: ['Now I will play myself.', 'Look up. Or is it down?'],
    won: ['Bravo. An ending I did not write.', 'Take a bow. Take two.'],
    lost: ['Curtain.', 'You were always in the cast.'],
  },
  BROTHERHOOD: {
    greet: ['Welcome, brother. Got any quarters?', 'We were just talking about you. And fish.'],
    shop: ['Buy the shiny ball. The deep likes the shiny ball.', 'Funds go to the boat.'],
    round: ['Keep one eye on the table, brother.', 'Do not tilt it. He can feel that.'],
    danger: ['Brother, you are looking a bit pale. And wet.', 'Last ball. Make it holy.'],
    boss: ['He is at the table. Everyone act normal.', 'Praise Dagon. Mind the glass.'],
    won: ['Extra ball! Extra ball!', 'We will sing about this. Badly.'],
    lost: ['Down the drain, brother.', 'He has your quarter now.'],
  },
  NYARLATHOTEP: {
    greet: ['Mm. Customer.', 'You again. Bring snacks next time.'],
    shop: ['I am on my break. I am always on my break.', 'Everything is full price. Especially the discounts.'],
    round: ['It is the one I am looking at.', 'I know which one it is. I am not telling.'],
    danger: ['Do not die on the carpet.', 'I could help. I will not, but I could.'],
    boss: ['Ugh. Fine. I am standing up.', 'I liked you better as a customer.'],
    won: ['Rude. Well done, but rude.', 'Take a mint on your way out.'],
    lost: ['No refunds.', 'You are warm. Stay there.'],
  },
  AZATHOTH: {
    greet: ['. . .', 'It is asleep. Whisper.'],
    shop: ['. . .', 'It dreams about shopping.'],
    round: ['Something is dreaming you.', 'Do not wake it all the way.'],
    danger: ['It is dreaming that you lose.', 'The dream is getting thin.'],
    boss: ['An eye opens. It is too large to look back at.', 'It does not know that you are here. Yet.'],
    won: ['It rolls over. You get to stay.', 'Sleep well.'],
    lost: ['It woke up.', '. . .'],
  },
};
export const NYARL_SHOP_LINES: readonly string[] = [
  'Pick something. Or do not. I am comfortable.',
  'If you touch the tentacles, you have bought them.',
  'The Blights are free. You are welcome.',
  'I would get up and help you, but look at me.',
  'That one is cursed. So is that one. Good taste.',
  'Leave the Souls in the bowl.',
];

/** One line from a list, the same one for the whole of a round. */
export function lineFor(lines: readonly string[], seed: string): string {
  let hash = 7;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return lines[hash % lines.length] ?? '';
}
export function patronMood(phase: GameState, status: string, hearts: number): PatronMood {
  if (phase === 'GOOD_END' || phase === 'TRUE_GOOD_END') return 'won';
  if (phase === 'BAD_END' || phase === 'TRUE_BAD_END' || status === 'BAD_END') return 'lost';
  if (phase === 'TITLE' || phase === 'CULT_SELECT') return 'greet';
  if (status === 'ACTIVE') return hearts <= 1 ? 'danger' : phase === 'BOSS_ACTIVE' || phase === 'GAUNTLET_ROUND' || phase === 'AZATHOTH' ? 'boss' : 'round';
  return phase === 'AZATHOTH' ? 'boss' : 'shop';
}
