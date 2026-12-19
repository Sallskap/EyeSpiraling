export type TimerKind = 'ROUND' | 'SHRINK' | 'COOLDOWN' | 'EFFECT';

export interface ITimerChannel {
  id: string;
  kind: TimerKind;
  remainingMs: number;
  totalDurationMs: number;
  isFrozen: boolean;
  onExpire?: () => void;
}

export interface ITimerManager {
  tick(deltaMs: number, frozenChannelIds?: ReadonlySet<string>): void;
  registerChannel(channel: ITimerChannel): void;
  unregisterChannel(id: string): void;
  setGlobalFreeze(frozen: boolean): void;
  setChannelFreeze(id: string, frozen: boolean): void;
  getChannel(id: string): ITimerChannel | undefined;
}

/** Timers are simulation state; renderers only read their remaining time. */
export class TimerManager implements ITimerManager {
  private readonly channels = new Map<string, ITimerChannel>();
  private globalFrozen = false;

  tick(deltaMs: number, frozenChannelIds: ReadonlySet<string> = new Set()): void {
    if (!Number.isFinite(deltaMs) || deltaMs < 0) throw new RangeError('deltaMs must be a finite non-negative number');
    if (this.globalFrozen || deltaMs === 0) return;

    // Expiry callbacks may mutate the channel map, so process a stable snapshot.
    for (const channel of Array.from(this.channels.values())) {
      if (channel.isFrozen || frozenChannelIds.has(channel.id) || channel.remainingMs <= 0) continue;
      channel.remainingMs = Math.max(0, channel.remainingMs - deltaMs);
      if (channel.remainingMs === 0) channel.onExpire?.();
    }
  }

  setGlobalFreeze(frozen: boolean): void {
    this.globalFrozen = frozen;
  }

  setChannelFreeze(id: string, frozen: boolean): void {
    const channel = this.channels.get(id);
    if (channel) channel.isFrozen = frozen;
  }

  registerChannel(channel: ITimerChannel): void {
    if (!channel.id) throw new Error('Timer channel id must not be empty');
    if (!Number.isFinite(channel.remainingMs) || channel.remainingMs < 0) throw new RangeError('remainingMs must be finite and non-negative');
    if (!Number.isFinite(channel.totalDurationMs) || channel.totalDurationMs < 0) throw new RangeError('totalDurationMs must be finite and non-negative');
    this.channels.set(channel.id, channel);
  }

  unregisterChannel(id: string): void {
    this.channels.delete(id);
  }

  getChannel(id: string): ITimerChannel | undefined {
    return this.channels.get(id);
  }
}
