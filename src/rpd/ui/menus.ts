import { loadSettings, storeSettings } from '../../meta/progress';
/** The Skill Tree and Settings screens, painted from plain items like everything else. */
import { CHARACTERS, type CharacterId } from '../game/data';
import { SKILLS, buySkill, newProfile, saveProfile, skillCost, skillId, soulGoal, type Profile } from '../game/skills';
import { costsHeart, lastHeart } from '../game/resume';
import type { Game } from '../game/engine';
import { mapStyle, speech, type Add } from './overlays';
import { look, type Look } from './pixel';

const LOOKS: [Look, string, string][] = [['pixel', 'Pixel art', 'Sprites, bitmap letters and one small palette'], ['mosaic', 'Mosaic', 'The old look: everything in 2 pixel blocks'], ['smooth', 'Smooth', 'No filter at all']];

export function skillItems(add: Add, p: Profile, note: { text: string }, redraw: () => void, back: () => void): void {
  add(0, 2, 400, 13, 'SKILL TREE', { size: 11 });
  add(0, 15, 400, 10, `${p.spirits} Spirits to spend. Bosses pay them, and so does earning enough Souls in one run.`, { size: 6.5, color: '#7ee0c8' });
  const card = (x: number, y: number, w: number, i: number) => {
    const s = SKILLS[i], have = p.skills[skillId(s)] ?? 0, cost = skillCost(s, have), full = have >= s.max, can = !full && p.spirits >= cost;
    add(x, y, w, 23, [`${s.name}  ${'●'.repeat(have)}${'○'.repeat(s.max - have)}`, s.text, full ? 'Mastered' : `${cost} Spirits`], { size: 5.8, icon: s.icon, chip: true, kind: 'button', on: full, dim: !can && !have, color: '#ffe08a', label: `${s.who ? `${CHARACTERS[s.who].name}: ` : ''}${s.name}`, onPress: () => { note.text = buySkill(p, s) ? `${s.name} learned` : full ? 'Already mastered' : `${s.name} costs ${cost} Spirits`; saveProfile(p); redraw(); } });
  };
  // Everyone's six across the top, then a block for each character, two by two.
  add(6, 27, 388, 9, 'Everyone', { size: 7 });
  SKILLS.forEach((s, i) => { if (!s.who) card(6 + (i % 3) * 130, 37 + Math.floor(i / 3) * 25, 128, i); });
  (Object.keys(CHARACTERS) as CharacterId[]).forEach((who, k) => {
    const left = 6 + (k % 2) * 196, top = 89 + Math.floor(k / 2) * 72;
    add(left, top, 192, 9, `${CHARACTERS[who].name}: next payout at ${soulGoal(p, who)} Souls in a run`, { size: 6 });
    SKILLS.map((s, i) => ({ s, i })).filter(o => o.s.who === who).forEach(({ i }, n) => card(left + (n % 2) * 97, top + 10 + Math.floor(n / 2) * 25, n === 2 ? 192 : 95, i));
  });
  add(6, 236, 280, 14, note.text, { size: 7, color: '#ffe08a' });
  add(300, 234, 94, 18, 'Back to menu', { kind: 'button', onPress: back });
}
export function settingItems(add: Add, p: Profile, state: { sure: boolean; text: string }, redraw: () => void, back: () => void): void {
  add(0, 8, 400, 14, 'SETTINGS', { size: 11 });
  const l = LOOKS.findIndex(o => o[0] === look.mode);
  add(60, 24, 280, 24, [`Look: ${LOOKS[l][1]}`, LOOKS[l][2]], { kind: 'button', size: 7, color: '#ffe08a', label: 'Look', onPress: () => { p.look = look.mode = LOOKS[(l + 1) % LOOKS.length][0]; saveProfile(p); redraw(); } });
  add(60, 51, 280, 24, [`Riddles: ${p.plain ? 'off' : 'on'}`, p.plain ? 'Rewards, shops and events say what they are' : 'Offers speak in riddles until you point at them'], { kind: 'button', size: 7, color: '#ffe08a', label: 'Riddles', on: !p.plain, onPress: () => { p.plain = speech.plain = !p.plain; saveProfile(p); redraw(); } });
  add(60, 78, 280, 24, [`Map turns with you: ${p.upright ? 'off' : 'on'}`, p.upright ? 'The map keeps still and an arrow shows which way you face' : 'The way you walk is always up'], { kind: 'button', size: 7, color: '#ffe08a', label: 'Map turns with you', on: !p.upright, onPress: () => { p.upright = !p.upright; mapStyle.upright = p.upright; saveProfile(p); redraw(); } });
  const settings = loadSettings(), offer = settings.tutorialsEnabled_rpd;
  add(60, 105, 280, 24, [`Tutorial pop-ups: ${offer ? 'on' : 'off'}`, offer ? 'New finds ask if you want to play their tutorial' : 'Tutorials are still there in the Bag and before a run'], { kind: 'button', size: 7, color: '#ffe08a', label: 'Tutorial pop-ups', onPress: () => { storeSettings({ ...settings, tutorialsEnabled_rpd: !offer }); redraw(); } });
  add(60, 132, 280, 24, [state.sure ? 'Press again to erase everything' : 'Erase Spirits and skills', state.sure ? 'This cannot be undone' : 'Starts your progress over'], { kind: 'button', size: 7, color: '#ff9d8a', label: 'Erase progress', onPress: () => { if (state.sure) { const fresh = newProfile(); Object.assign(p, fresh, { upright: p.upright, look: p.look, plain: p.plain }); saveProfile(p); state.text = 'Progress erased'; } state.sure = !state.sure; redraw(); } });
  add(60, 157, 280, 10, state.text, { size: 7, color: '#7ee0c8' });
  ['A and D: flippers', 'Space: launch, or reset the ball', 'E, Q, F and left-click: weapons', '1, 2, 3: Chants', 'Right button: your character ability', 'M: map   B: bag   I: what is affecting you   Esc: close'].forEach((t, i) => add(60, 168 + i * 9.4, 280, 9, t, { size: 6.5 }));
  add(150, 226, 100, 18, 'Back to menu', { kind: 'button', onPress: back });
}

/** Leaving mid-run: keep it for later, or let it go. */
export function quitItems(add: Add, g: Game, note: string, on: { save: () => void; drop: () => void; keep: () => void }): void {
  const cost = lastHeart(g) ? 'The ball is in play and this is your last Heart: coming back ends the run' : costsHeart(g) ? 'Play brings you back to this room. The ball is in play, so it costs 1 Heart' : 'Play brings you back to this room, just as it is';
  add(60, 60, 280, 134, '', { kind: 'panel' });
  add(60, 66, 280, 14, 'Leave the dungeon?', { size: 9, color: '#eed29b' });
  add(72, 86, 256, 28, ['Save progress', cost], { kind: 'button', size: 6.5, color: '#9fd6a8', label: 'Save progress', onPress: on.save });
  add(72, 118, 256, 28, ['Quit the run', `This makes ${CHARACTERS[g.character].name} sad ):`], { kind: 'button', size: 6.5, color: '#ff9d8a', label: 'Quit the run', onPress: on.drop });
  add(72, 150, 256, 18, 'Keep playing', { kind: 'button', size: 7, onPress: on.keep });
  add(66, 174, 268, 14, note, { size: 6, color: '#ff9d8a' });
}
