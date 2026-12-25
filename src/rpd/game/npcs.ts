/** Everyone and everything you bump into in safe rooms: shop stock, Patrons, events and Hidden Rooms. */
import { SeededRng } from '../../core/Rng';
import { BALLS, BOSSES, CHARACTERS, FX, SIDE_WEAPONS, TIERS, type CharacterId } from './data';
import { LEFT, RIGHT, TOP, ball, clamp, dist, live, maxHearts, type Game, type Point } from './core';
import { spawnFoe, summon } from './engine';
import { CLASPS, TAGS, addBundle, slotsOn, makeBundle, mod, randomBundle, tagDef, type Bundle, type Slot } from './mods';
import { ACTIVES, PRICE, activeTier, give, givePassive, lootInfo, pas, randomLoot, ranks, rollLoot, stash, tabInfo, take, type Loot } from './items';
import { begin, endEvent, equipSide, rollRewards, startRush } from './rooms';
import type { Node } from './dungeon';
import { snapshot } from './save';
import { escalate, greedyDialog, type Push } from './greedy';
import { collect, loneTag } from './drops';
import { skill } from './skills';
import { CHARMS, HEXES, socketsText } from './parts';
import { alias, clues, ramble } from './clues';
import { altarDialog } from './altars';
import { ALTARS, ALTAR_NAMES, isAltar } from './altarTexts';
import { bagFull, makeRoom, tabKey } from './fullbag';
import { THEMES, generatedName, speak, startTalk, type Talk } from './words';

export interface Choice { label: string; hint?: string; /** Why it cannot be picked. */ off?: string; run: (g: Game) => void; /** Always shown by name. */ plain?: boolean }
export interface Dialog { who: string; icon: string; line: string; talk?: Talk; options: Choice[]; leave?: string; /** Runs when you walk away. */ onLeave?: (g: Game) => void; /** A line of text the player may type over. */ input?: { value: string; set: (v: string) => void }; /** Clue words for each option, from what it gives. */ clues?: boolean; /** Your own things, listed by name. */ plain?: boolean; /** What this really is. Shown while you point at an answer. */ secret?: { name: string; text: string } }
export interface Ware extends Point { icon: string; name: string; text: string; price: number; coin?: 'heart' | 'spirit'; buy: (g: Game) => string; /** What is being sold, so a saved shop can sell it again. */ sale?: Sale; group?: number; tier: number; hidden?: boolean; at: number }
export type Sale = { kind: 'loot'; loot: Exclude<Loot, { kind: 'bundle' }> } | { kind: 'part'; key: string } | { kind: 'rank'; main: boolean } | { kind: 'sockets' } | { kind: 'gear'; item: Gear } | { kind: 'potion'; bundle: Bundle };
/** Hand over what was bought. Answers with a reason when it cannot. */
export function buyer(s: Sale): Ware['buy'] {
  switch (s.kind) {
    case 'loot': return h => give(h, s.loot);
    case 'part': return h => stash(h, `part:${s.key}`) ? '' : 'The Consumable Tab is full';
    case 'rank': return h => { if (s.main) h.main.tier++; else if (h.ballTier < 5) h.ballTier++; else return 'Already Ancient'; return ''; };
    case 'sockets': return h => stash(h, 'socket', 2) ? '' : 'The Consumable Tab is full';
    case 'gear': return keep(s.item);
    case 'potion': return h => { addBundle(h, 4, s.bundle); return ''; };
  }
}
export const sells = (sale: Sale) => ({ sale, buy: buyer(sale) });
export interface Npc extends Point { who: string; icon: string; vx: number; vy: number; wander: boolean; quiet: boolean; at: number; open: (g: Game) => Dialog }

export const PATRON: Record<string, string> = { Nyarlathotep: '1F576', Cthulhu: '1F991', GodMachine: '1F916', Dagon: '1F420', Hastur: '1F3AD', Lilith: '1F987' };
export const NPC_ICONS = [...Object.values(PATRON), '1F512', '1FA9E', '1F3B2', '1F4E6', '1F9FF', '26A0', '1F464'];

/** Walk away from whoever is talking. */
export function walkAway(g: Game): void { const d = g.dialog; g.dialog = undefined; d?.onLeave?.(g); }
/** Pick an option. A new dialog may replace this one; otherwise it closes. */
export function pick(g: Game, c: Choice): void { const was = g.dialog; if (c.off) { g.message = c.off; return; } 
  // Some options start a fight with its own prize. Remember how things stood, so a saved run still knows what it was playing for.
  const before = g.npcs.length && g.phase !== 'fight' ? snapshot(g) : '';
  c.run(g);
  if (before && g.onWin && g.phase === 'fight') g.challenge = { before, label: c.label };
  if (g.dialog === was) g.dialog = undefined;
}
const patron = (g: Game, who: string, options: Choice[], leave = 'Leave'): Dialog => { const talk = startTalk(g.rng, who); return { who, icon: PATRON[who], line: talk.line, talk, options, leave }; };
export const pay = (g: Game, n: number): boolean => { if (g.souls < n) return false; g.souls -= n; return true; };
export const afford = (g: Game, n: number) => g.souls < n ? `Needs ${n} Souls` : undefined;
const tierUp = (g: Game, pickBall = false): string => { const gear = [g.main, ...g.sides.filter(s => s !== null)].filter(s => s.tier < 5).sort((a, b) => a.tier - b.tier)[0]; if (pickBall || !gear) { g.ballTier = Math.min(5, g.ballTier + 1); return 'Your ball ranks up'; } gear.tier++; return `A weapon reaches ${TIERS[gear.tier]}`; };
export const scar = (g: Game) => { g.scars++; g.hearts = Math.min(g.hearts, maxHearts(g)); };
export const curse = (g: Game, rooms = 1): Bundle => { const list = TAGS.filter(t => t.curse && !t.needs && t.tier < 3); return makeBundle(g.rng, { [list[Math.floor(g.rng.next() * list.length)].key]: 1 }, undefined, rooms); };
const greyed = (g: Game) => { addBundle(g, 4, curse(g)); };

/* ------------------------------------------------------------- Stock */
/** Shop prices: tier first, then level, then every discount and markup in play. */
export function priceOf(g: Game, base: number): number {
  return Math.max(1, Math.round(base * (1 + .1 * (g.level - 1)) * Math.max(.3, 1 - .1 * mod(g, 'discount') + .15 * mod(g, 'markup') - (mod(g, 'scrambler') ? .2 : 0) - .05 * skill(g, 'regular')) * (mod(g, 'abyss') ? 2 : 1)));
}
const lootWare = (g: Game, l: Exclude<Loot, { kind: 'bundle' }>, base = 1): Omit<Ware, 'x' | 'y' | 'at'> => { const i = lootInfo(l); return { icon: i.icon, name: i.name, text: i.text, tier: i.tier, price: base ? priceOf(g, PRICE[i.tier] * base * (l.kind === 'consumable' ? .8 : 1.3)) : 0, ...sells({ kind: 'loot', loot: l }) }; };
/** Put goods on the room's own pegs, spread out. */
export function lay(g: Game, list: Omit<Ware, 'x' | 'y' | 'at'>[]): void {
  const pegs = g.table.board.attachmentPoints.map(s => ({ x: s.x * 1.5, y: s.y })).filter(p => !g.npcs.some(n => !n.wander && dist(n, p) < .05)).sort((a, b) => a.y - b.y || a.x - b.x);
  // Shops with more goods than pegs squeeze the rest onto open felt.
  for (let i = 0; pegs.length < list.length && i < 300; i++) { const p = { x: .28 + g.rng.next() * .9, y: .16 + g.rng.next() * .42 }; if (pegs.every(q => dist(p, q) > .1) && g.npcs.every(n => dist(n, p) > .12)) pegs.push(p); }
  g.wares = list.map((w, i) => ({ ...w, ...pegs[i], at: -9 }));
}
const npc = (g: Game, who: string, wander: boolean, open: Npc['open']): void => {
  const peg = g.table.board.attachmentPoints.map(s => ({ x: s.x * 1.5, y: s.y })).sort((a, b) => dist(a, { x: .735, y: .3 }) - dist(b, { x: .735, y: .3 }))[0];
  g.npcs.push({ who, icon: PATRON[who] ?? '1F464', x: wander ? .4 : peg.x, y: wander ? .5 : peg.y, vx: wander ? .09 : 0, vy: wander ? -.05 : 0, wander, quiet: false, at: -9, open });
};
export function furnish(g: Game, node: Node): void {
  g.npcs = []; g.wares = []; g.reroll = undefined;
  switch (node.kind) {
    case 'shop': shop(g); break;
    case 'forge': forge(g); break;
    case 'alchemy': alchemy(g); break;
    case 'treasure': treasure(g); break;
    case 'greedy': g.npcs.push({ who: 'Greedy Path', icon: '1F7E1', x: .735, y: .36, vx: 0, vy: 0, wander: false, quiet: false, at: -9, open: greedyDialog }); g.dialog = greedyDialog(g); break;
    case 'event': event(g, node); break;
    case 'hidden': hidden(g, node); break;
  }
}
/** Who says what, worked out from the room alone. Used when a saved run opens its doors again. */
export function openFor(g: Game, node: Node, who: string): Npc['open'] {
  if (node.kind === 'greedy') return greedyDialog;
  if (node.kind === 'hidden') return openHidden;
  if (node.kind === 'event') return isMini(g, node) ? miniboss : h => talkTo(h, who);
  if (node.kind === 'shop') return who === 'Cthulhu' ? cthulhuShop : nyarl;
  if (node.kind === 'forge') return who === 'Dagon' ? dagonForge : godMachine;
  return who === 'Lilith' ? lilithAlchemy : hastur;
}
/** The reroll a room offers. */
export const restock = (g: Game): Game['reroll'] => g.phase === 'reward' ? rollRewards : ({ shop: stockShop, forge: stockForge, alchemy: stockAlchemy, treasure } as Partial<Record<Node['kind'], (h: Game) => void>>)[g.here.kind];
const lootTier = (g: Game, plus = 0) => Math.min(5, Math.floor(g.level / 3) + plus);

/* -------------------------------------------------------------- Shop */
function stockShop(g: Game): void {
  const t = lootTier(g, 1), list: Omit<Ware, 'x' | 'y' | 'at'>[] = [];
  const extra = mod(g, 'loaded'), thin = mod(g, 'fickle');
  for (let i = 0; i < 2; i++) list.push(lootWare(g, randomLoot(g, Math.max(0, t - thin), 'consumable')));
  list.push(lootWare(g, { kind: 'consumable', key: 'flask' }));
  // Loose parts for the board: always a Charm, sometimes a Hex for someone who wants one.
  const loose = (specs: typeof CHARMS, tier: number) => { const p = specs[Math.floor(g.rng.next() * specs.length)]; list.push({ icon: p.icon, name: p.name, text: `${socketsText(p)}. ${p.hint} Goes to your Consumable Tab`, tier, price: priceOf(g, 5 + 4 * p.span), ...sells({ kind: 'part', key: p.key }) }); };
  loose(CHARMS.filter(c => c.key !== 'mount'), 0);
  if (g.rng.next() < .35) loose(HEXES.filter(h => h.key !== 'drain'), 1);
  for (let i = 0; i < 2 + extra; i++) list.push(lootWare(g, randomLoot(g, Math.max(0, t - thin), 'passive')));
  list.push(lootWare(g, randomLoot(g, t, 'active')));
  const up2 = g.main.tier < 5;
  list.push({ icon: '2B06', name: up2 ? 'Weapon tier-up' : 'Ball tier-up', text: up2 ? 'Raises your main weapon a tier' : 'Raises your ball a tier', tier: 3, price: priceOf(g, 24 + 14 * g.main.tier), ...sells({ kind: 'rank', main: up2 }) });
  list.push({ icon: '1F536', name: '2 personal sockets', text: 'Go to your Consumable Tab', tier: 0, price: priceOf(g, 6), ...sells({ kind: 'sockets' }) });
  // No doubles on the shelf.
  lay(g, list.filter((w, i) => list.findIndex(o => o.name === w.name) === i));
}
export const rerollCost = (g: Game): number => g.rerolls < ranks(g, 'sticker') ? 0 : Math.max(1, Math.round(5 * (mod(g, 'reroll') ? 3 : mod(g, 'wheel') ? 1.5 : 2) ** g.rerolls * (1 - .1 * pas(g, 'sticker'))));
export const sellShare = (g: Game) => (mod(g, 'abyss') ? .4 : .8) + .1 * pas(g, 'sticker');
function shop(g: Game): void {
  g.rerolls = 0;
  npc(g, 'Nyarlathotep', false, nyarl); npc(g, 'Cthulhu', true, cthulhuShop);
  stockShop(g);
  g.reroll = h => stockShop(h);
}
const nyarl = (g: Game): Dialog => patron(g, 'Nyarlathotep', [
  { label: `Reroll the shop: ${rerollCost(g)} Souls`, hint: 'The price climbs each time', off: afford(g, rerollCost(g)), run: h => { pay(h, rerollCost(h)); h.rerolls++; stockShop(h); h.message = 'New stock'; } },
  { label: 'Sell something', hint: `He pays ${Math.round(sellShare(g) * 100)}%`, run: h => { h.dialog = sellMenu(h); } },
]);
function sellMenu(g: Game): Dialog {
  const share = sellShare(g), worth = (tier: number, k: number) => Math.max(1, Math.floor(PRICE[tier] * k * share));
  const goods: Choice[] = [
    ...g.tab.map((s): Choice => { const i = tabInfo(s.key), n = worth(i.tier, .8); return { label: `${i.name}: ${n} Souls`, hint: `You hold ${s.n}`, run: h => { take(h, s.key); h.souls += n; h.dialog = sellMenu(h); } }; }),
    ...g.actives.flatMap((a, i): Choice[] => a ? [{ label: `${ACTIVES.find(d => d.key === a.key)!.name}: ${worth(activeTier(a), 1.3)} Souls`, run: h => { h.souls += worth(activeTier(a), 1.3); h.actives[i] = null; h.dialog = sellMenu(h); } }] : []),
  ];
  // Weapons, balls and bundles waiting in the Equipment Tab sell too.
  const gearWorth = (it: Gear) => Math.max(1, Math.floor(share * (it.kind === 'bundle' ? bundlePrice(it.bundle) : it.kind === 'ball' ? 16 : 12 + 8 * (it.tier ?? 1))));
  goods.push(...g.gear.map((it): Choice => ({ label: `${gearName(it)}: ${gearWorth(it)} Souls`, hint: 'From your Equipment Tab', run: h => { h.souls += gearWorth(it); h.gear = h.gear.filter(o => o !== it); h.dialog = sellMenu(h); } })));
  return { ...patron(g, 'Nyarlathotep', goods.slice(0, 9)), plain: true, leave: 'Done selling' };
}
const cthulhuShop = (g: Game): Dialog => patron(g, 'Cthulhu', [
  { label: 'Peek Beyond the Walls', hint: 'Reveals every Hidden Room. Your next fight has more Hexes', run: h => { h.dungeon.nodes.forEach(n => { if (n.kind === 'hidden') n.known = true; }); h.next.peek = 9999; h.message = 'The walls thin'; leaveBoard(h, 'Cthulhu'); } },
  { label: "Dreamer's Wager", hint: 'One of three sealed relics. Some bite', run: h => { h.dialog = wager(h); leaveBoard(h, 'Cthulhu'); } },
  { label: 'Accept the Gaze', hint: 'Enemies act 20% faster this level, and a Rare+ item now', run: h => { h.mods.restless = (h.mods.restless ?? 0) + 1; const l = randomLoot(h, 3); h.message = give(h, l) || `Given ${lootInfo(l).name}`; leaveBoard(h, 'Cthulhu'); } },
]);
const wager = (g: Game): Dialog => ({ ...patron(g, 'Cthulhu', ['Left', 'Middle', 'Right'].map((label): Choice => ({ label: `${label} relic`, run: h => { if (h.rng.next() < .3) { addBundle(h, 4, curse(h, 2)); h.message = 'A Curse, for 2 rooms'; return; } if (h.rng.next() < .25) { h.spirits += 2; h.message = '+2 Spirits'; return; } const l = randomLoot(h, 3); h.message = give(h, l) || `Inside: ${lootInfo(l).name}`; } }))) });
const leaveBoard = (g: Game, who: string) => { g.npcs = g.npcs.filter(n => n.who !== who); };

/* ------------------------------------------------------------- Forge */
export type Gear = { kind: 'side'; id: number; tier?: number; bundles?: Bundle[] } | { kind: 'main'; who: CharacterId; id: number; tier?: number; bundles?: Bundle[] } | { kind: 'ball'; id: number } | { kind: 'bundle'; bundle: Bundle };
export const GEAR_SLOTS = 10;
export const gearName = (it: Gear) => it.kind === 'side' ? SIDE_WEAPONS[it.id].name : it.kind === 'main' ? CHARACTERS[it.who].mains[it.id].name : it.kind === 'ball' ? `${BALLS[it.id].name} ball` : it.bundle.name;
export const tagList = (b: Bundle) => Object.entries(b.tags).map(([k, n]) => `${tagDef(k).name}${n > 1 ? ` x${n}` : ''}`).join(', ');
export const keep = (item: Gear) => (g: Game): string => { if (g.gear.length >= GEAR_SLOTS) return 'The Equipment Tab is full'; g.gear.push(item); return ''; };
/** Enchantments add their price; every Curse takes some off. */
export const bundlePrice = (b: Bundle) => Math.max(2, Object.entries(b.tags).reduce((n, [k, v]) => n + (tagDef(k).curse ? -.45 : .75) * PRICE[tagDef(k).tier] * v, 0));
const bundleWare = (g: Game, b: Bundle, free = false): Omit<Ware, 'x' | 'y' | 'at'> => ({ icon: Object.keys(b.tags).some(k => tagDef(k).curse) ? '1F4DC' : '2728', name: b.name, text: tagList(b), tier: b.tier, price: free ? 0 : priceOf(g, bundlePrice(b)), ...sells({ kind: 'gear', item: { kind: 'bundle', bundle: b } }) });
function stockForge(g: Game): void {
  const t = lootTier(g, 1), side = rollLoot(g, SIDE_WEAPONS.map((s, id) => ({ tier: s.start, id })), t + 1).id, ballId = Math.floor(g.rng.next() * BALLS.length);
  const lone = (bad: boolean) => loneTag(g, bad, t + 1), mains = CHARACTERS[g.character].mains, m = Math.floor(g.rng.next() * mains.length);
  const slot = () => (g.rng.next() < .5 ? 0 : 3) as Slot;
  lay(g, [
    { icon: SIDE_WEAPONS[side].icon, name: SIDE_WEAPONS[side].name, text: 'Side weapon. Strike it on at the GodMachine', tier: SIDE_WEAPONS[side].start, price: priceOf(g, 12 + 8 * SIDE_WEAPONS[side].start), ...sells({ kind: 'gear', item: { kind: 'side', id: side } }) },
    { icon: mains[m].icon, name: mains[m].name, text: m === g.main.id ? 'Main weapon. A copy ranks yours up at the GodMachine' : 'Main weapon. Swap to it at the GodMachine or in a Calm Room', tier: g.main.tier, price: priceOf(g, 20 + 10 * g.main.tier), ...sells({ kind: 'gear', item: { kind: 'main', who: g.character, id: m } }) },
    { icon: BALLS[ballId].icon, name: `${BALLS[ballId].name} ball`, text: BALLS[ballId].hint, tier: 1, price: priceOf(g, 16), ...sells({ kind: 'gear', item: { kind: 'ball', id: ballId } }) },
    bundleWare(g, randomBundle(g, Math.min(5, t + 1), slot())), ...(mod(g, 'fickle') ? [] : [bundleWare(g, randomBundle(g, t, slot()))]),
    bundleWare(g, lone(false)), bundleWare(g, lone(true)),
  ]);
}
function forge(g: Game): void { npc(g, 'GodMachine', false, godMachine); npc(g, 'Dagon', true, dagonForge); stockForge(g); g.reroll = h => stockForge(h); }
export const godMachine = (g: Game): Dialog => ({ plain: true, ...patron(g, 'GodMachine', [...(g.gear.length ? g.gear.slice(0, 8).map((it, i): Choice => ({ label: `Strike: ${gearName(it)}`, hint: gearHint(it), run: h => strike(h, i) })) : [{ label: 'Nothing in your Equipment Tab', off: 'Buy something from the forge first', run: () => undefined }]), { label: 'Open a bundle slot', hint: 'One more bundle fits on an item, for good. Costs Souls and a Curse', run: h => { h.dialog = claspDialog(h); } }]) });
export const wornNames = (g: Game): string[] => [CHARACTERS[g.character].mains[g.main.id].name, ...g.sides.map(s => s ? SIDE_WEAPONS[s.id].name : ''), `${BALLS[g.ball].name} ball`];
/** Take on a Curse and pay a few Souls for a fourth, then a fifth, bundle slot. */
export function claspDialog(g: Game): Dialog {
  return { who: 'GodMachine', icon: PATRON.GodMachine, plain: true, line: 'More room for more weight.', leave: 'Not now', options: wornNames(g).flatMap((n, slot): Choice[] => {
    if (!n) return [];
    const list = g.bundles[slot], open = slotsOn(list) - 3, cost = 10 + 10 * open;
    return [{ label: open >= CLASPS ? n : `${n}: ${cost} Souls and a Curse`, hint: `Holds ${slotsOn(list)} bundles now`, off: open >= CLASPS ? `Already holds ${slotsOn(list)} bundles` : afford(g, cost), run: h => {
      const c: Bundle = { ...curse(h), name: 'Clasp', rooms: undefined, clasp: true }, no = addBundle(h, slot as Slot, c);
      if (no) { h.message = no; return; }
      pay(h, cost); h.message = `${n} now holds ${slotsOn(h.bundles[slot])} bundles, and carries ${tagList(c)}`;
    } }];
  }) };
}
/** Calm Rooms let you change weapons and balls, but only the GodMachine strikes Enchantments. */
export const canSwap = (g: Game) => g.here.kind === 'calm' && g.phase !== 'fight';
export function swapDialog(g: Game): Dialog {
  const list = g.gear.map((it, i) => ({ it, i })).filter(o => o.it.kind !== 'bundle').slice(0, 9);
  return { plain: true, who: 'Equipment Tab', icon: '1F392', line: 'Calm Rooms are for changing your mind. What you take off waits here.', leave: 'Done', options: list.map(({ it, i }): Choice => ({ label: gearName(it), hint: gearHint(it), run: h => { strike(h, i); if (!h.dialog || h.dialog.who === 'Equipment Tab') h.dialog = h.gear.some(o => o.kind !== 'bundle') ? swapDialog(h) : undefined; } })) };
}
const gearHint = (it: Gear) => it.kind === 'bundle' ? tagList(it.bundle) : it.kind === 'ball' ? 'A duplicate ranks your ball up' : 'A duplicate merges and ranks up';
/** Fix something from the Equipment Tab onto what you carry. Whatever comes off goes back into the Tab. */
export function strike(g: Game, i: number): void {
  const it = g.gear[i], used = () => { const k = g.gear.indexOf(it); if (k >= 0) g.gear.splice(k, 1); };
  if (it.kind === 'ball') {
    used();
    if (g.balls.includes(it.id)) { g.ballTier = Math.min(5, g.ballTier + 1); g.message = 'Merged: your ball ranks up'; } else g.message = `Now rolling the ${BALLS[it.id].name} ball`;
    g.balls = [...g.balls.filter(b => b !== it.id), it.id]; g.ball = it.id; return;
  }
  if (it.kind === 'main') {
    if (it.who !== g.character) { g.message = 'That is not your kind of weapon'; return; }
    used();
    if (it.id === g.main.id) { g.main.tier = Math.min(5, g.main.tier + 1); g.message = 'Merged and ranked up'; return; }
    g.gear.push({ kind: 'main', who: g.character, id: g.main.id, tier: g.main.tier, bundles: g.bundles[0] });
    g.main = { id: it.id, tier: it.tier ?? g.main.tier }; g.bundles[0] = it.bundles ?? [];
    g.message = `Now fighting with the ${gearName(it)}`; return;
  }
  if (it.kind === 'side') {
    const wear = (h: Game, slot: number) => { used(); const same = h.sides[slot]?.id === it.id; equipSide(h, slot, it.id, it.tier); if (!same && it.bundles) h.bundles[slot + 1] = it.bundles; h.message = same ? 'Merged and ranked up' : `${gearName(it)} equipped`; };
    const held = g.sides.findIndex(s => s?.id === it.id), empty = g.sides.indexOf(null);
    if (held >= 0 || empty >= 0) { wear(g, held >= 0 ? held : empty); return; }
    g.dialog = { who: 'GodMachine', icon: PATRON.GodMachine, plain: true, line: `Which side weapon makes way for ${gearName(it)}?`, options: g.sides.map((s, slot): Choice => ({ label: SIDE_WEAPONS[s!.id].name, hint: 'It goes to your Equipment Tab, bundles and all', run: h => wear(h, slot) })), leave: 'Neither' };
    return;
  }
  const names = wornNames(g);
  g.dialog = { who: 'GodMachine', icon: PATRON.GodMachine, plain: true, line: it.bundle.flavor, options: names.flatMap((n, slot): Choice[] => n ? [{ label: `Onto ${n}`, hint: tagList(it.bundle), run: h => { const no = addBundle(h, slot as Slot, it.bundle); if (no) h.message = no; else { used(); h.message = `${it.bundle.name} struck onto ${n}`; } } }] : []), leave: 'Not now' };
}

/* --------------------------------------------------------- Workbench */
interface Bench { who: string; /** Pieces still to make. */ left: number; goods: number; bads: number; /** Enchantments allowed before each new one costs a Curse. */ free: number; potion?: boolean; finish: (g: Game) => void }
/** Build your own bundle or potion, tag by tag, and name it yourself. */
export function workbench(g: Game, bench: Bench): Dialog {
  const icon = PATRON[bench.who] ?? '2692', what = bench.potion ? 'potion' : 'bundle', tags: Record<string, number> = {};
  let name = '', offer = 0;
  const sum = (curse: boolean) => Object.entries(tags).reduce((n, [k, v]) => n + (tagDef(k).curse === curse ? v : 0), 0);
  const deal = (curse: boolean, n: number) => { const r = new SeededRng(`${g.level}-${g.here.id}-${bench.left}-${offer}-${curse}`), list = TAGS.filter(t => t.curse === curse && !tags[t.key] && !(t.foil && tags[t.foil])); return Array.from({ length: Math.min(n, list.length) }, () => list.splice(Math.floor(r.next() * list.length), 1)[0]); };
  const listed = () => Object.keys(tags).length ? Object.entries(tags).map(([k, n]) => `${tagDef(k).name}${n > 1 ? ` x${n}` : ''}`).join(', ') : 'nothing yet';
  const made = (h: Game) => {
    const b = makeBundle(h.rng, { ...tags }, undefined, bench.potion ? 3 : undefined);
    if (name) b.name = name;
    const no = bench.potion ? addBundle(h, 4, b) : keep({ kind: 'bundle', bundle: b })(h);
    if (no) { h.message = no; h.dialog = pickTags(h); return; }
    h.here.made = (h.here.made ?? 0) + 1; h.message = `${bench.potion ? 'Drank' : 'Forged'} ${b.name}`;
    if (bench.left > 1) h.dialog = workbench(h, { ...bench, left: bench.left - 1 }); else { h.dialog = undefined; bench.finish(h); }
  };
  const naming = (h: Game): Dialog => {
    name ||= generatedName(h.rng, Object.keys(tags).map(k => tagDef(k).words));
    return { plain: true, who: `Name your ${what}`, icon, line: listed(), input: { value: name, set: v => { name = v.slice(0, 28); } }, leave: 'Throw it away', options: [{ label: bench.potion ? 'Drink it' : 'Strike it', hint: bench.potion ? 'Lasts 3 active rooms' : 'Goes to your Equipment Tab', run: made }, { label: 'Scramble another name', run: k => { name = ''; k.dialog = naming(k); } }, { label: 'Back to the bench', run: k => { k.dialog = pickTags(k); } }] };
  };
  const price = (): Dialog => ({ plain: true, who: bench.who, icon, line: `One more Enchantment asks for a Curse. So far: ${listed()}.`, leave: 'Throw it away', options: deal(true, 4).map((t): Choice => ({ label: t.name, hint: t.text, run: k => { tags[t.key] = 1; offer++; k.dialog = pickTags(k); } })) });
  function pickTags(h: Game): Dialog {
    const goods = sum(false), bads = sum(true), owes = Math.max(0, goods - bench.free + 1) > bads, more = goods < bench.goods && !(owes && bads >= bench.bads);
    const add: Choice[] = more ? owes && goods >= bench.free ? [{ label: 'Add another Enchantment', hint: 'Costs a Curse first', run: k => { k.dialog = price(); } }]
      : [...deal(false, 5).map((t): Choice => ({ label: t.name, hint: `${TIERS[t.tier]}. ${t.text}`, run: k => { tags[t.key] = 1; offer++; k.dialog = pickTags(k); } })), { label: 'Show me others', run: k => { offer++; k.dialog = pickTags(k); } }] : [];
    const stack: Choice[] = more && goods && !owes ? [{ label: `Double up ${tagDef(Object.keys(tags).find(k => !tagDef(k).curse)!).name}`, hint: 'A second stack counts as another Enchantment', run: k => { const key = Object.keys(tags).find(x => !tagDef(x).curse)!; tags[key] = Math.min(3, tags[key] + 1); offer++; k.dialog = pickTags(k); } }] : [];
    void h;
    return { plain: true, who: `${bench.who}: ${bench.left} ${what}${bench.left > 1 ? 's' : ''} left to make`, icon, line: `On the bench: ${listed()}.`, leave: 'Stop here', options: [...add, ...stack, ...(goods ? [{ label: 'Finish it', hint: listed(), run: (k: Game) => { k.dialog = naming(k); } }] : [])] };
  }
  return pickTags(g);
}
const dagonForge = (g: Game): Dialog => patron(g, 'Dagon', [
  { label: 'Reforge Ball Core', hint: 'Repairs every crack. The ball is heavier-hitting and bouncier for the run', run: h => { h.cracks = 0; h.core++; h.message = 'The core sets harder'; leaveBoard(h, 'Dagon'); } },
  { label: 'Flood the Pegs', hint: 'Charms in the next fight lend Frost to your strikes', run: h => { h.next.flood = 9999; h.message = 'The tide will follow you'; leaveBoard(h, 'Dagon'); } },
  { label: 'Deep Challenge', hint: 'Hit every target now for a weapon rank-up. Hearts are at stake', run: h => { leaveBoard(h, 'Dagon'); begin(h, 'targets', 0, w => { w.message = `Tide turned. ${tierUp(w)}`; }); } },
]);

/* ----------------------------------------------------------- Alchemy */
function stockAlchemy(g: Game): void {
  lay(g, [0, 1, 2, 3].map(() => { const b = randomBundle(g, Math.min(4, Math.max(0, lootTier(g) + Math.floor(g.rng.next() * 3))), 4); return { icon: '1F9EA', name: b.name, text: `${tagList(b)} for ${b.rooms} rooms`, tier: b.tier, price: 0, ...sells({ kind: 'potion', bundle: b }) }; }));
}
function alchemy(g: Game): void { npc(g, 'Hastur', false, hastur); npc(g, 'Lilith', true, lilithAlchemy); stockAlchemy(g); g.reroll = h => stockAlchemy(h); }
const hastur = (g: Game): Dialog => patron(g, 'Hastur', (g.bundles.flatMap((list, slot) => list.map((b, i) => ({ b, slot, i }))).filter(o => !o.b.clasp).slice(0, 9)).map(({ b, slot, i }): Choice => { const cost = 6 + 4 * b.tier; return { label: `Clear ${b.name}: ${cost} Souls`, hint: tagList(b), off: afford(g, cost), run: h => { pay(h, cost); h.bundles[slot].splice(i, 1); h.message = `${b.name} is gone`; } }; }));
const lilithAlchemy = (g: Game): Dialog => patron(g, 'Lilith', [
  mirrorItem(g),
  { label: 'Make It Permanent', hint: 'One potion never wears off, minus one tag if it has several', off: g.bundles[4].some(b => b.rooms !== undefined) ? undefined : 'Drink a potion first', run: h => { const b = h.bundles[4].find(x => x.rooms !== undefined)!; b.rooms = undefined; const keys = Object.keys(b.tags); if (keys.length > 1) delete b.tags[keys.find(k => tagDef(k).curse) ?? keys[0]]; h.message = `${b.name} is yours for good`; leaveBoard(h, 'Lilith'); } },
  { label: 'Blood-Ink Exchange', hint: 'Lose 1 max Heart for good. Gain a Mythic+ passive', off: maxHearts(g) <= 1 ? 'You have no Heart to spare' : undefined, run: h => { scar(h); const l = randomLoot(h, 4, 'passive'); give(h, l); h.message = `Signed: ${lootInfo(l).name}`; leaveBoard(h, 'Lilith'); } },
]);
const mirrorItem = (g: Game): Choice => ({ label: 'Mirror a Consumable', hint: 'Copies the best one you hold. Rare or better adds a Curse', off: g.tab.length ? undefined : 'You hold nothing to mirror', run: h => { const best = [...h.tab].sort((a, b) => tabInfo(b.key).tier - tabInfo(a.key).tier)[0]; if (!stash(h, best.key)) { h.message = 'No room for a copy'; return; } if (tabInfo(best.key).tier >= 2) greyed(h); h.message = `Copied ${tabInfo(best.key).name}`; leaveBoard(h, 'Lilith'); } });

/* ---------------------------------------------------------- Treasure */
/** Pick one, or two in the deeper half of a world; then the rest vanish. */
export const treasurePicks = (g: Game) => g.level >= 5 ? 2 : 1;
function treasure(g: Game): void {
  const t = lootTier(g, 1), list = [randomLoot(g, t, 'passive'), randomLoot(g, t, 'active'), randomLoot(g, t, 'consumable')];
  if (mod(g, 'payday')) list.push(randomLoot(g, t + 1, 'passive'));
  lay(g, [...list.map(l => ({ ...lootWare(g, l, 0), group: 1 })), { ...bundleWare(g, randomBundle(g, t, 0), true), group: 1 }]);
  g.reroll = h => treasure(h);
  g.here.takes = treasurePicks(g);
  g.message = g.here.takes > 1 ? 'Take two' : 'Take one';
}

/* ------------------------------------------------------------ Events */
const STORIES = ['The Cracked Shrine', 'The Loaded Table', 'The Quiet Workbench', 'The Melting Pot', 'The Static Room', 'The Skill Shot', 'The Haunted Table'] as const;
export const EVENTS = [...STORIES, 'Nyarlathotep', 'GodMachine', 'Hastur', 'Dagon', 'Cthulhu', 'Lilith', ...ALTAR_NAMES] as const;
const isMini = (g: Game, node: Node) => !!node.mini || g.world > 1 && node.variant % 7 === 0;
function event(g: Game, node: Node): void {
  // The Long Table is the last on the list, and only set from World 2.
  const name = EVENTS[node.variant % (EVENTS.length - (g.world > 1 ? 0 : 1))];
  // World 2 and later can hide a Miniboss Room behind the question mark.
  if (isMini(g, node)) { npc(g, 'GodMachine', false, miniboss); g.dialog = miniboss(); return; }
  npc(g, name, false, h => talkTo(h, name));
  g.npcs[0].icon = isAltar(name) ? ALTARS[name].icon : PATRON[name] ?? STORY_ICON[name];
  g.dialog = talkTo(g, name);
}
const talkTo = (h: Game, name: string) => h.here.used ? spent(h) : eventDialog(h, name);
const STORY_ICON: Record<string, string> = { 'The Cracked Shrine': '26EA', 'The Loaded Table': '1F3B2', 'The Quiet Workbench': '1F6E0', 'The Melting Pot': '2697', 'The Static Room': '1F4DE', 'The Skill Shot': '1F3AF', 'The Haunted Table': '1F56F' };
export const EVENT_ICONS = ['1F56F', '26EA', '1F6E0', '1F4DE', '1F576', '1F916', '1F420', '1F987', ...Object.values(ALTARS).map(a => a.icon)];
const spent = (g: Game): Dialog => ({ who: 'Quiet', icon: FX.dial, line: speak(g.rng, [{ pool: THEMES['The Static Room'], weight: 2 }]), options: [], leave: 'Move on' });
const miniboss = (): Dialog => ({ who: 'Miniboss Room', icon: '1F480', line: `Five old bosses remember you. ${ramble('five', 'boss damage')}`, options: [{ label: 'Fight all five', hint: 'Bosses from World 1, at this level. Pays a Legendary item and 5 Spirits', run: h => { h.here.used = true; begin(h, 'kill', 0, w => { w.spirits += 5; const l = randomLoot(w, 4); w.message = give(w, l) || `Won ${lootInfo(l).name}`; endEvent(w, { risky: true }); }); for (let i = 0; i < 5; i++) { const b = summon(h, BOSSES[(h.here.variant + i * 2) % 12], .35 + i * .19, .18 + (i % 2) * .16, true); b.hp = b.maxHp = Math.ceil(b.maxHp * .45); } } }], leave: 'Slip away' });
function eventOffers(g: Game, name: string): Dialog {
  // A Patron's replies are built from the very words on show, so the line and the talk are one thing.
  const talk = name in PATRON ? startTalk(g.rng, name) : undefined, line = talk?.line ?? speak(g.rng, [{ pool: THEMES[name], weight: 4 }]);
  const opt = (label: string, hint: string, how: { risky?: boolean; passed?: boolean; treasure?: boolean }, act: (h: Game) => string | void, off?: string): Choice => ({ label, hint, off, run: h => { const said = act(h); if (said) h.message = said; endEvent(h, how); } });
  const loot = (h: Game, tier: number, kind?: 'passive' | 'active' | 'consumable') => { const l = randomLoot(h, tier, kind); return give(h, l) || `Gained ${lootInfo(l).name}`; };
  const both = (d: Partial<Dialog> & { options: Choice[] }): Dialog => ({ who: name, icon: PATRON[name] ?? STORY_ICON[name], line, clues: true, leave: 'Walk away', talk, ...d });
  // The greedy answer: fight for it, right here, for much better loot.
  const push = (label: string, how: Push, tier: number): Choice => ({ label, hint: `Turns this room into ${how === 'ambush' ? 'an Ambush' : how === 'trap' ? 'a Trap' : 'a Trial'}. Win a ${TIERS[tier]} item, a ${TIERS[Math.min(5, tier)]} bundle and 2 Spirits`, run: h => { h.here.used = true; escalate(h, how, 1, (w, _lost, late) => { if (late) w.message = 'Too slow. It is gone'; else { w.spirits += 2; w.message = [collect(w, randomLoot(w, tier)), collect(w, { kind: 'bundle', bundle: randomBundle(w, tier, 0) })].join('. '); } endEvent(w, { risky: true }); }); } });
  switch (name) {
    case 'The Skill Shot': return both({ leave: 'Not today', options: [
      { label: 'Take the shot', hint: 'Hit every target in 30 seconds for a Mythic item. Miss out and the ball cracks', run: h => { h.here.used = true; begin(h, 'targets', 0, w => { const late = w.failed; w.failed = false; w.trial = undefined; w.clockLeft = 0; if (late) { w.cracks = Math.min(2, w.cracks + 1); w.message = 'Out of time. The ball takes a crack'; } else w.message = collect(w, randomLoot(w, 3)); endEvent(w, { risky: true }); }); h.trial = 'timer'; h.clockLeft = 30; h.goal!.text = 'Skill Shot'; } },
      opt('Practise instead', 'A Common consumable, no strings', { passed: true }, h => collect(h, randomLoot(h, 0, 'consumable'))),
    ] });
    case 'The Haunted Table': return both({ leave: 'Back away', options: [
      { label: 'Play it anyway', hint: 'Last 25 seconds while gravity and your ball misbehave. Pays a Mythic bundle and 25 Souls', run: h => { h.here.used = true; begin(h, 'survive', 2, w => { w.souls += 25; for (const k of Object.keys(w.buff)) if (k.startsWith('mod:') || k === 'haunt') delete w.buff[k]; w.message = `${collect(w, { kind: 'bundle', bundle: randomBundle(w, 3, 3) })}. +25 Souls`; endEvent(w, { risky: true }); }); h.goal!.need = 25; h.goal!.text = 'Haunted: hold on for 25 seconds'; h.buff[`mod:${['mirror', 'zero', 'lead'][h.here.variant % 3]}`] = 999; h.buff.haunt = 999; } },
      opt('Light a candle: 10 Souls', 'Calms the room. +1 Heart next fight', {}, h => { pay(h, 10); h.bonusHeart++; return 'It settles'; }, afford(g, 10)),
    ] });
    case 'The Cracked Shrine': return both({ options: [
      push('Take the whole altar', 'trap', 4),
      opt('Offer your ball', 'Crack the ball once. Gain a Mythic passive', { risky: true, treasure: true }, h => { h.cracks = Math.min(2, h.cracks + 1); return loot(h, 3, 'passive'); }),
      opt('Pay the toll: 20 Souls', 'Your next fight starts with a shield', {}, h => { pay(h, 20); h.next.warm = 9999; return 'The room exhales'; }, afford(g, 20)),
      opt('Walk away clean', 'Better odds of a Greedy Path', { passed: true }, () => 'You leave it humming'),
    ] });
    case 'The Loaded Table': return both({ options: [
      push('Accuse the dealer', 'ambush', 4),
      opt('Double or nothing', 'Coin flip for half your Souls', { risky: true }, h => { const stake = Math.max(1, Math.floor(h.souls / 2)); if (h.rng.next() < .48) { h.souls += stake; return `Won ${stake} Souls`; } h.souls = Math.max(0, h.souls - stake); return `Lost ${stake} Souls`; }),
      opt('Take the cursed deal', 'A Legendary bundle for the Equipment Tab, Curse included', { risky: true, treasure: true }, h => { const b = randomBundle(h, 4, 0); if (!Object.keys(b.tags).some(k => tagDef(k).curse)) b.tags.dull = 1; return keep({ kind: 'bundle', bundle: b })(h) || `Took ${b.name}. Strike it on at a GodMachine`; }),
      opt('Flip the table', '+12 Souls, and 2 more enemies next fight', { risky: true }, h => { h.souls += 12; h.extraFoes = Math.min(4, h.extraFoes + 2); return 'They will remember that'; }),
    ] });
    case 'The Quiet Workbench': return both({ options: [
      opt('Patch the ball', 'Repairs every crack', {}, h => { h.cracks = 0; return 'Good as new'; }),
      opt('Tune your weapons', 'Weapons run 25% faster in the next fight', {}, h => { h.next.chip = 9999; return 'Tuned'; }),
      opt('Trade an item for a Heart', 'Uses your newest consumable. +1 Heart next fight', {}, h => { h.tab.pop(); h.bonusHeart++; return 'A Heart for later'; }, g.tab.length ? undefined : 'You hold nothing to trade'),
    ] });
    case 'The Melting Pot': return both({ options: [
      push('Reach into the fire', 'trial', 4),
      opt('Melt a weapon up', 'Your weakest weapon jumps a tier', { risky: true, treasure: true }, h => tierUp(h)),
      opt('Fuse a strange bundle', 'Rolls a strong bundle that always has a Curse', { risky: true }, h => { const b = randomBundle(h, 3, 0); b.tags[Object.keys(curse(h).tags)[0]] ??= 1; return keep({ kind: 'bundle', bundle: b })(h) || `Fused ${b.name}`; }),
      opt('Scrap a Curse', 'Removes one bundle that holds a Curse. +2 Spirits', {}, h => { for (const list of h.bundles) { const i = list.findIndex(b => Object.keys(b.tags).some(k => tagDef(k).curse)); if (i >= 0) { list.splice(i, 1); break; } } h.spirits += 2; return 'Scrapped for 2 Spirits'; }, g.bundles.flat().some(b => Object.keys(b.tags).some(k => tagDef(k).curse)) ? undefined : 'You carry no Curse'),
    ] });
    case 'The Static Room': return both({ options: [
      push('Answer it', 'ambush', 4),
      opt('Touch it', 'Anything could happen', { risky: true }, h => { const r = Math.floor(h.rng.next() * 6); if (r === 0) { h.souls += 40; return '+40 Souls'; } if (r === 1) { addBundle(h, 4, curse(h, 2)); return 'A Curse for 2 rooms'; } if (r === 2) return loot(h, 4); if (r === 3) { h.cracks = Math.min(2, h.cracks + 1); return 'It cracked the ball'; } if (r === 4) { h.balls.push(Math.floor(h.rng.next() * BALLS.length)); h.ball = h.balls.at(-1)!; return `You hold a ${BALLS[h.ball].name} ball now`; } h.mods.feather = (h.mods.feather ?? 0) + 1; return 'Everything feels lighter'; }),
      opt('Leave something behind', 'Your newest consumable, for something better next fight', { passed: true }, h => { h.tab.pop(); h.next.gift = 9999; return 'It takes the offering'; }, g.tab.length ? undefined : 'You hold nothing to leave'),
      opt('Ignore it', 'A clean exit', { passed: true }, () => 'It keeps ringing'),
    ] });
    case 'Nyarlathotep': { const goods = [0, 1, 2].map(() => randomLoot(g, lootTier(g, 1))); return both({ options: [...goods.map((l): Choice => { const w = lootWare(g, l, .8); return { label: `${w.name}: ${w.price} Souls`, hint: w.text, off: afford(g, w.price), run: h => { const no = give(h, l); if (no) { h.message = no; return; } pay(h, w.price); h.message = `Bought ${w.name}`; h.dialog = eventDialog(h, name); } }; }), { label: `Other goods: ${3 + 2 * g.rerolls} Souls`, hint: 'Climbs by 2 each time', off: afford(g, 3 + 2 * g.rerolls), run: h => { pay(h, 3 + 2 * h.rerolls); h.rerolls++; h.dialog = eventDialog(h, name); } }] }); }
    case 'GodMachine': { const left = 3 - (g.here.made ?? 0); return both({ options: [{ label: `Use the mini forge: ${left} left`, hint: 'Build and name your own bundle. Each Enchantment past the first costs a Curse', run: h => { h.dialog = workbench(h, { who: 'GodMachine', left, goods: 4, bads: 3, free: 1, finish: w => endEvent(w, {}) }); } }, { label: 'Just a Curse', hint: 'Forge a lone Curse for the Equipment Tab', run: h => { h.message = collect(h, { kind: 'bundle', bundle: loneTag(h, true, 3) }); } }, { label: 'Strike what you carry', hint: 'Fix a bundle onto an item here', run: h => { h.dialog = godMachine(h); } }] }); }
    case 'Hastur': { const left = 2 - (g.here.made ?? 0), b = randomBundle(g, Math.min(4, 1 + Math.floor(g.rng.next() * 3)), 4); return both({ options: [{ label: `Mix your own: ${left} left`, hint: 'Pick the effects and name it. Each good one after the first costs a Curse', run: h => { h.dialog = workbench(h, { who: 'Hastur', left, goods: 4, bads: 3, free: 1, potion: true, finish: w => endEvent(w, {}) }); } }, opt(`Drink ${b.name}`, `${tagList(b)} for ${b.rooms} rooms`, {}, h => { addBundle(h, 4, b); return `Drank ${b.name}`; })] }); }
    case 'Dagon': return both({ options: [
      opt('Temper the Hull', 'Blocks the first crack next fight, with a faster launch', {}, h => { h.next.warm = 9999; h.next.grease = 12; return 'Tempered'; }),
      opt('Riptide Calibration', 'Charms lend Frost next fight, and Souls double', {}, h => { h.next.flood = 9999; h.next.midas = 9999; return 'Calibrated'; }),
    ] });
    case 'Cthulhu': return both({ options: [
      opt('Whispered Map', 'Marks a Hidden Room. Your next fight has more Hexes', {}, h => { const n = h.dungeon.nodes.find(x => x.kind === 'hidden' && !x.known); if (n) n.known = true; h.next.peek = 9999; return n ? 'A door that is not a door' : 'There is nothing left to find'; }),
      opt('Abyssal Coin Flip: 10 Souls', 'Heads: a Rare+ item. Tails: a Curse', { risky: true }, h => { pay(h, 10); if (h.rng.next() < .5) return loot(h, 3); greyed(h); return 'Tails'; }, afford(g, 10)),
    ] });
    default: return both({ options: [
      opt('Echo Bottle', 'One potion lasts 2 more rooms', {}, h => { const b = h.bundles[4].find(x => x.rooms !== undefined)!; b.rooms! += 2; return `${b.name} lingers`; }, g.bundles[4].some(b => b.rooms !== undefined) ? undefined : 'Drink a potion first'),
      opt('Shed and Keep', 'Give up a consumable for +8% Souls and a wiped status', {}, h => { h.tab.pop(); givePassive(h, 'penny'); return 'Shed'; }, g.tab.length ? undefined : 'You hold nothing to shed'),
    ] });
  }
}

/* ------------------------------------------------------ Hidden Rooms */
const portal = (g: Game) => { g.here.cleared = true; g.portal = { x: .735, y: .22 }; };
const openHidden = (h: Game) => h.here.used ? spent(h) : hiddenDialog(h);
function hidden(g: Game, node: Node): void {
  const open = openHidden;
  g.npcs.push({ who: node.hidden!, icon: { Vault: '1F512', 'Rush Room': '1F480', 'Infini Forge': '2692', 'Time Capsule': '23F3', 'Black Market': '1F576', 'Mirror Gallery': '1FA9E', 'Sanctum of the Dice': '1F3B2' }[node.hidden!], x: .735, y: .36, vx: 0, vy: 0, wander: false, quiet: false, at: -9, open });
  g.dialog = open(g);
}
/** Offers are fixed by the room, so walking off and coming back never rerolls them. */
function steady<T>(g: Game, make: () => T): T { const was = g.rng; g.rng = new SeededRng(`${g.level}-${g.here.id}-${g.here.variant}-${g.rerolls}-${g.pot}-${g.forged}`); const out = make(); g.rng = was; return out; }
export function hiddenDialog(g: Game): Dialog { return steady(g, () => hiddenOffers(g)); }
export function eventDialog(g: Game, name: string): Dialog { return steady(g, () => isAltar(name) ? altarDialog(g, name) : eventOffers(g, name)); }
function hiddenOffers(g: Game): Dialog {
  const node = g.here, A = node.side === 'A', name = node.hidden!, done = (h: Game) => { h.here.used = true; portal(h); };
  const flip: Choice[] = mod(g, 'ab') ? [{ label: `Pull the lever: ${A ? 'B' : 'A'}-Side`, run: h => { h.here.side = A ? 'B' : 'A'; h.dialog = hiddenDialog(h); } }] : [];
  const make = (line: string, options: Choice[]): Dialog => ({ who: `${name}, ${node.side}-Side`, icon: '1F5DD', line: `${line} ${ramble(`${g.level}-${node.id}`, line)}`, options: [...options, ...flip], leave: 'Leave it' });
  switch (name) {
    case 'Vault': return make('A sealed door with a ring of targets on it.', [{ label: 'Break the lock', hint: A ? 'Hit every target. A Mythic+ item, a Rare consumable and 60 Souls' : 'Hit every target. 2 bundles and 4 Spirits', run: h => { h.here.used = true; begin(h, 'targets', 0, w => { if (A) { const l = randomLoot(w, 4, 'passive'), c = randomLoot(w, 2, 'consumable'); give(w, l); give(w, c); w.souls += 60; w.message = `Vault open: ${lootInfo(l).name}, ${lootInfo(c).name}, 60 Souls`; } else { for (const s of [0, 3] as const) keep({ kind: 'bundle', bundle: randomBundle(w, 3, s) })(w); w.spirits += 4; w.message = 'Vault open: 2 bundles, 4 Spirits'; } portal(w); }); } }]);
    case 'Rush Room': return make('Seven boss chairs around an empty ring.', [{ label: A ? 'Fight up to 7 bosses' : 'Fight for a chest per boss', hint: A ? 'One after another. A Legendary item and 7 Spirits at the end' : 'Weaker finish, but every boss drops a chest', run: h => { h.here.used = true; startRush(h, A ? 7 : 5); h.onWin = w => { w.spirits += A ? 7 : 2; const l = randomLoot(w, A ? 5 : 3); w.message = give(w, l) || `Rush cleared: ${lootInfo(l).name}`; portal(w); }; } }]);
    case 'Infini Forge': return A ? make('The anvil never cools. Neither do you.', [{ label: `Forge a bundle: ${8 - (node.made ?? 0)} left`, hint: 'Up to 7 Enchantments and 5 Curses each. The first 2 Enchantments are free, then each costs a Curse', run: h => { portal(h); h.dialog = workbench(h, { who: 'Infini Forge', left: 8 - (h.here.made ?? 0), goods: 7, bads: 5, free: 2, finish: done }); } }, { label: 'Strike what you carry', run: h => { portal(h); h.dialog = godMachine(h); } }])
      : make('A Scrap-and-Reforge Anvil.', [{ label: 'Scrap a bundle', hint: 'Lose your first bundle. A weapon ranks up, +20 Souls', off: g.bundles.slice(0, 4).some(l => l.some(b => !b.clasp)) ? undefined : 'You carry no bundle', run: h => { const from = h.bundles.slice(0, 4).find(l => l.some(b => !b.clasp))!; from.splice(from.findIndex(b => !b.clasp), 1); h.souls += 20; h.message = `Reforged. ${tierUp(h)}`; done(h); } }]);
    case 'Time Capsule': return A ? make('Glass cases from runs you never had.', [0, 1, 2].map((i): Choice => {
      // The third case holds a weapon from an earlier floor, rolled up to your power.
      if (i === 2) { const id = Math.floor(g.rng.next() * SIDE_WEAPONS.length), tier = Math.max(SIDE_WEAPONS[id].start, Math.min(5, lootTier(g, 2))); return { label: SIDE_WEAPONS[id].name, hint: `${TIERS[tier]} side weapon for the Equipment Tab`, off: g.gear.length >= GEAR_SLOTS ? 'The Equipment Tab is full' : undefined, run: h => { keep({ kind: 'side', id, tier })(h); h.message = `Reclaimed ${SIDE_WEAPONS[id].name}`; done(h); } }; }
      const l = randomLoot(g, Math.min(5, lootTier(g, 3)), (['passive', 'active'] as const)[i]); return { label: lootInfo(l).name, hint: lootInfo(l).text, run: h => { h.message = give(h, l) || `Reclaimed ${lootInfo(l).name}`; done(h); } }; }))
      : make('A cache with your own handwriting on it.', [{ label: 'Open the cache', hint: '3 Spirits, a consumable and a Rare+ passive', run: h => { h.spirits += 3; const p = randomLoot(h, 3, 'passive'), c = randomLoot(h, 2, 'consumable'); give(h, p); give(h, c); h.message = `${lootInfo(p).name}, ${lootInfo(c).name}, 3 Spirits`; done(h); } }]);
    case 'Black Market': {
      const heartless = maxHearts(g) <= 1 ? 'You have no Heart to spare' : undefined;
      const contraband = (): Choice => { const b = randomBundle(g, 5, 0, true); if (!Object.keys(b.tags).some(k => tagDef(k).curse)) b.tags.dull = 1; return { label: `${b.name}: 1 max Heart`, hint: tagList(b), off: heartless ?? (g.gear.length >= GEAR_SLOTS ? 'The Equipment Tab is full' : undefined), run: h => { keep({ kind: 'bundle', bundle: b })(h); scar(h); h.message = `${b.name} waits in your Equipment Tab`; done(h); } }; };
      const swap: Choice = { label: 'A rank for your weakest weapon: 2 cracks', hint: 'One more crack and the ball shatters', off: g.cracks ? 'Your ball is too cracked to bargain with' : undefined, run: h => { h.cracks = 2; h.message = tierUp(h); done(h); } };
      return make(A ? 'Good things, wrong prices.' : 'He does not take Souls.', [0, 1, 2].map((i): Choice => {
      if (!A && i) return i === 1 ? contraband() : swap;
      const l = randomLoot(g, 4), w = lootWare(g, l, .55), heart = !A, spirits = A && i === 2;
      return { label: heart ? `${w.name}: 1 max Heart` : spirits ? `${w.name}: 2 Spirits` : `${w.name}: ${w.price} Souls`, hint: w.text, off: heart ? heartless : spirits ? g.spirits < 2 ? 'Needs 2 Spirits' : undefined : afford(g, w.price), run: h => { const no = give(h, l); if (no) { h.message = no; return; } if (heart) scar(h); else if (spirits) h.spirits -= 2; else pay(h, w.price); h.message = `Bought ${w.name}`; done(h); } }; }));
    }
    case 'Mirror Gallery': return A ? make('Your reflection holds out its hands.', [{ ...mirrorItem(g), label: 'Double your best consumable', hint: 'Free, no Curse', run: h => { const best = [...h.tab].sort((a, b) => tabInfo(b.key).tier - tabInfo(a.key).tier)[0]; h.message = stash(h, best.key) ? `Copied ${tabInfo(best.key).name}` : 'No room for a copy'; done(h); } }, { label: 'Double a bundle', off: g.bundles[0].some(b => !b.clasp) ? undefined : 'Your main weapon has no bundle', run: h => { keep({ kind: 'bundle', bundle: structuredClone(h.bundles[0].find(b => !b.clasp)!) })(h); h.message = 'A copy waits in your Equipment Tab'; done(h); } }])
      : make('Your reflection steps out.', [{ label: 'Duel your shadow', hint: 'A tier-up and 2 Spirits if you win', run: h => { h.here.used = true; begin(h, 'kill', 0, w => { w.spirits += 2; w.message = tierUp(w, true); portal(w); }); const s = spawnFoe(h, { name: 'Shadow Ball', icon: BALLS[h.ball].icon, type: BALLS[h.ball].type, hp: 160, moves: [], flies: true }, .735, .25, true); s.size = .1; } }]);
    default: return A ? make('A jackpot wheel. It is looking at you.', [{ label: `Spin${g.pot ? ` for ${g.pot * 2} or nothing` : ''}`, hint: 'Each win doubles the pot. Lose it all on a miss', run: h => { if (h.rng.next() < .62) { h.pot = (h.pot || 6) * 2; h.message = `The pot holds ${h.pot} Souls`; if (h.pot >= 96) { h.souls += h.pot; h.spirits += 3; h.cracks = 0; h.message = `Jackpot: ${h.pot} Souls, 3 Spirits, ball repaired`; h.pot = 0; done(h); } else h.dialog = hiddenDialog(h); } else { h.pot = 0; greyed(h); h.message = 'Bust, and a Curse for a room'; done(h); } } }, ...(g.pot ? [{ label: `Take ${g.pot} Souls`, run: (h: Game) => { h.souls += h.pot; h.message = `+${h.pot} Souls`; h.pot = 0; done(h); } }] : [])])
      : make('Three lanes, one crown, two teeth.', ['Left lane', 'Middle lane', 'Right lane'].map((label): Choice => ({ label, hint: 'Always an Enchantment. One lane adds a tier-up, one a Curse', run: h => { const b = randomBundle(h, 3, 0); keep({ kind: 'bundle', bundle: b })(h); const r = h.rng.next(); h.message = `${b.name}${r < .34 ? `. ${tierUp(h)}` : r < .67 ? '. And a Curse' : ''}`; if (r >= .34 && r < .67) greyed(h); done(h); } })));
  }
}

/* ----------------------------------------------------------- Contact */
const priceTag = (g: Game, w: Ware) => mod(g, 'blind') && !w.hidden ? '?' : w.price ? `${w.price} Souls` : 'Free';
export { priceTag };
export function offer(g: Game, w: Ware): void {
  w.hidden = true; // touching it reveals a Blind Bargain
  const seed = `${g.level}-${g.here.id}-${w.name}`;
  g.dialog = { who: alias(seed, w.text), icon: w.icon, line: clues(seed, w.text), secret: { name: w.name, text: `${TIERS[w.tier]}. ${w.text}` }, leave: 'No thanks', options: [{ plain: true, label: w.price ? `Buy for ${w.price} Souls` : 'Take it', hint: w.price ? `You have ${g.souls}` : w.group ? (g.here.takes ?? 1) > 1 ? 'You may take one more after this' : 'The others vanish' : '', off: afford(g, w.price), run: function buy(h) {
    const key = tabKey(w.sale);
    if (key && bagFull(h, key)) { makeRoom(h, key, buy, 'Keep everything'); return; }
    const no = w.buy(h);
    if (no) { h.message = no; return; }
    pay(h, w.price);
    const last = !w.group || (h.here.takes = (h.here.takes ?? 1) - 1) <= 0;
    h.wares = h.wares.filter(o => o !== w && (!w.group || !last || o.group !== w.group));
    h.message = `${w.price ? 'Bought' : 'Took'} ${w.name}`;
    if (w.group && last) { h.here.used = h.here.cleared = true; h.reroll = undefined; }
  } }] };
}
export function updateNpcs(g: Game, dt: number): void {
  const b = ball(g);
  for (const n of g.npcs) if (n.wander) {
    n.x += n.vx * dt; n.y += n.vy * dt;
    if (n.x < LEFT + .1 || n.x > RIGHT - .1) { n.vx *= -1; n.x = clamp(n.x, LEFT + .1, RIGHT - .1); }
    if (n.y < TOP + .1 || n.y > .58) { n.vy *= -1; n.y = clamp(n.y, TOP + .1, .58); }
  }
  // Nobody interrupts a fight.
  if (!live(g) || g.dialog || g.phase === 'fight') return;
  // Bumping someone pauses the room. They leave you alone for a moment after.
  const who = g.npcs.find(n => !n.quiet && g.time - n.at > 3 && dist(n, b) < .06);
  if (who) { who.at = g.time; g.dialog = who.open(g); return; }
  const w = g.wares.find(o => g.time - o.at > 3 && dist(o, b) < .05);
  if (w) { w.at = g.time; offer(g, w); }
}
/** Clicking works too. Clicking a Patron while building toggles whether they talk. */
export function pokeNpc(g: Game, p: Point): boolean {
  if (g.phase === 'fight') return false;
  const n = g.npcs.find(o => dist(o, p) < .05);
  if (n) { g.dialog = n.open(g); g.dialog.options = [...g.dialog.options, { label: n.quiet ? 'Let them stop your ball' : 'Ask them to let your ball pass', run: () => { n.quiet = !n.quiet; } }]; return true; }
  const w = g.wares.find(o => dist(o, p) < .045);
  if (w) { offer(g, w); return true; }
  return false;
}
