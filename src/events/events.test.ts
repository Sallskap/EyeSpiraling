import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { RoundEngine, type CultId, type RoundEngineOptions } from '../core/RoundEngine';
import { SoulWallet } from '../core/SoulWallet';
import { SeededRng } from '../core/Rng';
import type { EmojiEntity } from '../data/emoji_taxonomy';
import { DraftManager } from '../modifiers/DraftManager';
import { MODIFIER_REGISTRY } from '../modifiers/ModifierCatalog';
import { PinballBoard } from '../mechanics/PinballBoard';
import { PinballWidget } from '../minigames/PinballWidget';
import { BossEngine } from '../mechanics/BossEngine';
import { EventBus } from '../core/EventBus';
import { eventSpeech } from '../ui/EventOverlay';
import { EVENTS, OMENS_UNTIL, eventById, type EventPool } from './EventCatalog';
import { RunEvents, type DeskAccess } from './RunEvents';
import { parseEvents, type RoundPerks } from './perks';

const catalog = JSON.parse(readFileSync(new URL('../../public/data/emoji_catalog.json', import.meta.url), 'utf8')) as EmojiEntity[];
const CULT: Record<EventPool, CultId> = { LILITH: 'LILITH', CTHULHU: 'CTHULHU', TECH: 'TECH', HASTUR: 'HASTUR', BROTHERHOOD: 'BROTHERHOOD', NYARLATHOTEP: 'NYARLATHOTEP', HOMECOMING: 'LILITH' };
type Inside = { hearts: number; modifierCorruptionThirds: number; ambientEntities: { id: string; x: number; y: number; modifierMarker?: string; role: string }[]; currentTarget: { id: string; x: number; y: number } | null; exciseTarget(id: string): void; loseHeart(reason: 'MISCLICK' | 'EXPIRED'): void; finishRound(): void; simulationTimeMs: number; shrinkDurationMs: number };
const inside = (engine: RoundEngine) => engine as unknown as Inside;
const round = (cult: CultId, perks: RoundPerks, omens: number[] = [], more: Partial<RoundEngineOptions> & { hooks?: object } = {}) => {
  const engine = new RoundEngine(catalog, `${cult}-${omens.join()}`, { roundNumber: 1, soulWallet: new SoulWallet(0), ...more, events: { perks, omens, ...more.hooks } });
  engine.startRound(900, 600, cult); return engine;
};
const clear = (engine: RoundEngine, times = 1) => { for (let n = 0; n < times; n += 1) inside(engine).exciseTarget(inside(engine).currentTarget!.id); };
const souls = (engine: RoundEngine) => engine.snapshot().souls;

const setup = (pool: EventPool, when: 'pre' | 'post', over: Partial<DeskAccess> = {}) => {
  const rng = new SeededRng(`${pool}-${when}`), wallet = new SoulWallet(100), shop = new DraftManager('desk', wallet), events = new RunEvents();
  shop.configureDraft(3, pool === 'HOMECOMING', { cult: CULT[pool], mechanics: ['Fecundity', 'Girly-Pop', 'Spot the Difference', 'OddOut', 'Pinball', 'EyeSpy'] });
  shop.setForcedHazardPicks(3); shop.gainBoon(['Common']); shop.gainBoon(['Rare']); shop.addHazardToInventory('LEAKING_LIFE'); shop.addHazardToInventory('MIRROR_JITTER');
  const board = new PinballBoard(); board.addPart('DRAIN');
  const access: DeskAccess = { shop, wallet, board, when, round: 3, rounds: 6, foresee: () => { shop.configureDraft(4, false, { cult: CULT[pool] }); return shop.offeredBoons.map(item => item.id); }, random: () => rng.next(), ...over };
  return { shop, wallet, events, board, access, desk: events.desk(access) };
};
/** Answer it the way the overlay does: ask, then run. */
const take = (id: number, index = 0, over: Partial<DeskAccess> = {}) => {
  const event = eventById(id)!, all = setup(event.pool, event.when, over), option = event.options[index]!, picked: string[] = [];
  expect(option.off?.(all.desk), option.text).toBeUndefined();
  for (const ask of option.asks ?? []) { const items = ask.items(all.desk, picked); expect(items.length, `${event.name}: ${ask.prompt}`).toBeGreaterThanOrEqual(ask.count ?? 1); expect(new Set(items.map(item => item.id)).size).toBe(items.length); for (const item of items) expect(item.label).toBeTruthy(); picked.push(...items.slice(0, ask.count ?? 1).map(item => item.id)); }
  const said = all.events.answer(event, option, all.desk, picked);
  return { ...all, event, picked, said };
};

describe('the catalogue', () => {
  it('has 70 events: 1 altar, 2 choices and 2 omens for each patron, before and after a round', () => {
    expect(EVENTS.map(event => event.id)).toEqual(Array.from({ length: 70 }, (_, index) => index + 1));
    for (const pool of Object.keys(CULT) as EventPool[]) for (const when of ['pre', 'post']) expect(EVENTS.filter(event => event.pool === pool && event.when === when).map(event => event.kind).sort()).toEqual(['altar', 'choice', 'choice', 'omen', 'omen']);
    for (const event of EVENTS) { expect(event.bank.split(/[\s/]+/).length, event.name).toBe(6); expect(event.pick).toBe(event.kind === 'choice' ? 2 : 1); expect(event.options.length).toBeGreaterThanOrEqual(event.pick); }
  });
  it('gives every event something to say, in full sentences', () => { for (const event of EVENTS) for (let seed = 0; seed < 5; seed += 1) { const line = eventSpeech(event, String(seed)); expect(line).not.toMatch(/undefined|\{/); expect(line).toMatch(/[.!?"]$/); } });
  it('can take every answer to every event without breaking, and says what happened', () => {
    for (const event of EVENTS) event.options.forEach((option, index) => { const { said, wallet } = take(event.id, index); expect(said, option.text).toBeTruthy(); expect(said).not.toMatch(/undefined|NaN|\[object/); expect(wallet.balance).toBeGreaterThanOrEqual(0); });
  });
  it('refuses what you cannot pay for or do not have', () => {
    const { desk } = setup('TECH', 'post', { wallet: new SoulWallet(5), shop: new DraftManager('bare', new SoulWallet(5)) });
    for (const id of [26, 36, 66]) expect(eventById(id)!.options[0]!.off!(desk), String(id)).toBeTruthy();
    expect(eventById(6)!.options[0]!.off!(desk)).toBeTruthy(); expect(eventById(56)!.options[0]!.off!(setup('NYARLATHOTEP', 'post', { round: 6 }).desk)).toContain('no round');
  });
});

describe('when events turn up', () => {
  it('shows one event a shop, never the same one twice while others are left, and no omens late', () => {
    for (let seed = 0; seed < 40; seed += 1) {
      const rng = new SeededRng(`run${seed}`), all = setup('CTHULHU', 'pre'), met: number[] = [];
      for (let shopRound = 1; shopRound <= 6; shopRound += 1) {
        all.events.schedule(shopRound, shopRound === 1, () => rng.next());
        const post = all.events.next('post', 'CTHULHU', { ...all.access, when: 'post', round: shopRound, random: () => rng.next() });
        if (post) { expect(shopRound).toBeGreaterThan(1); met.push(post.id); if (post.kind === 'omen') expect(shopRound).toBeLessThanOrEqual(OMENS_UNTIL); all.events.close(post, shopRound); }
        const pre = all.events.next('pre', 'CTHULHU', { ...all.access, when: 'pre', round: shopRound, random: () => rng.next() });
        if (pre) { met.push(pre.id); if (pre.kind === 'omen') expect(shopRound).toBeLessThanOrEqual(OMENS_UNTIL); all.events.close(pre, shopRound); }
        expect(!!post && !!pre).toBe(false); expect(!!post || !!pre).toBe(true);
      }
      const omens = met.filter(id => eventById(id)!.kind === 'omen'); expect(new Set(omens).size).toBe(omens.length);
    }
  });
  it('survives a save, half answered or not', () => {
    const { events } = take(43, 3), saved = JSON.parse(JSON.stringify({ ...events.state, pending: 12, later: true })) as unknown;
    const again = new RunEvents(); again.reset(saved); expect(again.state).toEqual(parseEvents(saved)); expect(again.state.round.pinFast).toBe(1); expect(again.state.pending).toBe(12); expect(again.notes[0]!.name).toBe('Buffer Trade');
    expect(parseEvents('junk').omens).toEqual([]); expect(parseEvents({ omens: ['x', 999, 14] }).omens).toEqual([14]);
  });
});

describe('what events do outside a round', () => {
  it('Tithe of Flesh, Reclaim the Dower and High-Mains Covenant trade what they say', () => {
    const a = take(1); expect(a.shop.permanent().blights).toHaveLength(1); expect(a.shop.permanent().boons.map(id => MODIFIER_REGISTRY.getBoon(id)!.tier)).toEqual(['Common', 'Rare', 'Rare']); expect(a.events.state.round.hearts).toBe(-1);
    const b = take(6); expect(b.wallet.balance).toBe(104); expect([b.shop.permanent().boons.length, b.shop.permanent().blights.length]).toEqual([1, 1]);
    const c = take(66); c.events.openShop(c.shop, 3); expect([c.wallet.balance, c.shop.permanent().blights.length, c.shop.hazardsRemainingToTake]).toEqual([70, 1, 2]);
  });
  it('swaps keep the tier, or raise it by one', () => {
    const tier = (id: string) => (MODIFIER_REGISTRY.getHazard(id) ?? MODIFIER_REGISTRY.getBoon(id))!.tier;
    const a = take(3, 2); expect(a.shop.permanent().blights).toHaveLength(2); expect(a.shop.permanent().blights).not.toContain(a.picked[0]); expect(a.shop.permanent().blights.map(tier).sort()).toEqual([tier('LEAKING_LIFE'), tier('MIRROR_JITTER')].sort());
    const b = take(8, 3); expect(b.shop.permanent().boons).toHaveLength(2); expect(b.shop.permanent().boons.map(tier).sort()).toEqual(['Rare', 'Uncommon']);
    const c = take(28, 1); expect(c.shop.permanent().blights).toContain(c.picked[1]);
  });
  it('shop promises reach the right shop, and unused discounts wait', () => {
    const more = take(8, 1); more.events.openShop(more.shop, 3); expect(more.shop.offerSlots.boons).toBe(4); expect(more.shop.boonOfferAt(3)).toBeTruthy();
    const half = take(7, 2), full = half.shop.boonPriceAt(0); half.events.openShop(half.shop, 3); expect(half.shop.boonPriceAt(0)).toBe(Math.ceil(full / 2));
    half.events.leaveShop(half.shop); half.events.endRound(half.shop); expect(half.events.state.shopNow.half).toBe(1);
    for (const id of half.shop.permanent().boons) half.shop.removeOne('boon', id); half.shop.configureDraft(4, false, { cult: 'LILITH' }); half.events.openShop(half.shop, 4); half.wallet.add(100); const second = half.shop.boonPriceAt(1); expect(half.shop.buyBoon(half.shop.boonOfferAt(0)!.id, undefined, 0), `${half.shop.boonOfferAt(0)?.id} ${half.shop.boonPriceAt(0)} ${half.wallet.balance}`).toBe(true); expect(half.shop.boonPriceAt(1)).toBeGreaterThan(second); expect(half.shop.unusedDiscounts).toEqual({});
    const free = take(52, 0); free.events.leaveShop(free.shop); free.events.endRound(free.shop); free.shop.configureDraft(4, false, { cult: 'NYARLATHOTEP' }); free.events.openShop(free.shop, 4); expect(free.shop.boonRerollCost).toBe(0); free.shop.rerollBoons(); expect(free.shop.boonRerollCost).toBe(0); free.shop.rerollBoons(); expect(free.shop.boonRerollCost).toBe(1);
    const seen = take(52, 2), promised = seen.events.state.shopNext.fixed!; seen.events.leaveShop(seen.shop); seen.events.endRound(seen.shop); seen.shop.configureDraft(4, false, { cult: 'NYARLATHOTEP' }); seen.events.openShop(seen.shop, 4); expect(seen.shop.offeredBoons.map(item => item.id)).toEqual(promised);
    const order = ['Common', 'Uncommon', 'Rare', 'Mythic', 'Legendary', 'Ancient'], total = (shop: DraftManager) => shop.offeredBoons.reduce((sum, item) => sum + order.indexOf(item.tier), 0);
    const raised = take(28, 2), was = total(raised.shop); raised.events.openShop(raised.shop, 3); expect(total(raised.shop)).toBe(was + 1);
  });
  it('omens in the shop: the first reroll, taken Blights and even rounds', () => {
    const debt = take(60); debt.events.openShop(debt.shop, 3); const before = debt.wallet.balance; debt.shop.buyHazard(debt.shop.offeredHazards[0]!.id); expect(debt.wallet.balance).toBe(before + 2);
    const even = take(55); const price = even.shop.boonPriceAt(0); even.events.openShop(even.shop, 4); expect(even.shop.boonPriceAt(0)).toBe(Math.max(1, price - 2)); even.events.openShop(even.shop, 5); expect(even.shop.boonPriceAt(0)).toBe(price);
  });
  it('puts away what it holds and brings it back with the round', () => {
    const dog = take(26); expect(dog.shop.permanent().blights).toHaveLength(1); dog.events.endRound(dog.shop); expect(dog.shop.permanent().blights).toHaveLength(2);
    const escrow = take(56), held = escrow.picked[0]!; expect(escrow.shop.permanent().boons).not.toContain(held); expect(escrow.events.endRound(escrow.shop)).toContain('back from escrow'); expect(escrow.shop.permanent().boons).toHaveLength(3); expect(escrow.shop.permanent().boons).toContain(held);
  });
  it('lends Boons for one round only', () => {
    for (const [id, index, tier] of [[53, 1, 'Mythic'], [63, 2, 'Rare']] as const) { const a = take(id, index); a.events.lend(a.shop); const lent = a.shop.inventory().boons.at(-1)!; expect(lent.tier).toBe(tier); a.events.lend(a.shop); expect(a.shop.inventory().boons).toHaveLength(3); expect(a.shop.permanent().boons).toHaveLength(2); a.shop.clearTemporaryBoons(); a.events.endRound(a.shop); a.events.lend(a.shop); expect(a.shop.inventory().boons).toHaveLength(2); }
    const bag = take(69); bag.events.lend(bag.shop); expect(bag.shop.inventory().boons).toHaveLength(3); expect(bag.shop.permanent().boons).toContain(bag.shop.inventory().boons.at(-1)!.id);
  });
  it('works on the Pinball board', () => {
    const sockets = take(42, 0); expect(sockets.board.attachmentPoints.length).toBe(new PinballBoard().attachmentPoints.length + 1);
    const hexed = take(43, 1); expect(hexed.board.floors[1].filter(part => part.kind === 'BLIGHT' && part.placed)).toHaveLength(1); expect(hexed.wallet.balance).toBe(120);
    const gone = take(47, 2); expect([...gone.board.inventory, ...gone.board.floors[1]].filter(part => part.kind === 'BLIGHT')).toHaveLength(0);
    const forged = take(46); expect(forged.board.inventory.filter(part => part.kind === 'BOON').map(part => part.type).sort()).toEqual([...forged.picked].sort());
  });
});

describe('what events do inside a round', () => {
  it('moves Hearts and target time', () => {
    expect(round('LILITH', { hearts: -1 }).snapshot()).toMatchObject({ hearts: 2, maximumHearts: 3 }); expect(round('LILITH', { white: 1 }).snapshot()).toMatchObject({ hearts: 4, maximumHearts: 4 });
    expect(round('LILITH', { corrupt: 1 }).snapshot().corruption).toBeCloseTo(1 / 3); expect(round('LILITH', { white: 1 }, [], { initialHearts: 2 }).snapshot().hearts).toBe(2);
    const base = inside(round('CTHULHU', {})).shrinkDurationMs; expect(inside(round('CTHULHU', { targetMs: -3000 })).shrinkDurationMs).toBe(base - 3000); expect(inside(round('CTHULHU', { targetMs: 1500 })).shrinkDurationMs).toBe(base + 1500);
  });
  it('pays for clears', () => {
    const plain = round('TECH', {}); clear(plain, 4); const usual = souls(plain);
    const paid = (perks: RoundPerks, omens: number[], times: number, cult: CultId = 'TECH', more = {}) => { const a = round(cult, perks, omens, more), b = round(cult, {}, [], more); clear(a, times); clear(b, times); return souls(a) - souls(b); };
    expect(usual).toBe(4); expect(paid({ clearSouls: 1 }, [], 4)).toBe(4); expect(paid({ secondSouls: 1 }, [], 4)).toBe(2); expect(paid({}, [25], 20)).toBe(6);
    expect(paid({}, [55], 12)).toBe(10); expect(paid({}, [55], 12, 'TECH', { roundNumber: 2 })).toBe(0);
    const blights = [{ modifier: MODIFIER_REGISTRY.getHazard('LEAKING_LIFE')!, stacks: 2 }]; expect(paid({}, [9], 16, 'TECH', { modifiers: blights })).toBe(4);
  });
  it('Fecund Lineage and Suture Ledger: linked copies', () => {
    const quick = round('LILITH', {}, [5]), slow = round('LILITH', {}, [5]); expect(quick.snapshot().targets).toHaveLength(2); clear(quick, 2); clear(slow); slow.tick(1200); clear(slow); expect(souls(quick) - souls(slow)).toBe(1);
    const one = round('LILITH', { oneCopy: 3 }), ids = one.snapshot().targets.map(target => target.id); clear(one); expect(one.snapshot().targets.some(target => ids.includes(target.id))).toBe(false); expect(one.snapshot().targets).toHaveLength(2); clear(one, 2); clear(one); expect(one.snapshot().targets).toHaveLength(1);
  });
  it('takes the blame for wrong clicks', () => {
    const wrong = (engine: RoundEngine) => { inside(engine).loseHeart('MISCLICK'); return engine.snapshot().hearts; };
    const pact = round('TECH', { freeWrong: 1 }); expect([wrong(pact), wrong(pact)]).toEqual([3, 2]);
    const bus = round('TECH', { wrongSecond: 1 }), left = bus.snapshot().targetRemainingMs; expect(wrong(bus)).toBe(3); expect(bus.snapshot().targetRemainingMs).toBe(left - 1000); expect(wrong(bus)).toBe(2);
    const bleed = round('HASTUR', {}, [39]); clear(bleed); expect(wrong(bleed)).toBe(3); bleed.tick(600); expect(wrong(bleed)).toBe(2);
    const stage = round('HASTUR', {}, [35]); expect(inside(stage).ambientEntities.some(entity => entity.modifierMarker === 'ODDOUT_DECOY')).toBe(true); expect(wrong(stage)).toBe(3); expect(inside(stage).ambientEntities.some(entity => entity.modifierMarker === 'ODDOUT_DECOY')).toBe(false);
    const dice = round('NYARLATHOTEP', {}, [54]); expect(dice.snapshot().scannerClue).toBe('MAIN'); wrong(dice); expect(dice.snapshot()).toMatchObject({ scannerClue: 'SUB', corruption: 0 }); wrong(dice); expect(dice.snapshot().corruption).toBeCloseTo(1 / 3);
    const terms = round('NYARLATHOTEP', { reveal2: 1 }); wrong(terms); expect(terms.snapshot().scannerClue).toBe('COLOR');
  });
  it('softens escapes and stacked losses', () => {
    let blights = 0; const spore = round('LILITH', {}, [4], { hooks: { onTempBlight: () => { blights += 1; } } }); inside(spore).loseHeart('EXPIRED'); expect([spore.snapshot().hearts, blights]).toEqual([3, 1]); inside(spore).loseHeart('EXPIRED'); expect([spore.snapshot().hearts, blights]).toEqual([2, 1]);
    const wallet = new SoulWallet(30), broker = round('NYARLATHOTEP', { broker: 20 }, [], { soulWallet: wallet }); inside(broker).loseHeart('EXPIRED'); inside(broker).loseHeart('EXPIRED'); expect(wallet.balance).toBe(10);
    const hedge = round('TECH', { guard: 1 }); inside(hedge).loseHeart('MISCLICK'); inside(hedge).loseHeart('MISCLICK'); expect(hedge.snapshot().hearts).toBe(2); inside(hedge).simulationTimeMs += 3100; inside(hedge).loseHeart('MISCLICK'); expect(hedge.snapshot().hearts).toBe(1);
    const fever = [{ modifier: MODIFIER_REGISTRY.getHazard('FEVERED_WHISPERS')!, stacks: 3 }]; for (const omen of [false, true]) { const engine = round('TECH', {}, omen ? [65] : [], { modifiers: fever }); inside(engine).loseHeart('EXPIRED'); expect(engine.snapshot().hearts).toBe(omen ? 2 : 1); }
    const tow = round('TECH', {}, [19]); inside(tow).loseHeart('MISCLICK'); clear(tow, 9); expect(tow.snapshot().hearts).toBe(2); clear(tow); expect(tow.snapshot().hearts).toBe(3);
  });
  it('reads bubbles, groups and glows as promised', () => {
    const click = (engine: RoundEngine) => { const target = engine.snapshot().target!; engine.clickAt(target.x, target.y); return engine.snapshot().target!.id !== target.id; };
    expect(click(round('CTHULHU', {}))).toBe(false); expect(click(round('CTHULHU', { extraPop: 1 }))).toBe(true);
    const third = round('CTHULHU', { third: 1 }); clear(third, 2); expect(click(third)).toBe(true);
    const coral = round('CTHULHU', {}, [20]); clear(coral, 8); expect(click(coral)).toBe(true);
    expect(round('CTHULHU', { glow: 5 }).snapshot().target!.highlightUntilMs).toBeTruthy(); expect(round('TECH', { halfGlow: 1 }).snapshot().events!.half).toBeTruthy();
    const group = (engine: RoundEngine) => inside(engine).ambientEntities.length; expect(group(round('HASTUR', {}, [])) - group(round('HASTUR', { trim: 2 }))).toBeGreaterThanOrEqual(1);
    const quiet = round('HASTUR', { noDecoy: 1 }); clear(quiet, 3); expect(inside(quiet).ambientEntities.filter(entity => entity.modifierMarker === 'ODDOUT_DECOY').length).toBeLessThan(4);
    expect(round('HASTUR', { member: 1 }).snapshot().ambient.filter(entity => entity.highlightUntilMs)).not.toHaveLength(0);
    const mist = round('CTHULHU', {}, [14]); clear(mist); expect(mist.snapshot().ambient.every(entity => (entity.opacity ?? 1) <= .5)).toBe(true); mist.tick(800); expect(mist.snapshot().ambient.some(entity => (entity.opacity ?? 1) > .5)).toBe(true);
    expect(round('TECH', { ambient: -5 }).snapshot().ambient.length).toBe(round('TECH', {}).snapshot().ambient.length - 10); // 5 on each half
  });
  it('plays with the clock and the clue', () => {
    const quick = round('TECH', {}, [30]); clear(quick); expect(quick.snapshot().targetRemainingMs).toBe(inside(quick).shrinkDurationMs + 500); quick.tick(2100); clear(quick); expect(quick.snapshot().targetRemainingMs).toBe(inside(quick).shrinkDurationMs);
    const desync = round('CTHULHU', {}, [24]); for (let n = 0; n < 101; n += 1) desync.tick(100); clear(desync); expect(desync.snapshot().events!.clueHidden).toBe(true); expect(desync.snapshot().scannerVisible).toBe(false); const before = souls(desync); clear(desync); expect(souls(desync) - before).toBeGreaterThanOrEqual(5);
    const strobe = round('TECH', {}, [29]); let ghost = 0; for (let n = 0; n < 40; n += 1) { strobe.tick(50); if (strobe.snapshot().events!.afterimage) ghost += 1; } expect(ghost).toBeGreaterThan(4); expect(ghost).toBeLessThan(11);
    expect(round('HASTUR', {}, [], { hooks: { guard: 'COLOR' } }).snapshot().events!.guarded).toBe(round('HASTUR', {}).snapshot().scannerOddOutClues!.color);
  });
  it('settles the meter, the rival and the wagers', () => {
    const meter = round('TECH', { meter: 1 }); for (let n = 0; n < 30; n += 1) { meter.tick(400); clear(meter); } const had = souls(meter); inside(meter).finishRound(); expect(souls(meter) - had).toBe(20);
    const dry = round('TECH', { meter: 1 }); for (let n = 0; n < 36; n += 1) dry.tick(400); expect(dry.snapshot().hearts * 3 - Math.round(dry.snapshot().corruption * 3)).toBeLessThan(9);
    const owed: RoundPerks[] = [], lost = round('HASTUR', { rival: 1 }, [], { hooks: { onCarry: (perks: RoundPerks) => owed.push(perks) } }); for (let n = 0; n < 200 && lost.snapshot().events!.rival!.score < 2; n += 1) lost.tick(100); expect(lost.snapshot().events!.rival!.score).toBe(2); expect(lost.snapshot().hearts).toBe(3); inside(lost).finishRound(); expect(owed).toEqual([{ corrupt: 1 }]);
    const won = round('HASTUR', { rival: 1 }); clear(won, 2); const start = souls(won); inside(won).finishRound(); expect(souls(won) - start).toBe(25);
    for (const [earned, prize] of [[99_999, 25], [10, 0]] as const) { const wager = round('BROTHERHOOD', { pinWager: 1 }, [], { hooks: { pinballEarned: () => earned } }), first = souls(wager); inside(wager).finishRound(); expect(souls(wager) - first).toBe(prize); }
  });
  it('Pinball: free drains, quick balls, a friendly Hex and Charm runs', () => {
    const board = new PinballBoard(); board.placeAnywhere(board.addPart('DRAIN'), () => .4);
    const table = new PinballWidget(0, board); table.setEvents({ freeDrains: 1, fastRelaunch: true, points: 200, friendlyHex: true }); expect(table.score).toBe(200); table.drainBall(); expect(table.consumeHeartLosses()).toBe(0); expect(table.cooldownRemainingMs).toBe(1500); expect(table.friendlyHexId).not.toBeNull();
    const plain = new PinballWidget(0, new PinballBoard()); plain.setEvents({ instantRelaunches: 1 }); plain.drainBall(); expect(plain.consumeHeartLosses()).toBe(1); expect(plain.cooldownRemainingMs).toBeLessThan(200);
    const run = new PinballWidget(0, new PinballBoard()); run.setEvents({ charmRun: true }); const charm = run.board.floors[1][0]!; for (let n = 0; n < 40; n += 1) (run as unknown as { scorePart(part: typeof charm): void }).scorePart(charm); expect(run.consumeCharmSouls()).toBe(6);
  });
  it('bosses: rules that wait, tricks that skip and tricks that slow down', () => {
    const fight = (rules: Parameters<BossEngine['setEvents']>[0]) => { const bus = new EventBus(), boss = new BossEngine('events', bus, undefined, ['LEAKING_LIFE'], true); let tricks = 0, first = -1, cycleAt = -1, now = 0; bus.on('BOSS_INTERVENTION', () => { tricks += 1; if (first < 0) first = now; }); boss.setEvents(rules); boss.start('LILITH'); for (; now < 45_000; now += 100) { boss.tick(100); if (cycleAt < 0 && boss.snapshot().activeCycles.length) cycleAt = now; } return { tricks, first, cycleAt }; };
    const usual = fight({}), waits = fight({ waitMs: 8_000 }), slow = fight({ halfTricks: true }), skips = fight({ skipTricks: 1 });
    expect(usual.cycleAt).toBe(0); expect(waits.cycleAt).toBeGreaterThanOrEqual(7_900); expect(waits.first).toBeGreaterThanOrEqual(7_900); expect(slow.tricks).toBeLessThan(usual.tricks); expect(skips.tricks).toBeLessThan(usual.tricks); expect(skips.first).toBeGreaterThan(usual.first);
  });
  it('plays a whole round of every cult with everything on at once', () => {
    const perks: RoundPerks = { clearSouls: 1, secondSouls: 1, oneCopy: 3, extraPop: 1, third: 1, freeWrong: 1, popGlow: 1, mainClue: 1, glow: 5, meter: 1, flashMs: 300, wrongSecond: 1, halfGlow: 1, rival: 1, noDecoy: 1, member: 1, trim: 2, broker: 20, reveal2: 1, guard: 1 };
    for (const cult of ['LILITH', 'CTHULHU', 'TECH', 'HASTUR', 'BROTHERHOOD', 'NYARLATHOTEP'] as const) { const engine = round(cult, perks, EVENTS.filter(event => event.kind === 'omen').map(event => event.id)); for (let n = 0; n < 3200 && engine.snapshot().status === 'ACTIVE'; n += 1) { engine.tick(16); if (n % 20 === 0) { const target = engine.snapshot().target; if (target) engine.clickAt(target.x, target.y); } } expect(['ACTIVE', 'COMPLETE', 'BAD_END']).toContain(engine.snapshot().status); expect(Number.isFinite(souls(engine))).toBe(true); }
  });
});
