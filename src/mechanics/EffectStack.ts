import type { IRoundEffect } from './IRoundEffect';

/** Composition container; behavior is introduced with gameplay milestones. */
export class EffectStack {
  private effects: IRoundEffect[] = [];

  set(effects: readonly IRoundEffect[]): void {
    this.effects = [...effects].sort((a, b) => a.order - b.order);
  }

  list(): readonly IRoundEffect[] {
    return this.effects;
  }
}
