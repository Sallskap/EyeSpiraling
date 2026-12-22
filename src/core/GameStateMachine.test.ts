import { describe, expect, it } from 'vitest';
import { GameStateMachine, stateFreezesTimers } from './GameStateMachine';
import { TimerManager } from './TimerManager';

describe('GameStateMachine', () => {
  it('opens the initialized TEST shop from patron selection before entering the active ritual', () => {
    const machine = new GameStateMachine();
    machine.transition('CULT_SELECT');
    machine.transition('SHOP');
    expect(machine.state).toBe('SHOP');
    expect(stateFreezesTimers(machine.state)).toBe(true);
    machine.transition('ROUND_ACTIVE');
    expect(machine.state).toBe('ROUND_ACTIVE');
  });

  it('opens Homecoming Shop from the unlocked ending and allows canceling back to Cult Select', () => {
    const machine = new GameStateMachine('GOOD_END');
    machine.transition('SHOP');
    expect(machine.state).toBe('SHOP');
    expect(stateFreezesTimers(machine.state)).toBe(true);
    machine.transition('CULT_SELECT');
    expect(machine.state).toBe('CULT_SELECT');
  });

  it('follows the standard round and final-stage transitions', () => {
    const machine = new GameStateMachine();
    machine.transition('CULT_SELECT');
    machine.transition('ROUND_ACTIVE');
    machine.transition('ROUND_ENDING');
    machine.transition('SHOP');
    machine.transition('DRAFT');
    machine.transition('BOSS_ACTIVE');
    machine.transition('GOOD_END');
    machine.transition('GAUNTLET_ROUND');
    machine.transition('AZATHOTH');
    machine.transition('TRUE_GOOD_END');
    expect(machine.state).toBe('TRUE_GOOD_END');
  });

  it('returns a failed ritual directly to Cult Select', () => {
    const machine = new GameStateMachine('ROUND_ACTIVE');
    machine.transition('BAD_END');
    machine.returnToCultSelect();
    expect(machine.state).toBe('CULT_SELECT');
  });

  it('allows unlocked gauntlet and Azathoth shop/reset loops', () => {
    const gauntlet = new GameStateMachine('CULT_SELECT');
    gauntlet.transition('GAUNTLET_ROUND');
    gauntlet.transition('GAUNTLET_TRANSITION');
    gauntlet.transition('SHOP');
    gauntlet.transition('DRAFT');
    gauntlet.transition('AZATHOTH');
    gauntlet.transition('RESET');
    gauntlet.transition('AZATHOTH');
    expect(gauntlet.state).toBe('AZATHOTH');
  });

  it('rejects transitions outside the state graph without changing state', () => {
    const machine = new GameStateMachine();
    expect(() => machine.transition('SHOP')).toThrow(/Invalid game state transition/);
    expect(machine.state).toBe('TITLE');
  });

  it('marks intermissions, reset, transitions, and endings as timer-freeze states', () => {
    for (const state of ['ROUND_ENDING', 'SHOP', 'DRAFT', 'RESET', 'GAUNTLET_TRANSITION', 'BAD_END', 'GOOD_END', 'TRUE_BAD_END'] as const) {
      expect(stateFreezesTimers(state)).toBe(true);
    }
    expect(stateFreezesTimers('ROUND_ACTIVE')).toBe(false);
  });

  it('applies the global timer freeze whenever it enters or leaves a frozen state', () => {
    const timers = new TimerManager();
    const machine = new GameStateMachine('ROUND_ACTIVE', timers);
    machine.transition('ROUND_ENDING');
    timers.registerChannel({ id: 'round', kind: 'ROUND', remainingMs: 100, totalDurationMs: 100, isFrozen: false });
    timers.tick(50);
    expect(timers.getChannel('round')?.remainingMs).toBe(100);
    machine.transition('SHOP');
    machine.transition('ROUND_ACTIVE');
    timers.tick(50);
    expect(timers.getChannel('round')?.remainingMs).toBe(50);
  });
});
