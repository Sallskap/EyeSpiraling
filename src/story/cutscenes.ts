/** Every cutscene in EyeSpiraling. Edit the words here.
 *
 *  All of it is PLACEHOLDER text. A cutscene is a list of panels, clicked through one at a time, so adding a panel is
 *  adding a line to its list. `{name}` becomes the name the player chose. `art` is any picture under public/; without
 *  one, the panel shows the portrait of whoever is speaking on a blank stage. */
import type { CultKey } from '../meta/progress';
import type { PortraitKey } from './patronLines';

export interface CutscenePanel { readonly text: string; readonly speaker?: string; readonly portrait?: PortraitKey; readonly art?: string }
export interface Cutscene { readonly id: string; readonly panels: readonly CutscenePanel[] }
/** Before a ritual is first begun, on the way into its boss, and its two endings. */
export type RitualBeat = 'open' | 'boss' | 'good' | 'bad';

export const BLANK_STAGE = '/assets/story/stage.svg';

const NAMING: Readonly<Record<'before' | 'after', readonly CutscenePanel[]>> = {
  before: [{ text: 'You wake on a cold floor. Something in the dark is trying to remember what to call you.' }],
  after: [{ text: '“{name}.” The dark says it twice, to be sure. Then, one by one, the eyes on the walls open.' }],
};

const RITUALS: Readonly<Record<CultKey, Readonly<Record<RitualBeat, readonly CutscenePanel[]>>>> = {
  LILITH: {
    open: [{ speaker: 'Lilith', portrait: 'LILITH', text: 'Come in, {name}. Everything in this room is my child. Try not to step on any.' }],
    boss: [{ speaker: 'Lilith', portrait: 'LILITH', text: 'You have been so gentle with them. Let us see if you are as gentle with me.' }],
    good: [{ speaker: 'Lilith', portrait: 'LILITH', text: 'The nursery goes quiet. She tucks the last of them in and leaves the door open for you.' }],
    bad: [{ speaker: 'Lilith', portrait: 'LILITH', text: 'Hush now, {name}. There is always room for one more in here.' }],
  },
  CTHULHU: {
    open: [{ speaker: 'Cthulhu', portrait: 'CTHULHU', text: 'The floor is wet. A very large voice asks if you like its nails.' }],
    boss: [{ speaker: 'Cthulhu', portrait: 'CTHULHU', text: 'Okay, {name}. I am fully awake now, and I did my hair for this.' }],
    good: [{ speaker: 'Cthulhu', portrait: 'CTHULHU', text: 'The tide goes out giggling. It leaves you a shell with your name painted on it.' }],
    bad: [{ speaker: 'Cthulhu', portrait: 'CTHULHU', text: 'You sink slowly. It is warm down here, and everyone is so nice to you.' }],
  },
  TECH: {
    open: [{ speaker: 'The God-Machine', portrait: 'TECH', text: 'USER {name} FOUND. PLEASE HOLD STILL WHILE WE COMPARE YOU WITH THE ORIGINAL.' }],
    boss: [{ speaker: 'The God-Machine', portrait: 'TECH', text: 'DIFFERENCES FOUND: ONE. IT IS YOU. BEGINNING CORRECTION.' }],
    good: [{ speaker: 'The God-Machine', portrait: 'TECH', text: 'The fans slow down. One green light stays on, and it seems pleased.' }],
    bad: [{ speaker: 'The God-Machine', portrait: 'TECH', text: 'CORRECTION COMPLETE. THANK YOU, {name}. YOU MATCH NOW.' }],
  },
  HASTUR: {
    open: [{ speaker: 'Hastur', portrait: 'HASTUR', text: 'The curtain is already up. One face in the crowd is not wearing a mask.' }],
    boss: [{ speaker: 'Hastur', portrait: 'HASTUR', text: 'Act two, {name}. The stage turns over, and the audience stays where it is.' }],
    good: [{ speaker: 'Hastur', portrait: 'HASTUR', text: 'The King in Yellow bows first. Nobody in the theatre has ever seen that before.' }],
    bad: [{ speaker: 'Hastur', portrait: 'HASTUR', text: 'Applause. You try to take off the mask, and find that you never put one on.' }],
  },
  BROTHERHOOD: {
    open: [{ speaker: 'The Brotherhood', portrait: 'BROTHERHOOD', text: 'Robed men make room for you at the pinball table. Nobody mentions the smell of fish.' }],
    boss: [{ speaker: 'Dagon', portrait: 'BROTHERHOOD', text: 'The table fills with seawater. Something below it puts in a coin.' }],
    good: [{ speaker: 'The Brotherhood', portrait: 'BROTHERHOOD', text: 'High score. The brothers carve {name} into the cabinet and row you home.' }],
    bad: [{ speaker: 'Dagon', portrait: 'BROTHERHOOD', text: 'The ball goes down the drain. After a moment, so do you.' }],
  },
  NYARLATHOTEP: {
    open: [{ speaker: 'Nyarlathotep', portrait: 'NYARLATHOTEP', text: 'Oh, it is you. I closed the shop early for this. Do not make me regret getting up.' }],
    boss: [{ speaker: 'Nyarlathotep', portrait: 'NYARLATHOTEP', text: 'Empty your pockets, {name}. I want to watch you do this with nothing.' }],
    good: [{ speaker: 'Nyarlathotep', portrait: 'NYARLATHOTEP', text: 'He yawns with all of his mouths. “Fine. You win. Turn the sign over when you go.”' }],
    bad: [{ speaker: 'Nyarlathotep', portrait: 'NYARLATHOTEP', text: 'No refunds, {name}. He curls up on what is left of you and goes back to sleep.' }],
  },
  HOMECOMING: {
    open: [{ text: 'Six chairs are taken at a very long table. The seventh has your name on it, {name}.' }],
    boss: [{ speaker: 'Azathoth', portrait: 'AZATHOTH', text: 'The table stops talking. At the far end, something that has never been awake turns over.' }],
    good: [{ text: 'You close the door behind you softly. Everything goes on dreaming, and you go home.' }],
    bad: [{ speaker: 'Azathoth', portrait: 'AZATHOTH', text: 'For one second it is awake, and it looks at you, {name}. Then there is no room, and no you.' }],
  },
};

export const namingScene = (when: 'before' | 'after'): Cutscene => ({ id: `NAME.${when}`, panels: NAMING[when] });
export const ritualScene = (cult: CultKey, beat: RitualBeat): Cutscene => ({ id: `${cult}.${beat}`, panels: RITUALS[cult][beat] });
/** The words of a panel, with the player's own name in them. */
export const panelText = (panel: CutscenePanel, name: string | null | undefined): string => panel.text.replaceAll('{name}', name || 'you');
