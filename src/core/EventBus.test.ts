import { describe, expect, it, vi } from 'vitest';
import { EventBus } from './EventBus';

describe('EventBus', () => {
  it('dispatches typed payloads and supports unsubscribe', () => {
    const bus = new EventBus();
    const listener = vi.fn();
    const unsubscribe = bus.on('HEART_LOST', listener);
    bus.emit('HEART_LOST', { remaining: 2 });
    unsubscribe();
    bus.emit('HEART_LOST', { remaining: 1 });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith({ remaining: 2 });
  });

  it('uses a listener snapshot for reentrant subscription changes', () => {
    const bus = new EventBus<{ tick: { count: number } }>();
    const second = vi.fn();
    let unsubscribeSecond = () => {};
    bus.on('tick', () => unsubscribeSecond());
    unsubscribeSecond = bus.on('tick', second);
    bus.emit('tick', { count: 1 });
    expect(second).toHaveBeenCalledTimes(1);
    bus.emit('tick', { count: 2 });
    expect(second).toHaveBeenCalledTimes(1);
  });
});
