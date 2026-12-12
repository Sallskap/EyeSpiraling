import { describe, expect, it } from 'vitest';
import { isPointOnCoralLine, shouldShowCoralLines } from './CthulhuRules';

describe('Cthulhu coral phase rules', () => {
  it('shows coral lines only during Cthulhu Phase 2, including Homecoming boss rounds', () => {
    expect(shouldShowCoralLines('CTHULHU', 1)).toBe(false);
    expect(shouldShowCoralLines('CTHULHU', 2)).toBe(true);
    expect(shouldShowCoralLines('LILITH', 2)).toBe(false);
    expect(shouldShowCoralLines('LILITH', 1, true)).toBe(false);
    expect(shouldShowCoralLines('LILITH', 2, true)).toBe(true);
    expect(shouldShowCoralLines(undefined, undefined)).toBe(false);
  });

  it('recognizes clicks on the coral line underneath tentacled entities', () => {
    const entities = [
      { x: 10, y: 20, tentacled: true },
      { x: 110, y: 20, tentacled: true },
      { x: 60, y: 70, tentacled: false },
    ];
    expect(isPointOnCoralLine(60, 20, entities)).toBe(true);
    expect(isPointOnCoralLine(60, 70, entities)).toBe(false);
  });
});
