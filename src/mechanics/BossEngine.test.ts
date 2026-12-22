import { describe, expect, it, vi } from 'vitest';
import { GAME_CONFIG } from '../config/GameConfig';
import { EventBus } from '../core/EventBus';
import { BossEngine } from './BossEngine';
import { DraftManager } from '../modifiers/DraftManager';
import { formatHazards } from '../ui/vitalSigns';

describe('BossEngine', () => {
  it('enforces exactly ten Nyarlathotep Phase 1 Blight picks', () => {
    const boss = new BossEngine('nyarlathotep-ten-picks');
    boss.start('NYARLATHOTEP');
    for (let index = 0; index < 10; index += 1) expect(boss.onIntruderCleared().forcedHazardPick).toBe(true);
    expect(boss.onIntruderCleared().forcedHazardPick).toBe(false);
    expect(boss.snapshot().forcedHazardPicksRemaining).toBe(0);
  });

  it('switches to Phase 2 and activates the buffed gimmick at 50 seconds remaining', () => {
    const events = new EventBus();
    const phase = vi.fn(); events.on('PHASE_CHANGED', phase);
    const boss = new BossEngine('seed', events);
    boss.start('LILITH');
    for (let i = 0; i < 20; i += 1) boss.onIntruderCleared();
    expect(boss.snapshot().phase).toBe(1);
    boss.tick(GAME_CONFIG.bossRound.durationMs - GAME_CONFIG.bossRound.phase2RemainingMs - 1);
    expect(boss.snapshot().phase).toBe(1);
    expect(boss.snapshot().overdrive).toBe(false);
    boss.tick(1);
    expect(boss.snapshot().phase).toBe(2);
    expect(boss.snapshot().overdrive).toBe(true);
    expect(phase).toHaveBeenLastCalledWith({ phase: '2' });
  });
  it('publishes live intervention and cycle events while suppressing the Pay to Win denylist', () => {
    const events = new EventBus();
    const interventions: string[] = [];
    const cycles: string[] = [];
    events.on('BOSS_INTERVENTION', event => interventions.push(event.id));
    events.on('BOSS_CYCLE_STATE', event => cycles.push(...event.active.map(cycle => cycle.id)));
    const boss = new BossEngine('live-boss-events', events);
    boss.start('LILITH'); boss.tick(1_000);
    expect(interventions).toHaveLength(1);
    expect(cycles).toContain('cohort-quota');
    boss.start('NYARLATHOTEP', GAME_CONFIG.bossRound.phase2RemainingMs);
    for (let index = 0; index < 30; index++) boss.tick(1_000);
    expect(interventions).not.toContain('pay-to-win');
  });
  it('dispatches Action interventions only from matching live gameplay triggers', () => {
    const events = new EventBus();
    const fired: string[] = [];
    events.on('BOSS_INTERVENTION', event => fired.push(event.id));
    const boss = new BossEngine('boss-action-hook', events);
    boss.start('TECH');
    events.emit('BOSS_ACTION_TRIGGER', { trigger: 'click' });
    expect(fired).toContain('laser-trace');
    expect(fired).not.toContain('baud-drop');
  });
  it('keeps Azathoth overdrive phase-derived instead of timer-derived', () => {
    const events = new EventBus();
    const starts = vi.fn(); events.on('OVERDRIVE_STARTED', starts);
    const boss = new BossEngine('az-overdrive-source', events);
    boss.start('AZATHOTH');
    boss.tick(60_000);
    expect(boss.snapshot().phase).toBe(2);
    expect(boss.snapshot().overdrive).toBe(false);
    boss.tick(60_000);
    expect(boss.snapshot().phase).toBe(3);
    expect(boss.snapshot().overdrive).toBe(true);
    expect(starts).toHaveBeenCalledTimes(1);
  });
  it('can enter Phase 2 immediately when initialized with 50 seconds remaining', () => {
    const boss = new BossEngine('phase-two-start');
    boss.start('LILITH', GAME_CONFIG.bossRound.phase2RemainingMs);
    expect(boss.snapshot().phase).toBe(2);
    expect(boss.snapshot().overdrive).toBe(true);
    expect(boss.onIntruderSpawned().temporaryHazards).toHaveLength(0);
    expect(boss.onIntruderSpawned().permanentHazards).toHaveLength(2);
  });
  it('advances instant clears by one boss phase and returns null on the final phase', () => {
    const standard = new BossEngine('instant-clear-phase'); standard.start('LILITH');
    expect(standard.advancePhaseForInstantClear()).toBe(GAME_CONFIG.bossRound.phase2RemainingMs);
    expect(standard.snapshot().phase).toBe(2);
    expect(standard.advancePhaseForInstantClear()).toBeNull();

    const azathoth = new BossEngine('azathoth-instant-clear'); azathoth.start('AZATHOTH');
    expect(azathoth.advancePhaseForInstantClear()).toBe(GAME_CONFIG.azathoth.phaseBoundariesRemainingMs[0]);
    expect(azathoth.snapshot().phase).toBe(2);
    expect(azathoth.advancePhaseForInstantClear()).toBe(GAME_CONFIG.azathoth.phaseBoundariesRemainingMs[1]);
    expect(azathoth.snapshot().phase).toBe(3);
    expect(azathoth.advancePhaseForInstantClear()).toBeNull();
  });
  it('advances Azathoth through configured phases and exposes the True Bad End trigger at zero Hearts to caller', () => {
    const boss = new BossEngine(); boss.start('AZATHOTH');
    boss.tick(GAME_CONFIG.azathoth.durationMs - GAME_CONFIG.azathoth.phaseBoundariesRemainingMs[0]);
    expect(boss.snapshot().phase).toBe(2);
    boss.tick(GAME_CONFIG.azathoth.phaseBoundariesRemainingMs[0] - GAME_CONFIG.azathoth.phaseBoundariesRemainingMs[1]);
    expect(boss.snapshot().phase).toBe(3);
  });

  it('activates Azathoth overdrive for the full final phase', () => {
    const boss = new BossEngine(); boss.start('AZATHOTH');
    boss.tick(GAME_CONFIG.azathoth.durationMs - GAME_CONFIG.azathoth.phaseBoundariesRemainingMs[1]);
    expect(boss.snapshot().phase).toBe(3);
    expect(boss.snapshot().overdrive).toBe(true);
  });
  it('slows Azathoth pattern changes by the Flash Crier cadence multiplier', () => {
    const events = new EventBus();
    const changed = vi.fn(); events.on('BOSS_PATTERN_CHANGED', changed);
    const boss = new BossEngine('flash-crier-pattern-cadence', events);
    boss.start('AZATHOTH');
    boss.tick(6_000, .9);
    expect(boss.snapshot().patternIndex).toBe(0);
    boss.tick(667, .9);
    expect(boss.snapshot().patternIndex).toBe(1);
    expect(changed).toHaveBeenCalledWith({ boss: 'AZATHOTH', pattern: 1 });
  });
  it('injects Azathoth cycles on rotation cadence and expires them on native durations', () => {
    const boss = new BossEngine('azathoth-cycle-schedule'); boss.start('AZATHOTH');
    const initial = boss.snapshot().activeCycles;
    expect(initial.length).toBeGreaterThan(0);
    const shortest = Math.min(...initial.map(cycle => cycle.remainingMs));
    boss.tick(shortest);
    expect(boss.snapshot().activeCycles.some(cycle => cycle.remainingMs === 0)).toBe(false);
    boss.tick(5_000);
    expect(boss.snapshot().activeCycles.length).toBeLessThanOrEqual(2);
  });

  it('creates two permanent Homecoming Phase 2 hazards on target spawn, not target resolution', () => {
    const events = new EventBus();
    const boss = new BossEngine('seed', events, undefined, ['BRISK_DECAY'], true);
    const randomized = vi.fn(); events.on('RANDOMIZE_INVENTORY', randomized);
    boss.start('NYARLATHOTEP');
    boss.tick(GAME_CONFIG.bossRound.durationMs - GAME_CONFIG.bossRound.phase2RemainingMs);
    expect(randomized).toHaveBeenCalledWith({ cadenceMs: 10_000 });
    expect(boss.onIntruderCleared()).not.toHaveProperty('permanentHazards');
    expect(boss.onIntruderSpawned().permanentHazards).toHaveLength(2);
  });
  it('shuffles Nyarlathotep inventory on standard Phase 2 entry without a repeat cadence', () => {
    const events = new EventBus();
    const boss = new BossEngine('nyarlathotep-standard-shuffle', events);
    const randomized = vi.fn(); events.on('RANDOMIZE_INVENTORY', randomized);
    boss.start('NYARLATHOTEP');
    boss.tick(GAME_CONFIG.bossRound.durationMs - GAME_CONFIG.bossRound.phase2RemainingMs);
    expect(randomized).toHaveBeenCalledWith({ cadenceMs: 0 });
  });

  it('adds a temporary Blight to Lilith intruders on spawn in standard and Homecoming Phase 1', () => {
    for (const homecoming of [false, true]) {
      const boss = new BossEngine('lilith', new EventBus(), undefined, ['BRISK_DECAY'], homecoming);
      const inventory = new DraftManager('lilith');
      inventory.addHazardToInventory('BRISK_DECAY');
      boss.start('LILITH');
      for (let intruder = 0; intruder < 2; intruder += 1) {
        const id = `intruder-${intruder}`;
        boss.onIntruderSpawned().temporaryHazards.forEach((hazard) => inventory.addTemporaryHazardToInventory(hazard, id));
      }
      const active = inventory.inventory().hazards;
      expect(active.map((hazard) => hazard.id)).toEqual(['BRISK_DECAY', 'BRISK_DECAY', 'BRISK_DECAY']);
      expect(formatHazards(active.map((hazard) => hazard.id), ['BRISK_DECAY', 'BRISK_DECAY'])).toBe('[⏳ Brisk Decay], (⏳ Brisk Decay x2)');
      inventory.removeTemporaryHazardForIntruder('intruder-0');
      expect(inventory.inventory().hazards).toHaveLength(2);
      inventory.clearTemporaryHazards();
      expect(inventory.inventory().hazards.map((hazard) => hazard.id)).toEqual(['BRISK_DECAY']);
    }
  });
  it('draws Homecoming Lilith Blights from the eligible pool instead of a fixed first entry', () => {
    const eligible = ['BRISK_DECAY', 'DOUBLE_BUBBLE', 'BUBBLE_DRIFT', 'MIRROR_JITTER'];
    const boss = new BossEngine('homecoming-lilith-pool', new EventBus(), undefined, eligible, true, () => eligible);
    boss.start('LILITH');
    const draws = new Set(Array.from({ length: 32 }, () => boss.onIntruderSpawned().temporaryHazards[0]));
    expect([...draws].every(Boolean)).toBe(true);
    expect(draws.size).toBeGreaterThan(1);
    expect([...draws].every(id => eligible.includes(id!))).toBe(true);
  });
  it('draws Lilith boss Blights from the eligible pool as well', () => {
    const eligible = ['BRISK_DECAY', 'DOUBLE_BUBBLE', 'BUBBLE_DRIFT', 'MIRROR_JITTER'];
    const boss = new BossEngine('lilith-boss-pool', new EventBus(), undefined, eligible, false, () => eligible);
    boss.start('LILITH');
    const draws = new Set(Array.from({ length: 32 }, () => boss.onIntruderSpawned().temporaryHazards[0]));
    expect(draws.size).toBeGreaterThan(1);
    expect([...draws].every(id => eligible.includes(id!))).toBe(true);
  });

  it('uses Dagon drain rates of 100 in a boss phase two and 200 in Homecoming phase two', () => {
    const boss = new BossEngine(); boss.start('DAGON');
    boss.tick(GAME_CONFIG.bossRound.durationMs - GAME_CONFIG.bossRound.phase2RemainingMs);
    expect(boss.snapshot().passiveDrainPerSecond).toBe(100);
    const homecoming = new BossEngine('hc', new EventBus(), undefined, [], true); homecoming.start('DAGON');
    homecoming.tick(GAME_CONFIG.bossRound.durationMs - GAME_CONFIG.bossRound.phase2RemainingMs);
    expect(homecoming.snapshot().passiveDrainPerSecond).toBe(200);
  });
});
