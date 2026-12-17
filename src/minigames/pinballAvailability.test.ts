import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { shouldActivatePinball } from './pinballAvailability';

const app = readFileSync(new URL('../ui/App.tsx', import.meta.url), 'utf8');

describe('Pinball activation sources', () => {
  it('keeps the minigame when Brotherhood or the Pinball Blight is active and removes it otherwise', () => {
    expect(shouldActivatePinball({ brotherhoodCult: true, pinballBlight: false, homecomingRound: 1, azathoth: false })).toBe(true);
    expect(shouldActivatePinball({ brotherhoodCult: false, pinballBlight: true, homecomingRound: 1, azathoth: false })).toBe(true);
    expect(shouldActivatePinball({ brotherhoodCult: false, pinballBlight: false, pinballBoon: true, homecomingRound: 1, azathoth: false })).toBe(true);
    expect(shouldActivatePinball({ brotherhoodCult: false, pinballBlight: false, homecomingRound: 4, azathoth: false })).toBe(false);
    expect(shouldActivatePinball({ brotherhoodCult: false, pinballBlight: false, homecomingRound: 5, azathoth: false })).toBe(true);
  });
  it('tears down the TEST widget on Brotherhood deselection and wires Pinball modifiers into launch and previews', () => {
    expect(app).toContain('if (!keepPinball && pinballRef.current)');
    expect(app).toContain('pinballRef.current = null;');
    expect(app).toContain("['PINBALL_DRAIN_BLIGHT', 'DRAIN'], ['PINBALL_PISTON_BLIGHT', 'TWO_WAY_PISTON']");
    expect(app).toContain('pinballBlight: inventory.hazards.some');
    expect(app).toContain("id === 'PINBALL_PARTS_BOON' || id === 'PINBALL_SECOND_FLOOR_BOON'");
  });
});
