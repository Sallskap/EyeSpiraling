/** Challenges: the whole campaign, from the Lambs of Lilith to Homecoming, under one rule that never lifts. Each has a save file of its own. */
import { CULT_ORDER, type MetaSave } from './progress';

export type ChallengeId = 'ANXIETY';
export interface Challenge { readonly id: ChallengeId; readonly name: string; readonly text: string; /** One death erases the save. */ readonly permadeath: boolean }
export const CHALLENGES: readonly Challenge[] = [
  { id: 'ANXIETY', name: 'Anxiety Mode', permadeath: true, text: 'One death ends everything. You wake up on the title screen, and this save is gone. Leaving a run halfway counts as dying.' },
];
const PREFIX = 'challenge:';
export const challengeSaveId = (id: ChallengeId): string => `${PREFIX}${id}`;
export const isChallengeSave = (saveId: string): boolean => saveId.startsWith(PREFIX);
export const challengeOf = (saveId: string | null): Challenge | null => (saveId && CHALLENGES.find(one => challengeSaveId(one.id) === saveId)) || null;
/** How many of the six cults and Homecoming this save has beaten. */
export const beatenCount = (meta: MetaSave): number => CULT_ORDER.filter(key => meta.cults[key].goodEndingCleared).length;
export const BEATEN_MAX = CULT_ORDER.length;

/** What outlives a challenge's save. */
export interface ChallengeRecord { readonly deaths: number; readonly best: number; readonly won: boolean; /** So a new try does not ask again. */ readonly playerName: 'Yahir' | 'Nahia' | null }
export const CHALLENGE_RECORDS_KEY = 'eyespiraling.challenge-records.v1';
type Store = Pick<Storage, 'getItem' | 'setItem'>;
const browser = (): Store | null => { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } };
const readAll = (store: Store | null): Record<string, Partial<ChallengeRecord>> => { try { const value: unknown = JSON.parse(store?.getItem(CHALLENGE_RECORDS_KEY) ?? '{}'); return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, Partial<ChallengeRecord>> : {}; } catch { return {}; } };
const count = (value: unknown): number => typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
export function challengeRecord(id: ChallengeId, store = browser()): ChallengeRecord {
  const from = readAll(store)[id] ?? {};
  return { deaths: count(from.deaths), best: Math.min(BEATEN_MAX, count(from.best)), won: from.won === true, playerName: from.playerName === 'Yahir' || from.playerName === 'Nahia' ? from.playerName : null };
}
/** Writes down a death, a win, or how far this try has come. */
export function noteChallenge(id: ChallengeId, now: { readonly beaten: number; readonly died?: boolean; readonly won?: boolean; readonly playerName?: string | null }, store = browser()): ChallengeRecord {
  const was = challengeRecord(id, store), next: ChallengeRecord = { deaths: was.deaths + (now.died ? 1 : 0), best: Math.max(was.best, Math.min(BEATEN_MAX, count(now.beaten))), won: was.won || now.won === true, playerName: now.playerName === 'Yahir' || now.playerName === 'Nahia' ? now.playerName : was.playerName };
  try { store?.setItem(CHALLENGE_RECORDS_KEY, JSON.stringify({ ...readAll(store), [id]: next })); } catch { /* Storage can be disabled or full. */ }
  return next;
}
