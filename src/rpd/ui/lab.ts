/** Modifiers Lab: switch on any modifier, build bundles, try statuses, and talk to the word scrambler. */
import type { ISeededRng } from '../../core/Rng';
import { RPD_TYPES, type RpdType } from '../data/registry';
import { BALLS, CHARACTERS, SIDE_WEAPONS, TIERS, TYPE_COLORS } from '../game/data';
import type { Game } from '../game/engine';
import { ACTIVES, CONSUMABLES, PASSIVES, give, pas, passiveTier, stash } from '../game/items';
import { KIND, HIDDEN, type RoomKind } from '../game/dungeon';
import { enterNode, enterRift } from '../game/rooms';
import { EVENTS } from '../game/npcs';
import { RUN_MODS, TAGS, TAG_CAP, addBundle, bundleBlock, makeBundle, randomBundle, randomMods, runCap, runMod, tagDef, type Bundle, type RunMod, type Slot, type Stacks } from '../game/mods';
import { REACTIONS, STATUSES, afflict, afflictBall } from '../game/status';
import { THEMES, agree, refuse, startTalk, type Talk } from '../game/words';
import { wrap, type Item } from './screens';

export const TABS = ['Blessings', 'Jinxes', 'Hyper & Meta', 'Bundles', 'Status', 'Reactions', 'Items', 'Rooms', 'Scrambler'] as const;
export type Tab = typeof TABS[number];
export interface Lab { tab: Tab; mods: Stacks; bundles: Bundle[][]; slot: Slot; draft: Stacks; infuse: RpdType; tier: number; free: boolean; shelf: 0 | 1 | 2; onFoes: boolean; talk?: Talk; note: string }
export const newLab = (): Lab => ({ tab: 'Blessings', mods: {}, bundles: [[], [], [], [], []], slot: 0, draft: {}, infuse: 'Arc', tier: 2, free: true, shelf: 0, onFoes: true, note: '' });

type Add = (x: number, y: number, w: number, h: number, lines: string | string[], extra?: Partial<Item>) => void;
export interface LabView { lab: Lab; rng: ISeededRng; game?: Game; names: string[]; hint?: string; close: () => void; change: () => void }
/** What sits in each bundle slot, for headings. */
export const slotNames = (character: keyof typeof CHARACTERS, main: number, sides: (number | null | undefined)[], ball: number): string[] =>
  [CHARACTERS[character].mains[main].name, ...[0, 1].map(i => sides[i] === null || sides[i] === undefined ? 'Empty side slot' : SIDE_WEAPONS[sides[i]!].name), `${BALLS[ball].name} ball`, 'You (potion)'];

export function labItems(add: Add, v: LabView): void {
  const { lab, game } = v, act = (run: () => void) => () => { run(); v.change(); };
  // In a run the Lab edits that run's bundles; before one, the loadout you start with.
  const bundles = game?.bundles ?? lab.bundles;
  add(0, 0, 400, 256, '', { kind: 'panel' });
  TABS.forEach((t, i) => add(3 + i * 39, 3, 38, 13, t, { size: 5, on: lab.tab === t, kind: 'button', onPress: act(() => { lab.tab = t; lab.note = ''; }) }));
  add(356, 3, 41, 13, 'Done', { size: 6, kind: 'button', onPress: v.close });
  let foot = v.hint ?? lab.note;

  const runList = (list: readonly RunMod[], cols: number, top: number) => list.forEach((m, i) => {
    const w = 394 / cols, n = lab.mods[m.key] ?? 0, rows = Math.ceil(list.length / cols), x = 3 + Math.floor(i / rows) * w, y = top + (i % rows) * 14;
    add(x, y, w - 2, 13, `${m.name}${n ? ` x${n}` : ''}`, {
      size: 6, align: 'left', on: n > 0, dim: !!m.needs, kind: 'button', label: m.name, hint: `${TIERS[m.tier]}. ${m.text}${m.foil ? `. Cancels ${runMod(m.foil).name}` : ''}${m.needs ? `. Waiting for ${m.needs}` : ''}`,
      onPress: m.needs ? act(() => { lab.note = `${m.name} is waiting for ${m.needs}`; }) : act(() => { const next = (n + 1) % (runCap(m) + 1); if (next) lab.mods[m.key] = next; else delete lab.mods[m.key]; }),
    });
  });
  if (lab.tab === 'Blessings' || lab.tab === 'Jinxes') {
    runList(RUN_MODS.filter(m => m.kind === (lab.tab === 'Blessings' ? 'blessing' : 'jinx')), 3, 22);
    const kinds = [lab.tab === 'Blessings' ? 'blessing' : 'jinx'] as const, clear = (list: readonly RunMod[]) => list.forEach(m => { delete lab.mods[m.key]; });
    add(3, 205, 130, 15, 'Randomize', { kind: 'button', hint: `Deals 3 random ${lab.tab}, sometimes stacked`, onPress: act(() => { clear(RUN_MODS.filter(m => m.kind === kinds[0])); Object.assign(lab.mods, randomMods(v.rng, kinds, 3)); lab.note = 'Dealt'; }) });
    add(135, 205, 130, 15, 'Randomize everything', { kind: 'button', hint: 'Blessings, Jinxes, Hypers and Metas at once', onPress: act(() => { clear(RUN_MODS); Object.assign(lab.mods, randomMods(v.rng, ['blessing', 'jinx'], 3), randomMods(v.rng, ['hyperBlessing', 'hyperJinx', 'meta'], 1)); lab.note = Object.keys(lab.mods).map(k => runMod(k).name).join(', '); }) });
    add(267, 205, 130, 15, 'Clear these', { kind: 'button', onPress: act(() => clear(RUN_MODS.filter(m => m.kind === kinds[0]))) });
    foot ||= 'Click to stack up to x3, then off. Room and map changes apply from the next room or level.';
  }
  if (lab.tab === 'Hyper & Meta') {
    const group = (title: string, kind: RunMod['kind'], y: number) => { add(3, y, 394, 10, title, { size: 7 }); RUN_MODS.filter(m => m.kind === kind).forEach((m, i) => { const n = lab.mods[m.key] ?? 0; add(3 + (i % 2) * 198, y + 12 + Math.floor(i / 2) * 16, 196, 15, [m.name, m.text], { size: 5.5, on: n > 0, dim: !!m.needs, kind: 'button', label: m.name, hint: `${m.text}${m.needs ? `. Waiting for ${m.needs}` : ''}`, onPress: m.needs ? act(() => { lab.note = `${m.name} is waiting for ${m.needs}`; }) : act(() => { if (n) delete lab.mods[m.key]; else lab.mods[m.key] = 1; }) }); }); };
    group('Hyper-Blessings', 'hyperBlessing', 20); group('Hyper-Jinxes', 'hyperJinx', 84); group('Meta-Rules', 'meta', 148);
    const three = ['hyperBlessing', 'hyperJinx', 'meta'] as const, wipe = () => RUN_MODS.filter(m => (three as readonly string[]).includes(m.kind)).forEach(m => { delete lab.mods[m.key]; });
    add(3, 226, 196, 13, 'Randomize: one of each', { kind: 'button', size: 6, hint: 'One Hyper-Blessing, one Hyper-Jinx and one Meta-Rule', onPress: act(() => { wipe(); Object.assign(lab.mods, randomMods(v.rng, three, 1)); }) });
    add(201, 226, 196, 13, 'Clear these', { kind: 'button', size: 6, onPress: act(wipe) });
    foot ||= 'Each rift adds one of each. They pile up until you leave the level.';
  }
  if (lab.tab === 'Bundles') {
    v.names.forEach((name, i) => add(3 + i * 79, 20, 78, 13, name, { size: 5.5, on: lab.slot === i, kind: 'button', dim: name === 'Empty side slot', onPress: act(() => { lab.slot = i as Slot; }) }));
    [false, true].forEach((curse, side) => {
      add(3 + side * 199, 35, 196, 9, curse ? 'Curses' : 'Enchantments', { size: 6 });
      TAGS.filter(t => t.curse === curse).forEach((t, i) => { const n = lab.draft[t.key] ?? 0; const idle = lab.slot !== 4 && !!t.on && t.on !== (lab.slot === 3 ? 'ball' : 'weapon'); add(3 + side * 199 + (i % 3) * 65, 45 + Math.floor(i / 3) * 13, 64, 12, `${t.name}${n ? ` x${n}` : ''}`, { size: 5.5, on: n > 0, dim: !!t.needs || idle, kind: 'button', label: t.name, hint: `${TIERS[t.tier]}. ${t.text}${idle ? `. Only does something on ${t.on === 'ball' ? 'a ball' : 'a weapon'} or you` : ''}${t.foil ? `. Cancels ${tagDef(t.foil).name}` : ''}${t.needs ? `. Waiting for ${t.needs}` : ''}`, onPress: t.needs ? act(() => { lab.note = `${t.name} is waiting for ${t.needs}`; }) : act(() => { const next = (n + 1) % (TAG_CAP + 1); if (next) lab.draft[t.key] = next; else delete lab.draft[t.key]; }) }); });
    });
    add(3, 126, 62, 9, 'Infused type', { size: 6 });
    RPD_TYPES.forEach((t, i) => add(66 + i * 55, 125, 54, 12, t, { size: 6, on: lab.infuse === t, kind: 'button', hint: `Infused Sigil will add ${t}`, onPress: act(() => { lab.infuse = t; }) }));
    const put = (b: Bundle) => { const no = game ? addBundle(game, lab.slot, b) : bundleBlock(bundles[lab.slot], b, lab.slot); if (!game && !no) bundles[lab.slot].push(b); lab.note = no || `${b.name}: ${b.flavor}`; return !no; };
    add(3, 140, 130, 14, 'Make bundle', { size: 7, kind: 'button', hint: 'Names it with one word per tag and attaches it', onPress: act(() => {
      if (!Object.keys(lab.draft).length) { lab.note = 'Pick at least one Enchantment or Curse'; return; }
      if (put(makeBundle(v.rng, { ...lab.draft }, Array<RpdType>(lab.draft.infused ?? 0).fill(lab.infuse), lab.slot === 4 ? 3 : undefined))) lab.draft = {};
    }) });
    add(135, 140, 130, 14, `Random ${TIERS[lab.tier]}`, { size: 7, kind: 'button', hint: 'Tier first, then tags, and tags often come stacked', onPress: act(() => { put(randomBundle({ rng: v.rng, mods: {}, lab: lab.mods } as unknown as Game, lab.tier, lab.slot, true)); }) });
    add(267, 140, 130, 14, 'Change tier', { size: 7, kind: 'button', onPress: act(() => { lab.tier = (lab.tier + 1) % 6; }) });
    add(3, 157, 394, 9, `On ${v.names[lab.slot]}. Click one to clear it.`, { size: 6 });
    bundles[lab.slot].slice(0, 4).forEach((b, i) => {
      const parts = Object.entries(b.tags).map(([k, n]) => `${tagDef(k).name}${n > 1 ? ` x${n}` : ''}${k === 'infused' ? ` (${b.types.join(', ')})` : ''}`).join(', ');
      add(3, 168 + i * 18, 394, 17, [`${b.name}${b.rooms !== undefined ? `  (${b.rooms} rooms)` : ''}`, parts], { size: 6, kind: 'button', label: `Remove ${b.name}`, hint: b.flavor, onPress: act(() => { bundles[lab.slot].splice(i, 1); }) });
    });
    foot ||= 'Stack up to x3. Opposites cancel out. An item holds 3 bundles.';
  }
  if (lab.tab === 'Status') {
    add(3, 20, 196, 13, 'Give it to enemies', { size: 6, on: lab.onFoes, kind: 'button', onPress: act(() => { lab.onFoes = true; }) });
    add(201, 20, 196, 13, 'Give it to your ball', { size: 6, on: !lab.onFoes, kind: 'button', onPress: act(() => { lab.onFoes = false; }) });
    STATUSES.forEach((s, i) => {
      const text = lab.onFoes ? s.foe : s.ball;
      add(3 + (i % 2) * 199, 37 + Math.floor(i / 2) * 20, 196, 19, [`${s.name}  ${s.types.join(' + ')}`, text], { size: 5.5, icon: s.icon, chip: true, kind: 'button', label: s.name, hint: `${s.name}: ${text}`, on: lab.onFoes ? !!game?.foes.some(f => f.status[s.key] > 0) : (game?.ballStatus[s.key] ?? 0) > 0, onPress: act(() => {
        if (!game) { lab.note = 'Start a run first, then open the Lab to try statuses'; return; }
        if (lab.onFoes) game.foes.forEach(f => afflict(game, f, s.key, 8)); else afflictBall(game, s.key, 8);
        lab.note = `${s.name} on ${lab.onFoes ? 'every enemy' : 'the ball'} for ${lab.onFoes ? 'up to ' : ''}8s`;
      }) });
    });
    foot ||= 'In play, every hit has a chance based on its types. Click one to try it now.';
  }
  if (lab.tab === 'Reactions') {
    REACTIONS.forEach((r, i) => add(3 + (i % 2) * 199, 20 + Math.floor(i / 2) * 22, 196, 21, [`${r.name}${game?.seen[r.name] ? `  seen ${game.seen[r.name]}` : ''}`, r.types.length === 1 ? `${r.types[0]} alone` : r.types.join(' + '), r.text], { size: 5.5, kind: 'box', color: TYPE_COLORS[r.types[0]] }));
    foot ||= 'A hit marks its types on the enemy for 2.5s. Land the other type in time and they react.';
  }
  if (lab.tab === 'Items') {
    const shelves = [ACTIVES, PASSIVES, CONSUMABLES] as const;
    ['Chants', 'Sigils', 'Invocations'].forEach((t, i) => add(3 + i * 99, 20, 98, 13, t, { size: 6, on: lab.shelf === i, kind: 'button', onPress: act(() => { lab.shelf = i as 0 | 1 | 2; }) }));
    add(300, 20, 97, 13, '+50 Souls', { size: 6, kind: 'button', onPress: act(() => { if (game) game.souls += 50; }) });
    shelves[lab.shelf].forEach((d, i) => {
      const held = !game ? '' : lab.shelf === 0 ? game.actives.some(a => a?.key === d.key) ? ' (held)' : '' : lab.shelf === 1 ? pas(game, d.key) ? ` x${pas(game, d.key)} ${TIERS[passiveTier(game, d.key)]}` : '' : (n => n ? ` x${n}` : '')(game.tab.find(s => s.key === d.key)?.n ?? 0);
      add(3 + (i % 3) * 131.5, 36 + Math.floor(i / 3) * 14.2, 130, 13.4, `${d.name}${held}`, { size: 5.5, icon: d.icon, chip: true, align: 'left', on: !!held, kind: 'button', label: d.name, hint: `${TIERS[d.tier]}. ${d.text}${'up' in d && d.up ? `. Levelled up: ${d.up}` : ''}`, onPress: act(() => {
        if (!game) { lab.note = 'Start a run first, then open the Lab to take items'; return; }
        lab.note = lab.shelf === 2 ? stash(game, d.key) ? `${d.name} added` : 'The Invocation Tab is full' : give(game, { kind: lab.shelf ? 'passive' : 'active', key: d.key }) || `${d.name} added`;
      }) });
    });
    foot ||= 'Click to take one. Chants fire on 1, 2 and 3. Invocations live in your Bag.';
  }
  if (lab.tab === 'Rooms') {
    const go = (setup: (n: NonNullable<typeof game>['here']) => void) => act(() => { if (!game) { lab.note = 'Start a run first, then open the Lab to visit rooms'; return; } const n = game.dungeon.nodes.find(x => x.id !== game.dungeon.boss && x.id !== game.dungeon.start && x.id !== game.here.id && x.kind !== 'hidden')!; Object.assign(n, { saved: undefined, cleared: false, used: false, seen: false, hidden: undefined, mini: false, rift: undefined }); setup(n); enterNode(game, n.id); v.close(); });
    add(3, 20, 394, 9, 'Visit any room now', { size: 7 });
    (['objective', 'trial', 'gauntlet', 'trap', 'treasure', 'shop', 'forge', 'alchemy', 'campfire', 'greedy', 'drift', 'split', 'overload', 'relay', 'chase'] as RoomKind[]).forEach((k, i) => add(3 + (i % 8) * 49.4, 31 + Math.floor(i / 8) * 17, 48.4, 16, KIND[k].name.replace(' Room', ''), { size: 5, icon: KIND[k].icon, chip: true, kind: 'button', onPress: go(n => { n.kind = k; }) }));
    ['Pool', 'Checkmate Breaker', 'Bubble Minefield'].forEach((t, i) => add(3 + i * 66, 65, 65, 16, t, { size: 5.5, kind: 'button', onPress: go(n => { n.kind = 'game'; n.variant = i; if (game) game.hosted = true; }) }));
    add(201, 65, 65, 16, 'Miniboss Room', { size: 6, kind: 'button', onPress: go(n => { n.kind = 'event'; n.mini = true; }) });
    add(267, 65, 65, 16, 'Boss', { size: 6, kind: 'button', onPress: act(() => { if (game) { const b = game.dungeon.nodes.find(n => n.id === game.dungeon.boss)!; b.saved = undefined; b.cleared = false; enterNode(game, b.id); v.close(); } }) });
    add(333, 65, 64, 16, 'Rift', { size: 6, kind: 'button', hint: 'This level again, dealt differently', onPress: act(() => { if (game) { enterRift(game); v.close(); } }) });
    add(3, 86, 394, 9, 'Events', { size: 7 });
    EVENTS.forEach((e, i) => add(3 + (i % 5) * 79, 97 + Math.floor(i / 5) * 12, 78, 11.4, e, { size: 5.5, kind: 'button', onPress: go(n => { n.kind = 'event'; n.variant = i + EVENTS.length * 7 + (((i + EVENTS.length * 7) % 7) ? 0 : EVENTS.length); }) }));
    add(3, 146, 394, 9, 'Hidden Rooms', { size: 7 });
    HIDDEN.forEach((h, i) => (['A', 'B'] as const).forEach((side, k) => add(3 + (i % 4) * 99 + k * 78 * (k ? 1 : 0), 157 + Math.floor(i / 4) * 15, k ? 19 : 77, 14, k ? 'B' : `${h} A`, { size: 5.5, kind: 'button', label: `${h} ${side}`, onPress: go(n => { n.kind = 'hidden'; n.hidden = h; n.side = side; }) })));
    add(3, 196, 196, 15, lab.free ? 'Free build: on' : 'Free build: off', { on: lab.free, kind: 'button', hint: 'On: unlimited parts. Off: the real rules, 5 random Charms and 5 sockets a room, and leftovers go to your Bag', onPress: act(() => { lab.free = !lab.free; if (game) game.free = lab.free; }) });
    add(201, 196, 196, 15, 'Reveal the whole map', { kind: 'button', onPress: act(() => { game?.dungeon.nodes.forEach(n => { n.known = true; }); }) });
    foot ||= 'Visiting swaps a room on your current map for the one you pick.';
  }
  if (lab.tab === 'Scrambler') {
    Object.keys(THEMES).forEach((name, i) => add(3 + (i % 5) * 79, 20 + Math.floor(i / 5) * 15, 78, 14, name, { size: 5.5, on: lab.talk?.about === name, kind: 'button', onPress: act(() => { lab.talk = startTalk(v.rng, name); }) }));
    lab.talk ??= startTalk(v.rng, 'Nyarlathotep');
    add(20, 82, 360, 88, [`${lab.talk.about}:`, '', ...wrap(lab.talk.line, 72)], { size: 7, kind: 'box' });
    add(60, 176, 130, 20, lab.talk.yes, { size: 6, label: `Agree: ${lab.talk.yes}`, color: '#9fd6a8', kind: 'button', hint: 'Agree: another line in the same mood', onPress: act(() => { lab.talk = agree(v.rng, lab.talk!); }) });
    add(210, 176, 130, 20, lab.talk.no, { size: 6, label: `Refuse: ${lab.talk.no}`, color: '#ff9d8a', kind: 'button', hint: 'Refuse: the weights rescramble', onPress: act(() => { lab.talk = refuse(v.rng, lab.talk!); }) });
    foot ||= 'The same scrambler names bundles and potions, and writes their flavour text.';
  }
  add(3, 240, 394, 14, wrap(foot, 104).slice(0, 2), { size: 6 });
}
