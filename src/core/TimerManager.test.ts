import { describe, expect, it, vi } from 'vitest';
import { TimerManager, type ITimerChannel } from './TimerManager';

const timer = (id: string, kind: ITimerChannel['kind'], remainingMs: number, onExpire?: () => void): ITimerChannel => ({
  id, kind, remainingMs, totalDurationMs: remainingMs, isFrozen: false, onExpire,
});

describe('TimerManager', () => {
  it('freezes all channels globally and one channel selectively', () => {
    const manager = new TimerManager();
    manager.registerChannel(timer('round', 'ROUND', 1_000));
    manager.registerChannel(timer('slot-a', 'SHRINK', 800));
    manager.registerChannel(timer('slot-b', 'SHRINK', 800));

    manager.setGlobalFreeze(true);
    manager.tick(200);
    expect(manager.getChannel('round')?.remainingMs).toBe(1_000);
    manager.setGlobalFreeze(false);
    manager.setChannelFreeze('round', true);
    manager.setChannelFreeze('slot-a', true);
    manager.tick(200);
    expect(manager.getChannel('round')?.remainingMs).toBe(1_000);
    expect(manager.getChannel('slot-a')?.remainingMs).toBe(800);
    expect(manager.getChannel('slot-b')?.remainingMs).toBe(600);
  });

  it('fires expiry once and safely processes callbacks that mutate registrations', () => {
    const manager = new TimerManager();
    const expire = vi.fn(() => {
      manager.unregisterChannel('later');
      manager.registerChannel(timer('added', 'EFFECT', 500));
    });
    manager.registerChannel(timer('short', 'SHRINK', 100, expire));
    manager.registerChannel(timer('later', 'ROUND', 100));

    manager.tick(100);
    manager.tick(100);

    expect(expire).toHaveBeenCalledTimes(1);
    expect(manager.getChannel('short')?.remainingMs).toBe(0);
    expect(manager.getChannel('later')).toBeUndefined();
    expect(manager.getChannel('added')?.remainingMs).toBe(400);
  });

  it('rejects invalid elapsed time', () => {
    const manager = new TimerManager();
    expect(() => manager.tick(-1)).toThrow(/finite non-negative/);
  });
});
