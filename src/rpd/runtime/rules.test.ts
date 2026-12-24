import { describe, expect, it } from 'vitest';
import { RPD_REGISTRIES, SHARED_ARCHETYPES, TYPE_CHART, typeMultiplier, validateRpdRegistries } from '../data/registry';
import { appliesToNextRoom, bossSpiritPayout, cooldownDuration, echoCapacity, levelEscalation, transitionVitals } from './rules';

describe('RPD data registries', () => {
  it('matches the v0.60 locked catalog counts and archetype/hidden-room declarations', () => {
    expect(validateRpdRegistries()).toEqual([]);
    expect(SHARED_ARCHETYPES).toHaveLength(12);
    expect(RPD_REGISTRIES.world2Bosses[0]).toContain('Socket Wyrm');
  });
  it('uses the six-type strong, neutral, and weak chart', () => {
    expect(typeMultiplier('Kinetic', 'Blight')).toBe(1.5);
    expect(typeMultiplier('Kinetic', 'Arc')).toBe(0.65);
    expect(typeMultiplier('Kinetic', 'Void')).toBe(1);
    expect(Object.keys(TYPE_CHART)).toHaveLength(6);
  });
});

describe('RPD shared rules', () => {
  it('only consumes deferred effects in active rooms', () => {
    for (const kind of ['calm', 'vendor', 'campfire', 'hidden', 'cleared'] as const) expect(appliesToNextRoom(kind)).toBe(false);
    expect(appliesToNextRoom('active')).toBe(true);
  });
  it('refills UI hearts without healing pinball cracks', () => expect(transitionVitals(1, 3, 2)).toEqual({ hearts: 3, cracks: 2 }));
  it('applies cooldown changes to both cooldown models', () => {
    expect(cooldownDuration(1000, 1.25, 'timer')).toBe(cooldownDuration(1000, 1.25, 'charge'));
  });
  it('caps Ancient Twin/Split echo balls and rounds spirit payouts up', () => {
    expect(echoCapacity(true)).toBe(4);
    expect(bossSpiritPayout(2, 0.25, 1.2)).toBe(3);
  });
  it('scales each level from the correct world baseline', () => {
    expect(levelEscalation(1).enemyHp).toBe(1);
    expect(levelEscalation(2).enemyHp).toBeCloseTo(1.18);
  });
});
