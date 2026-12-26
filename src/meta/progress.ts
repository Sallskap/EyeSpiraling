/** What a save keeps between runs: which patrons are open, their XP, Draevilth, and the Codex. Kept apart from the run itself. */
import { BLIGHT_CATALOG, BOON_CATALOG } from '../modifiers/ModifierCatalog';
import type { CultId } from '../core/RoundEngine';

export const META_KEY = 'eyespiraling.meta.v1', SETTINGS_KEY = 'eyespiraling.settings.v1';
/** A run that ends without its good ending still pays this share of the leftover Souls. */
export const ENDED_RUN_XP_RATIO = .35;
export const XP_PER_SIN = .15;
export type PatronKey = Exclude<CultId, 'TEST'>;
export type CultKey = PatronKey | 'HOMECOMING';
export const PATRONS: readonly PatronKey[] = ['LILITH', 'CTHULHU', 'TECH', 'HASTUR', 'BROTHERHOOD', 'NYARLATHOTEP'];
export const CULT_ORDER: readonly CultKey[] = [...PATRONS, 'HOMECOMING'];
export const CULT_NAMES: Readonly<Record<CultKey, string>> = { LILITH: 'Lilith', CTHULHU: 'Cthulhu', TECH: 'The God-Machine', HASTUR: 'Hastur', BROTHERHOOD: 'The Brotherhood', NYARLATHOTEP: 'Nyarlathotep', HOMECOMING: 'Homecoming' };

/** The cults themselves. Two of them take a new name after their good ending. */
export const CULT_TITLES: Readonly<Record<CultKey, { readonly name: string; readonly after?: string }>> = {
  LILITH: { name: 'Lambs of Lilith' }, CTHULHU: { name: 'Concubines of Cthulhu', after: 'Yanderes of Yuri/Yaoi' }, TECH: { name: 'Theocracy of Technology' }, HASTUR: { name: 'Court of Hastur' },
  BROTHERHOOD: { name: 'The Brotherhood', after: 'The Siblinghood' }, NYARLATHOTEP: { name: 'Nyarl Nation' }, HOMECOMING: { name: 'Homecoming' },
};
/** What a cult calls itself in this save. */
export const cultName = (meta: MetaSave, key: CultKey): string => (meta.cults[key].goodEndingCleared && CULT_TITLES[key].after) || CULT_TITLES[key].name;
/** Its good ending changed it. */
export const cultChanged = (meta: MetaSave, key: CultKey): boolean => meta.cults[key].goodEndingCleared && !!CULT_TITLES[key].after;

export interface Draevil { readonly maxCleared: number; readonly selected: number; /** Sins switched off by hand, once all seven are cleared. */ readonly off: readonly number[] }
export interface CultMeta { readonly unlocked: boolean; readonly goodEndingCleared: boolean; readonly xp: number; readonly level: number; readonly draevil: Draevil }
export interface CodexMeta { readonly seenBoons: readonly string[]; readonly seenBlights: readonly string[]; readonly completedTutorials: readonly string[]; readonly seenSynergies: readonly string[] }
export interface DailyMeta { readonly dateKey: string | null; readonly attempts: number; readonly bestRound: number; readonly cleared: boolean }
/** What the sins remember from one round or shop to the next. */
export interface RunCarry { readonly ambient?: number; readonly corrupt?: number; readonly purse?: number; readonly hexes?: number; readonly blights?: number; readonly skippedBoon?: boolean; readonly sated?: boolean; readonly borrowed?: { readonly round: number; readonly key: string } }
/** The run being played, as far as progress is concerned. It pays XP once. */
export interface RunMeta { readonly cult: CultKey; /** Souls it started with that were earned elsewhere. */ readonly baseline: number; readonly played: boolean; readonly paid: boolean; readonly sins: readonly number[]; /** The date of a Daily Run. */ readonly daily: string | null; readonly carry: RunCarry }
export interface MetaSave { readonly schemaVersion: 1; readonly unlockAllUsed: boolean; readonly cults: Readonly<Record<CultKey, CultMeta>>; readonly codex: CodexMeta; readonly daily: DailyMeta; readonly run: RunMeta | null }
export interface Settings { readonly tutorialsEnabled_eyespiraling: boolean; readonly tutorialsEnabled_rpd: boolean }
type Store = Pick<Storage, 'getItem' | 'setItem'>;

const freshCult = (key: CultKey): CultMeta => ({ unlocked: key === 'LILITH', goodEndingCleared: false, xp: 0, level: 1, draevil: { maxCleared: 0, selected: 0, off: [] } });
const each = (make: (key: CultKey) => CultMeta) => Object.fromEntries(CULT_ORDER.map(key => [key, make(key)])) as Record<CultKey, CultMeta>;
export const freshMeta = (): MetaSave => ({ schemaVersion: 1, unlockAllUsed: false, cults: each(freshCult), codex: { seenBoons: [], seenBlights: [], completedTutorials: [], seenSynergies: [] }, daily: { dateKey: null, attempts: 0, bestRound: 0, cleared: false }, run: null });

/** Which patron a Boon or Blight belongs to. `null` is shared, open from the start. The side games are the Brotherhood's. */
const BROTHERHOOD_SET = new Set(['CHESTER_S_FAVORITE_GAME', 'PAUL_S_FAVORITE_GAME', 'EIGHT_BALL_BLIGHT', 'OPPONENT_WHITE_BLIGHT', 'MINIGAME_TIME_DILATION']);
const ROSTER: Readonly<Record<string, PatronKey>> = { Lilith: 'LILITH', Cthulhu: 'CTHULHU', 'The God-Machine': 'TECH', Hastur: 'HASTUR', Nyarlathotep: 'NYARLATHOTEP' };
/** Works under any patron, but belongs to this one: it opens with them. */
const ADOPTED: Readonly<Record<string, PatronKey>> = { SOUL_TITHE: 'NYARLATHOTEP', SOUL_TITHE_DEBT: 'NYARLATHOTEP', EYED_SPIRAL: 'NYARLATHOTEP', PLEASE_HOLD: 'TECH' };
const HOMES = new Map<string, PatronKey | null>([...BOON_CATALOG, ...BLIGHT_CATALOG].map(item => [item.id, ADOPTED[item.id] ? ADOPTED[item.id]! : BROTHERHOOD_SET.has(item.id) || /^(CHESTER|PINBALL|POOL|MINA)_/.test(item.id) ? 'BROTHERHOOD' : ROSTER[item.roster ?? ''] ?? null]));
export const homeOf = (id: string): PatronKey | null => HOMES.get(id) ?? null;
export const belongings = (key: CultKey) => ({ boons: BOON_CATALOG.filter(item => homeOf(item.id) === key), blights: BLIGHT_CATALOG.filter(item => homeOf(item.id) === key) });
/** Mina leads Girly-Pop, Cthulhu's cult, and plays at the Brotherhood's tables. Their game opens once both know them well. */
export const MINA_LEVEL = 5, MINA_CULTS: readonly PatronKey[] = ['CTHULHU', 'BROTHERHOOD'];
export const isMinas = (id: string): boolean => id.startsWith('MINA_');
export const minaOpen = (meta: MetaSave): boolean => meta.unlockAllUsed || MINA_CULTS.every(key => meta.cults[key].level >= MINA_LEVEL);
export const isOpen = (meta: MetaSave, id: string): boolean => { const home = homeOf(id); return (home === null || meta.cults[home].unlocked) && (!isMinas(id) || minaOpen(meta)); };
/** Everything a run may not roll yet. A run already under way with a patron keeps that patron's own things, and Homecoming has them all. Mina's game waits for its levels everywhere. */
export const lockedIds = (meta: MetaSave, playing?: CultKey): ReadonlySet<string> => new Set([...HOMES.keys()].filter(id => isMinas(id) && !minaOpen(meta) || playing !== 'HOMECOMING' && homeOf(id) !== playing && !isOpen(meta, id)));

/** Levels stop here, for every patron and Homecoming. */
export const MAX_LEVEL = 100;
/** From this level on, Nyarlathotep passes a share of what any run earns to every other open patron. */
export const NYARL_SHARE_LEVEL = 10, NYARL_SHARE = .25;
export const nyarlShares = (meta: MetaSave): boolean => meta.cults.NYARLATHOTEP.level >= NYARL_SHARE_LEVEL;
export const xpRequiredForLevel = (level: number): number => 100 + (Math.max(1, level) - 1) * 75;
export interface XpGain { readonly cult: CultKey; readonly gained: number; readonly before: { readonly level: number; readonly xp: number }; readonly after: { readonly level: number; readonly xp: number }; /** What Nyarlathotep passed on to the others. */ readonly shared?: readonly XpGain[]; /** Never beaten yet: the XP is kept, and the levels wait. */ readonly waiting?: true; /** This is what opened Mina's Favorite Game. */ readonly mina?: true }
/** What the leftover Souls are worth. */
export function runXp(leftoverSouls: number, won: boolean, sins = 0): number {
  const souls = Number.isFinite(leftoverSouls) ? Math.max(0, leftoverSouls) : 0;
  return Math.floor(Math.floor(souls * (won ? 1 : ENDED_RUN_XP_RATIO) + 1e-9) * (1 + XP_PER_SIN * Math.max(0, Math.min(7, sins))) + 1e-9);
}
/** Nyarlathotep's level 10 is read off the level itself (`nyarlShares`). Anything a level hands out once goes here. */
export function onCultLevelUp(_cult: CultKey, _level: number): void { /* Reserved. */ }
/** Levels start once the patron has been beaten. Until then XP piles up, and the first win turns it into levels. */
export function gainXp(meta: MetaSave, cult: CultKey, gained: number, beaten = meta.cults[cult].goodEndingCleared): { meta: MetaSave; gain: XpGain } {
  const was = meta.cults[cult];
  let { level } = was, xp = was.xp + Math.max(0, Math.floor(gained));
  while (beaten && level < MAX_LEVEL && xp >= xpRequiredForLevel(level)) { xp -= xpRequiredForLevel(level); level += 1; onCultLevelUp(cult, level); }
  if (level >= MAX_LEVEL) xp = 0;
  return { meta: withCult(meta, cult, { xp, level }), gain: { cult, gained: Math.max(0, Math.floor(gained)), before: { level: was.level, xp: was.xp }, after: { level, xp }, ...(beaten ? {} : { waiting: true as const }) } };
}
/** Nyarlathotep's level 10: on top of the run's own XP, every other open patron short of the top gets a share of it. */
function passOn(paid: { meta: MetaSave; gain: XpGain }): { meta: MetaSave; gain: XpGain } {
  const each = Math.floor(paid.gain.gained * NYARL_SHARE + 1e-9);
  if (!nyarlShares(paid.meta) || each <= 0) return paid;
  let { meta } = paid; const shared: XpGain[] = [];
  for (const key of CULT_ORDER) if (key !== paid.gain.cult && meta.cults[key].unlocked && meta.cults[key].level < MAX_LEVEL) { const one = gainXp(meta, key, each); meta = one.meta; shared.push(one.gain); }
  return shared.length ? { meta, gain: { ...paid.gain, shared } } : paid;
}
export const newRun = (cult: CultKey, extra: Partial<RunMeta> = {}): RunMeta => ({ cult, baseline: 0, played: false, paid: false, sins: [], daily: null, carry: {}, ...extra });
/** The run is over, or was left. Only the first call pays, and only once a round has been played. */
export function settleRun(meta: MetaSave, souls: number, end: { readonly won: boolean; readonly clears?: boolean; readonly share?: number }): { meta: MetaSave; gain: XpGain | null; opened: CultKey | null } {
  const { run } = meta;
  if (!run || run.paid || !run.played) return { meta, gain: null, opened: null };
  const beats = end.won && end.clears !== false;
  const paid = passOn(gainXp({ ...meta, run: { ...run, paid: true } }, run.cult, Math.floor(runXp(souls - run.baseline, end.won, run.sins.length) * (end.share ?? 1)), beats || meta.cults[run.cult].goodEndingCleared));
  if (!minaOpen(meta) && minaOpen(paid.meta)) paid.gain = { ...paid.gain, mina: true };
  if (!beats) return { ...paid, opened: null };
  // Beating Draevilth N means beating it with every sin up to N on.
  const { draevil } = paid.meta.cults[run.cult], beaten = run.sins.every((sin, index) => sin === index + 1) ? run.sins.length : 0;
  return { ...clearCult(withCult(paid.meta, run.cult, { draevil: { ...draevil, maxCleared: Math.max(draevil.maxCleared, beaten) } }), run.cult), gain: paid.gain };
}
/** The highest Draevilth this patron offers: one past the best win, once it has a good ending. */
export const draevilLimit = (cult: CultMeta): number => cult.goodEndingCleared ? Math.min(7, cult.draevil.maxCleared + 1) : 0;
/** The sins the next run starts with. Single ones can be switched off after all seven are beaten. */
export function chosenSins(cult: CultMeta): number[] {
  const free = cult.draevil.maxCleared >= 7, level = Math.min(draevilLimit(cult), cult.draevil.selected);
  return Array.from({ length: level }, (_, index) => index + 1).filter(sin => !free || !cult.draevil.off.includes(sin));
}
export const withCult = (meta: MetaSave, cult: CultKey, patch: Partial<CultMeta>): MetaSave => ({ ...meta, cults: { ...meta.cults, [cult]: { ...meta.cults[cult], ...patch } } });

/** A good ending: marks the patron, then opens the next one, or Homecoming after all six. */
/** Today's Daily Run, as it stands. A new date starts a new record. */
export const dailyRecord = (meta: MetaSave, dateKey: string): DailyMeta => meta.daily.dateKey === dateKey ? meta.daily : { dateKey, attempts: 0, bestRound: 0, cleared: false };
export function clearCult(meta: MetaSave, cult: CultKey): { meta: MetaSave; opened: CultKey | null } {
  let next = withCult(meta, cult, { goodEndingCleared: true, unlocked: true }), opened: CultKey | null = null;
  if (cult !== 'HOMECOMING') {
    const waiting = meta.cults[cult].goodEndingCleared ? undefined : PATRONS.find(key => !next.cults[key].unlocked);
    if (waiting) opened = waiting;
    else if (!next.cults.HOMECOMING.unlocked && PATRONS.every(key => next.cults[key].goodEndingCleared)) opened = 'HOMECOMING';
  }
  if (opened) next = withCult(next, opened, { unlocked: true });
  return { meta: next, opened };
}
/** First sight of a Boon or Blight, and a practice scene played through. */
export function noteCodex(meta: MetaSave, seen: { readonly boons?: readonly string[]; readonly blights?: readonly string[]; readonly practiced?: string; readonly synergies?: readonly string[] }): MetaSave {
  const add = (list: readonly string[], more: readonly string[] = []) => more.every(id => list.includes(id)) ? list : [...new Set([...list, ...more])], { codex } = meta;
  const next = { seenBoons: add(codex.seenBoons, seen.boons), seenBlights: add(codex.seenBlights, seen.blights), completedTutorials: add(codex.completedTutorials, seen.practiced ? [seen.practiced] : []), seenSynergies: add(codex.seenSynergies, seen.synergies) };
  return next.seenBoons === codex.seenBoons && next.seenBlights === codex.seenBlights && next.completedTutorials === codex.completedTutorials && next.seenSynergies === codex.seenSynergies ? meta : { ...meta, codex: next };
}
export const unlockEverything = (meta: MetaSave): MetaSave => ({ ...meta, unlockAllUsed: true, cults: each(key => ({ ...gainXp(meta, key, 0, true).meta.cults[key], unlocked: true, goodEndingCleared: true })) });

const obj = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
const whole = (value: unknown, low: number, high = Number.MAX_SAFE_INTEGER) => typeof value === 'number' && Number.isFinite(value) ? Math.min(high, Math.max(low, Math.floor(value))) : low;
const strings = (value: unknown): string[] => Array.isArray(value) ? [...new Set(value.filter((id): id is string => typeof id === 'string'))] : [];
/** Anything missing or broken falls back to a new save's value. */
export function parseMeta(value: unknown): MetaSave {
  const from = obj(value), run = obj(from.run), cults = obj(from.cults), codex = obj(from.codex), daily = obj(from.daily);
  return {
    schemaVersion: 1, unlockAllUsed: from.unlockAllUsed === true,
    cults: each(key => { const cult = obj(cults[key]), draevil = obj(cult.draevil); return {
      unlocked: key === 'LILITH' || cult.unlocked === true, goodEndingCleared: cult.goodEndingCleared === true, xp: whole(cult.level, 1) >= MAX_LEVEL ? 0 : whole(cult.xp, 0), level: whole(cult.level, 1, MAX_LEVEL),
      draevil: { maxCleared: whole(draevil.maxCleared, 0, 7), selected: whole(draevil.selected, 0, 7), off: Array.isArray(draevil.off) ? draevil.off.filter((sin): sin is number => Number.isInteger(sin) && sin >= 1 && sin <= 7) : [] },
    }; }),
    codex: { seenBoons: strings(codex.seenBoons), seenBlights: strings(codex.seenBlights), completedTutorials: strings(codex.completedTutorials), seenSynergies: strings(codex.seenSynergies) },
    daily: { dateKey: typeof daily.dateKey === 'string' ? daily.dateKey : null, attempts: whole(daily.attempts, 0), bestRound: whole(daily.bestRound, 0), cleared: daily.cleared === true },
    run: CULT_ORDER.includes(run.cult as CultKey) ? { cult: run.cult as CultKey, baseline: whole(run.baseline, 0), played: run.played === true, paid: run.paid === true, sins: Array.isArray(run.sins) ? run.sins.filter((sin): sin is number => Number.isInteger(sin) && sin >= 1 && sin <= 7) : [], daily: typeof run.daily === 'string' ? run.daily : null, carry: obj(run.carry) as RunCarry } : null,
  };
}
const browser = (): Store | null => { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } };
const readJson = (store: Store | null, key: string): Record<string, unknown> => { try { return obj(JSON.parse(store?.getItem(key) ?? '{}')); } catch { return {}; } };
const writeJson = (store: Store | null, key: string, value: unknown) => { try { store?.setItem(key, JSON.stringify(value)); } catch { /* Storage can be disabled or full. */ } };
export const loadMeta = (saveId: string | null, store = browser()): MetaSave => saveId ? parseMeta(readJson(store, META_KEY)[saveId]) : freshMeta();
export function storeMeta(saveId: string | null, meta: MetaSave, store = browser()): void { if (saveId) writeJson(store, META_KEY, { ...readJson(store, META_KEY), [saveId]: meta }); }
export function dropMeta(saveId: string, store = browser()): void { const { [saveId]: _gone, ...rest } = readJson(store, META_KEY); writeJson(store, META_KEY, rest); }
export function loadSettings(store = browser()): Settings { const from = readJson(store, SETTINGS_KEY); return { tutorialsEnabled_eyespiraling: from.tutorialsEnabled_eyespiraling !== false, tutorialsEnabled_rpd: from.tutorialsEnabled_rpd !== false }; }
export const storeSettings = (settings: Settings, store = browser()): void => writeJson(store, SETTINGS_KEY, settings);
