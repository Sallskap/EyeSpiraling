import { CHALLENGES, challengeSaveId, isChallengeSave, type Challenge } from '../meta/challenges';
export const SAVE_FILES_STORAGE_KEY = 'eyespiraling.save-files.v1';
export const SAVE_FILE_COUNT = 3;
export const IDENTITY_TRANSITION_MS = 1_200;
export const ACHIEVEMENT_FLAGS_STORAGE_KEY = 'eyespiraling.achievement-flags.v1';
export type AchievementId = 'impatient_patient';
export interface SaveProgress {
  ritualsStarted: number;
  lastCult: string | null;
  runCultId: string | null;
  lastRound: number;
  round: number;
  souls: number;
  boons: string[];
  blights: string[];
  pinballBoard: unknown | null;
  pinballFloor: 1 | 2;
  testSetup: { boons: string[]; hazards: string[]; cultStack: string[]; shopActive: boolean } | null;
  runActive: boolean;
  shopSoulsSnapshot: number;
  homecomingRound: number | null;
  homecomingTimePercent: number | null;
  vesselWardSpent: boolean;
  /** Cutscenes that only play the first time. */
  scenesSeen: string[];
  /** Omens, and what events have promised. */
  events: unknown | null;
  /** The shop as it was left: its offers, frozen slots and the Blights still owed. */
  shop: unknown | null;
}
export interface SaveFile {
  id: string;
  name: string;
  createdAt: number;
  lastOpenedAt: number | null;
  promptCompleted: boolean;
  playerName: 'Yahir' | 'Nahia' | null;
  progress: SaveProgress;
}
export type SaveFileSlots = (SaveFile | null)[];
export interface SaveStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}
const EMPTY_PROGRESS = (): SaveProgress => ({ ritualsStarted: 0, lastCult: null, runCultId: null, lastRound: 0, round: 1, souls: 0, boons: [], blights: [], pinballBoard: null, pinballFloor: 1, testSetup: null, runActive: false, shopSoulsSnapshot: 0, homecomingRound: null, homecomingTimePercent: null, vesselWardSpent: false, scenesSeen: [], events: null, shop: null });
export function emptySaveSlots(): SaveFileSlots { return Array.from({ length: SAVE_FILE_COUNT }, () => null); }
function parseSaveFile(value: unknown): SaveFile | null {
  const candidate = value as Partial<SaveFile> | null | undefined;
  if (!candidate || typeof candidate.id !== 'string' || typeof candidate.name !== 'string') return null;
  const progress = candidate.progress;
  return {
    id: candidate.id,
    name: candidate.name,
    createdAt: Number(candidate.createdAt) || 0,
    lastOpenedAt: typeof candidate.lastOpenedAt === 'number' ? candidate.lastOpenedAt : null,
    promptCompleted: candidate.promptCompleted === true,
    playerName: candidate.playerName === 'Yahir' || candidate.playerName === 'Nahia' ? candidate.playerName : null,
    progress: {
      ritualsStarted: Math.max(0, Number(progress?.ritualsStarted) || 0),
      lastCult: typeof progress?.lastCult === 'string' ? progress.lastCult : null,
      // A cult is only locked in while a run is going. Older saves could lock one just by looking at cult select.
      runCultId: progress?.runActive === false ? null : typeof progress?.runCultId === 'string' && progress.runCultId !== 'TEST'
        ? progress.runCultId
        : progress?.runActive === true && typeof progress?.lastCult === 'string' && progress.lastCult !== 'TEST' ? progress.lastCult : null,
      lastRound: Math.max(0, Number(progress?.lastRound) || 0),
      round: Math.max(1, Number(progress?.round) || Number(progress?.lastRound) || 1),
      souls: Math.max(0, Number(progress?.souls) || 0),
      boons: Array.isArray(progress?.boons) ? progress.boons.filter((id): id is string => typeof id === 'string') : [],
      blights: Array.isArray(progress?.blights) ? progress.blights.filter((id): id is string => typeof id === 'string') : [],
      pinballBoard: progress?.pinballBoard && typeof progress.pinballBoard === 'object' ? progress.pinballBoard : null,
      pinballFloor: progress?.pinballFloor === 2 ? 2 : 1,
      testSetup: progress?.testSetup && typeof progress.testSetup === 'object' ? {
        boons: Array.isArray(progress.testSetup.boons) ? progress.testSetup.boons.filter((id): id is string => typeof id === 'string') : [],
        hazards: Array.isArray(progress.testSetup.hazards) ? progress.testSetup.hazards.filter((id): id is string => typeof id === 'string') : [],
        cultStack: Array.isArray(progress.testSetup.cultStack) ? progress.testSetup.cultStack.filter((id): id is string => typeof id === 'string' && id !== 'TEST') : [],
        shopActive: progress.testSetup.shopActive === true,
      } : null,
      runActive: typeof progress?.runActive === 'boolean'
        ? progress.runActive
        : Math.max(1, Number(progress?.round) || Number(progress?.lastRound) || 1) >= 2,
      shopSoulsSnapshot: Math.max(0, Number(progress?.shopSoulsSnapshot) || 0),
      homecomingRound: Number.isInteger(progress?.homecomingRound) && Number(progress?.homecomingRound) > 0 ? Math.floor(Number(progress?.homecomingRound)) : null,
      homecomingTimePercent: Number.isFinite(progress?.homecomingTimePercent) ? Math.min(100, Math.max(0, Number(progress?.homecomingTimePercent))) : null,
      vesselWardSpent: progress?.vesselWardSpent === true,
      scenesSeen: Array.isArray(progress?.scenesSeen) ? progress.scenesSeen.filter((id): id is string => typeof id === 'string') : [],
      events: progress?.events && typeof progress.events === 'object' ? progress.events : null,
      shop: progress?.shop && typeof progress.shop === 'object' ? progress.shop : null,
    },
  };
}
export function parseSaveSlots(raw: string | null): SaveFileSlots {
  if (!raw) return emptySaveSlots();
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? Array.from({ length: SAVE_FILE_COUNT }, (_, index) => parseSaveFile(value[index])) : emptySaveSlots();
  } catch { return emptySaveSlots(); }
}
export function loadSaveSlots(storage: Pick<SaveStorage, 'getItem'> | null = typeof localStorage === 'undefined' ? null : localStorage): SaveFileSlots {
  try { return parseSaveSlots(storage?.getItem(SAVE_FILES_STORAGE_KEY) ?? null); } catch { return emptySaveSlots(); }
}
export function persistSaveSlots(slots: SaveFileSlots, storage: Pick<SaveStorage, 'setItem'> | null = typeof localStorage === 'undefined' ? null : localStorage): void {
  try { storage?.setItem(SAVE_FILES_STORAGE_KEY, JSON.stringify(slots)); } catch { /* Storage can be disabled or full. */ }
}
/** One save for each challenge, in the order of `CHALLENGES`, kept apart from the three ordinary files. */
export const CHALLENGE_SAVES_STORAGE_KEY = 'eyespiraling.challenge-saves.v1';
export function loadChallengeSlots(storage: Pick<SaveStorage, 'getItem'> | null = typeof localStorage === 'undefined' ? null : localStorage): SaveFileSlots {
  let saves: SaveFileSlots = [];
  try { const value: unknown = JSON.parse(storage?.getItem(CHALLENGE_SAVES_STORAGE_KEY) ?? '[]'); if (Array.isArray(value)) saves = value.map(parseSaveFile); } catch { /* A broken record is no record. */ }
  return CHALLENGES.map(one => saves.find(slot => slot?.id === challengeSaveId(one.id)) ?? null);
}
export function persistChallengeSlots(slots: SaveFileSlots, storage: Pick<SaveStorage, 'setItem'> | null = typeof localStorage === 'undefined' ? null : localStorage): void {
  try { storage?.setItem(CHALLENGE_SAVES_STORAGE_KEY, JSON.stringify(slots.filter(Boolean))); } catch { /* Storage can be disabled or full. */ }
}
/** A fresh try. A player who has already said who they are is not asked again. */
export function createChallengeSave(slots: SaveFileSlots, challenge: Challenge, playerName: SaveFile['playerName'], now = Date.now()): { slots: SaveFileSlots; slot: SaveFile } {
  const slot: SaveFile = { id: challengeSaveId(challenge.id), name: challenge.name, createdAt: now, lastOpenedAt: null, promptCompleted: playerName !== null, playerName, progress: EMPTY_PROGRESS() };
  return { slots: CHALLENGES.map((one, index) => one.id === challenge.id ? slot : slots[index] ?? null), slot };
}
/** Any save, ordinary or a challenge's. */
export const findSaveFile = (id: string | null, storage: Pick<SaveStorage, 'getItem'> | null = typeof localStorage === 'undefined' ? null : localStorage): SaveFile | null =>
  id ? (isChallengeSave(id) ? loadChallengeSlots(storage) : loadSaveSlots(storage)).find(slot => slot?.id === id) ?? null : null;
export function createSaveFile(slots: SaveFileSlots, now = Date.now(), id = `save-${now}`): { slots: SaveFileSlots; slot: SaveFile | null; index: number } {
  const index = slots.findIndex(slot => slot === null);
  if (index < 0) return { slots, slot: null, index: -1 };
  const slot: SaveFile = { id, name: `Save ${index + 1}`, createdAt: now, lastOpenedAt: null, promptCompleted: false, playerName: null, progress: EMPTY_PROGRESS() };
  const next = [...slots]; next[index] = slot;
  return { slots: next, slot, index };
}
export function renameSaveFile(slots: SaveFileSlots, id: string, name: string): SaveFileSlots {
  const normalized = name.trim();
  if (!normalized) return slots;
  return slots.map(slot => slot?.id === id ? { ...slot, name: normalized } : slot);
}
export function deleteSaveFile(slots: SaveFileSlots, id: string): SaveFileSlots { return slots.map(slot => slot?.id === id ? null : slot); }
export function updateSaveFile(slots: SaveFileSlots, id: string, update: Partial<Pick<SaveFile, 'lastOpenedAt' | 'promptCompleted' | 'playerName'>> & { progress?: Partial<SaveProgress> }): SaveFileSlots {
  return slots.map(slot => slot?.id === id ? { ...slot, ...update, progress: { ...slot.progress, ...update.progress } } : slot);
}
export function saveIdentityName(nahiaFirst: boolean): 'Yahir' | 'Nahia' { return nahiaFirst ? 'Nahia' : 'Yahir'; }
export function saveNeedsIdentityPrompt(slot: SaveFile): boolean { return !slot.promptCompleted; }
export function saveResumeDestination(progress: Pick<SaveProgress, 'round' | 'lastRound'> & Partial<Pick<SaveProgress, 'runActive'>>): 'CULT_SELECT' | 'SHOP' {
  if (typeof progress.runActive === 'boolean') return progress.runActive ? 'SHOP' : 'CULT_SELECT';
  return Math.max(1, progress.round || progress.lastRound || 1) >= 2 ? 'SHOP' : 'CULT_SELECT';
}
export function parseAchievementFlags(raw: string | null): Partial<Record<AchievementId, boolean>> {
  try {
    const value: unknown = raw ? JSON.parse(raw) : {};
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    return { impatient_patient: (value as Record<string, unknown>).impatient_patient === true };
  } catch { return {}; }
}
export function recordAchievementFlag(id: AchievementId, storage: SaveStorage | null = typeof localStorage === 'undefined' ? null : localStorage): void {
  try {
    const flags = parseAchievementFlags(storage?.getItem(ACHIEVEMENT_FLAGS_STORAGE_KEY) ?? null);
    if (flags[id]) return;
    storage?.setItem(ACHIEVEMENT_FLAGS_STORAGE_KEY, JSON.stringify({ ...flags, [id]: true }));
  } catch { /* Achievement persistence is best effort when storage is unavailable. */ }
}
export function confirmSaveIdentity(slots: SaveFileSlots, id: string, nahiaFirst: boolean, openedAt = Date.now()): SaveFileSlots {
  return updateSaveFile(slots, id, { promptCompleted: true, playerName: saveIdentityName(nahiaFirst), lastOpenedAt: openedAt });
}
export function updateStoredSaveFile(id: string, update: Parameters<typeof updateSaveFile>[2], storage: SaveStorage | null = typeof localStorage === 'undefined' ? null : localStorage): void {
  if (isChallengeSave(id)) persistChallengeSlots(updateSaveFile(loadChallengeSlots(storage), id, update), storage);
  else persistSaveSlots(updateSaveFile(loadSaveSlots(storage), id, update), storage);
}
