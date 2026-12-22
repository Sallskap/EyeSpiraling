import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { clearInventoryAfterCollapse, nextTestRoundNumber, parseSavedTestInventory, serializeTestInventory, sortTestModifiers, toggleTestActiveCult } from './testCultSetup';
import { DraftManager } from '../modifiers/DraftManager';
import { SoulWallet } from '../core/SoulWallet';

const appSource = readFileSync(new URL('./App.tsx', import.meta.url), 'utf8');

describe('TEST active cult selection', () => {
  it('sorts Boons and Blights alphabetically by display name with an ID tie-breaker', () => {
    expect(sortTestModifiers([{ id: 'z', name: 'Alpha' }, { id: 'b', name: 'Beta' }, { id: 'a', name: 'Alpha' }]).map(item => item.id)).toEqual(['a', 'z', 'b']);
    expect(appSource).toContain('const sortedTestModifierCatalog = testModifierKind === \'boon\' ? sortTestModifiers(BOON_CATALOG) : sortTestModifiers(BLIGHT_CATALOG)');
  });

  it('supports no cults, one cult, and multiple cults while preserving selections until toggled', () => {
    expect(toggleTestActiveCult([], 'LILITH')).toEqual(['LILITH']);
    expect(toggleTestActiveCult(['LILITH'], 'TECH')).toEqual(['LILITH', 'TECH']);
    expect(toggleTestActiveCult(['LILITH', 'TECH'], 'LILITH')).toEqual(['TECH']);
    expect(toggleTestActiveCult(['TECH'], 'TEST')).toEqual(['TECH']);
  });
});

describe('campaign and Homecoming TEST isolation', () => {
  it('keeps patron Round 1 to Round 2 and Homecoming progression outside TEST controls', () => {
    const finishHandler = appSource.slice(appSource.indexOf('onEnding: (ending) =>'), appSource.indexOf('const startRound ='));
    expect(finishHandler).toContain("if (chosen === 'TEST')");
    expect(finishHandler).toContain('campaignRef.current?.finishRound(earnedSouls)');
    expect(finishHandler).toContain('const nextRound = roundNumber + 1');
    expect(finishHandler).toContain('gauntletRef.current?.finishRound');
    expect(appSource).toContain("setup?.cult === 'TEST' && round.status === 'ACTIVE'");
    expect(appSource).toContain('testShopActive &&');
    expect(appSource).toContain('progress: { testSetup: null }');
    expect(appSource).toContain('if (chosen !== \'TEST\' && progress.testSetup)');
    expect(appSource).toContain("const manager = chosen === 'TEST' ? null : new CampaignManager()");
    expect(appSource).toContain("if (chosen === 'TEST' && progress.runActive)");
    expect(appSource).toContain('if (isGauntlet) {');
    expect(appSource).toContain('launchRound(startCult, selectedRound');
    expect(appSource).not.toContain('launchRound(\'TEST\', selectedRound');
  });
});

describe('TEST endless round progression', () => {
  it('increments the TEST round without applying a campaign or Homecoming cap', () => {
    expect(nextTestRoundNumber(1)).toBe(2);
    expect(nextTestRoundNumber(5)).toBe(6);
    expect(nextTestRoundNumber(6)).toBe(7);
    expect(nextTestRoundNumber(Number.NaN)).toBe(1);
  });
});

describe('TEST inventory persistence', () => {
  it('restores chosen Boons and Blights exactly across a fresh TEST shop without repeating auto-grants', () => {
    const first = new DraftManager('test-persistence-first', new SoulWallet(0));
    first.configureDraft(1, false, { cult: 'TEST' });
    first.testAddModifier('boon', 'CHESTER_BACKLINE_BOON');
    first.testAddModifier('hazard', 'PINBALL_BLIGHT');
    first.testRemoveModifier('hazard', 'CHESTER_BACKLINE_BLIGHT');
    first.addTemporaryHazardToInventory('MIRROR_MIRAGE', 'transient-target');
    const before = first.inventory();
    const persistent = first.testInventorySnapshot()!;
    expect(before.hazards.some(item => item.temporary)).toBe(true);
    const stored = serializeTestInventory(persistent);
    const saved = parseSavedTestInventory(stored);
    const next = new DraftManager('test-persistence-next', new SoulWallet(0));
    next.setTestCult(true);
    next.restoreTestInventory(saved);
    expect(next.inventory().boons.map(item => item.id)).toEqual(['CHESTER_BACKLINE_BOON']);
    expect(next.inventory().hazards.map(item => item.id)).toEqual(['PINBALL_BLIGHT']);
    expect(parseSavedTestInventory('{invalid')).toEqual({ boons: [], hazards: [] });
    expect(appSource).toContain('localStorage.getItem(TEST_INVENTORY_STORAGE_KEY)');
    expect(appSource).not.toContain('localStorage.setItem(TEST_INVENTORY_STORAGE_KEY');
    expect(appSource).toContain('testSetup: { boons: [...boons], hazards: [...hazards], cultStack: [...cultStack], shopActive: testShopActive }');
    expect(appSource).toContain('progress: { testSetup: migrated }');
  });

  it('keeps TEST edits, including one-way paired Blight grants, across collapse and immediate re-entry', () => {
    const activeTest = new DraftManager('test-collapse-active', new SoulWallet(0));
    activeTest.setTestCult(true);
    activeTest.testAddModifier('boon', 'CHESTER_BACKLINE_BOON');
    activeTest.testAddModifier('hazard', 'PINBALL_BLIGHT');
    activeTest.testRemoveModifier('hazard', 'PINBALL_BLIGHT');
    activeTest.testAddModifier('hazard', 'EIGHT_BALL_BLIGHT');

    let cleared = false;
    clearInventoryAfterCollapse('TEST', () => { cleared = true; activeTest.clearInventory(); });
    expect(cleared).toBe(false);

    const saved = parseSavedTestInventory(serializeTestInventory(activeTest.testInventorySnapshot()!));
    const returnedToTest = new DraftManager('test-collapse-return', new SoulWallet(0));
    returnedToTest.setTestCult(true);
    returnedToTest.restoreTestInventory(saved);
    expect(returnedToTest.inventory().boons.map(item => item.id)).toEqual(['CHESTER_BACKLINE_BOON']);
    expect(returnedToTest.inventory().hazards.map(item => item.id)).toEqual(['CHESTER_BACKLINE_BLIGHT', 'EIGHT_BALL_BLIGHT']);
    expect(appSource).toContain('clearInventoryAfterCollapse(chosen');
    expect(appSource).toContain('if (saved) persistTestInventory(saved.boons, saved.hazards);');
    expect(appSource).toContain('restoredCultStack, true');
  });

  it('persists and restores the full setup including selected cults on re-entry', () => {
    const setup = { boons: ['CHESTER_BACKLINE_BOON'], hazards: ['PINBALL_BLIGHT'], cultStack: ['TECH', 'BROTHERHOOD'] as const };
    const saved = parseSavedTestInventory(serializeTestInventory(setup));
    expect(saved).toEqual(setup);
    expect(serializeTestInventory({ ...setup, cultStack: [] })).toContain('"cultStack":[]');
  });

  it('wires the menu checkmark to hide and restore scanner panels while keeping them mounted', () => {
    const scannerSource = readFileSync(new URL('./BottomScanner.tsx', import.meta.url), 'utf8');
    expect(appSource).toContain('checked={!hideAllScanners}');
    expect(appSource).toContain('persistScannersHidden(hideAllScanners)');
    expect(appSource).toContain('hideAllScanners={hideAllScanners}');
    expect(scannerSource).toContain("hideAllScanners ? { display: 'none' } : {}");
    expect(scannerSource).toContain('aria-hidden={hideAllScanners}');
  });
});
