import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beginHomecomingOpeningShop, cancelHomecomingOpeningShop, homecomingInitialRemainingMs, homecomingLaunchBlockReason, launchHomecomingOpeningShop } from './homecomingLaunch';

const appSource = readFileSync(resolve(process.cwd(), 'src/ui/App.tsx'), 'utf8');

describe('Homecoming launch readiness', () => {
  it('blocks start until both the catalog and ritual field are ready', () => {
    expect(homecomingLaunchBlockReason(0, 640)).toMatch(/catalog/i);
    expect(homecomingLaunchBlockReason(12, 0)).toMatch(/field/i);
    expect(homecomingLaunchBlockReason(12, 640)).toBeNull();
  });
});

describe('Homecoming starting time', () => {
  it('converts elapsed percentage to remaining round time', () => {
    expect(homecomingInitialRemainingMs(0, 100_000)).toBe(100_000);
    expect(homecomingInitialRemainingMs(50, 100_000)).toBe(50_000);
    expect(homecomingInitialRemainingMs(100, 100_000)).toBe(1);
  });

  it('clamps invalid percentages safely', () => {
    expect(homecomingInitialRemainingMs(-10, 100_000)).toBe(100_000);
    expect(homecomingInitialRemainingMs(150, 100_000)).toBe(1);
    expect(homecomingInitialRemainingMs(Number.NaN, 100_000)).toBe(100_000);
  });
});

describe('Homecoming opening shop', () => {
  it('keeps the selected round and elapsed-time setting through shop entry and launch, and restores the Soul snapshot on cancel', () => {
    const checkpoint = beginHomecomingOpeningShop(4, 37, 83, 6);
    expect(checkpoint).toEqual({ round: 4, elapsedPercent: 37, carriedSouls: 83, shopSoulsSnapshot: 83 });
    expect(cancelHomecomingOpeningShop(checkpoint)).toBe(83);
    expect(launchHomecomingOpeningShop(checkpoint, 51, 100_000)).toEqual({ round: 4, elapsedPercent: 37, souls: 51, remainingMs: 63_000 });
  });

  it('opens the live shop before constructing the round and launches without advancing the selected round', () => {
    const begin = appSource.slice(appSource.indexOf('const beginGauntlet ='), appSource.indexOf('const continueGauntlet ='));
    const continuation = appSource.slice(appSource.indexOf('const continueGauntlet ='), appSource.indexOf('const cancelHomecomingOpeningShop ='));
    expect(begin).toContain('transitionTo(\'SHOP\')');
    expect(begin).toContain('shopRef.current.configureDraft(selectedRound, true');
    expect(begin).toContain('shopSoulsSnapshotRef.current = openingShop.shopSoulsSnapshot');
    expect(begin).not.toContain('launchRound(');
    expect(continuation).toContain('launchHomecomingOpeningShop(checkpoint');
    expect(continuation).toContain('launchRound(startCult, selectedRound');
    expect(continuation.slice(continuation.indexOf('if (homecomingOpeningShopRef.current)'), continuation.indexOf('if (gamePhase === \'SHOP\') transitionTo'))).not.toContain('manager.advance()');
    expect(appSource).toContain('CANCEL HOMECOMING ENTRY');
    expect(appSource).toContain('rollbackHomecomingOpeningShop(checkpoint)');
  });
});
