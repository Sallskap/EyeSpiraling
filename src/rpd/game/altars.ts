/** Altars: a Heart or something like it for something big, a price in coin, a swap, or a clean walk away. */
import { CHARACTERS, SIDE_WEAPONS, TIERS } from './data';
import { maxHearts, type Game } from './core';
import { shatterLimit } from './engine';
import { ALTARS, type Altar } from './altarTexts';
import { RUN_MODS, TAGS, addBundle, bundleBlock, makeBundle, mod, runMod, tagDef, type Bundle, type Slot, type Stacks } from './mods';
import { ACTIVES, CONSUMABLES, PASSIVES, activeTier, consumable, give, givePassive, lootInfo, need, pas, passive, passiveTier, tabInfo, take } from './items';
import { GEAR_SLOTS, afford, curse, gearName, keep, lay, pay, scar, sells, tagList, wornNames, type Choice, type Dialog, type Gear } from './npcs';
import { begin, endEvent } from './rooms';
import { speak, THEMES } from './words';

const any = <T>(g: Game, list: readonly T[]): T => list[Math.floor(g.rng.next() * list.length)];
const next = (g: Game, key: string, by: number) => { g.next[key] = (g.next[key] ?? 0) + by; };
const heartless = (g: Game) => maxHearts(g) <= 1 ? 'You have no Heart to spare' : undefined;
const gearFull = (g: Game) => g.gear.length >= GEAR_SLOTS ? 'The Equipment Tab is full' : undefined;
const spirits = (g: Game, n: number) => g.spirits < n ? `Needs ${n} Spirits` : undefined;
const kept = (g: Game) => g.tab.filter(t => consumable(t.key));
const held = (g: Game) => Object.keys(g.passives).filter(k => pas(g, k) > 0);
/** Curse a Curse onto you, by name. */
const cursed = (g: Game, key: string, rooms: number) => { addBundle(g, 4, makeBundle(g.rng, { [key]: 1 }, undefined, rooms)); };
const ofTier = <T extends { tier: number }>(g: Game, list: readonly T[], tier: number, not?: (o: T) => boolean): T => { const open = list.filter(o => !not?.(o)); for (let t = tier; t >= 0; t--) { const fit = open.filter(o => o.tier === t); if (fit.length) return any(g, fit); } return any(g, open); };
const jinxes = (g: Game) => [g.mods, g.sworn].flatMap(set => Object.keys(set).filter(k => set[k] > 0 && ['jinx', 'hyperJinx'].includes(runMod(k).kind)).map(key => ({ set, key })));

/** Give back your own weapons after a night on the stage. */
export function giveBack(g: Game): void { if (!g.lent) return; Object.assign(g, g.lent, { cooldowns: [0, 0, 0], lent: undefined }); }

export function altarDialog(g: Game, name: Altar): Dialog {
  const { icon, flavor } = ALTARS[name], line = `${flavor} ${speak(g.rng, [{ pool: THEMES[name], weight: 4 }], 2, 4)}`;
  const opt = (label: string, hint: string, how: { risky?: boolean; passed?: boolean; treasure?: boolean }, act: (h: Game) => string, off?: string): Choice => ({ label, hint, off, run: h => { h.message = act(h); endEvent(h, how); } });
  const ask = (line: string, options: Choice[]): Dialog => ({ who: name, icon, line, plain: true, options: options.slice(0, 10), leave: 'Never mind' });
  /** An answer that needs one more: which of your things. */
  const which = (label: string, hint: string, line: string, make: (h: Game) => Choice[], off?: string): Choice => ({ label, hint, off, run: h => { h.dialog = ask(line, make(h)); } });
  const altar = (...options: Choice[]): Dialog => ({ who: name, icon, line, clues: true, leave: 'Not yet', options: [...options, opt('Walk away', 'Closes the altar. Better odds of a Greedy Path', { passed: true }, () => 'You leave it as it was')] });

  switch (name) {
    case 'The Motherless Cradle': {
      const low = g.sides.filter(s => s !== null).sort((a, b) => a.tier - b.tier)[0], last = kept(g).at(-1);
      return altar(
        opt('Feed it a Heart: 1 max Heart', 'Your lowest side weapon rises to your main weapon\'s tier. A Curse on you for 2 rooms', { risky: true, treasure: true }, h => { scar(h); const s = h.sides.filter(x => x !== null).sort((a, b) => a.tier - b.tier)[0]; s.tier = h.main.tier; addBundle(h, 4, curse(h, 2)); return `${SIDE_WEAPONS[s.id].name} grows up to ${TIERS[s.tier]}`; }, heartless(g) ?? (!low ? 'You have no side weapon to raise' : low.tier >= g.main.tier ? 'Your side weapons already match' : undefined)),
        opt('Pay the nurse: 25 Souls', '3 extra Charms to place in your next fight, and 1 extra Hex in it', {}, h => { pay(h, 25); next(h, 'charms', 3); next(h, 'hexes', 1); return 'She tucks 3 Charms into your sleeve'; }, afford(g, 25)),
        opt('Leave something to hatch', last ? `Gives up ${tabInfo(last.key).name}. 2 consumables come out, each a tier lower` : 'A consumable becomes 2, each a tier lower', {}, h => { const t = kept(h).at(-1)!, tier = Math.max(0, tabInfo(t.key).tier - 1); take(h, t.key); const got = [0, 1].map(() => ofTier(h, CONSUMABLES, tier, c => c.key === t.key)); got.forEach(c => give(h, { kind: 'consumable', key: c.key })); return `Hatched: ${got.map(c => c.name).join(' and ')}`; }, last ? undefined : 'You hold no consumable'),
      );
    }
    case 'The Drowned Font': return altar(
      opt('Sink a peg', '1 personal socket fewer for the rest of the run. Gain a Legendary passive. Your ball starts the next fight Frostbitten', { risky: true, treasure: true }, h => { h.sworn.cramped = (h.sworn.cramped ?? 0) + 1; next(h, 'frostbite', 1); const p = ofTier(h, PASSIVES, 4); givePassive(h, p.key); return `The water gives up ${p.name}`; }, (g.sworn.cramped ?? 0) >= 2 ? 'The font has enough of your pegs' : undefined),
      opt('Pour out your purse: 20 Souls', 'Your next fight has 3 fewer Hexes', {}, h => { pay(h, 20); next(h, 'hexes', -3); return 'The water settles'; }, afford(g, 20)),
      which('Drown a keepsake', 'Give up 1 stack of a passive for a random one a tier higher. 1 extra Hex in the next fight', 'Which one goes under?', h => held(h).map(key => ({ label: passive(key).name, hint: `${TIERS[passive(key).tier]}. ${passive(key).text}. You hold ${pas(h, key)}`, run: k => { if (--k.passives[key] <= 0) delete k.passives[key]; const p = ofTier(k, PASSIVES, Math.min(5, passive(key).tier + 1), x => x.key === key); givePassive(k, p.key); next(k, 'hexes', 1); k.message = `${passive(key).name} sinks. ${p.name} floats up`; endEvent(k, {}); } })), held(g).length ? undefined : 'You hold no passive'),
    );
    case 'The Blind Press': {
      const loaded = (h: Game) => wornNames(h).flatMap((n, slot) => n ? h.bundles[slot].map((b, i) => ({ b, i, slot, n })) : []).filter(o => !o.b.clasp);
      return altar(
        which('Feed it a weapon', 'A side weapon, gone for good. Pick 1 of 3 Mythic or better Enchantments for your main weapon. You are Sluggish for 2 rooms', 'Which one goes in the tray?', h => h.sides.flatMap((s, slot): Choice[] => s ? [{ label: SIDE_WEAPONS[s.id].name, hint: `${TIERS[s.tier]}. Its bundles go with it`, run: k => {
          const deck = TAGS.filter(t => !t.curse && !t.needs && t.tier >= 3 && (!t.on || t.on === 'weapon')), deal = Array.from({ length: Math.min(3, deck.length) }, () => deck.splice(Math.floor(k.rng.next() * deck.length), 1)[0]);
          k.dialog = ask('The tray offers three parts. Take one.', deal.map(t => ({ label: t.name, hint: `${TIERS[t.tier]}. ${t.text}`, run: j => { j.sides[slot] = null; j.bundles[slot + 1] = []; const b = makeBundle(j.rng, { [t.key]: 1 }), no = addBundle(j, 0, b); if (no) keep({ kind: 'bundle', bundle: b })(j); cursed(j, 'slow', 2); j.message = no ? `${t.name} is stamped, but your main weapon is full. It waits in your Equipment Tab` : `${t.name} is stamped onto your main weapon`; endEvent(j, { risky: true, treasure: true }); } })));
        } }] : []), g.sides.some(Boolean) ? gearFull(g) : 'You have no side weapon to feed it'),
        which('Buy an hour of its time: 2 Spirits', 'Move 1 bundle from one item to another', 'Which bundle comes off?', h => loaded(h).map(({ b, slot, n }) => ({ label: b.name, hint: `On ${n}. ${tagList(b)}`, run: k => {
          k.dialog = ask(`Where does ${b.name} go?`, wornNames(k).flatMap((to, s): Choice[] => to && s !== slot ? [{ label: to, off: bundleBlock(k.bundles[s], b, s as Slot) || undefined, run: j => { j.bundles[slot].splice(j.bundles[slot].indexOf(b), 1); addBundle(j, s as Slot, b); j.spirits -= 2; j.message = `${b.name} moves to ${to}`; endEvent(j, {}); } }] : []));
        } })), spirits(g, 2) ?? (loaded(g).length ? undefined : 'Nothing you carry has a bundle')),
        which('Swap a tool', 'An active item for a random one a tier higher. It arrives on full cooldown', 'Which tool?', h => h.actives.flatMap((a, i): Choice[] => a ? [{ label: ACTIVES.find(d => d.key === a.key)!.name, hint: TIERS[activeTier(a)], run: k => { const want = Math.min(5, activeTier(a) + 1), d = ofTier(k, ACTIVES, want, x => k.actives.some(o => o?.key === x.key)); k.actives[i] = { key: d.key, wait: 0, ...(d.tier < want ? { tier: want } : {}) }; k.actives[i]!.wait = need(k, k.actives[i]!); k.message = `Pressed into ${d.name}`; endEvent(k, {}); } }] : []), g.actives.some(Boolean) ? undefined : 'You hold no active item'),
      );
    }
    case 'The Unlit Stage': {
      const masks = (h: Game): { b: Bundle; on: string }[] => [...wornNames(h).flatMap((on, s) => on ? h.bundles[s].map(b => ({ b, on })) : []), ...h.gear.flatMap(it => it.kind === 'bundle' ? [{ b: it.bundle, on: 'your Equipment Tab' }] : [])].filter(o => Object.keys(o.b.tags).some(k => !tagDef(k).curse));
      return altar(
        { label: 'Play the lead', hint: 'The ball cracks once, and you fight with 3 borrowed Legendary weapons. Win without losing a Heart and you keep 1', off: g.cracks + 1 >= shatterLimit(g) ? 'Your ball is too cracked to go on' : undefined, run: h => {
          const mains = CHARACTERS[h.character].mains, a = Math.floor(h.rng.next() * SIDE_WEAPONS.length), b = (a + 1 + Math.floor(h.rng.next() * (SIDE_WEAPONS.length - 1))) % SIDE_WEAPONS.length;
          h.here.used = true;
          begin(h, 'kill', 3 + Math.floor(h.level / 2), w => {
            const cast: Gear[] = [{ kind: 'main', who: w.character, id: w.main.id, tier: 4 }, ...w.sides.flatMap((s): Gear[] => s ? [{ kind: 'side', id: s.id, tier: 4 }] : [])], clean = w.unhurt;
            giveBack(w); endEvent(w, { risky: true });
            if (!clean) { w.message = 'You missed a line. The props go back'; return; }
            lay(w, cast.map(item => ({ icon: item.kind === 'main' ? mains[item.id].icon : item.kind === 'side' ? SIDE_WEAPONS[item.id].icon : '', name: gearName(item), text: `Legendary ${item.kind} weapon for your Equipment Tab`, tier: 4, price: 0, group: 1, ...sells({ kind: 'gear', item }) })));
            w.here.takes = 1; w.message = 'Applause. Keep one of the props';
          });
          h.goal!.text = 'The show: do not lose a Heart';
          h.lent = { main: h.main, sides: h.sides, bundles: h.bundles };
          h.bundles = [[], [], [], h.bundles[3], h.bundles[4]]; h.main = { id: Math.floor(h.rng.next() * mains.length), tier: 4 }; h.sides = [{ id: a, tier: 4 }, { id: b, tier: 4 }]; h.cooldowns = [0, 0, 0];
          h.cracks++; h.message = 'The curtain rises';
        } },
        opt('Buy a ticket: 20 Souls', 'No riddles for the rest of this level. Everything says what it is', {}, h => { pay(h, 20); h.vows.plain = 1; return 'The programme explains everything'; }, afford(g, 20) ?? (g.vows.plain ? 'You already have a ticket' : undefined)),
        which('Swap masks', 'The Enchantments on 1 bundle become others of the same tiers. Its Curses stay', 'Whose mask?', h => masks(h).map(({ b, on }) => ({ label: b.name, hint: `On ${on}. ${tagList(b)}`, run: k => {
          const tags: Stacks = {};
          for (const [key, n] of Object.entries(b.tags)) { const t = tagDef(key); if (t.curse) { tags[key] = n; continue; } const like = TAGS.filter(o => !o.curse && !o.needs && o.tier === t.tier && o.on === t.on && o.key !== key && !tags[o.key] && !b.tags[o.key]); tags[like.length ? any(k, like).key : key] = n; }
          b.tags = tags; k.message = `${b.name} now wears ${tagList(b)}`; endEvent(k, {});
        } })), masks(g).length ? undefined : 'You carry no Enchantment'),
      );
    }
    case 'The Tide Scale': return altar(
      opt('Empty your hands', 'No Charms dealt in your next 2 fights, and 1 extra Hex in each. Gain a Legendary passive and 40 Souls', { risky: true, treasure: true }, h => { h.vows.empty = 2; h.souls += 40; const p = ofTier(h, PASSIVES, 4); givePassive(h, p.key); return `${p.name} and 40 Souls`; }, g.vows.empty ? 'Your hands are already empty' : undefined),
      opt('Lend to the tide: 30 Souls', 'It pays back 70 when you beat this level\'s boss. Each shattered ball before then takes 10 off', {}, h => { pay(h, 30); h.vows.tide = 70; return 'The pan sinks. It will rise'; }, afford(g, 30) ?? (g.vows.tide ? 'The tide already owes you' : undefined)),
      opt('Trade by weight', '2 consumables for 1, two tiers above the better one', {}, h => { const two = kept(h).flatMap(t => Array<string>(t.n).fill(t.key)).slice(-2), tier = Math.min(5, Math.max(...two.map(k => tabInfo(k).tier)) + 2); two.forEach(k => take(h, k)); const c = ofTier(h, CONSUMABLES, tier); give(h, { kind: 'consumable', key: c.key }); return `The scale tips to ${c.name}`; }, kept(g).reduce((n, t) => n + t.n, 0) >= 2 ? undefined : 'You need 2 consumables'),
    );
    case 'The Smiling Till': {
      const prize = (() => { const kind = any(g, ['passive', 'active'] as const); return { kind, key: ofTier<{ key: string; tier: number }>(g, kind === 'passive' ? PASSIVES : ACTIVES, 4).key }; })(), info = lootInfo(prize);
      return altar(
        opt('Sign it blank', `${info.name}: ${info.text}. Costs 1 max Heart, all your Souls or 2 cracks, and you find out after`, { risky: true, treasure: true }, h => {
          const no = give(h, prize); if (no) return no;
          const bill = any(h, [...(heartless(h) ? [] : ['heart']), 'souls', 'cracks']);
          if (bill === 'heart') scar(h); else if (bill === 'souls') h.souls = 0; else h.cracks = Math.max(h.cracks, Math.min(2, shatterLimit(h) - 1));
          return `${info.name}. The receipt says: ${bill === 'heart' ? '1 max Heart' : bill === 'souls' ? 'every Soul' : '2 cracks'}`;
        }, prize.kind === 'active' && !g.actives.includes(null) && !g.actives.some(a => a?.key === prize.key && activeTier(a) < 5) ? 'All 3 active slots are full' : undefined),
        which('Pay off a rumour: 2 Spirits', 'Removes 1 Jinx you carry. Shop prices are 15% higher until the boss', 'Which rumour?', h => jinxes(h).map(({ set, key }) => ({ label: runMod(key).name, hint: runMod(key).text, run: k => { k.spirits -= 2; if (--set[key] <= 0) delete set[key]; k.mods.markup = (k.mods.markup ?? 0) + 1; k.message = `Nobody remembers ${runMod(key).name}`; endEvent(k, {}); } })), spirits(g, 2) ?? (jinxes(g).length ? undefined : 'You carry no Jinx')),
        which('Exchange, no refunds', 'An active item for a side weapon of its tier. You are Taxed for 1 room', 'What are you returning?', h => h.actives.flatMap((a, i): Choice[] => a ? [{ label: ACTIVES.find(d => d.key === a.key)!.name, hint: TIERS[activeTier(a)], run: k => { const tier = activeTier(a), fit = SIDE_WEAPONS.map((s, id) => ({ s, id })).filter(o => o.s.start <= tier), id = (fit.length ? any(k, fit) : { id: 0 }).id; k.actives[i] = null; keep({ kind: 'side', id, tier: Math.max(tier, SIDE_WEAPONS[id].start) })(k); cursed(k, 'taxed', 1); k.message = `Exchanged for ${SIDE_WEAPONS[id].name}. It waits in your Equipment Tab`; endEvent(k, {}); } }] : []), g.actives.some(Boolean) ? gearFull(g) : 'You hold no active item'),
      );
    }
    case 'The Long Table': {
      const roll = (kind: 'hyperBlessing' | 'hyperJinx') => { const list = RUN_MODS.filter(m => m.kind === kind && !m.needs && !mod(g, m.key)); return any(g, list); }, bad = roll('hyperJinx'), good = roll('hyperBlessing');
      return altar(
        opt('Sit down: 1 max Heart', `A random Hyper-Blessing for the run. Until this boss, ${bad?.name}: ${bad?.text}`, { risky: true, treasure: true }, h => { scar(h); h.mods[bad.key] = 1; h.sworn[good.key] = 1; return `${good.name}: ${good.text}`; }, heartless(g) ?? (good && bad ? undefined : 'They have nothing left to pass you')),
        opt('Raise a glass: 3 Spirits', 'This level\'s boss starts with 15% of its health gone, and pays 1 fewer Spirit', {}, h => { h.spirits -= 3; h.vows.toast = 1; return 'To absent friends'; }, spirits(g, 3) ?? (g.vows.toast ? 'You have already raised a glass' : undefined)),
        opt('Everything on the table', 'Each passive becomes another of its tier and keeps its ranks. 1 random Jinx for the rest of the run', { risky: true }, h => {
          const was = held(h), now: Record<string, number> = {};
          for (const key of was) { const d = passive(key), up = passiveTier(h, key) - d.tier, p = ofTier(h, PASSIVES, d.tier, x => x.tier !== d.tier || was.includes(x.key) && x.key !== key || !!now[x.key] || x.key === key && PASSIVES.some(y => y.tier === d.tier && !was.includes(y.key) && !now[y.key])); now[p.key] = up * p.cap + 1 + Math.min((pas(h, key) - 1) % d.cap, p.cap - 1); }
          h.passives = now;
          const j = any(h, RUN_MODS.filter(m => m.kind === 'jinx' && !m.needs && !mod(h, m.key))); h.sworn[j.key] = (h.sworn[j.key] ?? 0) + 1;
          return `Everyone swaps. You also get ${j.name}`;
        }, held(g).length ? undefined : 'You hold no passive'),
      );
    }
  }
}
