import { describe, expect, it } from 'vitest';
import { roundCounterText } from './roundCounter';

describe('mode-specific round counter', () => {
  it('uses five rounds for normal cults, six for Homecoming, and infinity for TEST', () => {
    expect(roundCounterText(1, 'NORMAL')).toBe('1 / 5');
    expect(roundCounterText(1, 'HOMECOMING')).toBe('1 / 6');
    expect(roundCounterText(7, 'TEST')).toBe('7 / ∞');
  });
  it('keeps the mode total visible before the first round starts', () => {
    expect(roundCounterText(1, 'TEST', true)).toBe('— / ∞');
  });
});
