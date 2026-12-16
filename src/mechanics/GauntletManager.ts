import { GAME_CONFIG } from '../config/GameConfig';
import { EventBus } from '../core/EventBus';
import type { IRoundEffect } from './IRoundEffect';

const STACK_ORDER = ['cult.fecundity', 'cult.girlyPop', 'cult.spotDifference', 'cult.oddOut', 'cult.pinball', 'cult.eyeEsp'] as const;
export type GauntletStep = 'READY' | 'ROUND' | 'TRANSITION' | 'AZATHOTH' | 'BAD_END' | 'TRUE_GOOD_END' | 'TRUE_BAD_END';
export interface GauntletSnapshot { round: number; step: GauntletStep; remainingMs: number; overdrive: boolean; activeEffectIds: readonly string[]; }

/** Six-round stacking gauntlet and final Azathoth/True Ending gates. */
export class GauntletManager {
  private round = 0;
  private step: GauntletStep = 'READY';
  private remainingMs: number = GAME_CONFIG.gauntlet.durationMs;
  private overdrive = false;
  private readonly events: EventBus;
  private readonly effects: ReadonlyMap<string, IRoundEffect>;

  constructor(effects: readonly IRoundEffect[] = STACK_ORDER.map((id, order) => ({ id, order })), events = new EventBus()) {
    this.effects = new Map(effects.map((effect) => [effect.id, effect]));
    this.events = events;
  }
  start(): GauntletSnapshot { return this.startAt(1); }
  startAt(round: number, startingTime: boolean | number = false): GauntletSnapshot {
    if (!Number.isInteger(round) || round < 1 || round > GAME_CONFIG.gauntlet.roundCount) {
      throw new RangeError(`Homecoming round must be between 1 and ${GAME_CONFIG.gauntlet.roundCount}`);
    }
    this.round = round;
    this.step = 'ROUND';
    this.remainingMs = typeof startingTime === 'number'
      ? Math.max(1, Math.min(GAME_CONFIG.gauntlet.durationMs, Math.round(startingTime)))
      : startingTime ? GAME_CONFIG.bossRound.phase2RemainingMs : GAME_CONFIG.gauntlet.durationMs;
    this.overdrive = this.remainingMs <= GAME_CONFIG.gauntlet.overdriveMs;
    if (this.overdrive) this.events.emit('OVERDRIVE_STARTED', { source: `GAUNTLET_ROUND_${this.round}` });
    return this.snapshot();
  }
  getActiveEffects(round = this.round): readonly IRoundEffect[] {
    const count = Math.max(0, Math.min(STACK_ORDER.length, round));
    return STACK_ORDER.slice(0, count).map((id) => this.effects.get(id)).filter((effect): effect is IRoundEffect => !!effect);
  }
  tick(deltaMs: number): void {
    if (this.step !== 'ROUND' || deltaMs <= 0) return;
    this.remainingMs = Math.max(0, this.remainingMs - deltaMs);
    const active = this.remainingMs <= GAME_CONFIG.gauntlet.overdriveMs;
    if (active !== this.overdrive) {
      this.overdrive = active;
      this.events.emit(active ? 'OVERDRIVE_STARTED' : 'OVERDRIVE_ENDED', { source: `GAUNTLET_ROUND_${this.round}` });
    }
  }
  finishRound(hearts: number): GauntletSnapshot {
    if (this.step !== 'ROUND') throw new Error(`Cannot finish gauntlet round while in ${this.step}`);
    if (hearts <= 0) {
      this.step = 'BAD_END';
      this.events.emit('ENDING_TRIGGERED', { ending: 'BAD_END_GAUNTLET' });
      return this.snapshot();
    }
    if (this.round === GAME_CONFIG.gauntlet.roundCount) { this.step = 'AZATHOTH'; this.overdrive = false; return this.snapshot(); }
    this.step = 'TRANSITION';
    return this.snapshot();
  }
  advance(): GauntletSnapshot {
    if (this.step !== 'TRANSITION') throw new Error(`Cannot advance gauntlet while in ${this.step}`);
    this.round += 1; this.step = 'ROUND'; this.resetRoundClock();
    return this.snapshot();
  }
  restartCurrentRound(): GauntletSnapshot {
    if (this.step === 'BAD_END') this.step = 'ROUND';
    if (this.step === 'TRANSITION') this.step = 'ROUND';
    if (this.step === 'ROUND') this.resetRoundClock();
    return this.snapshot();
  }
  restartAzathoth(): GauntletSnapshot {
    if (this.step === 'TRUE_GOOD_END' || this.step === 'TRUE_BAD_END') this.step = 'AZATHOTH';
    return this.snapshot();
  }
  finishAzathoth(hearts: number, defeated: boolean): GauntletSnapshot {
    if (this.step !== 'AZATHOTH') throw new Error(`Azathoth is not active (${this.step})`);
    if (hearts <= 0 || !defeated) return this.finishTrueBadEnd();
    this.step = 'TRUE_GOOD_END';
    this.events.emit('ENDING_TRIGGERED', { ending: 'TRUE_GOOD_END' });
    return this.snapshot();
  }
  snapshot(): GauntletSnapshot {
    return { round: this.round, step: this.step, remainingMs: this.remainingMs, overdrive: this.overdrive, activeEffectIds: this.getActiveEffects().map((effect) => effect.id) };
  }
  private resetRoundClock(): void { this.remainingMs = GAME_CONFIG.gauntlet.durationMs; this.overdrive = false; }
  private finishTrueBadEnd(): GauntletSnapshot {
    this.step = 'TRUE_BAD_END'; this.events.emit('ENDING_TRIGGERED', { ending: 'TRUE_BAD_END' }); return this.snapshot();
  }
}

export interface IGauntletManager { getActiveEffects(round: number): readonly IRoundEffect[]; }
