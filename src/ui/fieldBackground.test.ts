import { describe, expect, it } from 'vitest';
import { fieldBackground } from './fieldBackground';

describe('fieldBackground', () => {
  it('inverts a white arena for white emojis and keeps it for black line art', () => {
    expect(fieldBackground('TECH', [{ colorCategories: ['White'] }], false))
      .toEqual({ color: '#0a0a0f', light: false });
    expect(fieldBackground('TECH', [{ colorCategories: ['White'] }], true))
      .toEqual({ color: '#f5f5f0', light: true });
  });

  it('preserves the theme when inversion would hide just as many emojis', () => {
    expect(fieldBackground('LILITH', [{ colorCategories: ['Black'] }, { colorCategories: ['White'] }], false).color)
      .toBe('#09090b');
    expect(fieldBackground('LILITH', [{ colorCategories: ['Black'] }], false).color).toBe('#f6f6f4');
  });
});
