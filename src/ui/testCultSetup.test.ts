import { describe, expect, it } from 'vitest';
import { nextTestRoundNumber, toggleTestActiveCult } from './testCultSetup';

describe('TEST active cult selection', () => {
  it('supports no cults, one cult, and multiple cults while preserving selections until toggled', () => {
    expect(toggleTestActiveCult([], 'LILITH')).toEqual(['LILITH']);
    expect(toggleTestActiveCult(['LILITH'], 'TECH')).toEqual(['LILITH', 'TECH']);
    expect(toggleTestActiveCult(['LILITH', 'TECH'], 'LILITH')).toEqual(['TECH']);
    expect(toggleTestActiveCult(['TECH'], 'TEST')).toEqual(['TECH']);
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
