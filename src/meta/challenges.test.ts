import { describe, expect, it } from 'vitest';
import { createChallengeSave, createSaveFile, deleteSaveFile, findSaveFile, loadChallengeSlots, loadSaveSlots, persistChallengeSlots, persistSaveSlots, updateStoredSaveFile } from '../ui/saveFiles';
import { BEATEN_MAX, CHALLENGES, beatenCount, challengeOf, challengeRecord, challengeSaveId, noteChallenge } from './challenges';
import { freshMeta, unlockEverything } from './progress';

const memory = () => { const data = new Map<string, string>(); return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value); } }; };
describe('challenges', () => {
  it('start with Anxiety Mode, and each has a save of its own', () => {
    expect(CHALLENGES[0]).toMatchObject({ id: 'ANXIETY', name: 'Anxiety Mode', permadeath: true });
    expect(new Set(CHALLENGES.map(one => challengeSaveId(one.id))).size).toBe(CHALLENGES.length);
    expect(challengeOf(challengeSaveId('ANXIETY'))).toBe(CHALLENGES[0]); expect([challengeOf(null), challengeOf('save-1')]).toEqual([null, null]);
  });
  it('never touch the three ordinary files, even full ones', () => {
    const store = memory(); let slots = loadSaveSlots(store); for (let i = 0; i < 3; i += 1) slots = createSaveFile(slots, i, `s${i}`).slots; persistSaveSlots(slots, store);
    const { slot, slots: tries } = createChallengeSave(loadChallengeSlots(store), CHALLENGES[0]!, null); persistChallengeSlots(tries, store);
    updateStoredSaveFile(slot.id, { progress: { lastCult: 'HASTUR', round: 4 } }, store);
    expect(findSaveFile(slot.id, store)?.progress).toMatchObject({ lastCult: 'HASTUR', round: 4 }); expect(loadSaveSlots(store)).toEqual(slots);
    updateStoredSaveFile('s1', { progress: { souls: 9 } }, store); expect(findSaveFile('s1', store)?.progress.souls).toBe(9); expect(findSaveFile(slot.id, store)?.progress.souls).toBe(0);
    // Once erased, a late write does not bring it back.
    persistChallengeSlots(deleteSaveFile(loadChallengeSlots(store), slot.id), store); updateStoredSaveFile(slot.id, { progress: { round: 5 } }, store); expect(findSaveFile(slot.id, store)).toBeNull();
    store.setItem('eyespiraling.challenge-saves.v1', '{oops'); expect(loadChallengeSlots(store)).toEqual(CHALLENGES.map(() => null));
  });
  it('remember deaths, the best try, a win and the player after the save is gone', () => {
    const store = memory(); expect(challengeRecord('ANXIETY', store)).toEqual({ deaths: 0, best: 0, won: false, playerName: null });
    noteChallenge('ANXIETY', { beaten: 3, died: true, playerName: 'Nahia' }, store); noteChallenge('ANXIETY', { beaten: 1, died: true }, store);
    expect(challengeRecord('ANXIETY', store)).toEqual({ deaths: 2, best: 3, won: false, playerName: 'Nahia' });
    noteChallenge('ANXIETY', { beaten: BEATEN_MAX, won: true }, store); noteChallenge('ANXIETY', { beaten: 0 }, store); expect(challengeRecord('ANXIETY', store)).toMatchObject({ best: BEATEN_MAX, won: true });
    expect([beatenCount(freshMeta()), beatenCount(unlockEverything(freshMeta()))]).toEqual([0, BEATEN_MAX]);
    expect(createChallengeSave([null], CHALLENGES[0]!, 'Nahia').slot).toMatchObject({ promptCompleted: true, playerName: 'Nahia' });
  });
});
