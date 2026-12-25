import { describe, expect, it } from 'vitest';
import { clickEffect } from './FieldFx';

describe('click feedback', () => {
  const before = { souls: 4, hearts: 3, corruption: 0 };
  it('shows only what the click changed', () => {
    expect(clickEffect(before, { ...before, souls: 6 })).toEqual({ kind: 'good', text: '+2' });
    expect(clickEffect(before, { ...before, hearts: 2 })).toEqual({ kind: 'bad', text: '−1 ♥' });
    expect(clickEffect(before, { ...before, corruption: 1 / 3 }).kind).toBe('bad');
    expect(clickEffect(before, before)).toEqual({ kind: 'plain', text: '' });
  });
  it('puts a lost Heart ahead of a Soul gained by the same click', () => {
    expect(clickEffect(before, { souls: 5, hearts: 2, corruption: 0 }).kind).toBe('bad');
  });
});
