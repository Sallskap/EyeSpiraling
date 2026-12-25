import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { RoundEngine, type CultId, type FieldEntity, type MutableFieldEntity, type RoundEngineOptions } from '../core/RoundEngine';
import { SoulWallet } from '../core/SoulWallet';
import type { EmojiEntity } from '../data/emoji_taxonomy';
import { DraftManager } from '../modifiers/DraftManager';
import { MODIFIER_REGISTRY } from '../modifiers/ModifierCatalog';
import { BossEngine } from '../mechanics/BossEngine';
import { PinballBoard } from '../mechanics/PinballBoard';
import { PinballWidget } from '../minigames/PinballWidget';
import { PATRONS, chosenSins, clearCult, draevilLimit, freshMeta, newRun, runXp, settleRun, withCult, type CultKey } from '../meta/progress';
import { SINS, borrowable, sinByKey, type SinKey } from './SinCatalog';
import type { SinCarry } from './SinRules';

const catalog = JSON.parse(readFileSync(new URL('../../public/data/emoji_catalog.json', import.meta.url), 'utf8')) as EmojiEntity[];
interface Inside { currentTarget: MutableFieldEntity | null; fecundityCopy: MutableFieldEntity | null; intrudingTargets: MutableFieldEntity[]; ambientEntities: MutableFieldEntity[]; oddOutGroupIds: string[]; hearts: number; modifierCorruptionThirds: number; simulationTimeMs: number; shrinkDurationMs: number; exciseTarget(id: string): void; expireTarget(id: string): void; fecundityGroupId: string; loseHeart(reason: string): void; finishRound(): void; mousePosition: { x: number; y: number } | null; activeTargetEntities(): MutableFieldEntity[]; timers: { getChannel(id: string): { remainingMs: number } | undefined }; spawnTarget(): void; graceBufferMs: number }
const inside = (engine: RoundEngine) => engine as unknown as Inside;
const all = (cult: CultKey, sins = [1, 2, 3, 4, 5, 6, 7]) => sins.map(sin => `${cult}${sin}` as SinKey);
const play = (cult: CultId, active: SinKey[], more: Partial<RoundEngineOptions> & { carry?: SinCarry; onTempBlight?: () => void; seed?: string } = {}) => {
  const { carry, onTempBlight, seed = 'sins', ...rest } = more, engine = new RoundEngine(catalog, `${cult}-${seed}`, { roundNumber: 1, soulWallet: new SoulWallet(0), ...rest, sins: { active, carry, onTempBlight } });
  engine.startRound(900, 600, cult); return engine;
};
const wait = (engine: RoundEngine, ms: number) => { for (let spent = 0; spent < ms; spent += 16) engine.tick(16); };
const left = (engine: RoundEngine) => inside(engine).timers.getChannel('target-shrink')!.remainingMs;
const boons = (...ids: string[]) => ids.map(id => ({ modifier: MODIFIER_REGISTRY.getBoon(id) ?? MODIFIER_REGISTRY.getHazard(id)! }));
/** Clicks an entity alone: everything on top of it steps aside first. */
const click = (engine: RoundEngine, target: { id: string; x: number; y: number }) => { for (const other of inside(engine).ambientEntities) if (other.id !== target.id && Math.hypot(other.x - target.x, other.y - target.y) < 90) (engine as unknown as { placeEntity(e: MutableFieldEntity, x: number, y: number): void }).placeEntity(other, target.x > 450 ? 40 : 860, 40); engine.clickAt(target.x, target.y); };

describe('the 49 sins', () => {
  it('names seven for each of the seven pools, with something to say', () => {
    for (const cult of [...PATRONS, 'HOMECOMING'] as CultKey[]) { expect(SINS[cult]).toHaveLength(7); for (const sin of SINS[cult]) { expect(sin.text).toMatch(/\.$/); expect(sinByKey(sin.key)).toBe(sin); } }
    expect(new Set(Object.values(SINS).flat().map(sin => sin.name)).size).toBe(49);
  });
  it('plays a whole round of every patron with all seven on, ending one way or the other', () => {
    for (const cult of PATRONS) for (const seed of ['a', 'b']) {
      const engine = play(cult, [...all(cult), ...all('HOMECOMING')], { seed, soulWallet: new SoulWallet(60), bossPhase: () => 2, carry: { ambient: 6, corrupt: 1 } });
      for (let n = 0; n < 6000 && engine.snapshot().status === 'ACTIVE'; n += 1) {
        engine.tick(16);
        if (n % 20 === 0) { const shot = engine.snapshot(), crowned = shot.targets.find(target => target.sin === 'firstborn') ?? shot.target; if (crowned) { engine.pointerMove(crowned.x, crowned.y); engine.clickAt(crowned.x, crowned.y); } }
      }
      expect(['COMPLETE', 'BAD_END'], cult).toContain(engine.snapshot().status);
    }
  });
});
describe('levels', () => {
  it('opens after a good ending, one level at a time, and frees the switches after seven', () => {
    let meta = freshMeta(); expect(draevilLimit(meta.cults.LILITH)).toBe(0);
    meta = clearCult(meta, 'LILITH').meta; expect(draevilLimit(meta.cults.LILITH)).toBe(1);
    for (let level = 1; level <= 7; level += 1) {
      meta = withCult(meta, 'LILITH', { draevil: { ...meta.cults.LILITH.draevil, selected: 7 } });
      expect(chosenSins(meta.cults.LILITH)).toEqual([1, 2, 3, 4, 5, 6, 7].slice(0, level));
      meta = settleRun({ ...meta, run: newRun('LILITH', { played: true, sins: chosenSins(meta.cults.LILITH) }) }, 0, { won: true }).meta; expect(meta.cults.LILITH.draevil.maxCleared).toBe(level);
    }
    meta = withCult(meta, 'LILITH', { draevil: { maxCleared: 7, selected: 7, off: [1, 5] } }); expect(chosenSins(meta.cults.LILITH)).toEqual([2, 3, 4, 6, 7]);
  });
  it('pays 15% more XP a sin', () => { expect([0, 1, 7].map(sins => runXp(200, true, sins))).toEqual([200, 230, 410]); });
  it('lends Homecoming only sins that have something to act on, never the focus patron’s', () => {
    for (let round = 1; round <= 6; round += 1) { const stack = PATRONS.slice(0, round), pool = borrowable(stack[round - 1]!, stack); expect(pool.length, String(round)).toBeGreaterThan(0); for (const key of pool) { expect(key.startsWith(stack[round - 1]!)).toBe(false); expect(key).toMatch(/[12]$/); } }
  });
});
describe('Lilith', () => {
  it('1: wants the Firstborn first', () => {
    const engine = play('LILITH', all('LILITH', [1])), targets = inside(engine).activeTargetEntities(), first = targets.find(target => target.sin === 'firstborn')!, second = targets.find(target => target !== first)!, before = left(engine);
    (engine as unknown as { placeEntity(e: MutableFieldEntity, x: number, y: number): void }).placeEntity(first, 200, 300); (engine as unknown as { placeEntity(e: MutableFieldEntity, x: number, y: number): void }).placeEntity(second, 600, 300);
    click(engine, second); expect(left(engine)).toBeCloseTo(before - 500, -1); expect(inside(engine).activeTargetEntities()).toHaveLength(2); expect(engine.snapshot().hearts).toBe(3);
    click(engine, first); wait(engine, 250); click(engine, second); expect(inside(engine).activeTargetEntities().includes(second)).toBe(false);
  });
  it('2: sends a phantom with every third target, and it costs a Blight, not a Heart', () => {
    let blights = 0; const engine = play('LILITH', all('LILITH', [2]), { onTempBlight: () => { blights += 1; } });
    for (let wave = 1; wave < 3; wave += 1) { expect(inside(engine).ambientEntities.some(item => item.sin === 'phantom')).toBe(false); for (const target of [...inside(engine).activeTargetEntities()]) inside(engine).exciseTarget(target.id); }
    const twin = inside(engine).ambientEntities.find(item => item.sin === 'phantom')!; expect(twin.emoji.primaryCategories.some(tag => inside(engine).currentTarget!.emoji.primaryCategories.includes(tag))).toBe(true);
    wait(engine, 250); click(engine, twin); expect(blights).toBe(1); expect(engine.snapshot().hearts).toBe(3);
  });
  it('3: corrupts on an escape, but never takes a second Heart', () => {
    const engine = play('LILITH', all('LILITH', [3])); inside(engine).expireTarget(inside(engine).fecundityGroupId); expect([inside(engine).hearts, inside(engine).modifierCorruptionThirds]).toEqual([2, 1]);
    inside(engine).modifierCorruptionThirds = 2; inside(engine).expireTarget(inside(engine).fecundityGroupId); expect(inside(engine).hearts).toBe(1);
  });
  it('4: brings the second copy late', () => { const engine = play('LILITH', all('LILITH', [4])), copy = inside(engine).fecundityCopy!; expect(engine.snapshot().targets.find(target => target.id === copy.id)!.telegraphing).toBe(true); wait(engine, 640); expect(engine.snapshot().targets.find(target => target.id === copy.id)!.telegraphing).toBe(false); });
  it('6: draws the other copy to the cursor', () => {
    const engine = play('LILITH', all('LILITH', [6])); inside(engine).ambientEntities = []; inside(engine).mousePosition = { x: 450, y: 300 }; const twin = inside(engine).fecundityCopy!;
    inside(engine).exciseTarget(inside(engine).currentTarget!.id); wait(engine, 400); expect(inside(engine).activeTargetEntities()).toEqual([twin]); inside(engine).ambientEntities = []; wait(engine, 450);
    expect(Math.hypot(twin.x - 450, twin.y - 300)).toBeLessThan(60);
  });
  it('7: shortens targets and pays nothing for three clears', () => {
    const plain = inside(play('LILITH', [])).shrinkDurationMs, engine = play('LILITH', all('LILITH', [7])); expect(inside(engine).shrinkDurationMs).toBeCloseTo(plain * .9);
    const clears = (n: number) => { for (let i = 0; i < n; i += 1) inside(engine).exciseTarget(inside(engine).activeTargetEntities()[0]!.id); }; clears(3); expect(engine.snapshot().souls).toBe(0); clears(1); expect(engine.snapshot().souls).toBe(1);
  });
});
describe('Cthulhu', () => {
  it('1 and 4: the shell holds once more, then the target waits after the pop', () => {
    const count = (sins: SinKey[]) => { const engine = play('CTHULHU', sins), first = inside(engine).currentTarget!.id; let clicks = 0; while (inside(engine).currentTarget?.id === first && clicks < 30) { click(engine, inside(engine).currentTarget!); clicks += 1; engine.tick(16); } return clicks; };
    expect(count(all('CTHULHU', [1]))).toBe(count([]) + 1); expect(count(all('CTHULHU', [4]))).toBeGreaterThan(count([]) + 10);
  });
  it('2: false bubbles burst under the cursor or at the first click, for free', () => {
    const engine = play('CTHULHU', all('CTHULHU', [2])), falsely = (engine.tick(16), inside(engine).ambientEntities.filter(item => item.falseBubble)); expect(falsely.length).toBeGreaterThan(0); expect(falsely.length).toBeLessThanOrEqual(4);
    const one = falsely[0]!; expect(engine.snapshot().ambient.find(item => item.id === one.id)!.bubble).toBe(true);
    click(engine, one); expect(one.falseBubble).toBe(false); expect(engine.snapshot().hearts).toBe(3); expect(inside(engine).ambientEntities).toContain(one);
    const two = falsely[1]; if (two) { inside(engine).mousePosition = { x: two.x, y: two.y }; wait(engine, 340); expect(two.falseBubble).toBe(false); }
  });
  it('3: a wrong click costs half a second', () => { const engine = play('CTHULHU', all('CTHULHU', [3])); const before = left(engine); inside(engine).loseHeart('MISCLICK'); expect(left(engine)).toBeCloseTo(before - 500); expect(engine.snapshot().sins!.flash).toBe(true); });
  it('5: minds more than 25 Souls', () => { const falsely = (souls: number) => inside(play('CTHULHU', all('CTHULHU', [5]), { soulWallet: new SoulWallet(souls) })).ambientEntities.filter(item => item.falseBubble).length; expect([falsely(25), falsely(26)]).toEqual([0, 1]); });
  it('6: ties the target to two neighbours in the second phase only', () => { let phase = 1; const engine = play('CTHULHU', all('CTHULHU', [6]), { bossPhase: () => phase }); expect(engine.snapshot().sins!.links).toEqual([]); phase = 2; expect(engine.snapshot().sins!.links).toHaveLength(2); const far = () => { const { x, y } = inside(engine).currentTarget!; return Math.hypot(x - 450, y - 300); }; const before = far(); wait(engine, 1_000); expect(far()).toBeLessThanOrEqual(before); });
  it('7: smaller, darker, and a dim scanner after a lost Heart', () => { const engine = play('CTHULHU', all('CTHULHU', [7])), shade = () => engine.snapshot().target!.opacity ?? 1; expect(shade()).toBeLessThan(.5); wait(engine, 1_600); expect(shade()).toBe(1); expect(engine.snapshot().sins!.dim).toBe(false); inside(engine).loseHeart('EXPIRED'); expect(engine.snapshot().sins!.dim).toBe(true); });
});
describe('The God-Machine', () => {
  it('1: late clears pay no extras', () => {
    const pay = (late: number) => { const engine = play('TECH', all('TECH', [1]), { events: { perks: { clearSouls: 1 }, omens: [] } }); wait(engine, late); inside(engine).exciseTarget(inside(engine).currentTarget!.id); return engine.snapshot().souls; };
    expect([pay(200), pay(2_500)]).toEqual([2, 1]);
  });
  it('2: lights up the wrong half', () => { const engine = play('TECH', all('TECH', [2])); wait(engine, 4_050); const lit = engine.snapshot().ambient.filter(item => item.highlightUntilMs); expect(lit).toHaveLength(1); expect(lit[0]!.x < 450).not.toBe(engine.snapshot().target!.x < 450); });
  it('3: an escape pins the cursor and shortens the next target', () => { const engine = play('TECH', all('TECH', [3])); inside(engine).expireTarget(inside(engine).fecundityGroupId); expect(engine.snapshot().cursorLocked).toBe(true); expect(left(engine)).toBeCloseTo(inside(engine).shrinkDurationMs - 400); wait(engine, 780); expect(engine.snapshot().cursorLocked).toBe(false); });
  it('4: the flash comes late', () => { const engine = play('TECH', all('TECH', [4])); wait(engine, 100); expect(engine.snapshot().scannerVisible).toBe(false); wait(engine, 300); expect(engine.snapshot().scannerVisible).toBe(true); });
  it('5: leftovers crowd the field', () => { expect(inside(play('TECH', all('TECH', [5]), { carry: { ambient: 6 } })).ambientEntities.length).toBe(inside(play('TECH', [])).ambientEntities.length + 6); });
  it('6: a click by the line bunches the next targets', () => { for (const seed of ['a', 'b', 'c', 'd']) { const spread = (x: number) => { const engine = play('TECH', all('TECH', [6]), { seed }); engine.clickAt(x, 1); inside(engine).exciseTarget(inside(engine).currentTarget!.id); return Math.abs(inside(engine).currentTarget!.x - 450); }; expect(spread(460)).toBeLessThanOrEqual(spread(20)); } });
  it('7: no pay at the end, and one dark second in ten', () => {
    const engine = play('TECH', all('TECH', [7]), { modifiers: boons('BLACK_PHARAOH_FAVOR', 'HOME_WARD') }); expect(engine.snapshot().scannerVisible).toBe(true); inside(engine).simulationTimeMs = 9_500; expect(engine.snapshot().scannerVisible).toBe(false); inside(engine).finishRound(); expect(engine.snapshot().souls).toBe(0);
    const paid = play('TECH', [], { modifiers: boons('BLACK_PHARAOH_FAVOR', 'HOME_WARD') }); inside(paid).finishRound(); expect(paid.snapshot().souls).toBe(60);
  });
});
describe('Hastur', () => {
  it('1: starts in the middle, then moves once', () => {
    const engine = play('HASTUR', all('HASTUR', [1])), at = () => { const { x, y } = inside(engine).currentTarget!; return `${x},${y}`; }, first = at(); wait(engine, 1_100); expect(at()).toBe(first); wait(engine, 200); const second = at(); expect(second).not.toBe(first); wait(engine, 1_500); expect(at()).toBe(second);
  });
  it('2: adds a decoy in the target’s color', () => { const engine = play('HASTUR', all('HASTUR', [2])), extra = inside(engine).ambientEntities.filter(item => { const mine = inside(engine).currentTarget!.emoji; return item.emoji.colorCategories.some(color => mine.colorCategories.includes(color)) && !item.emoji.subCategories.some(sub => mine.subCategories.includes(sub)); }); expect(extra.length).toBeGreaterThan(0); });
  it('3: blanks the clue after a wrong click', () => { const engine = play('HASTUR', all('HASTUR', [3])); inside(engine).loseHeart('MISCLICK'); expect(engine.snapshot().scannerVisible).toBe(false); expect(engine.snapshot().sins!.smudge).toBeDefined(); wait(engine, 1_550); expect(engine.snapshot().scannerVisible).toBe(true); });
  it('4: lifts the curtain one tag at a time', () => { const engine = play('HASTUR', all('HASTUR', [4])), hidden = () => engine.snapshot().synergyMaskedBadges.join(); expect(hidden()).toBe('SUB,COLOR'); wait(engine, 260); expect(hidden()).toBe('COLOR'); wait(engine, 260); expect(hidden()).toBe(''); });
  it('6: the group follows the cursor, slowly, and stops short of it', () => { const engine = play('HASTUR', all('HASTUR', [6])), one = inside(engine).ambientEntities.find(item => inside(engine).oddOutGroupIds.includes(item.id))!; inside(engine).mousePosition = { x: 0, y: 0 }; const before = Math.hypot(one.x, one.y); wait(engine, 1_000); expect(before - Math.hypot(one.x, one.y)).toBeGreaterThan(10); expect(before - Math.hypot(one.x, one.y)).toBeLessThan(25); });
  it('7: shows no hints', () => { const engine = play('HASTUR', all('HASTUR', [7]), { modifiers: boons('SPOTOUT', 'OUTLIER_INTUITION', 'EARLY_WARNING_RING') }), lit = (list: readonly FieldEntity[]) => list.some(item => item.highlightUntilMs || item.warningPulse || item.helpingRing || item.modifierMarker === 'SPOTOUT_ARROW'); wait(engine, 7_000); expect(lit([...engine.snapshot().ambient, ...engine.snapshot().targets])).toBe(false); });
});
describe('The Brotherhood', () => {
  const table = (rules: Parameters<PinballWidget['setEvents']>[0]) => { const board = new PinballBoard(); const hex = board.addPart('NEGATIVE_BUMPER'), charm = board.addPart('BUMPER'); board.placeAnywhere(hex); board.placeAnywhere(charm); const pinball = new PinballWidget(500, board); pinball.beginRound(); pinball.setEnabled(true); pinball.setEvents(rules); return { pinball, hex, charm, hit: (part: unknown) => (pinball as unknown as { scorePart(part: unknown): void }).scorePart(part) }; };
  it('1: gives back 300 when the points run out', () => { const { pinball } = table({ houseEdge: 100 }); pinball.score = 1; pinball.baseDrainRatePerSecond = 1_000; pinball.tick(100); expect(pinball.score).toBe(300); });
  it('2: one Charm scores like a Hex, once', () => { const { pinball, hit, hex } = table({ crooked: true }); const charm = [...pinball.board.floors[1]].find(part => part.id === pinball.crookedCharmId)!; expect(charm.kind).toBe('BOON'); const first = pinball.score; hit(charm); expect(pinball.score).toBe(Math.max(0, first + hex.points!)); const second = pinball.score; hit(charm); expect(pinball.score - second).toBe(charm.points); });
  it('3 and 4: drains faster after a lost ball, and comes back later', () => {
    const drained = (lost: boolean) => { const { pinball } = table({ doubleDrain: true }); if (lost) (pinball as unknown as { drains: number }).drains = 1; pinball.score = 5_000; pinball.baseDrainRatePerSecond = 100; for (let n = 0; n < 60; n += 1) (pinball as unknown as { tick(ms: number): void }).tick(16); return 5_000 - pinball.score; };
    expect(drained(true)).toBeGreaterThan(drained(false) * 1.2);
    const heavy = table({ heavyBall: true }).pinball, light = table({}).pinball; heavy.drainBall(); light.drainBall(); expect(heavy.cooldownRemainingMs - light.cooldownRemainingMs).toBe(750);
  });
  it('7: Charms pay less, Hexes hurt the same', () => { const poor = table({ rusted: true }), fair = table({}); for (const one of [poor, fair]) one.pinball.score = 1_000; poor.hit(poor.charm); fair.hit(fair.charm); expect(poor.pinball.score - 1_000).toBe(Math.round((fair.pinball.score - 1_000) * .75)); poor.pinball.score = fair.pinball.score = 1_000; poor.hit(poor.hex); fair.hit(fair.hex); expect(poor.pinball.score).toBe(fair.pinball.score); });
  it('7: a carried stain starts the round', () => { expect(inside(play('BROTHERHOOD', all('BROTHERHOOD', [7]), { carry: { corrupt: 1 } })).modifierCorruptionThirds).toBe(1); });
});
describe('Nyarlathotep', () => {
  it('3: two thirds at once, every 10 seconds, and no clue', () => { const engine = play('NYARLATHOTEP', all('NYARLATHOTEP', [3])); const clue = engine.snapshot().scannerClue; inside(engine).loseHeart('MISCLICK'); expect(engine.snapshot().corruption).toBeCloseTo(2 / 3); expect(engine.snapshot().scannerClue).toBe(clue); inside(engine).loseHeart('MISCLICK'); expect(engine.snapshot().hearts).toBe(2); inside(engine).loseHeart('MISCLICK'); expect(engine.snapshot().corruption).toBeCloseTo(1 / 3); });
  it('7: Down Payment only spares the Heart', () => { for (const [sins, after] of [[[], 3], [all('NYARLATHOTEP', [7]), 2]] as const) { const engine = play('NYARLATHOTEP', [...sins], { soulWallet: new SoulWallet(200) }); inside(engine).hearts = 2; engine.resolveBossPrompt('down-payment', true); expect(engine.snapshot().hearts).toBe(after); } });
  const shop = (sins: Parameters<DraftManager['setSins']>[0], souls = 400, seed = 'stall') => { const wallet = new SoulWallet(souls), stall = new DraftManager(seed, wallet); stall.setSins(sins); stall.configureDraft(5, false, { cult: 'NYARLATHOTEP' }); stall.gainBoon(['Common']); stall.openSinShop(); return { stall, wallet }; };
  it('1: only cheap Boons until you act, and never an empty shelf', () => {
    for (const seed of ['a', 'b', 'c']) for (const souls of [30, 150, 5_000]) { const { stall } = shop({ plain: true }, souls, seed); const tiers = () => [...stall.offeredBoons.map(item => item.tier), ...stall.nyarlathotepOffers.map(offer => offer.boon.tier)]; expect(stall.nyarlathotepOffers.length).toBeGreaterThan(0); expect(tiers().every(tier => tier === 'Common' || tier === 'Uncommon')).toBe(true); }
    const { stall } = shop({ plain: true }); const seen = new Set<string>(); for (let n = 0; n < 12; n += 1) { stall.rerollBoons(); stall.offeredBoons.forEach(item => seen.add(item.tier)); } expect(seen.size).toBeGreaterThan(2);
  });
  it('2: the fake costs the same and is a Blight', () => {
    for (const priced of [false, true]) { const { stall, wallet } = shop({ fake: true }), slot = [0, 1, 2].find(index => stall.isFakeOffer(index))!, offer = stall.boonOfferAt(slot)!, before = stall.permanent(); expect(before.boons).toContain(offer.id); expect(stall.toggleBoonSlotFreeze(slot, priced)).toBe(false);
      const price = priced ? stall.nyarlathotepOfferAt(slot)!.price : stall.boonPriceAt(slot); expect(priced ? stall.buyNyarlathotepOffer(stall.nyarlathotepOfferAt(slot)!, slot) : stall.buyBoon(offer.id, undefined, slot)).toBe(true);
      expect(wallet.balance).toBe(400 - price); expect(stall.permanent().boons).toEqual(before.boons); expect(stall.permanent().blights.length).toBe(before.blights.length + 1); }
  });
  it('4: one Boon short until a reroll', () => { const { stall } = shop({ late: true }); expect(stall.offerSlots.boons).toBe(2); stall.rerollBoons(); expect(stall.offerSlots.boons).toBe(3); });
  it('keeps the stall’s tricks through a save', () => { const { stall } = shop({ fake: true, plain: true, late: true }), saved = JSON.parse(JSON.stringify(stall.saveShop(true))), again = new DraftManager('again', new SoulWallet(400)); again.setSins({ fake: true, plain: true, late: true }); again.restoreInventory({ boons: stall.permanent().boons, hazards: [] }); again.configureDraft(5, false, { cult: 'NYARLATHOTEP' }); expect(again.loadShop(saved)).toBe(true); expect([0, 1, 2].map(index => again.isFakeOffer(index))).toEqual([0, 1, 2].map(index => stall.isFakeOffer(index))); expect(again.offerSlots.boons).toBe(2); });
  it('5 and 7: no discounts and half refunds', () => { const refund = (sins: Parameters<DraftManager['setSins']>[0]) => { const { stall, wallet } = shop(sins, 400); const slot = 0, id = stall.boonOfferAt(slot)!.id, price = stall.boonPriceAt(slot); stall.buyBoon(id, undefined, slot); const before = wallet.balance; stall.resolveOneShotBoon(id, true); return [price, wallet.balance - before] as const; }; const [price, full] = refund({}), [, half] = refund({ halfRefunds: true }); expect(full).toBe(price); expect(half).toBe(Math.floor(price / 2)); });
  it('prices sins the way they read', () => { const base = shop({}).stall.boonPriceAt(0); expect(shop({ perOwned: .2 }).stall.boonPriceAt(0)).toBe(Math.ceil(base * 1.2 - 1e-9)); expect(shop({ surcharge: .25, flat: 4 }).stall.boonPriceAt(0)).toBe(Math.ceil(base * 1.25) + 4); expect(shop({ reroll: 4 }).stall.boonRerollCost).toBe(5); });
  it('4: midweek runs a second longer', () => { const days = (longDays: boolean) => { const boss = new BossEngine('week'), seen = new Map<string, number>(); boss.setSins({ longDays }); boss.start('NYARLATHOTEP'); for (let n = 0; n < 5_000; n += 1) { boss.tick(16); for (const cycle of boss.snapshot().activeCycles) seen.set(cycle.id, Math.max(seen.get(cycle.id) ?? 0, cycle.remainingMs)); } return seen; }; const plain = days(false), long = days(true); let compared = 0; for (const id of ['tuesday', 'wednesday', 'thursday']) if (plain.has(id) && long.has(id)) { compared += 1; expect(long.get(id)! - plain.get(id)!).toBeGreaterThan(900); } expect(compared).toBeGreaterThan(0); });
});
describe('Homecoming', () => {
  it('1: half a second less, never under four, and two cycles at once', () => { const window = (ms: number) => inside(play('LILITH', all('HOMECOMING', [1]), { shrinkDurationMs: ms })).shrinkDurationMs; expect([window(5_000), window(4_200), window(3_000)]).toEqual([4_500, 4_000, 3_000]); for (const id of ['LILITH', 'CTHULHU', 'TECH', 'HASTUR', 'DAGON', 'NYARLATHOTEP'] as const) { const boss = new BossEngine('two', undefined, undefined, [], true); boss.setSins({ twoCycles: true }); boss.start(id); expect(boss.snapshot().activeCycles.length, id).toBe(2); } });
  it('3: tricks come more often', () => { const tricks = (sooner: number) => { let count = 0; for (let seed = 0; seed < 8; seed += 1) { const boss = new BossEngine(seed); boss.getEventBus().on('BOSS_INTERVENTION', () => { count += 1; }); boss.setSins({ sooner }); boss.start('LILITH'); for (let n = 0; n < 6_000; n += 1) boss.tick(16); } return count; }; expect(tricks(.15)).toBeGreaterThan(tricks(0)); });
  it('7: takes a Heart from the last phase, but never the last one', () => { let phase = 2; const engine = play('LILITH', all('HOMECOMING', [7]), { bossPhase: () => phase }); expect(engine.maximumHearts).toBe(3); phase = 3; engine.tick(16); expect([engine.maximumHearts, engine.snapshot().hearts]).toEqual([2, 2]); });
});
