import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { shouldActivatePinball } from './pinballAvailability';
import { PINBALL_PARTS } from '../data/pinballParts';

const app = readFileSync(new URL('../ui/App.tsx', import.meta.url), 'utf8');

describe('Pinball activation sources', () => {
  it('keeps the minigame when Brotherhood or Randall’s Favorite Game is active and removes it otherwise', () => {
    expect(shouldActivatePinball({ brotherhoodCult: true, pinballBlight: false, homecomingRound: 1, azathoth: false })).toBe(true);
    expect(shouldActivatePinball({ brotherhoodCult: false, pinballBlight: true, homecomingRound: 1, azathoth: false })).toBe(true);
    expect(shouldActivatePinball({ brotherhoodCult: false, pinballBlight: false, pinballBoon: true, homecomingRound: 1, azathoth: false })).toBe(true);
    expect(shouldActivatePinball({ brotherhoodCult: false, pinballBlight: false, homecomingRound: 4, azathoth: false })).toBe(false);
    expect(shouldActivatePinball({ brotherhoodCult: false, pinballBlight: false, homecomingRound: 5, azathoth: false })).toBe(true);
  });
  it('tears down the TEST widget on Brotherhood deselection and keeps Pinball parts out of modifier inventory', () => {
    expect(app).toContain('if (!keepPinball && pinballRef.current)');
    expect(app).toContain('pinballRef.current = null;');
    expect(app).not.toContain('PINBALL_DRAIN_BLIGHT');
    expect(app).not.toContain('PINBALL_PISTON_BLIGHT');
    expect(app).toContain('blights.filter(id => !!MODIFIER_REGISTRY.getHazard(id))');
    expect(PINBALL_PARTS.some(part => part.type === 'DRAIN' && part.kind === 'BLIGHT')).toBe(true);
    expect(PINBALL_PARTS.some(part => part.type === 'TWO_WAY_PISTON' && part.kind === 'BLIGHT')).toBe(true);
    expect(app).toContain("pinballBlight: inventory.hazards.includes('PINBALL_BLIGHT')");
    expect(app).toContain("id === 'PINBALL_PARTS_BOON' || id === 'PINBALL_SECOND_FLOOR_BOON'");
  });
});
