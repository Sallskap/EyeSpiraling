/** Map, dialog and bag overlays, all painted from plain items. */
import { SIDE_WEAPONS, BALLS, BALL_DAMAGE, TIERS } from '../game/data';
import { KIND, WAYS, nodeOf, type Node } from '../game/dungeon';
import { slotDef, weaponSummary, type Game, type Reward } from '../game/engine';
import { ACTIVES, PASSIVES, consumable, LOOT_NAME, lootInfo, pas, passiveCounts, passiveTier, tabInfo, take, ranks, toNext, up, useConsumable } from '../game/items';
import { RUN_MODS, mod, activeMods, tagDef, type Bundle, type Path } from '../game/mods';
import { STATUSES } from '../game/status';
import { TRIAL_TEXT, riftLeft } from '../game/rooms';
import { flavor } from '../game/flavor';
import { dropInfo } from '../game/drops';
import { tagList, canSwap, gearName, godMachine, pick, walkAway, swapDialog, type Dialog } from '../game/npcs';
import { choosePart } from '../game/parts';
import { agree, refuse } from '../game/words';
import { clue, priceIn } from '../game/clues';
import { bar } from './timers';
import { wrap, type Item } from './screens';
import { box, look, pixelDisc, pixelLine, pixelRing, say, sprite } from './pixel';

export type Add = (x: number, y: number, w: number, h: number, lines: string | string[], extra?: Partial<Item>) => void;
const KIND_COLOR: Partial<Record<Node['kind'], string>> = { boss: '#c04a4a', calm: '#7ee0c8', greedy: '#ffd84a', hidden: '#b07bff', shop: '#8fb4cc', forge: '#d9a066', alchemy: '#8bc34a', treasure: '#eed29b', campfire: '#f97316' };

/** The map keeps turning toward the way you walk. This is where it has got to, in quarter turns. */
const spin = { at: 0, from: -1 };
/** Settings: a map that always keeps north up. */
export const mapStyle = { upright: false };
export function drawMap(ctx: CanvasRenderingContext2D, g: Game, images: Map<string, HTMLImageElement>, x: number, y: number, w: number, h: number, detail: boolean): void {
  const d = g.dungeon, shown = (n: Node) => n.known || n.seen, goal = mapStyle.upright ? 0 : WAYS.indexOf(g.facing);
  if (spin.from !== g.dungeon.start * 1000 + g.level) { spin.from = g.dungeon.start * 1000 + g.level; spin.at = goal; }
  // Ease the short way round.
  const gap = ((goal - spin.at + 6) % 4) - 2;
  spin.at = Math.abs(gap) < .01 ? goal : spin.at + gap * (detail ? .12 : .16);
  const a = spin.at * Math.PI / 2, mid = { x: (Math.min(...d.nodes.map(n => n.col)) + Math.max(...d.nodes.map(n => n.col))) / 2, y: (Math.min(...d.nodes.map(n => n.row)) + Math.max(...d.nodes.map(n => n.row))) / 2 };
  // Turn so the way you walked in points up. Screen y runs down.
  const flat = (n: Node) => { const dx = n.col - mid.x, dy = n.row - mid.y; return { x: dx * Math.cos(a) - dy * Math.sin(a), y: -(dx * Math.sin(a) + dy * Math.cos(a)) }; };
  const spread = d.nodes.map(flat), wide = Math.max(1, ...spread.map(p => Math.abs(p.x))) * 2 + 1.1, tall = Math.max(1, ...spread.map(p => Math.abs(p.y))) * 2 + (detail ? 1.5 : 2.3);
  const cell = Math.min(w / wide, h / tall, detail ? 34 : 14), full = cell * .74, at = (n: Node) => { const p = flat(n); return { x: x + w / 2 + p.x * cell, y: y + h / 2 + p.y * cell }; };
  ctx.lineCap = 'round';
  for (const n of d.nodes) if (n.seen) for (const id of Object.values(n.exits)) {
    const to = nodeOf(d, id), p = at(n), q = at(to);
    if (!shown(to) || n.from) continue;
    pixelLine(ctx, p.x, p.y, q.x, q.y, n.marked && to.marked ? '#ffe08a' : '#5c6675', detail ? 2 : .8);
  }
  for (const n of d.nodes) {
    if (!shown(n)) continue;
    // Side rooms hang between two others, so they draw small.
    const p = at(n), here = n === g.here, size = n.from ? full * .62 : full;
    const fill = n.seen ? n.cleared || KIND[n.kind].safe ? '#31404f' : '#4a3038' : '#1b222d', edge = here ? '#ffffff' : KIND_COLOR[n.kind] ?? '#927346';
    if (look.mode === 'pixel') box(ctx, p.x - size / 2, p.y - size / 2, size, size, fill, edge);
    else { ctx.fillStyle = fill; ctx.fillRect(p.x - size / 2, p.y - size / 2, size, size); ctx.strokeStyle = edge; ctx.lineWidth = detail ? here ? 2.5 : 1 : here ? 1.2 : .6; ctx.strokeRect(p.x - size / 2, p.y - size / 2, size, size); }
    const art = images.get(KIND[n.kind].icon);
    if (detail && art?.complete) { ctx.globalAlpha = n.seen ? 1 : .55; pixelDisc(ctx, p.x, p.y, size * .42, '#d8dfe8'); sprite(ctx, KIND[n.kind].icon, art, p.x, p.y, size * .68); ctx.globalAlpha = 1; }
    else if (!detail) { ctx.fillStyle = here ? '#ffffff' : KIND_COLOR[n.kind] ?? '#927346'; ctx.fillRect(p.x - size * .22, p.y - size * .22, size * .44, size * .44); }
    if (n.rift && n.seen || n.rift && up(g, 'skeleton')) pixelRing(ctx, p.x + size / 2, p.y - size / 2, detail ? 3 : 1.2, '#b07bff', 1);
    if (detail && n.rift && (n.seen || up(g, 'skeleton'))) say(ctx, riftLeft(n), p.x, p.y + size / 2 + 4, 5, '#d8c4ff');
    if (n.frozen) { ctx.strokeStyle = '#cfeeff'; ctx.lineWidth = 1; ctx.strokeRect(p.x - size / 2 - 1.5, p.y - size / 2 - 1.5, size + 3, size + 3); }
    // A little arrow shows which way you are facing.
    if (here) { const f = mapStyle.upright ? WAYS.indexOf(g.facing) * Math.PI / 2 : 0, r = size / 2 + (detail ? 5 : 2.4), k = detail ? 4 : 1.8; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(f); ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(0, -r - k * .4); ctx.lineTo(-k, -r + k * .6); ctx.lineTo(k, -r + k * .6); ctx.fill(); ctx.restore(); }
  }
}

export function mapItems(add: Add, g: Game, images: Map<string, HTMLImageElement>, close: () => void): void {
  add(0, 0, 400, 256, '', { kind: 'panel' });
  add(3, 4, 394, 12, `${g.dungeon.size} dungeon. World ${g.world}, level ${g.level}`, { size: 9 });
  add(10, 20, 380, 180, '', { kind: 'box', draw: (ctx, i) => drawMap(ctx, g, images, i.x, i.y, i.w, i.h, true) });
  const lost = g.dungeon.nodes.filter(n => n.rift && !n.seen && !up(g, 'skeleton'));
  if (lost.length) add(14, 22, 372, 9, `${lost.length > 1 ? `${lost.length} rifts` : 'A rift'} still to find: ${lost.map(riftLeft).join(', ')} left`, { size: 6, kind: 'text', color: '#d8c4ff' });
  const kinds = [...new Set(g.dungeon.nodes.filter(n => n.known || n.seen).map(n => n.kind))];
  kinds.slice(0, 14).forEach((k, i) => add(10 + (i % 7) * 54.5, 203 + Math.floor(i / 7) * 12, 53, 11, KIND[k].name, { size: 5, icon: KIND[k].icon, chip: true, align: 'left', kind: 'text' }));
  add(10, 229, 280, 22, mapStyle.upright ? ['White square: you, with an arrow the way you face. This map keeps still.', 'You cannot turn straight back. Rooms show up as you reach the door beside them.'] : ['White square: you. The map turns so the way you walk is always up.', 'You cannot turn straight back. Rooms show up as you reach the door beside them.'], { size: 6, kind: 'text' });
  add(300, 230, 90, 18, 'Back', { kind: 'button', onPress: close });
}

/** Settings: show every name straight away. */
export const speech = { plain: false };
/** Whether something on offer should show what it is: you are pointing at it, or riddles are off. */
export const told = (g: Game, pointed: boolean): boolean => plainly(g) || pointed && !mod(g, 'scrambler');
/** Riddles are off for good in the settings, or for this level with a ticket from the Unlit Stage. */
export const plainly = (g: Game): boolean => speech.plain || !!g.vows.plain;
export function dialogItems(add: Add, g: Game, act: (run: () => void) => () => void, over?: string): void {
  const d = g.dialog as Dialog, open = !!d.secret && told(g, d.options.some(o => o.label === over)), rows = d.options.length, long = rows <= 5 && d.options.some(o => (o.off ?? o.hint ?? '').length > 74), row = rows > 6 ? 17 : long ? 27 : 20;
  const w = 340, box = d.input ? 20 : 0, rest = 24 + box + rows * row + (d.talk ? 17 : 0) + 20;
  // People talk for up to seven verses. The type steps down until the whole speech fits, so nothing is ever cut off.
  const { size, step, said, truth } = [7, 6.5, 6, 5.5, 5].map(s => { const chars = Math.floor((w - 14) / (s * .685)); return { size: s, step: s + 1.8, said: wrap(d.line, chars), truth: d.secret ? wrap(d.secret.text, chars) : [] }; }).find((o, i) => i === 4 || rest + Math.max(o.said.length, o.truth.length) * o.step <= 250)!;
  const line = Array.from({ length: Math.max(said.length, truth.length) }, (_, i) => (open ? truth : said)[i] ?? ''), tall = line.length * step, h = rest + tall, x = 200 - w / 2, y = Math.max(2, Math.min(118 - h / 2, 254 - h));
  add(x, y, w, h, '', { kind: 'panel' });
  add(x + 5, y + 4, 16, 15, '', { icon: d.icon, chip: true, kind: 'text' });
  add(x + 20, y + 4, w - 90, 14, open ? d.secret!.name : d.who, { size: 9, color: '#eed29b' });
  add(x + w - 68, y + 4, 64, 14, `Souls ${g.souls}`, { size: 6.5, color: '#7ee0c8' });
  add(x + 6, y + 20, w - 12, tall, line, { size, leading: step });
  // The page lays a real text box over this one.
  if (d.input) add(x + 40, y + 22 + tall, w - 80, 16, '', { kind: 'box', field: d.input });
  const top = y + 24 + tall + box;
  d.options.forEach((o, i) => {
    // Every offer is a riddle until you point at it. Your own things keep their names.
    const riddle = !d.plain && !o.plain && !told(g, over === o.label), about = `${o.label}. ${o.hint ?? ''}`, small = row < 18;
    const text = riddle ? [clue(`${g.level}-${g.here.id}`, about), small ? '' : priceIn(o.label)] : [o.label, ...(small ? [] : long ? wrap(o.off ?? o.hint ?? '', 74).slice(0, 2) : [o.off ?? o.hint ?? ''])];
    add(x + 6, top + i * row, w - 12, row - 2, text.filter(Boolean), { size: small ? 6.5 : 6, kind: 'button', label: o.label, dim: !!o.off, color: o.off ? '#7d776a' : riddle ? '#b9a8ff' : '#ffe08a', hint: o.hint, onPress: act(() => pick(g, o)) });
  });
  let foot = top + rows * row;
  if (d.talk) {
    add(x + 6, foot, w / 2 - 8, 15, d.talk.yes, { size: 6.5, kind: 'button', label: `Agree: ${d.talk.yes}`, color: '#9fd6a8', hint: 'Agree: more in the same mood', onPress: act(() => { d.talk = agree(g.rng, d.talk!); d.line = d.talk.line; }) });
    add(x + w / 2 + 2, foot, w / 2 - 8, 15, d.talk.no, { size: 6.5, kind: 'button', label: `Refuse: ${d.talk.no}`, color: '#ff9d8a', hint: 'Refuse: it changes the subject', onPress: act(() => { d.talk = refuse(g.rng, d.talk!); d.line = d.talk.line; }) });
    foot += 17;
  }
  add(x + 6, foot, w - 12, 16, d.leave ?? 'Leave', { size: 7, kind: 'button', onPress: act(() => walkAway(g)) });
}

/** Weightless things drifting around a box, each with its own option ring. */
export function bagItems(add: Add, g: Game, act: (run: () => void) => () => void, state: { pick?: string }, hint: string | undefined, close: () => void): void {
  const box = { x: 60, y: 22, w: 280, h: 116 }, t = performance.now() / 1000;
  add(40, 2, 320, 250, '', { kind: 'panel' });
  add(60, 6, 280, 12, `Invocation Tab ${g.tab.length}/8`, { size: 8 });
  add(box.x, box.y, box.w, box.h, '', { kind: 'box' });
  const bounce = (v: number, span: number) => { const m = ((v % (2 * span)) + 2 * span) % (2 * span); return m < span ? m : 2 * span - m; };
  g.tab.forEach((s, i) => {
    const info = tabInfo(s.key), held = state.pick === s.key, x = box.x + 2 + bounce(i * 61 + t * (7 + (i % 3) * 3) * (i % 2 ? 1 : -1), box.w - 30), y = box.y + 2 + bounce(i * 37 + t * (5 + (i % 4) * 2), box.h - 28);
    const px = held ? 200 - 13 : x, py = held ? 80 - 13 : y;
    add(px, py, 26, 24, '', { icon: info.icon, tint: held ? '#ffffff' : '#a9bccb', kind: 'button', label: info.name, hint: `${info.name}${s.n > 1 ? ` x${s.n}` : ''}. ${TIERS[info.tier]}. ${info.text}`, onPress: act(() => { state.pick = held ? undefined : s.key; }) });
    if (s.n > 1) add(px + 16, py + 15, 12, 9, `x${s.n}`, { size: 6, color: '#0d121b', kind: 'text' });
  });
  const chosen = g.tab.find(s => s.key === state.pick);
  if (chosen) {
    const part = !consumable(chosen.key), info = tabInfo(chosen.key);
    add(125, 40, 60, 16, part ? 'Place' : 'Use', { kind: 'button', hint: info.text, onPress: act(() => { if (part) { choosePart(g, chosen.key === 'socket' ? 'socket' : chosen.key.slice(5)); close(); } else useConsumable(g, chosen.key); state.pick = undefined; if (!part) close(); }) });
    add(215, 40, 60, 16, 'Discard', { kind: 'button', hint: 'Throw one away', onPress: act(() => { take(g, chosen.key); state.pick = undefined; }) });
  }
  // A bundle says what it is, what it does and what it mutters.
  const shown = g.gear.find((it): it is Extract<typeof it, { kind: 'bundle' }> => it.kind === 'bundle' && !!hint?.startsWith(`${it.bundle.name}. `));
  if (shown) {
    const { bundle } = shown, enchants = wrap(tagList(bundle), 72).slice(0, 2), verse = wrap(`"${bundle.flavor}"`, 72), h = 15 + (enchants.length + verse.length) * 7.5;
    add(60, 150 - h, 280, h, '', { kind: 'panel' });
    add(64, 152 - h, 272, 9, `${bundle.name}, ${TIERS[bundle.tier]}`, { size: 7, kind: 'text', color: '#ffe08a' });
    add(64, 162 - h, 272, enchants.length * 7.5, enchants, { size: 6, kind: 'text', color: '#9fd6a8' });
    add(64, 162 - h + enchants.length * 7.5, 272, verse.length * 7.5, verse, { size: 6, kind: 'text', color: '#b9a8ff', wash: true });
  } else if (hint && hint.length > 72) {
    // Long tooltips get their own panel, so the letters never shrink.
    const lines = wrap(hint, 72), h = 6 + lines.length * 7.6;
    add(60, 150 - h, 280, h, '', { kind: 'panel' });
    add(64, 153 - h, 272, lines.length * 7.6, lines, { size: 6, kind: 'text' });
  } else add(60, 141, 280, 9, hint ?? (chosen ? `${tabInfo(chosen.key).name}. ${tabInfo(chosen.key).text}` : g.tab.length ? 'Click something to use it' : 'Empty. Clear rooms, open treasure or visit a shop'), { size: 6 });
  add(60, 151, 280, 8, g.gear.length ? `Equipment Tab ${g.gear.length}/10` : 'Equipment Tab empty. Weapons, balls and bundles you find wait here', { size: 5.5, kind: 'text' });
  g.gear.forEach((it, i) => { const d = dropInfo(it, g); add(92 + i * 21.5, 160, 20, 13, '', { icon: d.icon, tint: '#c9b9a0', kind: 'button', label: `${gearName(it)}, slot ${i + 1}`, hint: `${gearName(it)}. ${TIERS[d.tier]}. ${d.text}`, onPress: () => undefined }); });
  if (g.gear.length && g.here.kind === 'forge') add(310, 160, 40, 13, 'Strike', { size: 6, kind: 'button', hint: 'Have the GodMachine fix something on', onPress: act(() => { g.dialog = godMachine(g); close(); }) });
  else if (canSwap(g) && g.gear.some(it => it.kind !== 'bundle')) add(310, 160, 40, 13, 'Swap', { size: 6, kind: 'button', hint: 'Change weapons or balls. Only in Calm Rooms', onPress: act(() => { g.dialog = swapDialog(g); close(); }) });
  const own = PASSIVES.filter(p => pas(g, p.key)), counts = passiveCounts(g);
  const counting = (key: string) => { const c = counts.find(o => o.key === key); return !c ? '' : c.of > 1 ? ` ${c.done} of ${c.of} ${c.text}` : ` ${c.text[0].toUpperCase()}${c.text.slice(1)}`; };
  add(60, 175, 280, 8, own.length ? 'Sigils' : 'No Sigils yet', { size: 6 });
  own.slice(0, 26).forEach((p, i) => { add(60 + (i % 13) * 21.5, 184 + Math.floor(i / 13) * 19, 20, 17, '', { icon: p.icon, tint: '#a9bccb', kind: 'button', label: p.name, hint: `${p.name} x${pas(g, p.key)}, ${TIERS[passiveTier(g, p.key)]}. ${p.text}${up(g, p.key) && p.up ? `. Perk${ranks(g, p.key) > 1 ? `, grown ${ranks(g, p.key)} tiers` : ''}: ${p.up}` : ''}.${toNext(g, p.key) ? ` ${toNext(g, p.key)} more to reach ${TIERS[passiveTier(g, p.key) + 1]}.` : ''} "${flavor(p.key)}"${counting(p.key)}`, draw: (ctx, it) => { const c = counts.find(o => o.key === p.key); if (c) bar(ctx, it.x + 1, it.y + it.h - 4.4, it.w - 2, 3.4, c.done / c.of, { steps: c.of }); }, onPress: () => undefined }); add(70 + (i % 13) * 21.5, 184 + Math.floor(i / 13) * 19, 12, 7, String(pas(g, p.key)), { size: 6, color: '#0d121b', kind: 'text' }); });
  add(150, 230, 100, 17, 'Close', { kind: 'button', onPress: close });
}

/** What a reward button says. */
export function rewardLabel(g: Game, r: Reward): [string, string] {
  switch (r.kind) {
    case 'ball': return [`Ball to ${TIERS[Math.min(5, g.ballTier + 1)]}`, `${BALL_DAMAGE[Math.min(5, g.ballTier + 1)]} damage`];
    case 'main': return [`${slotDef(g, 0)!.name} to ${TIERS[Math.min(5, g.main.tier + 1)]}`, `Hits harder and recovers faster. "${flavor(slotDef(g, 0)!.name)}"`];
    case 'repair': return ['Repair the ball', 'Mends every crack'];
    case 'side': { const held = g.sides[r.slot], name = SIDE_WEAPONS[r.id].name; return [held?.id === r.id ? `Merge another ${name}` : held ? `Swap ${SIDE_WEAPONS[held.id].name} for ${name}` : `Take ${name}`, `${SIDE_WEAPONS[r.id].type} side weapon, ${weaponSummary(SIDE_WEAPONS[r.id], Math.max(SIDE_WEAPONS[r.id].start, held?.id === r.id ? held.tier : 0))}. "${flavor(name)}"`]; }
    case 'swap': return [`Switch to the ${BALLS[r.id].name} ball`, BALLS[r.id].hint];
    case 'bundle': { const { slot, bundle } = g.offer!; return [`${bundle.name}, for your ${slot === 3 ? 'ball' : slotDef(g, slot)!.name}`, Object.entries(bundle.tags).map(([k, n]) => `${tagDef(k).name}${n > 1 ? ` x${n}` : ''}`).join(', ')]; }
    case 'loot': { const i = lootInfo(r.loot); return [i.name, `${TIERS[i.tier]} ${LOOT_NAME[r.loot.kind]}. ${i.text}`]; }
  }
}
export const ITEM_ICONS = [...ACTIVES, ...PASSIVES].map(i => i.icon);

/** Everything acting on you right now, in words. */
export type InfoTab = 'level' | 'potions' | 'gear' | 'room';
export function infoItems(add: Add, g: Game, act: (run: () => void) => () => void, state: { tab: InfoTab; page: number }, close: () => void): void {
  add(0, 0, 400, 256, '', { kind: 'panel' });
  ([['level', 'Dungeon'], ['room', 'Room and ball'], ['potions', `Potions (${g.bundles[4].length})`], ['gear', 'Weapons and ball']] as const).forEach(([key, name], i) => add(3 + i * 86, 3, 84, 14, name, { size: 6.5, on: state.tab === key, kind: 'button', onPress: act(() => { state.tab = key; state.page = 0; }) }));
  add(350, 3, 47, 14, 'Close', { size: 6.5, kind: 'button', onPress: close });
  type Row = { name: string; text: string; color: string; off?: boolean };
  const rows: Row[] = [], tagsOf = (b: Bundle): Row[] => Object.entries(b.tags).map(([k, n]) => ({ name: `    ${tagDef(k).name}${n > 1 ? ` x${n}` : ''}`, text: tagDef(k).text, color: tagDef(k).curse ? '#ff9d8a' : '#9fd6a8' }));
  const KINDS = { blessing: ['Blessing', '#9fd6a8'], jinx: ['Jinx', '#ff9d8a'], hyperBlessing: ['Hyper-Blessing', '#ffe08a'], hyperJinx: ['Hyper-Jinx', '#ff6b5e'], meta: ['Meta-Rule', '#c9a8ff'] } as const;
  let empty = '';
  if (state.tab === 'level') {
    for (const m of activeMods(g)) rows.push({ name: `${m.mod.name}${m.n > 1 ? ` x${m.n}` : ''}`, text: `${KINDS[m.mod.kind][0]}. ${m.mod.text}${m.cancelled ? '. Cancelled out by its opposite' : ''}`, color: KINDS[m.mod.kind][1], off: m.cancelled });
    if (g.core) rows.push({ name: `Reforged core x${g.core}`, text: 'Dagon: your ball hits harder and bounces further', color: '#7ee0c8' });
    if (g.scars) rows.push({ name: `Signed away x${g.scars}`, text: `${g.scars} fewer max Heart${g.scars > 1 ? 's' : ''}, for good`, color: '#ff9d8a' });
    if (g.vows.empty) rows.push({ name: 'Empty hands', text: `No Charms dealt and 1 extra Hex for ${g.vows.empty} more fight${g.vows.empty > 1 ? 's' : ''}`, color: '#ff9d8a' });
    if (g.vows.tide) rows.push({ name: 'Lent to the tide', text: `Beat this level's boss for ${g.vows.tide} Souls. A shattered ball takes 10 off`, color: '#7ee0c8' });
    if (g.vows.toast) rows.push({ name: 'A glass raised', text: 'This boss starts with 15% of its health gone, and pays 1 fewer Spirit', color: '#7ee0c8' });
    if (g.vows.plain) rows.push({ name: 'Ticket stub', text: 'No riddles for the rest of this level', color: '#7ee0c8' });
    empty = 'No Blessings or Jinxes on this level. The path you pick after a boss brings them.';
  } else if (state.tab === 'room') {
    if (g.goal) rows.push({ name: 'Objective', text: `${g.goal.text}${g.goal.also ? `. ${g.goal.also.text}` : ''}`, color: '#ffe08a' });
    if (g.trial) rows.push({ name: 'Trial', text: TRIAL_TEXT[g.trial], color: '#ffe08a' });
    const BUFF: Record<string, string> = { charms: 'Extra Charms to place', frostbite: 'Your ball starts Frostbitten', chip: 'Weapons 25% faster', coolant: 'Weapon cooldowns 25% shorter', warm: 'Shielded against the first crack', tonic: 'Bouncier everything', lantern: 'Ink and darkness cannot touch you', midas: 'Double Souls', token: 'Pick 2 rewards', flood: 'Charms lend Frost', sponge: 'Soaks up the next Hex hit', peek: 'One extra Hex', grease: 'Faster ball', weighty: 'You shove harder', haunt: 'Something keeps touching the ball', gift: 'Something was left for you' };
    for (const [set, when] of [[g.buff, 'This room'], [g.next, 'Next fight']] as const) for (const k of Object.keys(set)) if (k === 'hexes' && set[k]) rows.push({ name: when, text: `${Math.abs(set[k])} ${set[k] > 0 ? 'more' : 'fewer'} Hex${Math.abs(set[k]) > 1 ? 'es' : ''}`, color: set[k] > 0 ? '#ff9d8a' : '#7ee0c8' }); else if (BUFF[k]) rows.push({ name: when, text: BUFF[k], color: '#7ee0c8' });
    if (g.bonusHeart) rows.push({ name: 'Next fight', text: `+${g.bonusHeart} Heart`, color: '#7ee0c8' });
    if (g.extraFoes) rows.push({ name: 'Next fight', text: `${g.extraFoes} extra enemies`, color: '#ff9d8a' });
    for (const s of STATUSES) if (g.ballStatus[s.key] > 0) rows.push({ name: `Ball: ${s.name}`, text: `${s.ball}. ${g.ballStatus[s.key].toFixed(0)}s left`, color: '#ff9d8a' });
    rows.push({ name: `${BALLS[g.ball].name} ball`, text: `${BALLS[g.ball].hint} "${flavor(`${BALLS[g.ball].name} ball`)}"`, color: '#eed29b' });
  } else if (state.tab === 'potions') {
    for (const b of g.bundles[4]) rows.push({ name: b.name, text: `${b.rooms === undefined ? 'Permanent' : b.rooms ? `${b.rooms} more active room${b.rooms > 1 ? 's' : ''}` : 'Wears off after this room'}. "${b.flavor}"`, color: '#ffe08a' }, ...tagsOf(b));
    empty = 'Nothing in your system. Alchemy Rooms, campfires and Hastur pour potions.';
  } else {
    [slotDef(g, 0), slotDef(g, 1), slotDef(g, 2), { name: `${BALLS[g.ball].name} ball` }].forEach((w, slot) => {
      if (!w) return;
      const tier = slot === 0 ? g.main.tier : slot === 3 ? g.ballTier : g.sides[slot - 1]!.tier;
      rows.push({ name: w.name, text: `${TIERS[tier]}. "${flavor(w.name)}"${g.bundles[slot].length ? '' : ' No bundles'}`, color: '#eed29b' });
      for (const b of g.bundles[slot]) rows.push({ name: `  ${b.name}`, text: `${b.types.length ? `Adds ${b.types.join(' and ')}. ` : ''}"${b.flavor}"`, color: '#ffe08a' }, ...tagsOf(b));
    });
  }
  // A row holds two lines. Longer text, like a potion's two or three verses, runs on into the rows below.
  const spread = rows.flatMap(r => { const lines = wrap(r.text, 76), out: Row[] = []; for (let i = 0; i < Math.max(1, lines.length); i += 2) out.push({ ...r, name: i ? '' : r.name, text: lines.slice(i, i + 2).join(' ') }); return out; });
  rows.splice(0, rows.length, ...spread);
  const PAGE = 15, pages = Math.max(1, Math.ceil(rows.length / PAGE)); state.page = Math.min(state.page, pages - 1);
  rows.slice(state.page * PAGE, (state.page + 1) * PAGE).forEach((r, i) => {
    add(6, 22 + i * 14.4, 118, 13, r.name, { size: 6, kind: 'text', align: 'left', color: r.off ? '#6d6a62' : r.color });
    add(124, 22 + i * 14.4, 270, 13, wrap(r.text, 76).slice(0, 2), { size: r.text.length > 76 || !r.name ? 5 : 5.8, kind: 'text', align: 'left', color: r.off ? '#6d6a62' : '#f5e8ca', strike: r.off });
  });
  if (!rows.length) add(20, 100, 360, 14, empty, { size: 7 });
  if (pages > 1) add(150, 240, 100, 13, `Page ${state.page + 1} of ${pages}`, { size: 6, kind: 'button', onPress: act(() => { state.page = (state.page + 1) % pages; }) });
}

/** The Pachinko roadmap: what waits under each lane. */
export function laneItems(add: Add, g: Game, foggy: boolean, bossName: (path: Path) => string): void {
  const n = g.paths.length, left = 73 + .15 * 170, wide = 1.17 * 170 / n, p = g.pachinko;
  g.paths.forEach((path, i) => {
    const won = p?.state === 'done' && p.lane === i, d = path.dungeon, count = (k: Node['kind']) => d?.nodes.filter(x => x.kind === k).length ?? 0, hide = foggy || path.unknown;
    const mods = path.label.replace('Rift: ', '').split(' + ');
    add(left + i * wide + 1, 126, wide - 2, 68, [path.rift ? 'Parallel rift' : `Level ${g.level + 1}, ${path.size}`, ...(path.rift ? ['This level again, plus'] : [hide ? 'Boss unknown' : bossName(path), hide ? 'Hidden: ?  Events: ?' : `Hidden: ${count('hidden')}  Events: ${count('event')}`]), ...(hide && !path.rift ? ['Modifiers unknown'] : mods.slice(0, 5))], { size: 5, kind: 'button', on: won, color: won ? '#ffffff' : path.rift ? '#c9a8ff' : '#ffe08a', label: `Lane ${i + 1}`, hint: hide && !path.rift ? 'This path keeps its secrets' : mods.map(m => { const r = RUN_MODS.find(o => o.name === m); return r ? `${m}: ${r.text}` : m; }).join('. '), onPress: () => undefined });
  });
}
