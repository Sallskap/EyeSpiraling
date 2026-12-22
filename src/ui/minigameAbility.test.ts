import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('./App.tsx', import.meta.url), 'utf8');
const spec = readFileSync(new URL('../modifiers/ModifierCatalogSpecData.ts', import.meta.url), 'utf8');

describe('minigame active ability HUD integration', () => {
  it('exposes an activation control and applies the shared slow factor to Pool and Pinball ticks', () => {
    expect(app).toContain('Activate Borrowed Seconds');
    expect(app).toContain('expiryTimerStartDuration = targetExpiryMs(encounter)');
    expect(app).toContain('pool.tick(minigameDelta * nonPinballDrainScale)');
    expect(app).toContain('pinball.tick(minigameDelta)');
    expect(app).toContain('chess.validTargetCleared(minigameAbilityRef.current.active ? minigameSlowFactor(slowStacks) : 1)');
    expect(app).toContain('COOLDOWN');
    expect(spec).toContain('"id": "MINIGAME_TIME_DILATION"');
  });

  it("uses Randall's Favorite Game as the visible name while retaining PINBALL_BLIGHT", () => {
    expect(spec).toContain('"id": "PINBALL_BLIGHT"');
    expect(spec).toContain("Randall's Favorite Game");
    expect(app).toContain("RANDALL'S FAVORITE GAME");
    expect(spec).not.toMatch(/Tilted Tables?/);
  });
});
