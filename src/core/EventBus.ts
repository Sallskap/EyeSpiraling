export interface GameEventMap {
  TARGET_SPAWNED: { entityId: string; slotId?: string; hexcode?: string };
  TARGET_EXCISED: { entityId: string };
  TARGET_EXPIRED: { entityId: string };
  AMBIENT_CLICKED: { entityId: string };
  SOUL_AWARDED: { amount: number; awardGroupId?: string };
  SOUL_REVOKED: { amount: number; awardGroupId: string };
  HEART_LOST: { remaining: number; amount?: number };
  HEART_RESTORED: { remaining: number; amount?: number };
  CORRUPTION_ADDED: { amount: number; total: number };
  CORRUPTION_HEALED: { amount: number; total: number };
  ROUND_STARTED: { round: number };
  ROUND_ENDED: { round: number };
  PHASE_CHANGED: { phase: string };
  BOSS_PATTERN_CHANGED: { boss: string; pattern: number };
  AZATHOTH_CYCLES_CHANGED: { phase: string; cycles: readonly string[]; evicted: readonly string[] };
  BOSS_INTERVENTION: { boss: string; phase: number; id: string; label: string; specStatus?: 'specified' | 'derived-baseline' };
  BOSS_CYCLE_STATE: { active: readonly { id: string; remainingMs: number; priority: number; pinned: boolean }[]; evicted: readonly string[] };
  BOSS_ACTION_TRIGGER: { trigger: string; entityId?: string };
  RANDOMIZE_INVENTORY: { cadenceMs: number };
  OVERDRIVE_STARTED: { source: string };
  OVERDRIVE_ENDED: { source: string };
  DRAFT_OPENED: { picks: number };
  DRAFT_PICKED: { modifierId: string };
  SHOP_RESET: { reason: string };
  ENDING_TRIGGERED: { ending: string };
  SFX: { id: string };
  SYNERGY_HOOK: { synergyId: string; hook: string; groupStack: number; entityId?: string };
}

export interface IEventBus<Events extends object = GameEventMap> {
  on<K extends keyof Events>(event: K, listener: (payload: Events[K]) => void): () => void;
  emit<K extends keyof Events>(event: K, payload: Events[K]): void;
}

type Listener = (payload: unknown) => void;

/** Synchronous typed pub/sub; listener mutations take effect after the current emit. */
export class EventBus<Events extends object = GameEventMap> implements IEventBus<Events> {
  private readonly listeners = new Map<keyof Events, Set<Listener>>();

  on<K extends keyof Events>(event: K, listener: (payload: Events[K]) => void): () => void {
    let bucket = this.listeners.get(event);
    if (!bucket) {
      bucket = new Set();
      this.listeners.set(event, bucket);
    }
    const wrapped: Listener = (payload) => listener(payload as Events[K]);
    bucket.add(wrapped);
    return () => {
      bucket?.delete(wrapped);
      if (bucket?.size === 0) this.listeners.delete(event);
    };
  }

  emit<K extends keyof Events>(event: K, payload: Events[K]): void {
    const bucket = this.listeners.get(event);
    if (!bucket) return;
    for (const listener of [...bucket]) listener(payload);
  }

  clear(): void {
    this.listeners.clear();
  }
}
