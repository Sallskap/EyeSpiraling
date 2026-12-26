import { describe, expect, it } from 'vitest';
import { canPinballAdvance } from '../minigames/pinballAvailability';
import { stateFreezesTimers } from '../core/GameStateMachine';
import { advanceNyaRcolepticSchedule, canOpenMidRoundShop, initialNyaRcolepticSchedule, nyaRcolepticMilestones, nyaRcolepticShopThreshold, rollbackShopSouls, roundProgress, runProgress, shopCanvasClass, shopPausesGameplay, showsBossPhase, snapshotShopSouls, usesPricedBoonBundleShop } from './shopPause';
import { readFileSync } from 'node:fs';

describe('shop pause presentation and simulation', () => {
  it('offers mid-round shop access for Nyarlathotep, boss encounters, and explicit modifier triggers only', () => {
    expect(canOpenMidRoundShop('ROUND_ACTIVE', { cult: 'LILITH', bossActive: false, modifierTrigger: false })).toBe(false);
    expect(canOpenMidRoundShop('ROUND_ACTIVE', { cult: 'NYARLATHOTEP', bossActive: false, modifierTrigger: false })).toBe(true);
    expect(canOpenMidRoundShop('BOSS_ACTIVE', { cult: 'LILITH', bossActive: true, modifierTrigger: false })).toBe(true);
    expect(canOpenMidRoundShop('ROUND_ACTIVE', { cult: 'LILITH', bossActive: false, modifierTrigger: true })).toBe(true);
    expect(canOpenMidRoundShop('SHOP', { cult: 'NYARLATHOTEP', bossActive: false, modifierTrigger: false })).toBe(false);
  });
  it.each(['ROUND_ACTIVE', 'BOSS_ACTIVE', 'GAUNTLET_ROUND'] as const)('pauses an active %s shop overlay and blurs its canvas', phase => {
    expect(shopPausesGameplay(phase, true)).toBe(true);
    expect(shopCanvasClass(shopPausesGameplay(phase, true))).toBe('shop-paused-blur');
    expect(canPinballAdvance(true, 3, 'ACTIVE', phase)).toBe(false);
  });
  it('only enables Pinball simulation inside an active gameplay phase and explicitly gates menus, shops, and prompts', () => {
    for (const phase of ['ROUND_ACTIVE', 'BOSS_ACTIVE', 'GAUNTLET_ROUND', 'AZATHOTH']) {
      expect(canPinballAdvance(false, 3, 'ACTIVE', phase)).toBe(true);
      expect(canPinballAdvance(false, 3, 'ACTIVE', phase, true)).toBe(false);
    }
    for (const phase of ['TITLE', 'CULT_SELECT', 'SHOP', 'DRAFT', 'RESET', 'ROUND_ENDING', 'GAUNTLET_TRANSITION']) {
      expect(canPinballAdvance(false, 3, 'ACTIVE', phase)).toBe(false);
    }
    const source = readFileSync(new URL('./App.tsx', import.meta.url), 'utf8');
    expect(source).toContain('const simulationAllowed = canPinballAdvance');
    expect(source).toContain('if (simulationAllowed) {');
    expect(source).toContain('pinball.tick(minigameDelta)');
    expect(source).toContain('pinballMenuOpenRef.current || pinballShopOpenRef.current || bossModalGateRef.current.paused');
    expect(source).toContain('pinball.setEnabled(false);');
  });
  it('freezes intermission timers and removes pause and blur after the shop closes', () => {
    expect(stateFreezesTimers('SHOP')).toBe(true);
    expect(shopPausesGameplay('ROUND_ACTIVE', false)).toBe(false);
    expect(shopCanvasClass(false)).toBe('');
    expect(canPinballAdvance(false, 3, 'ACTIVE', 'ROUND_ACTIVE')).toBe(true);
  });
  it('keeps what a mid-round shop cost when it closes', () => {
    const app = readFileSync(new URL('./App.tsx', import.meta.url), 'utf8');
    const startBalance = snapshotShopSouls(27);
    const afterLiveRoundSpending = 4;
    expect(startBalance).toBe(27);
    expect(rollbackShopSouls(afterLiveRoundSpending)).toBe(4);
    expect(rollbackShopSouls(startBalance)).toBe(27);
    expect(snapshotShopSouls(Number.NaN)).toBe(0);
    expect(app).toContain('shopSoulsSnapshotRef.current = snapshotShopSouls(soulWalletRef.current.balance)');
    expect(app).not.toContain('soulWalletRef.current.set(restoredSouls)');
    expect(app).toContain('shopSoulsSnapshot: shopSoulsSnapshotRef.current');
    expect(app).toContain('campaign?.shopRound');
  });
  it('selects priced bundles only for the open Nya-rcoleptic shop or active Nyarlathotep boss draft', () => {
    expect(usesPricedBoonBundleShop(false, false, true)).toBe(false);
    expect(usesPricedBoonBundleShop(true, false, true)).toBe(true);
    expect(usesPricedBoonBundleShop(false, true, true)).toBe(true);
    expect(usesPricedBoonBundleShop(false, true, false)).toBe(false);
  });
  it('schedules Nya-rcoleptic shop at the spec progress fraction for its stack count', () => {
    expect(nyaRcolepticShopThreshold(0)).toBeNull();
    expect(nyaRcolepticShopThreshold(1)).toBe(0.5);
    expect(nyaRcolepticShopThreshold(2)).toBe(1 / 3);
    expect(nyaRcolepticShopThreshold(3)).toBe(0.25);
    expect(nyaRcolepticMilestones(1)).toEqual([0.5]);
    expect(nyaRcolepticMilestones(2)).toEqual([1 / 3, 2 / 3]);
    expect(nyaRcolepticMilestones(3)).toEqual([0.25, 0.5, 0.75]);
    expect(nyaRcolepticMilestones(5)).toEqual([1 / 6, 2 / 6, 3 / 6, 4 / 6, 5 / 6]);
  });
  it('queues each crossed threshold once across discrete steps and skips the end-of-round shop', () => {
    let schedule = initialNyaRcolepticSchedule;
    let result = advanceNyaRcolepticSchedule(3, schedule, 0.6, true);
    expect(result.trigger).toBe(0.25);
    schedule = result.schedule;
    result = advanceNyaRcolepticSchedule(3, schedule, 0.6, true);
    expect(result.trigger).toBe(0.5);
    schedule = result.schedule;
    result = advanceNyaRcolepticSchedule(3, schedule, 0.6, true);
    expect(result.trigger).toBeNull();
    schedule = result.schedule;
    result = advanceNyaRcolepticSchedule(3, schedule, 0.8, true);
    expect(result.trigger).toBe(0.75);
    schedule = result.schedule;
    result = advanceNyaRcolepticSchedule(3, schedule, 1, false);
    expect(result.trigger).toBeNull();
    expect(roundProgress(24_000, 48_000)).toBe(0.5);
  });
  it('keeps run progress finite and aligned to round boundaries', () => {
    expect(runProgress(1, 5, 48_000, 48_000)).toBe(0);
    expect(runProgress(3, 5, 48_000, 48_000)).toBe(0.4);
    expect(runProgress(4, 5, 24_000, 48_000)).toBe(0.7);
    expect(runProgress(4, 5, Number.NaN, 48_000)).toBe(0);
    expect(runProgress(4, 5, 0, 0)).toBe(0);
  });
  it('fires Nya-rcoleptic milestones once across the full run instead of once in every round', () => {
    let schedule = initialNyaRcolepticSchedule;
    const progress = (round: number, remainingMs: number) => runProgress(round, 5, remainingMs, 48_000);
    let result = advanceNyaRcolepticSchedule(1, schedule, progress(1, 1), true);
    expect(result.trigger).toBeNull();
    schedule = result.schedule;
    result = advanceNyaRcolepticSchedule(1, schedule, progress(3, 48_000), true);
    expect(result.trigger).toBeNull();
    schedule = result.schedule;
    result = advanceNyaRcolepticSchedule(1, schedule, progress(3, 24_000), true);
    expect(result.trigger).toBe(.5);
    schedule = result.schedule;
    result = advanceNyaRcolepticSchedule(1, schedule, progress(4, 24_000), true);
    expect(result.trigger).toBeNull();
    schedule = result.schedule;
    result = advanceNyaRcolepticSchedule(1, schedule, progress(5, 0), false);
    expect(result.trigger).toBeNull();
    expect(schedule.fired).toEqual([.5]);
  });
  it('shows the boss phase during fights only', () => {
    for (const phase of ['BOSS_ACTIVE', 'GAUNTLET_ROUND', 'AZATHOTH'] as const) expect(showsBossPhase(phase)).toBe(true);
    for (const phase of ['TITLE', 'CULT_SELECT', 'SHOP', 'ROUND_ACTIVE'] as const) expect(showsBossPhase(phase)).toBe(false);
  });
});
