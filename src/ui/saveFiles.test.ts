import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { ACHIEVEMENT_FLAGS_STORAGE_KEY, confirmSaveIdentity, createSaveFile, deleteSaveFile, emptySaveSlots, IDENTITY_TRANSITION_MS, loadSaveSlots, parseAchievementFlags, parseSaveSlots, recordAchievementFlag, renameSaveFile, saveIdentityName, saveNeedsIdentityPrompt, saveResumeDestination, SAVE_FILES_STORAGE_KEY, updateSaveFile, type SaveStorage } from './saveFiles';

class MemoryStorage implements SaveStorage {
  private values = new Map<string, string>();
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, value); }
}

describe('three-slot save files and one-time identity prompt', () => {
  it('creates three named-on-create slots, supports rename/delete, and persists progress', () => {
    const storage = new MemoryStorage();
    let slots = loadSaveSlots(storage);
    for (let index = 0; index < 3; index++) {
      const created = createSaveFile(slots, 1_000 + index, `id-${index}`);
      expect(created.slot?.name).toBe(`Save ${index + 1}`);
      slots = renameSaveFile(created.slots, created.slot!.id, `Ritual ${index + 1}`);
    }
    expect(createSaveFile(slots, 2_000, 'fourth').slot).toBeNull();
    slots = updateSaveFile(slots, 'id-1', { progress: { ritualsStarted: 2, lastCult: 'HASTUR', lastRound: 3, round: 3, souls: 54, boons: ['CHAIN_LIGHTNING'], blights: ['CHESTER_S_FAVORITE_GAME'], pinballFloor: 2 } });
    slots = deleteSaveFile(slots, 'id-0');
    expect(slots).toHaveLength(3);
    expect(slots[0]).toBeNull();
    expect(slots[1]).toMatchObject({ name: 'Ritual 2', progress: { ritualsStarted: 2, lastCult: 'HASTUR', lastRound: 3, round: 3, souls: 54, boons: ['CHAIN_LIGHTNING'], blights: ['CHESTER_S_FAVORITE_GAME'], pinballFloor: 2 } });
    storage.setItem(SAVE_FILES_STORAGE_KEY, JSON.stringify(slots));
    expect(loadSaveSlots(storage)).toEqual(slots);
    expect(parseSaveSlots('{broken')).toHaveLength(3);
  });

  it('isolates TEST loadouts, cult toggles, and shop state by save slot', () => {
    let slots = emptySaveSlots();
    slots = createSaveFile(slots, 10, 'test-a').slots;
    slots = createSaveFile(slots, 11, 'test-b').slots;
    slots = updateSaveFile(slots, 'test-a', { progress: { testSetup: { boons: ['OMNISCIENT_LENS'], hazards: ['ADDED_AMBIENCE'], cultStack: ['TECH'], shopActive: true } } });
    slots = updateSaveFile(slots, 'test-b', { progress: { testSetup: { boons: ['QUANTUM_RETICLE'], hazards: [], cultStack: ['HASTUR', 'BROTHERHOOD'], shopActive: false } } });
    const restored = parseSaveSlots(JSON.stringify(slots));
    expect(slots[0]?.progress.testSetup).toEqual({ boons: ['OMNISCIENT_LENS'], hazards: ['ADDED_AMBIENCE'], cultStack: ['TECH'], shopActive: true });
    expect(slots[1]?.progress.testSetup).toEqual({ boons: ['QUANTUM_RETICLE'], hazards: [], cultStack: ['HASTUR', 'BROTHERHOOD'], shopActive: false });
    expect(restored[0]?.progress.testSetup).toEqual(slots[0]?.progress.testSetup);
    expect(restored[1]?.progress.testSetup).toEqual(slots[1]?.progress.testSetup);
    slots = renameSaveFile(slots, 'test-a', 'Renamed TEST A');
    slots = deleteSaveFile(slots, 'test-b');
    expect(slots[0]?.progress.testSetup?.boons).toEqual(['OMNISCIENT_LENS']);
    expect(slots[1]).toBeNull();
    const replacement = createSaveFile(slots, 12, 'test-c');
    expect(replacement.slot?.progress.testSetup).toBeNull();
    expect(replacement.slot?.progress.boons).toEqual([]);
  });

  it('persists the initialized run cult independently of Homecoming round cult changes and migrates active runs', () => {
    let slots = createSaveFile(emptySaveSlots(), 20, 'locked-cult').slots;
    slots = updateSaveFile(slots, 'locked-cult', { progress: { runActive: true, runCultId: 'LILITH', lastCult: 'BROTHERHOOD', round: 5 } });
    const restored = parseSaveSlots(JSON.stringify(slots))[0]!;
    expect(restored.progress.runCultId).toBe('LILITH');
    expect(restored.progress.lastCult).toBe('BROTHERHOOD');
    const app = readFileSync(new URL('./App.tsx', import.meta.url), 'utf8');
    expect(app).toContain('disabled={!canChooseRunCult || !catalog.length}');
    expect(app).toContain("gamePhase !== 'CULT_SELECT' || runCultId !== null");
    expect(app).toContain('runCultId: runCultId ?? (cult === \'TEST\' ? null : cult)');
    const legacy = parseSaveSlots(JSON.stringify([{ id: 'old', name: 'Old', progress: { runActive: true, lastCult: 'HASTUR' } }]))[0]!;
    expect(legacy.progress.runCultId).toBe('HASTUR');
  });

  it('flips between Yahir and Nahia, confirms the matching name, and skips the prompt next time', () => {
    let slots = createSaveFile([null, null, null], 100, 'one').slots;
    expect(saveNeedsIdentityPrompt(slots[0]!)).toBe(true);
    expect(saveIdentityName(false)).toBe('Yahir');
    expect(saveIdentityName(true)).toBe('Nahia');
    slots = confirmSaveIdentity(slots, 'one', true, 200);
    expect(slots[0]).toMatchObject({ promptCompleted: true, playerName: 'Nahia', lastOpenedAt: 200 });
    expect(saveNeedsIdentityPrompt(slots[0]!)).toBe(false);
    expect(IDENTITY_TRANSITION_MS).toBeGreaterThan(0);
  });

  it('routes active Round 1 and later saves to their pre-round shop, while legacy idle Round 1 saves select a cult', () => {
    expect(saveResumeDestination({ round: 1, lastRound: 1 })).toBe('CULT_SELECT');
    expect(saveResumeDestination({ round: 1, lastRound: 1, runActive: true })).toBe('SHOP');
    expect(saveResumeDestination({ round: 2, lastRound: 2 })).toBe('SHOP');
    expect(saveResumeDestination({ round: 5, lastRound: 5 })).toBe('SHOP');
  });
  it('persists the Homecoming opening-shop round and elapsed-time selection', () => {
    let slots = createSaveFile([null, null, null], 100, 'homecoming').slots;
    slots = updateSaveFile(slots, 'homecoming', { progress: { runActive: true, lastCult: 'HASTUR', round: 4, lastRound: 4, souls: 31, shopSoulsSnapshot: 45, homecomingRound: 4, homecomingTimePercent: 63 } });
    expect(parseSaveSlots(JSON.stringify(slots))[0]?.progress).toMatchObject({ homecomingRound: 4, homecomingTimePercent: 63, shopSoulsSnapshot: 45 });
    const app = readFileSync(new URL('./App.tsx', import.meta.url), 'utf8');
    expect(app).toContain('if (progress.runActive && progress.homecomingRound !== null)');
    expect(app).toContain('homecomingTimePercent: openingShop.elapsedPercent');
  });
  it('persists the impatient_patient milestone in a separate achievement registry', () => {
    const storage = new MemoryStorage();
    recordAchievementFlag('impatient_patient', storage);
    recordAchievementFlag('impatient_patient', storage);
    expect(parseAchievementFlags(storage.getItem(ACHIEVEMENT_FLAGS_STORAGE_KEY))).toEqual({ impatient_patient: true });
    expect(parseAchievementFlags('{broken')).toEqual({});
  });

  it('omits the identity caption and enters the ritual only when the white fill animation completes', () => {
    const flow = readFileSync(new URL('./SaveFileFlow.tsx', import.meta.url), 'utf8');
    const styles = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');
    const app = readFileSync(new URL('./App.tsx', import.meta.url), 'utf8');
    expect(flow).toContain("setNamingPurpose('CREATE')");
    expect(flow).toContain('>Flip</button>');
    expect(flow).toContain('>✓</button>');
    expect(flow).not.toContain('Y = Yahir');
    expect(flow).toContain("event.animationName === 'identity-circle-expand'");
    expect(flow).toContain('Math.hypot(window.innerWidth, window.innerHeight)');
    expect(flow).toContain('onEnterRitual(selected)');
    expect(styles).toContain('identity-circle-expand');
    expect(styles).toContain('background:#d9c5ef');
    expect(styles).toContain('background:#fff');
    expect(styles).toContain('translate(-50%,-50%) scale(1)');
    expect(app).toContain('<SaveFileFlow');
    expect(app).toContain('resumeBeforeRound(chosen, savedRound, resumedSouls)');
    expect(app).toContain("saveResumeDestination(progress) === 'CULT_SELECT'");
    expect(app).toContain("recordAchievementFlag('impatient_patient')");
    expect(app).toContain('progress.shopSoulsSnapshot');
    expect(app).toContain('shopSoulsSnapshot: shopSoulsSnapshotRef.current');
  });
  it('does not lock a cult on a save that has no run going', () => {
    let slots = createSaveFile(emptySaveSlots(), 1, 'just-looked').slots;
    slots = updateSaveFile(slots, 'just-looked', { progress: { runActive: false, runCultId: 'LILITH', lastCult: 'LILITH' } });
    expect(parseSaveSlots(JSON.stringify(slots))[0]!.progress.runCultId).toBeNull();
  });
});
