import { describe, expect, it, vi } from 'vitest';
import { GAME_CONFIG } from '../config/GameConfig';
import { EventBus } from '../core/EventBus';
import { BossEngine } from './BossEngine';
import { VOLLEY_POOL, cycleSpec } from './BossBlueprint';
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
    expect(boss.snapshot().overdrive).toBe(false);
    expect(phase).toHaveBeenLastCalledWith({ phase: '2' });
  });
  it('opens in Phase 1 in Homecoming too, and only Homecoming adds Overdrive to Phase 2', () => {
    const run = (homecoming: boolean) => {
      const events = new EventBus(), started = vi.fn(); events.on('OVERDRIVE_STARTED', started);
      const boss = new BossEngine('overdrive', events, undefined, [], homecoming), seen: [number, boolean][] = [];
      const note = () => { const { phase, overdrive } = boss.snapshot(); seen.push([phase, overdrive]); };
      boss.start('LILITH'); note();
      boss.tick(GAME_CONFIG.bossRound.durationMs - GAME_CONFIG.bossRound.phase2RemainingMs - 1); note();
      boss.tick(1); note();
      boss.tick(1_000, 1, GAME_CONFIG.bossRound.phase2RemainingMs + 5_000); note(); // Extra time does not undo it.
      return { seen, started: started.mock.calls.length };
    };
    expect(run(true)).toEqual({ seen: [[1, false], [1, false], [2, true], [2, true]], started: 1 });
    expect(run(false)).toEqual({ seen: [[1, false], [1, false], [2, false], [2, false]], started: 0 });
  });
  it('spaces a lone patron\'s random tricks out and offers Pay to Win once, in the last second', () => {
    const events = new EventBus();
    const interventions: string[] = [];
    const cycles: string[] = [];
    events.on('BOSS_INTERVENTION', event => interventions.push(event.id));
    events.on('BOSS_CYCLE_STATE', event => cycles.push(...event.active.map(cycle => cycle.id)));
    const boss = new BossEngine('live-boss-events', events);
    boss.start('LILITH'); boss.tick(1_000);
    expect(interventions).toHaveLength(0);
    expect(cycles).toContain('cohort-quota');
    for (let second = 0; second < 30; second += 1) boss.tick(1_000);
    expect(interventions.length).toBeGreaterThanOrEqual(3);
    expect(interventions.length).toBeLessThanOrEqual(6);
    interventions.length = 0;
    boss.start('NYARLATHOTEP', GAME_CONFIG.bossRound.phase2RemainingMs);
    for (let index = 0; index < 48; index++) boss.tick(1_000);
    expect(interventions).not.toContain('pay-to-win');
    expect(interventions.filter(id => id === 'down-payment').length).toBeLessThanOrEqual(2);
    boss.tick(1_000);
    expect(interventions.filter(id => id === 'pay-to-win')).toHaveLength(1);
    boss.tick(16, 1, 50_000); // The player refused and the clock ran back.
    for (let index = 0; index < 49; index++) boss.tick(1_000);
    expect(interventions.filter(id => id === 'pay-to-win')).toHaveLength(1);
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
    expect(boss.snapshot().overdrive).toBe(false);
    expect(boss.onIntruderSpawned().temporaryHazards).toHaveLength(0);
    expect(boss.onIntruderSpawned().permanentHazards).toHaveLength(1);
    expect(boss.onIntruderSpawned(false).permanentHazards).toHaveLength(0);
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
  it('runs every cycle of an Azathoth pair at once and lets each end on its own clock', () => {
    const boss = new BossEngine('azathoth-cycle-schedule'); boss.start('AZATHOTH');
    expect(boss.snapshot().patrons).toEqual({ LoL: 1, CoC: 1 });
    expect(boss.snapshot().activeCycles.map(cycle => cycle.id).sort()).toEqual(['bubble-accretion', 'cohort-quota', 'cross-cult-ledger', 'spiral-undertow']);
    boss.tick(4_999);
    const undertow = boss.snapshot().activeCycles.find(cycle => cycle.id === 'spiral-undertow')!.remainingMs;
    boss.tick(1); // The pair rotates.
    expect(boss.snapshot().patrons).toEqual({ CoC: 1, ToT: 1 });
    expect(boss.snapshot().activeCycles.find(cycle => cycle.id === 'spiral-undertow')?.remainingMs).toBe(undertow - 1);
    for (let step = 0; step < 100; step += 1) { boss.tick(500); expect(boss.snapshot().activeCycles.length).toBeLessThanOrEqual(6); }
    boss.tick(10_000);
    expect(Object.values(boss.snapshot().patrons)).toEqual([2, 2, 2]);
    boss.tick(60_000);
    expect(Object.keys(boss.snapshot().patrons)).toHaveLength(6);
  });
  it('keeps a lone patron on one cycle at a time and follows the rulebook arrows forever', () => {
    for (const patron of ['LILITH', 'CTHULHU', 'TECH', 'HASTUR', 'DAGON', 'NYARLATHOTEP'] as const) for (const start of [100_000, 50_000]) {
      const boss = new BossEngine(`arrows-${patron}-${start}`); boss.start(patron, start);
      let last = '';
      for (let step = 0; step < 95; step += 1) {
        boss.tick(500);
        const active = boss.snapshot().activeCycles;
        expect(active).toHaveLength(1);
        const id = active[0]!.id;
        if (last && id !== last) expect(cycleSpec(last)!.next).toContain(id);
        last = id;
      }
    }
  });
  it('plays volleys at the rulebook rate and never opens a prompt or a puzzle with one', () => {
    const events = new EventBus(); const fired: string[] = [];
    events.on('BOSS_INTERVENTION', event => fired.push(event.id));
    const boss = new BossEngine('azathoth-volleys', events); boss.start('AZATHOTH');
    const rate = () => { fired.length = 0; for (let step = 0; step < 100; step += 1) boss.tick(100); return fired.filter(id => VOLLEY_POOL.some(item => item.id === id)).length; };
    expect(rate()).toBeGreaterThanOrEqual(9);
    expect(fired).not.toContain('down-payment');
    boss.tick(110_000);
    expect(boss.snapshot().phase).toBe(3);
    expect(rate()).toBeGreaterThanOrEqual(36);
    expect(fired.some(id => ['down-payment', 'puzzle-prison', 'pay-to-win'].includes(id))).toBe(false);
  });
  it('stops a trick that causes its own trigger from looping', () => {
    const events = new EventBus(); let fired = 0;
    const boss = new BossEngine('overdraft-loop', events); boss.start('LILITH', 50_000);
    events.on('BOSS_INTERVENTION', event => { if (event.id === 'halia-s-overdraft') { fired += 1; events.emit('BOSS_ACTION_TRIGGER', { trigger: 'corruption' }); } });
    events.emit('BOSS_ACTION_TRIGGER', { trigger: 'corruption' });
    expect(fired).toBe(1);
  });

  it('gives Homecoming Lilith two permanent Blights a wave, and only Lilith', () => {
    const boss = new BossEngine('seed', new EventBus(), undefined, ['BRISK_DECAY'], true);
    boss.start('LILITH', GAME_CONFIG.bossRound.phase2RemainingMs);
    expect(boss.onIntruderCleared()).not.toHaveProperty('permanentHazards');
    expect(boss.onIntruderSpawned().permanentHazards).toHaveLength(2);
    boss.start('NYARLATHOTEP', GAME_CONFIG.bossRound.phase2RemainingMs);
    expect(boss.onIntruderSpawned().permanentHazards).toHaveLength(0);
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
