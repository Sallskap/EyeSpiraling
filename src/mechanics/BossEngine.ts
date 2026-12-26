import { GAME_CONFIG } from '../config/GameConfig';
import { EventBus } from '../core/EventBus';
import type { ISeededRng } from '../core/Rng';
import { SeededRng } from '../core/Rng';
import type { IHazardModifier, IModifierRegistry } from '../modifiers/ModifierHooks';
import type { IRoundEffect } from './IRoundEffect';
import { BLIGHT_CATALOG } from '../modifiers/ModifierCatalog';
import { BOSS_BLUEPRINTS, CycleManager, PATRON_ORDER, VOLLEY_POOL, cycleSpec, type ActiveCycle, type CycleSpec, type InterventionSpec, type PatronId } from './BossBlueprint';
import type { DifficultyProfile } from '../config/GameConfig';

export type BossId = 'LILITH' | 'CTHULHU' | 'TECH' | 'HASTUR' | 'DAGON' | 'NYARLATHOTEP' | 'AZATHOTH';
export type BossPhase = 1 | 2 | 3;
export interface BossEncounter { boss: BossId; phase: BossPhase; }
export interface BossSnapshot extends BossEncounter { clearedIntruders: number; overdrive: boolean; passiveDrainPerSecond: number; forcedHazardPicksRemaining: number; patternIndex: number; activeCycles: readonly ActiveCycle[]; evictedCycles: readonly string[]; /** Patrons whose rules are live, and which phase of theirs. */ patrons: Readonly<Partial<Record<PatronId, 1 | 2>>>; }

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
  private readonly cooldowns = new Map<string, number>();
  private clockMs = 0;
  private lastSecondUsed = false;
  private azRotationRemainingMs = 5_000;
  private azRotationIndex = -1;
  private interventionRemainingMs = 1_000;
  private readonly difficultyProfile: DifficultyProfile;

  constructor(seed: string | number = 'boss', events = new EventBus(), registry?: IModifierRegistry, knownHazards: readonly string[] = [], homecoming = false, eligibleHazards?: () => readonly string[], difficultyProfile?: DifficultyProfile) {
    this.rng = new SeededRng(seed); this.events = events;
    this.homecoming = homecoming;
    this.difficultyProfile = difficultyProfile ?? (homecoming ? 'homecoming' : 'standard');
    this.knownHazards = knownHazards;
    this.eligibleHazards = eligibleHazards;
    this.registry = registry;
    this.events.on('BOSS_ACTION_TRIGGER', event => this.dispatchActionTrigger(event.trigger));
  }
  getEventBus(): EventBus { return this.events; }
  evictCycle(id: string): void {
    if (!this.cycleManager.evict(id)) return;
    if (this.encounter.boss !== 'AZATHOTH') this.chainFrom(id);
    this.publishCycles();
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
    this.cooldowns.clear(); this.clockMs = 0; this.lastSecondUsed = false;
    this.interventionRemainingMs = boss === 'AZATHOTH' ? 1_000 : 3_000;
    this.overdrive = this.shouldBeOverdrive();
    this.events.emit('PHASE_CHANGED', { phase: String(phase) });
    if (this.overdrive) this.events.emit('OVERDRIVE_STARTED', { source: boss });
    if (boss === 'NYARLATHOTEP' && phase === 2) this.events.emit('RANDOMIZE_INVENTORY', { cadenceMs: this.homecoming ? GAME_CONFIG.nyarlathotep.phaseTwoHomecomingShuffleMs : 0 });
    if (this.waitMs > 0) { this.interventionRemainingMs = Math.max(this.interventionRemainingMs, this.waitMs); this.waiting = true; this.publishCycles(); }
    else if (boss === 'AZATHOTH') this.rotateAzathothCycles(true);
    else this.applyBossCycles();
  }
  private waitMs = 0; private waiting = false; private halved = false; private toSkip = 0;
  /** Events: hold every rule back at first, halve the tricks, or swallow the first one. Set before the fight starts. */
  private pace = 1; private twoCycles = false; private longDays = false;
  /** Draevilth: tricks come sooner by this share, patrons open with two cycles, and midweek runs long. Set before the fight starts. */
  setSins(rules: { sooner?: number; twoCycles?: boolean; longDays?: boolean }): void { this.pace = 1 / (1 + (rules.sooner ?? 0)); this.twoCycles = !!rules.twoCycles; this.longDays = !!rules.longDays; }
  setEvents(rules: { waitMs?: number; halfTricks?: boolean; skipTricks?: number }): void { this.waitMs = rules.waitMs ?? 0; this.halved = !!rules.halfTricks; this.toSkip = rules.skipTricks ?? 0; }
  /** Lilith's own rule: every target and copy brings a temporary Blight, then every wave a permanent one (two in Homecoming). */
  onIntruderSpawned(primary = true): { temporaryHazards: readonly string[]; permanentHazards: readonly string[] } {
    const lilith = this.patrons().LoL ?? 0;
    const lilithPhaseOne = lilith === 1;
    const phaseTwoHazards = lilith === 2 && primary ? this.drawHazards(this.homecoming && this.encounter.boss === 'LILITH' ? 2 : 1) : [];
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
    return this.remainingMs;
  }
  /** `roundRemainingMs` keeps the boss on the ritual's own clock, which prompts and modifiers can move. */
  tick(deltaMs: number, patternCadenceScale = 1, roundRemainingMs?: number): void {
    if (deltaMs <= 0) return;
    this.clockMs += deltaMs;
    this.remainingMs = Math.max(0, roundRemainingMs ?? this.remainingMs - deltaMs);
    if (this.waiting && this.clockMs >= this.waitMs) { this.waiting = false; if (this.encounter.boss === 'AZATHOTH') this.rotateAzathothCycles(true); else this.applyBossCycles(); }
    const ended = this.cycleManager.tick(deltaMs);
    if (ended.length) {
      if (this.encounter.boss !== 'AZATHOTH') for (const cycle of ended) this.chainFrom(cycle.id);
      this.dispatchActionTrigger('cycle-end');
    }
    this.interventionRemainingMs -= deltaMs;
    while (this.interventionRemainingMs <= 0) {
      if (this.encounter.boss === 'AZATHOTH') {
        this.interventionRemainingMs += (this.encounter.phase === 3 ? 500 : 1_000) * (this.halved ? 2 : 1) * this.pace;
        for (let n = 0; n < (this.encounter.phase > 1 ? 2 : 1); n += 1) this.playFrom(VOLLEY_POOL);
      } else {
        // The rulebook gives lone patrons no rate; a trick every 5-8 s leaves room to answer each one.
        this.interventionRemainingMs += this.rng.int(5_000, 8_001) * (this.halved ? 2 : 1) * this.pace;
        this.playFrom(this.phaseSpec()?.interventions.filter(item => item.trigger === 'Random') ?? []);
      }
    }
    const shouldOverdrive = this.shouldBeOverdrive();
    if (shouldOverdrive !== this.overdrive) {
      this.overdrive = shouldOverdrive;
      this.events.emit(shouldOverdrive ? 'OVERDRIVE_STARTED' : 'OVERDRIVE_ENDED', { source: this.encounter.boss });
    }
    if (this.encounter.boss !== 'AZATHOTH' && this.encounter.phase === 1
      && this.remainingMs <= GAME_CONFIG.bossRound.phase2RemainingMs) this.setPhase(2);
    if (this.encounter.boss === 'AZATHOTH') {
      this.azRotationRemainingMs -= deltaMs;
      if (this.encounter.phase === 2 && this.azRotationRemainingMs <= 1_500) this.dispatchActionTrigger('closing');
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
      const reached = this.remainingMs > GAME_CONFIG.azathoth.phaseBoundariesRemainingMs[0] ? 1
        : this.remainingMs > GAME_CONFIG.azathoth.phaseBoundariesRemainingMs[1] ? 2 : 3;
      const phase = Math.max(reached, this.encounter.phase) as BossPhase; // Extra time never walks a phase back.
      if (phase !== this.encounter.phase) { this.azRotationIndex = -1; this.azRotationRemainingMs = phase === 2 ? 10_000 : 5_000; this.setPhase(phase); }
    }
    if (this.remainingMs <= 1_000 && this.remainingMs > 0 && !this.lastSecondUsed && (this.encounter.boss === 'NYARLATHOTEP' && this.encounter.phase === 2 || this.encounter.boss === 'AZATHOTH' && this.encounter.phase === 3)) {
      // One offer per fight: after a second lap, time simply runs out and the fight is won.
      this.lastSecondUsed = true;
      this.dispatchActionTrigger('last-second');
    }
    this.publishCycles();
  }
  snapshot(): BossSnapshot {
    const boss = this.encounter.boss;
    const passiveDrainPerSecond = boss === 'AZATHOTH' ? this.patrons().TB ? GAME_CONFIG.dagon.p1DrainPerSec : 0 : boss === 'DAGON'
      ? this.encounter.phase === 1 ? GAME_CONFIG.dagon.p1DrainPerSec : this.homecoming ? GAME_CONFIG.dagon.overdriveDrainPerSec : GAME_CONFIG.dagon.p2DrainPerSec
      : 0;
    const cycleSnapshot = this.cycleManager.snapshot();
    return { ...this.encounter, clearedIntruders: this.clearedIntruders, overdrive: this.overdrive, passiveDrainPerSecond, patternIndex: this.patternIndex,
      patrons: this.patrons(), activeCycles: cycleSnapshot.active, evictedCycles: cycleSnapshot.evicted,
      forcedHazardPicksRemaining: boss === 'NYARLATHOTEP' ? Math.max(0, GAME_CONFIG.nyarlathotep.forcedHazardPicks - this.clearedIntruders) : 0 };
  }
  private rotateAzathothCycles(initial: boolean): void {
    if (this.encounter.boss !== 'AZATHOTH') return;
    const phase = this.encounter.phase;
    this.azRotationIndex = initial ? 0 : (this.azRotationIndex + 1) % 6;
    if (phase === 3) {
      // Three cycles to open, then two more every 5 s, from every page of the rulebook.
      const roster = this.rng.shuffle(PATRON_ORDER.flatMap(patron => BOSS_BLUEPRINTS[patron].phases.flatMap(item => item.cycles)).filter(cycle => !this.cycleManager.has(cycle.id)));
      for (const cycle of roster.slice(0, initial ? 3 : 2)) this.injectCycle(cycle);
    } else for (const patron of this.azathothPatrons()) for (const cycle of BOSS_BLUEPRINTS[patron].phases[phase - 1]!.cycles) this.injectCycle(cycle);
    if (!initial) this.dispatchActionTrigger('rotate');
    const snap = this.cycleManager.snapshot();
    this.events.emit('AZATHOTH_CYCLES_CHANGED', { phase: String(phase), cycles: snap.active.map(c=>c.id), evicted: snap.evicted });
  }
  private setPhase(phase: BossPhase): void {
    // Azathoth's cycles always end on their own clocks, even across a phase.
    if (this.encounter.boss !== 'AZATHOTH') this.cycleManager.clear();
    this.encounter = { ...this.encounter, phase };
    this.events.emit('PHASE_CHANGED', { phase: String(phase) });
    this.dispatchActionTrigger('phase-transition');
    const shouldOverdrive = this.shouldBeOverdrive();
    if (shouldOverdrive !== this.overdrive) {
      this.overdrive = shouldOverdrive;
      this.events.emit(shouldOverdrive ? 'OVERDRIVE_STARTED' : 'OVERDRIVE_ENDED', { source: this.encounter.boss });
    }
    if (this.encounter.boss === 'NYARLATHOTEP' && phase === 2) this.events.emit('RANDOMIZE_INVENTORY', { cadenceMs: this.homecoming ? GAME_CONFIG.nyarlathotep.phaseTwoHomecomingShuffleMs : 0 });
    if (this.waiting) return;
    if (this.encounter.boss === 'AZATHOTH') this.rotateAzathothCycles(true); else this.applyBossCycles();
  }
  /** Overdrive belongs to Homecoming: its patrons' Phase 2, and Azathoth's Phase 3. A campaign boss only changes phase. */
  private shouldBeOverdrive(): boolean {
    return this.encounter.boss === 'AZATHOTH'
      ? this.encounter.phase === 3 && GAME_CONFIG.azathoth.phase3UsesBossOverdrives
      : this.homecoming && this.encounter.phase === 2;
  }
  private phaseSpec() { return BOSS_BLUEPRINTS[this.toPatronId(this.encounter.boss)].phases[this.encounter.phase - 1]; }
  private azathothPatrons(): readonly Exclude<PatronId, 'Azathoth'>[] {
    const count = this.encounter.phase === 1 ? 2 : this.encounter.phase === 2 ? 3 : 6;
    return Array.from({ length: count }, (_, offset) => PATRON_ORDER[(Math.max(0, this.azRotationIndex) + offset) % 6]!);
  }
  private patrons(): BossSnapshot['patrons'] {
    if (this.encounter.boss !== 'AZATHOTH') return { [this.toPatronId(this.encounter.boss)]: Math.min(2, this.encounter.phase) as 1 | 2 };
    return Object.fromEntries(this.azathothPatrons().map(patron => [patron, this.encounter.phase === 1 ? 1 : 2]));
  }
  private playFrom(pool: readonly InterventionSpec[]): void {
    const ready = pool.filter(item => this.isReady(item));
    if (ready.length) this.play(this.rng.pick(ready));
  }
  private isReady(item: InterventionSpec): boolean {
    return (this.cooldowns.get(item.id) ?? 0) <= this.clockMs && (!item.nightmareOnly || this.difficultyProfile === 'nightmare_insanity');
  }
  private play(item: InterventionSpec): void {
    // The cooldown starts first, so a trick that causes its own trigger cannot loop.
    this.cooldowns.set(item.id, this.clockMs + (item.cooldownMs ?? 0));
    if (this.toSkip > 0) { this.toSkip -= 1; return; }
    if (item.id === 'severed-thread') this.interventionRemainingMs = 0;
    this.events.emit('BOSS_INTERVENTION', { boss: this.encounter.boss, phase: this.encounter.phase, id: item.id === 'final-tithe' ? 'pay-to-win' : item.id, label: item.label, text: item.text });
  }
  private dispatchActionTrigger(trigger: string): void {
    for (const item of this.phaseSpec()?.interventions ?? []) if (item.trigger === trigger && this.isReady(item)) this.play(item);
  }
  private toPatronId(boss: BossId): PatronId { return ({ LILITH:'LoL', CTHULHU:'CoC', TECH:'ToT', HASTUR:'CoH', DAGON:'TB', NYARLATHOTEP:'NN', AZATHOTH:'Azathoth' } as const)[boss]; }
  /** A lone patron runs one cycle at a time and hands over by the rulebook's arrows. */
  private applyBossCycles(): void {
    const first = this.phaseSpec()?.cycles[0];
    if (first) this.injectCycle(first);
    const second = this.twoCycles && this.encounter.phase === 1 ? this.phaseSpec()?.cycles.find(cycle => cycle.id !== first?.id) : undefined;
    if (second) this.injectCycle(second);
    this.publishCycles();
  }
  private chainFrom(id: string): void {
    const next = cycleSpec(id)?.next ?? [];
    for (const candidate of this.rng.shuffle([...next, id].filter((item, index, all) => all.indexOf(item) === index && (item !== id || next.includes(id))))) {
      const spec = cycleSpec(candidate);
      if (spec && this.injectCycle(spec)) return;
    }
    const same = cycleSpec(id);
    if (same) this.injectCycle(same);
  }
  private injectCycle(spec: CycleSpec): boolean {
    if (this.longDays && ['tuesday', 'wednesday', 'thursday'].includes(spec.id)) spec = { ...spec, durationMs: spec.durationMs + 1_000, ...(spec.minMs ? { minMs: spec.minMs + 1_000 } : {}) };
    const low = spec.minMs ?? spec.durationMs;
    return this.cycleManager.inject(spec, this.encounter.phase, this.difficultyProfile, false, low < spec.durationMs ? this.rng.int(low, spec.durationMs + 1) : spec.durationMs);
  }
  private publishCycles(): void {
    const snapshot = this.cycleManager.snapshot();
    this.events.emit('BOSS_CYCLE_STATE', { active: snapshot.active.map(({ id, remainingMs, priority, pinned }) => ({ id, remainingMs, priority, pinned })), evicted: snapshot.evicted });
  }
}

export type HazardAction = IHazardModifier;
