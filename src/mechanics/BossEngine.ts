import { GAME_CONFIG } from '../config/GameConfig';
import { EventBus } from '../core/EventBus';
import type { ISeededRng } from '../core/Rng';
import { SeededRng } from '../core/Rng';
import type { IHazardModifier, IModifierRegistry } from '../modifiers/ModifierHooks';
import type { IRoundEffect } from './IRoundEffect';
import { BLIGHT_CATALOG } from '../modifiers/ModifierCatalog';

export type BossId = 'LILITH' | 'CTHULHU' | 'TECH' | 'HASTUR' | 'DAGON' | 'NYARLATHOTEP' | 'AZATHOTH';
export type BossPhase = 1 | 2 | 3;
export interface BossEncounter { boss: BossId; phase: BossPhase; }
export interface BossSnapshot extends BossEncounter { clearedIntruders: number; overdrive: boolean; passiveDrainPerSecond: number; forcedHazardPicksRemaining: number; patternIndex: number; }

/** Implements shared phase timing and exposes boss actions through typed hooks/events. */
export class BossEngine implements IRoundEffect {
  readonly id = 'boss.encounter';
  readonly order = 500;
  private encounter: BossEncounter = { boss: 'LILITH', phase: 1 };
  private clearedIntruders = 0;
  private overdrive = false;
  private patternIndex = 0;
  private patternRemainingMs = 6_000;
  private remainingMs: number = GAME_CONFIG.bossRound.durationMs;
  private readonly rng: ISeededRng;
  private readonly events: EventBus;
  private readonly knownHazards: readonly string[];
  private readonly registry?: IModifierRegistry;
  private readonly eligibleHazards?: () => readonly string[];
  private readonly homecoming: boolean;

  constructor(seed: string | number = 'boss', events = new EventBus(), registry?: IModifierRegistry, knownHazards: readonly string[] = [], homecoming = false, eligibleHazards?: () => readonly string[]) {
    this.rng = new SeededRng(seed); this.events = events;
    this.homecoming = homecoming;
    this.knownHazards = knownHazards;
    this.eligibleHazards = eligibleHazards;
    this.registry = registry;
  }
  private drawHazard(excluded: readonly string[] = []): string | null {
    const source = this.eligibleHazards?.() ?? (this.knownHazards.length ? this.knownHazards : BLIGHT_CATALOG.map(item => item.id));
    const excludedIds = new Set(excluded);
    const pool = source.filter(id => !excludedIds.has(id) && (!this.registry || !!this.registry.getHazard(id)));
    return pool.length ? this.rng.pick(pool) : null;
  }
  private drawHazards(count: number): string[] {
    const selected: string[] = [];
    while (selected.length < count) {
      const next = this.drawHazard(selected) ?? (!this.eligibleHazards && selected.length ? this.drawHazard() : null);
      if (!next) break;
      selected.push(next);
    }
    return selected;
  }
  start(boss: BossId, initialRemainingMs?: number): void {
    const durationMs = boss === 'AZATHOTH' ? GAME_CONFIG.azathoth.durationMs : GAME_CONFIG.bossRound.durationMs;
    this.remainingMs = Math.max(0, Math.min(durationMs, initialRemainingMs ?? durationMs));
    const phase: BossPhase = boss !== 'AZATHOTH' && this.remainingMs <= GAME_CONFIG.bossRound.phase2RemainingMs ? 2 : 1;
    this.encounter = { boss, phase }; this.clearedIntruders = 0;
    this.patternIndex = 0; this.patternRemainingMs = 6_000;
    this.overdrive = this.remainingMs <= GAME_CONFIG.gauntlet.overdriveMs;
    this.events.emit('PHASE_CHANGED', { phase: String(phase) });
    if (this.overdrive) this.events.emit('OVERDRIVE_STARTED', { source: boss });
    if (boss === 'NYARLATHOTEP' && phase === 2) this.events.emit('RANDOMIZE_INVENTORY', { cadenceMs: this.homecoming ? GAME_CONFIG.nyarlathotep.phaseTwoHomecomingShuffleMs : 0 });
  }
  onIntruderSpawned(): { temporaryHazards: readonly string[]; permanentHazards: readonly string[] } {
    const lilithPhaseOne = this.encounter.boss === 'LILITH' && this.encounter.phase === 1;
    const phaseTwoHazards = (this.encounter.boss === 'LILITH' || this.homecoming) && this.encounter.phase === 2
      ? this.drawHazards(2) : [];
    return {
      temporaryHazards: lilithPhaseOne ? this.drawHazards(1) : [],
      permanentHazards: phaseTwoHazards,
    };
  }
  onIntruderCleared(): { forcedHazardPick: boolean } {
    this.clearedIntruders += 1;
    const forcedHazardPick = this.encounter.boss === 'NYARLATHOTEP' && this.encounter.phase === 1
      && this.clearedIntruders <= GAME_CONFIG.nyarlathotep.forcedHazardPicks;
    if (this.encounter.boss === 'DAGON' && this.encounter.phase === 1) this.events.emit('SFX', { id: 'boss.dagon.excisionBonus' });
    return { forcedHazardPick };
  }
  /** Instant minigame clears skip directly to the next timed phase when one remains. */
  advancePhaseForInstantClear(): number | null {
    const maximum: BossPhase = this.encounter.boss === 'AZATHOTH' ? 3 : 2;
    if (this.encounter.phase >= maximum) return null;
    const next = (this.encounter.phase + 1) as BossPhase;
    this.remainingMs = this.encounter.boss === 'AZATHOTH'
      ? GAME_CONFIG.azathoth.phaseBoundariesRemainingMs[next - 2]!
      : GAME_CONFIG.bossRound.phase2RemainingMs;
    this.setPhase(next);
    const shouldOverdrive = this.encounter.boss === 'AZATHOTH'
      ? next === 3 && GAME_CONFIG.azathoth.phase3UsesBossOverdrives && this.remainingMs <= GAME_CONFIG.bossRound.phase2RemainingMs
      : this.remainingMs <= GAME_CONFIG.gauntlet.overdriveMs;
    if (shouldOverdrive !== this.overdrive) {
      this.overdrive = shouldOverdrive;
      this.events.emit(shouldOverdrive ? 'OVERDRIVE_STARTED' : 'OVERDRIVE_ENDED', { source: this.encounter.boss });
    }
    return this.remainingMs;
  }
  tick(deltaMs: number, patternCadenceScale = 1): void {
    if (deltaMs <= 0) return;
    this.remainingMs = Math.max(0, this.remainingMs - deltaMs);
    const shouldOverdrive = this.encounter.boss === 'AZATHOTH'
      ? this.encounter.phase === 3 && GAME_CONFIG.azathoth.phase3UsesBossOverdrives
        && this.remainingMs <= GAME_CONFIG.bossRound.phase2RemainingMs
      : this.remainingMs <= GAME_CONFIG.gauntlet.overdriveMs;
    if (shouldOverdrive !== this.overdrive) {
      this.overdrive = shouldOverdrive;
      this.events.emit(shouldOverdrive ? 'OVERDRIVE_STARTED' : 'OVERDRIVE_ENDED', { source: this.encounter.boss });
    }
    if (this.encounter.boss !== 'AZATHOTH' && this.encounter.phase === 1
      && this.remainingMs <= GAME_CONFIG.bossRound.phase2RemainingMs) this.setPhase(2);
    if (this.encounter.boss === 'AZATHOTH') {
      const scale = Number.isFinite(patternCadenceScale) ? Math.max(.1, Math.min(1, patternCadenceScale)) : 1;
      this.patternRemainingMs -= deltaMs * scale;
      while (this.patternRemainingMs <= 0) {
        this.patternRemainingMs += 6_000;
        this.patternIndex = (this.patternIndex + 1) % 3;
        this.events.emit('BOSS_PATTERN_CHANGED', { boss: 'AZATHOTH', pattern: this.patternIndex });
      }
      const phase = this.remainingMs > GAME_CONFIG.azathoth.phaseBoundariesRemainingMs[0] ? 1
        : this.remainingMs > GAME_CONFIG.azathoth.phaseBoundariesRemainingMs[1] ? 2 : 3;
      if (phase !== this.encounter.phase) this.setPhase(phase);
    }
  }
  snapshot(): BossSnapshot {
    const boss = this.encounter.boss;
    const passiveDrainPerSecond = boss === 'DAGON'
      ? this.encounter.phase === 1 ? GAME_CONFIG.dagon.p1DrainPerSec : this.homecoming ? GAME_CONFIG.dagon.overdriveDrainPerSec : GAME_CONFIG.dagon.p2DrainPerSec
      : 0;
    return { ...this.encounter, clearedIntruders: this.clearedIntruders, overdrive: this.overdrive, passiveDrainPerSecond, patternIndex: this.patternIndex,
      forcedHazardPicksRemaining: boss === 'NYARLATHOTEP' ? Math.max(0, GAME_CONFIG.nyarlathotep.forcedHazardPicks - this.clearedIntruders) : 0 };
  }
  private setPhase(phase: BossPhase): void {
    this.encounter = { ...this.encounter, phase };
    this.events.emit('PHASE_CHANGED', { phase: String(phase) });
    if (this.encounter.boss === 'NYARLATHOTEP' && phase === 2) this.events.emit('RANDOMIZE_INVENTORY', { cadenceMs: this.homecoming ? GAME_CONFIG.nyarlathotep.phaseTwoHomecomingShuffleMs : 0 });
  }
}

export type HazardAction = IHazardModifier;
