import { GAME_CONFIG } from '../config/GameConfig';
import { EventBus } from '../core/EventBus';
import type { ISeededRng } from '../core/Rng';
import { SeededRng } from '../core/Rng';
import type { IHazardModifier, IModifierRegistry } from '../modifiers/ModifierHooks';
import type { IRoundEffect } from './IRoundEffect';
import { BLIGHT_CATALOG } from '../modifiers/ModifierCatalog';
import { BOSS_BLUEPRINTS, CycleManager, type ActiveCycle, type PatronId } from './BossBlueprint';

export type BossId = 'LILITH' | 'CTHULHU' | 'TECH' | 'HASTUR' | 'DAGON' | 'NYARLATHOTEP' | 'AZATHOTH';
export type BossPhase = 1 | 2 | 3;
export interface BossEncounter { boss: BossId; phase: BossPhase; }
export interface BossSnapshot extends BossEncounter { clearedIntruders: number; overdrive: boolean; passiveDrainPerSecond: number; forcedHazardPicksRemaining: number; patternIndex: number; activeCycles: readonly ActiveCycle[]; evictedCycles: readonly string[]; }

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
  private readonly cycleManager = new CycleManager();
  private azRotationRemainingMs = 5_000;
  private azRotationIndex = -1;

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
    this.cycleManager.clear(); this.azRotationRemainingMs = 5_000; this.azRotationIndex = -1;
    this.overdrive = this.remainingMs <= GAME_CONFIG.gauntlet.overdriveMs;
    this.events.emit('PHASE_CHANGED', { phase: String(phase) });
    if (this.overdrive) this.events.emit('OVERDRIVE_STARTED', { source: boss });
    if (boss === 'NYARLATHOTEP' && phase === 2) this.events.emit('RANDOMIZE_INVENTORY', { cadenceMs: this.homecoming ? GAME_CONFIG.nyarlathotep.phaseTwoHomecomingShuffleMs : 0 });
    if (boss === 'AZATHOTH') this.rotateAzathothCycles(true);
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
    this.cycleManager.tick(deltaMs);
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
      this.azRotationRemainingMs -= deltaMs;
      while (this.azRotationRemainingMs <= 0) {
        this.azRotationRemainingMs += this.encounter.phase === 2 ? 10_000 : 5_000;
        this.rotateAzathothCycles(false);
      }
      const scale = Number.isFinite(patternCadenceScale) ? Math.max(.1, Math.min(1, patternCadenceScale)) : 1;
      this.patternRemainingMs -= deltaMs * scale;
      while (this.patternRemainingMs <= 0) {
        this.patternRemainingMs += 6_000;
        this.patternIndex = (this.patternIndex + 1) % 3;
        this.events.emit('BOSS_PATTERN_CHANGED', { boss: 'AZATHOTH', pattern: this.patternIndex });
      }
      const phase = this.remainingMs > GAME_CONFIG.azathoth.phaseBoundariesRemainingMs[0] ? 1
        : this.remainingMs > GAME_CONFIG.azathoth.phaseBoundariesRemainingMs[1] ? 2 : 3;
      if (phase !== this.encounter.phase) { this.setPhase(phase); this.azRotationIndex = -1; this.azRotationRemainingMs = phase === 2 ? 10_000 : 5_000; this.rotateAzathothCycles(true); }
    }
  }
  snapshot(): BossSnapshot {
    const boss = this.encounter.boss;
    const passiveDrainPerSecond = boss === 'DAGON'
      ? this.encounter.phase === 1 ? GAME_CONFIG.dagon.p1DrainPerSec : this.homecoming ? GAME_CONFIG.dagon.overdriveDrainPerSec : GAME_CONFIG.dagon.p2DrainPerSec
      : 0;
    const cycleSnapshot = boss === 'AZATHOTH' ? this.cycleManager.snapshot() : { active: [], evicted: [] };
    return { ...this.encounter, clearedIntruders: this.clearedIntruders, overdrive: this.overdrive, passiveDrainPerSecond, patternIndex: this.patternIndex,
      activeCycles: cycleSnapshot.active, evictedCycles: cycleSnapshot.evicted,
      forcedHazardPicksRemaining: boss === 'NYARLATHOTEP' ? Math.max(0, GAME_CONFIG.nyarlathotep.forcedHazardPicks - this.clearedIntruders) : 0 };
  }
  private rotateAzathothCycles(initial: boolean): void {
    if (this.encounter.boss !== 'AZATHOTH') return;
    const phase = this.encounter.phase;
    const count = phase === 1 ? 2 : phase === 2 ? 3 : 6;
    if (!initial) this.azRotationIndex = (this.azRotationIndex + 1) % 6;
    else this.azRotationIndex = 0;
    const selected = phase === 1
      ? [this.azRotationIndex % 6, (this.azRotationIndex + 1) % 6]
      : phase === 2 ? Array.from({length:3},(_,i)=>(this.azRotationIndex+i)%6) : Array.from({length:6},(_,i)=>i);
    const roster: PatronId[] = ['LoL','CoC','ToT','CoH','TB','NN'];
    const sourcePhase = phase === 1 ? 0 : 1;
    for (const index of selected.slice(0,count)) {
      for (const cycle of BOSS_BLUEPRINTS[roster[index]!]!.phases[sourcePhase]!.cycles) {
        this.cycleManager.inject(cycle, phase, 'standard', false);
      }
    }
    const snap = this.cycleManager.snapshot();
    this.events.emit('AZATHOTH_CYCLES_CHANGED', { phase: String(phase), cycles: snap.active.map(c=>c.id), evicted: snap.evicted });
  }
  private setPhase(phase: BossPhase): void {
    this.encounter = { ...this.encounter, phase };
    this.events.emit('PHASE_CHANGED', { phase: String(phase) });
    if (this.encounter.boss === 'NYARLATHOTEP' && phase === 2) this.events.emit('RANDOMIZE_INVENTORY', { cadenceMs: this.homecoming ? GAME_CONFIG.nyarlathotep.phaseTwoHomecomingShuffleMs : 0 });
  }
}

export type HazardAction = IHazardModifier;
