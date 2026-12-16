import { describe, expect, it } from 'vitest';
import { toggleTestActiveCult } from './testCultSetup';

describe('TEST active cult selection', () => {
  it('supports no cults, one cult, and multiple cults while preserving selections until toggled', () => {
    expect(toggleTestActiveCult([], 'LILITH')).toEqual(['LILITH']);
    expect(toggleTestActiveCult(['LILITH'], 'TECH')).toEqual(['LILITH', 'TECH']);
    expect(toggleTestActiveCult(['LILITH', 'TECH'], 'LILITH')).toEqual(['TECH']);
    expect(toggleTestActiveCult(['TECH'], 'TEST')).toEqual(['TECH']);
  });
});
