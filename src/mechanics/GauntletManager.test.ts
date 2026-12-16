import { describe, expect, it, vi } from 'vitest';
import { GAME_CONFIG } from '../config/GameConfig';
import { EventBus } from '../core/EventBus';
import { GameStateMachine } from '../core/GameStateMachine';
import { BossEngine } from './BossEngine';
import { GauntletManager } from './GauntletManager';

describe('GauntletManager', () => {
  it('stacks the six cult mechanics round by round and activates timed Overdrive', () => {
    const events = new EventBus(); const started = vi.fn(); events.on('OVERDRIVE_STARTED', started);
    const run = new GauntletManager(undefined, events);
    run.start();
    for (let round = 1; round <= GAME_CONFIG.gauntlet.roundCount; round += 1) {
      expect(run.snapshot().activeEffectIds).toHaveLength(round);
      run.tick(GAME_CONFIG.gauntlet.durationMs - GAME_CONFIG.gauntlet.overdriveMs);
      expect(run.snapshot().overdrive).toBe(true);
      if (round < GAME_CONFIG.gauntlet.roundCount) { run.finishRound(3); run.advance(); }
      else expect(run.finishRound(3).step).toBe('AZATHOTH');
    }
    expect(started).toHaveBeenCalledTimes(GAME_CONFIG.gauntlet.roundCount);
  });
  it('starts directly at the selected stacked round with 50 seconds and Homecoming Phase 2 active', () => {
    const manager = new GauntletManager();
    const started = manager.startAt(4, true);
    expect(started.round).toBe(4);
    expect(started.activeEffectIds).toHaveLength(4);
    expect(started.remainingMs).toBe(GAME_CONFIG.bossRound.phase2RemainingMs);
    expect(started.overdrive).toBe(true);

    const machine = new GameStateMachine('CULT_SELECT');
    machine.transition('GAUNTLET_ROUND');
    expect(machine.state).toBe('GAUNTLET_ROUND');

    const boss = new BossEngine('homecoming-entry', new EventBus(), undefined, ['BRISK_DECAY'], true);
    boss.start('HASTUR', started.remainingMs);
    expect(boss.snapshot().phase).toBe(2);
    expect(boss.onIntruderSpawned().permanentHazards).toHaveLength(2);
  });
  it('starts at an arbitrary remaining time selected by the Homecoming slider', () => {
    const manager = new GauntletManager();
    expect(manager.startAt(2, 73_000).remainingMs).toBe(73_000);
    expect(manager.snapshot().overdrive).toBe(false);
  });
  it('rejects starting outside the six Homecoming rounds', () => {
    const manager = new GauntletManager();
    expect(() => manager.startAt(0)).toThrow(RangeError);
    expect(() => manager.startAt(GAME_CONFIG.gauntlet.roundCount + 1)).toThrow(RangeError);
  });
  it('can reach both True Endings through scripted surviving and zero-Heart runs', () => {
    const good = new GauntletManager(); good.start();
    for (let round = 1; round <= GAME_CONFIG.gauntlet.roundCount; round += 1) {
      const transition = good.finishRound(3);
      if (transition.step === 'TRANSITION') good.advance();
    }
    expect(good.finishAzathoth(1, true).step).toBe('TRUE_GOOD_END');

    const bad = new GauntletManager(); bad.start();
    expect(bad.finishRound(0).step).toBe('BAD_END');
    const azathothBad = new GauntletManager(); azathothBad.start();
    for (let round = 1; round <= GAME_CONFIG.gauntlet.roundCount; round += 1) {
      const transition = azathothBad.finishRound(3);
      if (transition.step === 'TRANSITION') azathothBad.advance();
    }
    expect(azathothBad.finishAzathoth(0, false).step).toBe('TRUE_BAD_END');
  });
});
