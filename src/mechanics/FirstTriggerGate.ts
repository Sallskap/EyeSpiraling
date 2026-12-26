export type MinigameTrigger = 'PINBALL_SCORE' | 'POOL_WIN' | 'POOL_LOSS' | 'CHESS_WIN' | 'CHESS_LOSS' | 'MINES_WIN';

/** Makes terminal outcomes deterministic when several minigames resolve in one simulation step. */
export class FirstTriggerGate {
  trigger: MinigameTrigger | null = null;
  claim(trigger: MinigameTrigger): boolean {
    if (this.trigger) return false;
    this.trigger = trigger;
    return true;
  }
  reset(): void { this.trigger = null; }
}
