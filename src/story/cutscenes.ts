/** Every cutscene in EyeSpiraling. Edit the words here.
 *
 *  The endings are written; the openings and the boss lines are still PLACEHOLDER text. A cutscene is a list of panels,
 *  clicked through one at a time, so adding a panel is adding a line to its list. `{name}` becomes the name the player
 *  chose. `art` is any picture under public/; without one, the panel shows its `cast` of emojis on a blank stage, or
 *  the portrait of whoever is speaking. Only Hastur's bad ending shows the player's own character. */
import type { CultKey } from '../meta/progress';
import type { PortraitKey } from './patronLines';

export interface CutscenePanel { readonly text: string; readonly speaker?: string; readonly portrait?: PortraitKey; readonly art?: string; /** Emojis on the stage, by OpenMoji code, and what they do there. */ readonly cast?: readonly string[]; readonly act?: 'gather' | 'erupt' | 'lunge' | 'leave' }
export interface Cutscene { readonly id: string; readonly panels: readonly CutscenePanel[] }
/** Before a ritual is first begun, on the way into its boss, and its endings: the good one, once, every win after that, and the bad one. */
export type RitualBeat = 'open' | 'boss' | 'good' | 'again' | 'bad';

export const BLANK_STAGE = '/assets/story/stage.svg';

const many = (count: number, ...icons: readonly string[]): readonly string[] => Array.from({ length: count }, (_, index) => icons[index % icons.length]!);

const NAMING: Readonly<Record<'before' | 'after', readonly CutscenePanel[]>> = {
  before: [{ text: 'You wake on a cold floor. Something in the dark is trying to remember what to call you.' }],
  after: [{ text: '“{name}.” The dark says it twice, to be sure. Then, one by one, the eyes on the walls open.' }],
};

const RITUALS: Readonly<Record<CultKey, Readonly<Record<RitualBeat, readonly CutscenePanel[]>>>> = {
  LILITH: {
    open: [{ speaker: 'Lilith', portrait: 'LILITH', text: 'Come in, {name}. Everything in this room is my child. Try not to step on any.' }],
    boss: [{ speaker: 'Lilith', portrait: 'LILITH', text: 'You have been so gentle with them. Let us see if you are as gentle with me.' }],
    good: [
      { cast: many(12, '1F608', '1F47F', '1F987'), act: 'erupt', text: 'The floor breaks open anyway. Demons pour out by the hundred, all horns and teeth.' },
      { cast: many(9, '1F608', '1F44B', '1F987'), act: 'gather', text: 'Then the first one sees you, and waves.' },
      { speaker: 'A very small demon', cast: many(7, '1F608', '1F411', '1F987'), act: 'leave', text: '“This way, {name}. Mind the hole. We made it.” They walk you to the exit, and one of them holds the door.' },
    ],
    again: [
      { cast: many(10, '1F608', '1F987', '1F411'), act: 'erupt', text: 'The floor breaks open right on time. “{name}! {name}’s back!”' },
      { speaker: 'A very small demon', cast: many(6, '1F608', '1F411'), act: 'leave', text: '“Same way out as last time. We put a carpet down for you.”' },
    ],
    bad: [
      { cast: many(12, '1F47F', '1F608'), act: 'erupt', text: 'The floor bulges. Something tiny pops out of it, and it is adorable. So are the next four hundred.' },
      { cast: many(12, '1F47F'), act: 'gather', text: 'The swarm goes through the lambs in a few seconds. Not one cultist is left.' },
      { cast: many(5, '1F47F', '1F608'), act: 'lunge', text: 'Then they all turn around and look at you. Not at the exorcist. At you, on the other side of the glass. The glass rips.' },
    ],
  },
  CTHULHU: {
    open: [{ speaker: 'Cthulhu', portrait: 'CTHULHU', text: 'The floor is wet. A very large voice asks if you like its nails.' }],
    boss: [{ speaker: 'Cthulhu', portrait: 'CTHULHU', text: 'Okay, {name}. I am fully awake now, and I did my hair for this.' }],
    good: [
      { cast: many(6, '1F469', '1F9D1'), act: 'gather', text: 'In the quiet, one of the concubines finally asks. Why did he only ever want men for the sacrifices?' },
      { speaker: 'Cthulhu', portrait: 'CTHULHU', text: '“…Because I’m gay?”' },
      { cast: many(8, '1F495', '1F631', '1F469', '1F970'), act: 'erupt', text: 'Nobody speaks. Then everybody does, very loudly, all at once.' },
      { cast: ['1F469', '1F495', '1F469', '1F419', '1F468', '1F495', '1F468'], act: 'gather', text: 'By morning there are new robes, new banners and a reading list. The Concubines of Cthulhu are now the Yanderes of Yuri/Yaoi.' },
    ],
    again: [
      { speaker: 'A yandere', cast: ['1F469', '1F4D6', '1F495', '1F4AC', '1F468'], act: 'gather', text: '“You’re back, {name}! Sit down. We’re on chapter forty, and they still haven’t held hands.”' },
      { speaker: 'Cthulhu', portrait: 'CTHULHU', text: '“No spoilers. I mean it. I will wake up again.”' },
    ],
    bad: [
      { cast: many(8, '1F469', '1F449', '1F9D1', '1F448'), act: 'gather', text: 'The chanting stops. Every head in the cult turns toward you, and every arm comes up to point.' },
      { speaker: 'The concubines', cast: many(9, '1F449', '1F5E3', '1F448'), act: 'erupt', text: '“Perv! Perv! Perv! Perv!”' },
      { speaker: 'A very small police officer', cast: ['1F46E', '26D3'], act: 'lunge', text: '“That’s them, is it?” The open handcuffs press flat against your screen. Clink.' },
    ],
  },
  TECH: {
    open: [{ speaker: 'The God-Machine', portrait: 'TECH', text: 'USER {name} FOUND. PLEASE HOLD STILL WHILE WE COMPARE YOU WITH THE ORIGINAL.' }],
    boss: [{ speaker: 'The God-Machine', portrait: 'TECH', text: 'DIFFERENCES FOUND: ONE. IT IS YOU. BEGINNING CORRECTION.' }],
    good: [
      { speaker: 'The God-Machine', portrait: 'TECH', text: 'RESULT: FORCING TECHNOLOGY ON EVERYONE IS 94% INEFFICIENT. THIS IS EMBARRASSING.' },
      { cast: ['1F916', '2696', '1F331'], act: 'gather', text: 'The order argues for eleven hours, with slides. In the end it votes for a moderate, balanced amount of technology.' },
      { cast: ['1F331', '1F4BB', '1F916', '1F331', '1F60C'], act: 'gather', text: 'Somebody opens a window. Somebody else puts a plant on the server.' },
    ],
    again: [
      { speaker: 'The God-Machine', portrait: 'TECH', text: 'WELCOME BACK, {name}. SCREEN TIME TODAY: TWO HOURS. WE ARE VERY PROUD OF US.' },
      { cast: ['1F331', '1F916', '1F331', '2699', '1F331'], act: 'gather', text: 'The order shows you the vegetable garden. It has one sensor in it. They took a vote on the sensor.' },
    ],
    bad: [
      { cast: many(8, '1F9D1', '1F4F1'), act: 'gather', text: 'The cultists shuffle up and sit down next to you, all facing the same way. Every one of them takes out a phone.' },
      { speaker: 'Somebody on a forum', cast: ['1F4AC'], act: 'lunge', text: '“ai will never amount to anything lol”' },
      { cast: many(9, '1F621', '1F4F1', '1F624'), act: 'gather', text: 'Nobody blinks. Thumbs scroll. The seething is quiet, and it goes on all night, and you are sitting right in the middle of it.' },
    ],
  },
  HASTUR: {
    open: [{ speaker: 'Hastur', portrait: 'HASTUR', text: 'The curtain is already up. One face in the crowd is not wearing a mask.' }],
    boss: [{ speaker: 'Hastur', portrait: 'HASTUR', text: 'Act two, {name}. The stage turns over, and the audience stays where it is.' }],
    good: [
      { speaker: 'Hastur', portrait: 'HASTUR', text: '“Exorcist. On behalf of my court: thank you. That was beautifully done.”' },
      { cast: many(8, '1F3AD', '1F91D', '1F9D1'), act: 'gather', text: 'The whole assembly lines up to shake your hand. Several of them have written little cards.' },
      { cast: many(9, '1F3AD', '1F44B', '1F9D1'), act: 'leave', text: 'Then the King in Yellow bows, and leaves. In his honor, so does everybody else, all together, waving until they are out of sight.' },
    ],
    again: [
      { speaker: 'Hastur', portrait: 'HASTUR', text: '“{name}! We only came back for our coats. Well. Now we have to say goodbye properly again.”' },
      { cast: many(8, '1F3AD', '1F44B', '1F91D'), act: 'leave', text: 'It takes forty minutes. Everyone gets a handshake, including the coats.' },
    ],
    bad: [
      { cast: ['1F91A', '1F9D1', '1F917'], act: 'gather', text: 'You sit down on the edge of the stage. Nobody laughs. Someone puts a hand on your back and pats it, very gently.' },
      { speaker: 'A masked cultist', cast: ['1F3AD', '1F375', '1F9D1'], act: 'gather', text: '“Here. It’s hot, mind your fingers.” The tea is exactly how you like it.' },
      { speaker: 'The court', cast: ['1F3AD', '1F9D1', '1F917', '1F3AD'], act: 'gather', text: '“Try again whenever you feel ready, {name}. There’s no hurry.” This one really happened.' },
    ],
  },
  BROTHERHOOD: {
    open: [{ speaker: 'The Brotherhood', portrait: 'BROTHERHOOD', text: 'Robed men make room for you at the pinball table. Nobody mentions the smell of fish.' }],
    boss: [{ speaker: 'Dagon', portrait: 'BROTHERHOOD', text: 'The table fills with seawater. Something below it puts in a coin.' }],
    good: [
      { speaker: 'Dagon', portrait: 'BROTHERHOOD', text: '“No fair! You cheated! The TABLE cheated! I’m telling EVERYONE!”' },
      { cast: ['1F9D4', '1F420', '1F9D4', '1F62D', '1F9D4'], act: 'gather', text: 'The god of the deep lies face down on the floor and kicks. The brothers watch. It goes on for quite a while.' },
      { speaker: 'A brother', cast: many(5, '1F9D4', '1F914'), act: 'gather', text: '“…Is this what we sound like?”' },
      { cast: ['1F9D4', '1F469', '1F91D', '1F9D1', '1F420'], act: 'gather', text: 'They give up the misogyny that same evening, and repaint the sign. The Brotherhood is now The Siblinghood.' },
    ],
    again: [
      { speaker: 'The Siblinghood', cast: ['1F469', '1F9D4', '1F44B', '1F9D1'], act: 'gather', text: '“{name}! Come in, it’s everyone’s turn on the table. We have a rota now.”' },
      { speaker: 'Dagon', portrait: 'BROTHERHOOD', text: '“I lost and I was NORMAL about it.” Everybody claps. He has been practicing.' },
    ],
    bad: [
      { cast: many(8, '1F9D4', '1F31F'), act: 'erupt', text: 'The ritual was meant for you. It misses. The light goes over the whole brotherhood instead.' },
      { cast: many(9, '1F469', '1F631'), act: 'gather', text: 'When it fades, every last one of them is a woman. Most of them start screaming.' },
      { cast: ['1F60C', '1F469', '1F970'], act: 'gather', text: 'Not all of them, though. Near the back, a few are looking at their hands and very quietly smiling.' },
    ],
  },
  NYARLATHOTEP: {
    open: [{ speaker: 'Nyarlathotep', portrait: 'NYARLATHOTEP', text: 'Oh, it is you. I closed the shop early for this. Do not make me regret getting up.' }],
    boss: [{ speaker: 'Nyarlathotep', portrait: 'NYARLATHOTEP', text: 'Empty your pockets, {name}. I want to watch you do this with nothing.' }],
    good: [
      { speaker: 'A primitivist', cast: ['1F914', '1F525', '1F9E0', '1F525', '1F914'], act: 'gather', text: '“Hang on. Religion is a way of organizing people. So religion is a technology.”' },
      { cast: many(7, '1FAA8', '1F9D4', '1FAA8'), act: 'gather', text: 'They check it twice, with pebbles. The logic holds. A long and terrible silence falls over Nyarl Nation.' },
      { speaker: 'All of them', cast: many(9, '1F525', '1F4BB', '1F624'), act: 'erupt', text: '“Then we’re done with logic.” They throw it on the fire and go back to hating technology.' },
    ],
    again: [
      { speaker: 'A primitivist', cast: ['1F9D4', '1F525', '1F9D4'], act: 'gather', text: '“Don’t explain anything to us, {name}. We had a close call last time.”' },
      { speaker: 'Nyarlathotep', portrait: 'NYARLATHOTEP', text: '“They burned the wheel yesterday. I liked the wheel. I slept in it.”' },
    ],
    bad: [
      { cast: many(7, '1FAA2', '1F9D4', '1F4BB'), act: 'gather', text: 'The rope is handmade, and so are the knots. They sit the exorcist down in front of the only computer in the Nation.' },
      { speaker: 'Nyarl Nation', cast: many(7, '1F5E3', '1F525', '1F9D4'), act: 'erupt', text: '“TYPE. Say that machines are useless. ANGRIER.”' },
      { cast: ['1F4AC', '1F4BB', '1F4AC'], act: 'lunge', text: '“advanced machinery is COMPLETELY useless,” the exorcist posts, from the machine, for the four hundredth time.' },
    ],
  },
  HOMECOMING: {
    open: [{ text: 'Six chairs are taken at a very long table. The seventh has your name on it, {name}.' }],
    boss: [{ speaker: 'Azathoth', portrait: 'AZATHOTH', text: 'The table stops talking. At the far end, something that has never been awake turns over.' }],
    good: [{ text: 'You close the door behind you softly. Everything goes on dreaming, and you go home.' }],
    again: [{ text: 'The long table saves your seat now, {name}. You sit for a minute, let everything dream, and then you go home again.' }],
    bad: [{ speaker: 'Azathoth', portrait: 'AZATHOTH', text: 'For one second it is awake, and it looks at you, {name}. Then there is no room, and no you.' }],
  },
};

export const namingScene = (when: 'before' | 'after'): Cutscene => ({ id: `NAME.${when}`, panels: NAMING[when] });
export const ritualScene = (cult: CultKey, beat: RitualBeat): Cutscene => ({ id: `${cult}.${beat}`, panels: RITUALS[cult][beat] });
/** Which ending plays. The first good one tells its story once, and later wins get the visit after it. A win that opens nothing has no scene, so it gives nothing away. */
export const endingBeat = (cult: CultKey, won: boolean, cleared: boolean, seen: readonly string[]): RitualBeat | null => !won ? 'bad' : !cleared ? null : seen.includes(ritualScene(cult, 'good').id) ? 'again' : 'good';
/** The words of a panel, with the player's own name in them. */
export const panelText = (panel: CutscenePanel, name: string | null | undefined): string => panel.text.replaceAll('{name}', name || 'you');
