import { SYNERGY_TEXT } from './synergyText';
import { SYNERGY_CATALOG } from '../modifiers/SynergyCatalog';
import { describe, expect, it } from 'vitest';
import { cultChanged, cultName, MINA_LEVEL, minaOpen, CULT_ORDER, MAX_LEVEL, NYARL_SHARE_LEVEL, PATRONS, META_KEY, belongings, clearCult, dropMeta, freshMeta, gainXp, homeOf, isOpen, loadMeta, lockedIds, newRun, noteCodex, parseMeta, runXp, settleRun, storeMeta, unlockEverything, withCult, xpRequiredForLevel } from './progress';
import { DraftManager } from '../modifiers/DraftManager';
import { SoulWallet } from '../core/SoulWallet';
import { CampaignManager } from '../core/CampaignManager';
import { BOON_CATALOG, BLIGHT_CATALOG } from '../modifiers/ModifierCatalog';

const memory = () => { const data = new Map<string, string>(); return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value); } }; };
describe('what a save starts with', () => {
  it('opens only Lilith, and gives a broken or missing record the same start', () => {
    for (const from of [undefined, null, 'junk', [], { cults: { CTHULHU: { unlocked: 'yes', level: -3, xp: NaN } } }]) expect(parseMeta(from)).toEqual(freshMeta());
    expect(PATRONS.filter(key => freshMeta().cults[key].unlocked)).toEqual(['LILITH']);
  });
  it('keeps each save apart and forgets a deleted one', () => {
    const store = memory(), meta = clearCult(freshMeta(), 'LILITH').meta;
    storeMeta('a', meta, store); storeMeta('b', freshMeta(), store);
    expect(loadMeta('a', store)).toEqual(meta); expect(loadMeta('b', store)).toEqual(freshMeta());
    dropMeta('a', store); expect(loadMeta('a', store)).toEqual(freshMeta());
    expect(loadMeta('a', { getItem: key => key === META_KEY ? '{oops' : null, setItem: () => undefined })).toEqual(freshMeta());
  });
  it('gives the side games to the Brotherhood and shares the rest', () => {
    expect(['PINBALL_BLIGHT', 'POOL_OPPONENT', 'CHESTER_PAWN_BOON', 'MINIGAME_TIME_DILATION', 'EIGHT_BALL_BLIGHT'].map(homeOf)).toEqual(Array(5).fill('BROTHERHOOD'));
    expect(['SOUL_TITHE', 'SOUL_TITHE_DEBT', 'EYED_SPIRAL', 'PLEASE_HOLD'].map(homeOf)).toEqual(['NYARLATHOTEP', 'NYARLATHOTEP', 'NYARLATHOTEP', 'TECH']);
    for (const id of ['SOUL_TITHE', 'SOUL_TITHE_DEBT', 'EYED_SPIRAL', 'PLEASE_HOLD']) { expect(lockedIds(freshMeta()).has(id)).toBe(true); expect(lockedIds(freshMeta(), homeOf(id)!).has(id)).toBe(false); }
    expect(['STEADY_HAND', 'CRISP_TELEMETRY', 'BRISK_DECAY'].map(homeOf)).toEqual([null, null, null]);
    expect([belongings('BROTHERHOOD').boons.length, belongings('BROTHERHOOD').blights.length]).toEqual([12, 13]);
    const mina = [...belongings('BROTHERHOOD').boons, ...belongings('BROTHERHOOD').blights].map(item => item.id).filter(id => id.startsWith('MINA_')); expect(mina).toHaveLength(7);
    // Mina's game waits for level 5 with both cults, in any run, Homecoming included.
    const at = (cthulhu: number, brotherhood: number) => withCult(withCult(freshMeta(), 'CTHULHU', { unlocked: true, level: cthulhu }), 'BROTHERHOOD', { unlocked: true, level: brotherhood });
    for (const [meta, open] of [[freshMeta(), false], [at(MINA_LEVEL, 4), false], [at(4, MINA_LEVEL), false], [at(MINA_LEVEL, MINA_LEVEL), true], [unlockEverything(freshMeta()), true]] as const) {
      expect(minaOpen(meta)).toBe(open);
      for (const id of mina) { expect(isOpen(meta, id), id).toBe(open); for (const playing of ['BROTHERHOOD', 'HOMECOMING'] as const) expect(lockedIds(meta, playing).has(id), id).toBe(!open); }
    }
    expect(belongings('HOMECOMING')).toEqual({ boons: [], blights: [] });
    for (const key of PATRONS) expect(belongings(key).boons.length * belongings(key).blights.length, key).toBeGreaterThan(0);
  });
});
describe('clearing patrons', () => {
  it('opens them one by one, then Homecoming', () => {
    let meta = freshMeta(); const opened = [];
    for (const key of PATRONS) { const step = clearCult(meta, key); meta = step.meta; opened.push(step.opened); }
    expect(opened).toEqual(['CTHULHU', 'TECH', 'HASTUR', 'BROTHERHOOD', 'NYARLATHOTEP', 'HOMECOMING']);
    expect(clearCult(meta, 'LILITH').opened).toBeNull();
  });
  it('names every cult, and renames two of them after their good ending', () => {
    const names = (meta: ReturnType<typeof freshMeta>) => PATRONS.map(key => cultName(meta, key)), all = unlockEverything(freshMeta());
    expect(names(freshMeta())).toEqual(['Lambs of Lilith', 'Concubines of Cthulhu', 'Theocracy of Technology', 'Court of Hastur', 'The Brotherhood', 'Nyarl Nation']);
    expect(names(all).filter(name => !names(freshMeta()).includes(name))).toEqual(['Yanderes of Yuri/Yaoi', 'The Siblinghood']); expect(PATRONS.filter(key => cultChanged(all, key))).toEqual(['CTHULHU', 'BROTHERHOOD']);
  });
  it('opens nothing new for clearing the same patron twice', () => { const once = clearCult(freshMeta(), 'LILITH').meta; expect(clearCult(once, 'LILITH').opened).toBeNull(); });
  it('opens everything on request and keeps the XP', () => {
    const all = unlockEverything(gainXp(freshMeta(), 'LILITH', 130).meta);
    expect(lockedIds(all).size).toBe(0); expect(all.cults.HOMECOMING).toMatchObject({ unlocked: true, goodEndingCleared: true }); expect(all.cults.LILITH).toMatchObject({ level: 2, xp: 30 }); expect(all.unlockAllUsed).toBe(true);
  });
});
describe('XP', () => {
  it('pays all leftover Souls for a win and 35% otherwise, rounded down', () => { expect([runXp(100, true), runXp(100, false), runXp(9, false), runXp(-5, true), runXp(NaN, true), runXp(100, true, 7), runXp(100, false, 2)]).toEqual([100, 35, 3, 0, 0, 205, 45]); });
  it('stops every patron at level 100, and reads old saves that way too', () => {
    for (const key of CULT_ORDER) { const { meta, gain } = gainXp(withCult(freshMeta(), key, { goodEndingCleared: true }), key, 1e9); expect([gain.after, meta.cults[key].level, meta.cults[key].xp]).toEqual([{ level: MAX_LEVEL, xp: 0 }, 100, 0]); expect(gainXp(meta, key, 500).gain.after).toEqual({ level: 100, xp: 0 }); }
    const read = parseMeta({ cults: { LILITH: { level: 240, xp: 900 }, HASTUR: { level: 99, xp: 40 } } }).cults; expect([read.LILITH.level, read.LILITH.xp, read.HASTUR.level, read.HASTUR.xp]).toEqual([100, 0, 99, 40]);
  });
  it('shares a quarter of any run with every other open patron from Nyarlathotep’s level 10', () => {
    const at = (level: number, cult: 'NYARLATHOTEP' | 'LILITH' = 'NYARLATHOTEP') => settleRun({ ...['CTHULHU', 'NYARLATHOTEP'].reduce((meta, key) => withCult(meta, key as 'CTHULHU', { unlocked: true }), withCult(freshMeta(), 'NYARLATHOTEP', { level })), run: newRun(cult, { played: true }) }, 80, { won: false });
    expect(at(NYARL_SHARE_LEVEL - 1).gain?.shared).toBeUndefined();
    const nyarl = at(NYARL_SHARE_LEVEL); expect([nyarl.gain?.gained, nyarl.gain?.shared?.map(one => [one.cult, one.gained])]).toEqual([28, [['LILITH', 7], ['CTHULHU', 7]]]);
    expect([nyarl.meta.cults.LILITH.xp, nyarl.meta.cults.CTHULHU.xp, nyarl.meta.cults.TECH.xp, nyarl.meta.cults.HOMECOMING.xp]).toEqual([7, 7, 0, 0]);
    expect(at(NYARL_SHARE_LEVEL, 'LILITH').gain?.shared?.map(one => one.cult)).toEqual(['CTHULHU', 'NYARLATHOTEP']);
    // A patron at the top keeps sharing, and takes nothing.
    expect(at(MAX_LEVEL, 'LILITH').gain?.shared?.map(one => one.cult)).toEqual(['CTHULHU']);
    expect(settleRun(nyarl.meta, 800, { won: true }).meta).toBe(nyarl.meta);
  });
  it('levels up through 100, 175, 250', () => {
    expect([1, 2, 3].map(xpRequiredForLevel)).toEqual([100, 175, 250]);
    expect(gainXp(freshMeta(), 'LILITH', 300, true).gain).toEqual({ cult: 'LILITH', gained: 300, before: { level: 1, xp: 0 }, after: { level: 3, xp: 25 } });
  });
  it('keeps XP until the patron is beaten, then turns it into levels', () => {
    const play = (meta: ReturnType<typeof freshMeta>, souls: number, end: { won: boolean; clears?: boolean }) => settleRun({ ...meta, run: newRun('LILITH', { played: true }) }, souls, end);
    const lost = play(freshMeta(), 1000, { won: false }); expect(lost.gain).toMatchObject({ gained: 350, waiting: true, after: { level: 1, xp: 350 } });
    expect(play(lost.meta, 100, { won: true, clears: false }).gain).toMatchObject({ waiting: true, after: { level: 1, xp: 450 } });
    expect(parseMeta(JSON.parse(JSON.stringify(lost.meta))).cults.LILITH).toMatchObject({ level: 1, xp: 350 });
    const won = play(lost.meta, 0, { won: true }); expect(won.gain?.after).toEqual({ level: 3, xp: 75 }); expect(won.gain?.waiting).toBeUndefined();
    expect(play(won.meta, 1000, { won: false }).gain?.after).toEqual({ level: 4, xp: 175 });
  });
  it('says which run opened Mina’s game', () => {
    const near = withCult(withCult(freshMeta(), 'CTHULHU', { unlocked: true, level: 5 }), 'BROTHERHOOD', { unlocked: true, goodEndingCleared: true, level: 4, xp: 324 });
    const run = settleRun({ ...near, run: newRun('BROTHERHOOD', { played: true }) }, 10, { won: true }); expect(run.gain?.mina).toBe(true);
    expect(settleRun({ ...run.meta, run: newRun('BROTHERHOOD', { played: true }) }, 10, { won: true }).gain?.mina).toBeUndefined();
  });
  it('pays a run once, only if it was played, and only for what Homecoming earned', () => {
    const start = { ...freshMeta(), run: newRun('LILITH') };
    expect(settleRun(start, 50, { won: false }).gain).toBeNull();
    const played = { ...start, run: newRun('LILITH', { played: true }) }, won = settleRun(played, 50, { won: true });
    expect([won.gain?.gained, won.opened]).toEqual([50, 'CTHULHU']);
    expect(settleRun(won.meta, 500, { won: true })).toEqual({ meta: won.meta, gain: null, opened: null });
    expect(settleRun(played, 50, { won: true, clears: false })).toMatchObject({ opened: null, gain: { gained: 50 } });
    expect(settleRun({ ...freshMeta(), run: newRun('HOMECOMING', { played: true, baseline: 400 }) }, 460, { won: true }).gain?.gained).toBe(60);
  });
});
describe('locked patrons in a run', () => {
  const stages = PATRONS.map((key, index) => ({ key, meta: PATRONS.slice(0, index + 1).reduce((meta, one) => withCult(meta, one, { unlocked: true }), freshMeta()) }));
  it('never offers what is locked, and always offers enough Blights to go on', () => {
    for (const { key, meta } of stages) for (let seed = 0; seed < 12; seed += 1) {
      const wallet = new SoulWallet(400), shop = new DraftManager(`${key}-${seed}`, wallet), run = new CampaignManager();
      shop.setLocked(lockedIds(meta, key));
      let state = run.start(key, 400);
      for (let visit = 0; visit < 6; visit += 1) {
        shop.configureDraft(state.shopRound, false, { cult: key, ...(state.shopRound > 5 ? { boss: key } : {}) }); shop.setForcedHazardPicks(state.draftPicks);
        while (shop.hazardsRemainingToTake > 0) {
          const offer = shop.offeredHazards[0]; expect(offer, `${key} shop ${state.shopRound}`).toBeTruthy();
          expect(isOpen(meta, offer!.id), offer!.id).toBe(true); expect(shop.buyHazard(offer!.id)).toBe(true);
        }
        for (const boon of shop.offeredBoons) expect(isOpen(meta, boon.id), boon.id).toBe(true);
        expect(shop.offeredBoons.length, `${key} shop ${state.shopRound}`).toBeGreaterThan(0);
        if (shop.offeredBoons[0]) shop.buyBoon(shop.offeredBoons[0].id);
        state = run.finishShop(400); if (state.step === 'BOSS') break; state = run.finishRound(400);
      }
      shop.randomizeInventory(); const owned = shop.permanent();
      for (const id of [...owned.boons, ...owned.blights, ...shop.eligibleBlightIds()]) expect(isOpen(meta, id), id).toBe(true);
    }
  });
  it('lets a run already under way keep its own patron’s things', () => { expect([...lockedIds(freshMeta(), 'HASTUR')].some(id => homeOf(id) === 'HASTUR')).toBe(false); expect([...lockedIds(freshMeta(), 'HOMECOMING')].every(id => id.startsWith('MINA_'))).toBe(true); expect(lockedIds(freshMeta()).size).toBeLessThan(BOON_CATALOG.length + BLIGHT_CATALOG.length); });
  it('remembers each synergy once, and reads older saves that never had any', () => {
    const { seenSynergies: _, ...old } = freshMeta().codex, meta = parseMeta({ ...freshMeta(), codex: old }); expect(meta.codex.seenSynergies).toEqual([]);
    const found = noteCodex(meta, { synergies: ['EYE_LOCK'] }); expect(noteCodex(found, { synergies: ['EYE_LOCK'] })).toBe(found); expect(parseMeta(JSON.parse(JSON.stringify(found))).codex.seenSynergies).toEqual(['EYE_LOCK']);
    expect(Object.keys(SYNERGY_TEXT).sort()).toEqual(SYNERGY_CATALOG.map(one => one.id).sort()); for (const text of Object.values(SYNERGY_TEXT)) expect(text).not.toMatch(/\bG\b|×|max\(/);
  });
});
