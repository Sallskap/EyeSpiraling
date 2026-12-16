import { describe, expect, it } from 'vitest';
import { homecomingInitialRemainingMs, homecomingLaunchBlockReason } from './homecomingLaunch';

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
