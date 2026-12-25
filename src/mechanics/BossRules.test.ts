import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RoundEngine, type CultId, type RoundEngineOptions } from '../core/RoundEngine';
import { EventBus } from '../core/EventBus';
import type { EmojiEntity } from '../data/emoji_taxonomy';
import { MODIFIER_REGISTRY } from '../modifiers/ModifierCatalog';
import { DraftManager } from '../modifiers/DraftManager';
import { BOSS_BLUEPRINTS, PATRON_ORDER, type PatronId } from './BossBlueprint';
import { BossEngine } from './BossEngine';
import { BOSS_TRIM_SHARE, MORSE_HELLO_WORLD, MORSE_UNIT_MS, type BossInventoryAction, type BossRulesState } from './BossRules';

const catalog = JSON.parse(readFileSync(new URL('../../public/data/emoji_catalog.json', import.meta.url), 'utf8')) as EmojiEntity[];
const modifiers = (...ids: string[]) => ids.map(id => ({ modifier: MODIFIER_REGISTRY.getBoon(id) ?? MODIFIER_REGISTRY.getHazard(id)! }));
function arena(cycles: string[], patrons: BossRulesState['patrons'] = {}, options: RoundEngineOptions = {}, cult: CultId = 'BROTHERHOOD') {
  const actions: BossInventoryAction[] = [], triggers: string[] = [];
  const events = new EventBus();
  events.on('BOSS_ACTION_TRIGGER', event => triggers.push(event.trigger));
  const engine = new RoundEngine(catalog, `boss-${cycles.join('-')}`, { eventBus: events, cultStack: [cult], onBossInventory: action => { actions.push(action); return 1; }, ...options });
  engine.setBossCycleState(cycles, false, { patrons });
  engine.startRound(900, 600, cult);
  const run = (ms: number) => { for (let left = ms; left > 0; left -= 16) engine.tick(16); };
  const target = () => engine.snapshot().target!;
  const hit = (entity = target()) => { engine.pointerDown(entity.x, entity.y); if (!engine.pointerUp(entity.x, entity.y)) engine.clickAt(entity.x, entity.y); };
  /** Empty air, clear of every hitbox. */
  const air = () => { for (let x = 30; x < 900; x += 17) for (let y = 30; y < 600; y += 17) if (engine.snapshot().ambient.concat(engine.snapshot().targets).every(entity => Math.max(Math.abs(entity.x - x), Math.abs(entity.y - y)) > 60)) return { x, y }; return { x: -50, y: -50 }; };
  return { engine, actions, triggers, run, target, hit, air };
}

describe('Lilith', () => {
  it('Cohort Quota Check grows the next wave after a fast clear and forgets it when the cycle ends', () => {
    const { engine, hit } = arena(['cohort-quota']);
    expect(engine.snapshot().targets).toHaveLength(1);
    hit();
    expect(engine.snapshot().targets).toHaveLength(2);
    engine.setBossCycleState([], false, { patrons: {} });
    for (const entity of engine.snapshot().targets) hit(entity);
    expect(engine.snapshot().targets).toHaveLength(1);
  });
  it('Cross-Cult Ledger lends a Blight per target click and a Boon per misclick, never Lilith\'s', () => {
    const { engine, actions, hit, air } = arena(['cross-cult-ledger']);
    hit();
    expect(actions.at(-1)).toMatchObject({ kind: 'temp-blight', notFrom: 'Lilith' });
    const empty = air(); engine.clickAt(empty.x, empty.y);
    expect(actions.at(-1)).toMatchObject({ kind: 'temp-boon', notFrom: 'Lilith' });
  });
  it('Ambient Spill adds five short-lived ambients to any click', () => {
    const { engine, air } = arena(['ambient-spill']);
    const before = engine.snapshot().ambient.length, empty = air();
    engine.clickAt(empty.x, empty.y);
    expect(engine.snapshot().ambient.length).toBe(before + 5);
  });
  it('Tithe Conversion turns half your Boons into Blights, strips on hits and adds on misses', () => {
    const { engine, actions, hit, air } = arena(['tithe-conversion'], {}, { modifiers: modifiers('SOUL_TITHE', 'SOUL_TITHE', 'SOUL_LEDGER') });
    expect(actions[0]).toMatchObject({ kind: 'temp-blight', count: 2 });
    hit(); expect(actions.at(-1)).toEqual({ kind: 'strip-blight', count: 1 });
    const empty = air(); engine.clickAt(empty.x, empty.y);
    expect(actions.at(-1)).toEqual({ kind: 'permanent-blight', count: 1 });
  });
});

describe('Cthulhu', () => {
  it('Bubble Accretion adds a real layer every second', () => {
    const { engine, hit, run, target } = arena(['bubble-accretion']);
    run(2_100);
    const id = target().id;
    expect(target().fx?.layers).toBe(2);
    hit(); hit();
    expect(target().id).toBe(id);
    hit();
    expect(engine.snapshot().target?.id).not.toBe(id);
  });
  it('Spiral Undertow turns the field and keeps every emoji whole inside it', () => {
    const { engine, run, target } = arena(['spiral-undertow']);
    let last = { ...target() }, moved = 0, jumps = 0; const was = new Map<string, { x: number; y: number; at: number }>(), again: number[] = [];
    for (let step = 0; step < 900; step += 1) {
      run(16); const shot = engine.snapshot();
      for (const entity of shot.targets.concat(shot.ambient)) { const half = entity.size * entity.visualScale / 2 - .01; expect(Math.min(entity.x - half, entity.y - half, 900 - half - entity.x, 600 - half - entity.y)).toBeGreaterThanOrEqual(0); }
      for (const entity of shot.targets.concat(shot.ambient)) {
        const old = was.get(entity.id), far = !!old && (Math.abs(entity.x - old.x) > 450 || Math.abs(entity.y - old.y) > 300);
        if (far) { jumps += 1; if (old.at) again.push(step - old.at); }
        was.set(entity.id, { x: entity.x, y: entity.y, at: far ? step : old?.at ?? 0 });
      }
      if (target().id === last.id) moved += Math.hypot(target().x - last.x, target().y - last.y);
      last = { ...target() };
    }
    expect(moved).toBeGreaterThan(200);
    // Out one side and in at the other, and never straight back.
    expect(jumps).toBeGreaterThan(3); expect(Math.min(...again, 99)).toBeGreaterThan(10);
  });
  it('sweeps and squids leave coral that grabs a Heart, then costs one', () => {
    for (const cycle of ['tidal-sweep', 'peppering-squids']) {
      const { engine, run, triggers } = arena([cycle]);
      const touch = () => { for (let step = 0; step < 400; step += 1) { engine.tick(16); const line = engine.snapshot().boss!.coral.find(item => !item.telegraphing); if (line) { engine.clickAt((line.x1 + line.x2) / 2, (line.y1 + line.y2) / 2); return; } } throw new Error('no coral'); };
      touch(); expect(engine.snapshot().heartTentacled).toBe(true); expect(triggers).toContain('coral');
      const hearts = engine.snapshot().hearts;
      touch(); expect(engine.snapshot().hearts).toBeLessThanOrEqual(hearts - 1);
      run(16);
    }
  });
  it('Held Pressure needs the press to last, and shows its ring before you start', () => {
    const { engine, run } = arena(['held-pressure', 'inverted-spotlight']);
    const held = engine.snapshot().targets.find(entity => entity.holdProgress);
    if (!held) throw new Error('seed gave no held target');
    engine.clickAt(held.x, held.y);
    expect(engine.snapshot().targets.some(entity => entity.id === held.id)).toBe(true);
    engine.pointerDown(held.x, held.y); run(held.holdProgress!.requiredMs + 32);
    expect(engine.snapshot().targets.some(entity => entity.id === held.id)).toBe(false);
  });
});

describe('the God-Machine', () => {
  it('fits one whole HELLO WORLD into Scan Strobe', () => expect(MORSE_HELLO_WORLD.length * MORSE_UNIT_MS).toBeLessThanOrEqual(8_000));
  it('The Sun warns for a second, then speeds up through more than a full turn', () => {
    const { engine, run } = arena(['the-sun']);
    run(900); expect(engine.snapshot().boss!.sun).toMatchObject({ telegraphing: true, angle: 0 });
    run(4_000); const half = engine.snapshot().boss!.sun!.angle;
    run(7_000); expect(engine.snapshot().boss!.sun!.angle).toBeGreaterThan(Math.PI * 2);
    expect(engine.snapshot().boss!.sun!.angle).toBeGreaterThan(half * 2);
  });
  it('Pin Cycle splits the field, pins the cursor, and opens a sector with a swipe', () => {
    const { engine, run } = arena(['pin-cycle']);
    expect(engine.snapshot().quadrantSplit).toBe(true);
    let sector = null as { index: number } | null, pinned = false;
    for (let step = 0; step < 400 && !(sector && pinned); step += 1) { engine.tick(16); sector ??= engine.snapshot().boss!.sector; pinned ||= engine.snapshot().cursorLocked; }
    expect(pinned).toBe(true);
    while (!engine.snapshot().boss!.sector || engine.snapshot().cursorLocked) run(16);
    const index = engine.snapshot().boss!.sector!.index, left = index % 2 ? 450 : 0, y = (index >= 2 ? 300 : 0) + 150;
    engine.pointerDown(left + 90, y); engine.pointerMove(left + 360, y);
    expect(engine.pointerUp(left + 360, y)).toBe(true);
    expect(engine.snapshot().boss!.sector).toBeNull();
    engine.setBossCycleState([], false, { patrons: {} });
    expect(engine.snapshot().quadrantSplit).toBe(false);
  });
  it('Clock Skew bends the clock without ending it early on its own', () => {
    const { engine, run } = arena(['clock-skew']);
    const before = engine.snapshot().targetRemainingMs; run(1_600);
    const spent = before - engine.snapshot().targetRemainingMs;
    expect(spent).toBeGreaterThan(700); expect(spent).toBeLessThan(2_500); expect(Math.abs(spent - 1_600)).toBeGreaterThan(20);
  });
});

describe('Hastur', () => {
  it('Inverted Spotlight shows three outliers, flips the one you hover, and punishes another', () => {
    const { engine, run, triggers } = arena(['inverted-spotlight'], { CoH: 1 }, {}, 'HASTUR');
    expect(engine.snapshot().targets).toHaveLength(3);
    const [first, second] = engine.snapshot().targets;
    engine.pointerMove(first!.x, first!.y); run(600);
    expect(engine.snapshot().targets.find(entity => entity.id === first!.id)?.fx?.inverted).toBe(true);
    const hearts = engine.snapshot().hearts, other = engine.snapshot().targets.find(entity => entity.id === second!.id)!;
    engine.clickAt(other.x, other.y);
    expect(engine.snapshot().hearts).toBe(hearts - 1); expect(triggers).toContain('invert-fail');
    expect(engine.snapshot().targets.some(entity => entity.id === first!.id)).toBe(false);
  });
  it('Category Ladder and Decoy Inversion change which emoji is wanted', () => {
    const shared = (cycle: string) => { const { engine } = arena([cycle], { CoH: 1 }, {}, 'HASTUR'); const { target, scannerOddOutClues: clue } = engine.snapshot(); return Number(target!.emoji.primaryCategories.includes(clue!.main)) + Number(target!.emoji.subCategories.includes(clue!.sub)) + Number(target!.emoji.colorCategories.includes(clue!.color)); };
    expect(shared('category-ladder')).toBe(1); expect(shared('decoy-inversion')).toBe(2);
  });
  it('Tethered Arrows frees a target only when its arrow is dropped on it', () => {
    const { engine, target, triggers } = arena(['tethered-arrows'], { CoH: 2 });
    const id = target().id, arrow = () => engine.snapshot().boss!.arrows.find(item => item.kind === 'tether')!;
    engine.clickAt(target().x, target().y); expect(target().id).toBe(id);
    engine.pointerDown(arrow().x, arrow().y); expect(engine.pointerUp(5, 5)).toBe(true); expect(triggers).toContain('drag-miss');
    engine.pointerDown(arrow().x, arrow().y); engine.pointerMove(target().x, target().y); engine.pointerUp(target().x, target().y);
    expect(arrow()).toBeUndefined();
    engine.clickAt(target().x, target().y); expect(target().id).not.toBe(id);
  });
  it('Collapse & Bloom shrinks and regrows what you see and what you can hit', () => {
    const { run, target } = arena(['collapse-bloom'], { CoH: 2 });
    const scales = new Set<string>(); for (let step = 0; step < 20; step += 1) { run(200); scales.add(target().visualScale < .4 ? 'small' : target().visualScale > 1 ? 'big' : 'mid'); }
    expect([...scales]).toEqual(expect.arrayContaining(['small', 'big']));
  });
  it('turns the chamber over in phase two', () => { const { engine, run } = arena([], { CoH: 2 }); expect(engine.snapshot().boss!.flipped).toBe(false); run(9_100); expect(engine.snapshot().boss!.flipped).toBe(true); engine.flipBossViewport(); expect(engine.snapshot().boss!.flipped).toBe(false); });
});

describe('the Brotherhood and Nyarlathotep', () => {
  it('RuleFlip makes escapes clears, ambients healing, and the last Heart a hollow win', () => {
    const { engine, run } = arena(['rule-flip'], { TB: 1 }, { initialHearts: 2 });
    const souls = engine.snapshot().souls; run(engine.snapshot().targetRemainingMs + 32);
    expect(engine.snapshot().hearts).toBe(2); expect(engine.snapshot().souls).toBe(souls + 1);
    const free = engine.snapshot().ambient.find(entity => engine.snapshot().targets.every(target => Math.hypot(target.x - entity.x, target.y - entity.y) > 90))!;
    engine.clickAt(free.x, free.y); expect(engine.snapshot().hearts).toBe(3);
    engine.loseExternalHearts(3);
    expect(engine.snapshot().status).toBe('COMPLETE'); expect(engine.endedByFlippedRules).toBe(true);
  });
  it('Circle Hex-again and Wednesday suspend the loadout and give it back', () => {
    const { engine } = arena(['circle-hex-again'], { TB: 2 }, { modifiers: modifiers('SPOTOUT', 'INVERSION') });
    expect(engine.snapshot().boss!.suspended).toMatchObject({ boons: true, blights: false });
    engine.setBossCycleState(['wednesday'], false, { patrons: { NN: 2 } });
    expect(engine.snapshot().boss!.suspended).toMatchObject({ boons: true, blights: true });
    engine.setBossCycleState([], false, { patrons: { NN: 2 } });
    expect(engine.snapshot().boss!.suspended).toMatchObject({ boons: false, blights: false });
  });
  it('days change what a clear pays', () => {
    const earned = (cycle: string) => { const { engine, hit } = arena([cycle], { NN: 2 }); const before = engine.snapshot().souls; for (let index = 0; index < 8; index += 1) hit(); return engine.snapshot().souls - before; };
    expect(earned('monday')).toBe(0); expect(earned('friday')).toBe(24); expect(earned('thursday')).toBe(14);
    const tuesday = earned('tuesday'); expect(tuesday).toBeGreaterThan(0); expect(tuesday).toBeLessThan(8);
  });
  it('Friday doubles a lost Heart once, without spiralling', () => { const { engine } = arena(['friday'], { NN: 2 }); engine.loseExternalHearts(1); expect(engine.snapshot().hearts).toBe(1); });
  it('Pay to Win ends the fight, or runs the last fifty seconds once more', () => {
    const { engine, run } = arena([], { NN: 2 }, { initialSouls: 9_700, roundDurationMs: 100_000 });
    engine.resolveBossPrompt('pay-to-win', false); expect(engine.snapshot().roundRemainingMs).toBe(50_000);
    engine.resolveBossPrompt('pay-to-win', true); expect(engine.snapshot().souls).toBe(34); run(16); expect(engine.snapshot().status).toBe('COMPLETE');
  });
  it('the Soul drain grows until three clicks stop it', () => {
    const { engine, run } = arena([], { NN: 1 }, { initialSouls: 200 });
    engine.applyBossIntervention('just-a-little-off-the-top'); run(3_600);
    const after = engine.snapshot().souls; expect(after).toBe(200 - 1 - 2 - 4);
    engine.clickBankedSouls(); engine.clickBankedSouls(); engine.clickBankedSouls(); run(2_000);
    expect(engine.snapshot().souls).toBe(after); expect(engine.snapshot().boss!.soulDrainClicks).toBe(0);
  });
});

describe('every boss trick', () => {
  const every = PATRON_ORDER.flatMap(patron => BOSS_BLUEPRINTS[patron].phases.flatMap(phase => phase.interventions.map(item => item.id))).concat(BOSS_BLUEPRINTS.Azathoth.phases.flatMap(phase => phase.interventions.map(item => item.id)));
  const elsewhere = new Set(['pay-to-win', 'down-payment', 'puzzle-prison', 'final-tithe']); // Handled by the app around the field.
  it('has a rule behind its name', () => {
    for (const id of every.filter(item => !elsewhere.has(item))) { const { engine } = arena([], { LoL: 1 }); engine.applyBossIntervention(id, id, 'x'); expect(engine.snapshot().boss?.notice?.title, id).toBe(id); }
  });
  it('cannot take more than a set share of a wave\'s clock, however many land', () => {
    const { engine } = arena([], { ToT: 2 }); const before = engine.snapshot().targetRemainingMs;
    for (let index = 0; index < 40; index += 1) engine.applyBossIntervention('kernel-fault');
    expect(engine.snapshot().targetRemainingMs).toBeCloseTo(before * (1 - BOSS_TRIM_SHARE), 0);
  });
  it('survives whole fights of random play with a live inventory', () => {
    const cults: [CultId, 'LILITH' | 'CTHULHU' | 'TECH' | 'HASTUR' | 'DAGON' | 'NYARLATHOTEP' | 'AZATHOTH'][] = [['LILITH', 'LILITH'], ['CTHULHU', 'CTHULHU'], ['TECH', 'TECH'], ['HASTUR', 'HASTUR'], ['BROTHERHOOD', 'DAGON'], ['NYARLATHOTEP', 'NYARLATHOTEP'], ['NYARLATHOTEP', 'AZATHOTH']];
    for (const [cult, bossId] of cults) for (const seed of [cults.findIndex(entry => entry[1] === bossId) % 2 + 1]) {
      const events = new EventBus(), shop = new DraftManager(`fuzz-${bossId}-${seed}`);
      const boss = new BossEngine(`fuzz-${bossId}-${seed}`, events, undefined, [], seed === 2, () => shop.eligibleBlightIds());
      boss.start(bossId);
      const loadout = () => { const items = shop.inventory(); return [...items.boons, ...items.hazards].map(modifier => ({ modifier })); };
      const patrons: PatronId[] = [...PATRON_ORDER];
      const engine: RoundEngine = new RoundEngine(catalog, `fuzz-${bossId}-${seed}`, {
        eventBus: events, cultStack: bossId === 'AZATHOTH' ? ['LILITH', 'CTHULHU', 'TECH', 'HASTUR', 'BROTHERHOOD', 'NYARLATHOTEP'] : [cult], initialHearts: 3, roundDurationMs: bossId === 'AZATHOTH' ? 180_000 : 100_000, shrinkDurationMs: 7_000,
        hasturBossEncounter: bossId === 'HASTUR', bossPhase: () => boss.snapshot().phase, cthulhuTentaclesActive: () => !!boss.snapshot().patrons.CoC,
        onIntruderSpawned: (id, primary) => { const gifts = boss.onIntruderSpawned(primary); gifts.temporaryHazards.forEach(item => shop.addTemporaryHazardToInventory(item, id)); gifts.permanentHazards.forEach(item => shop.addHazardToInventory(item)); if (gifts.temporaryHazards.length + gifts.permanentHazards.length) engine.setModifiers(loadout()); },
        onIntruderResolved: id => { shop.removeTemporaryHazardForIntruder(id); engine.setModifiers(loadout()); },
        onBossInventory: action => { const touched = shop.applyBossAction(action); if (touched) engine.setModifiers(loadout()); return touched; },
      });
      const sync = () => { const live = boss.snapshot(); engine.setBossCycleState(live.activeCycles.map(cycle => cycle.id), false, { patrons: live.patrons, azathoth: bossId === 'AZATHOTH', homecoming: seed === 2 }); };
      events.on('BOSS_CYCLE_STATE', sync); events.on('BOSS_INTERVENTION', event => { if (event.id === 'down-payment' || event.id === 'pay-to-win') engine.resolveBossPrompt(event.id, false); else engine.applyBossIntervention(event.id, event.label, event.text); });
      sync(); engine.startRound(900, 600, cult);
      let roll = seed * 7919; const next = () => (roll = roll * 48_271 % 2_147_483_647) / 2_147_483_647;
      for (let step = 0; step < (bossId === 'AZATHOTH' ? 4_600 : 2_600) && engine.snapshot().status === 'ACTIVE'; step += 1) {
        engine.tick(40); boss.tick(40, 1, engine.roundRemainingMs);
        if (step % 9 === 0) { const live = engine.snapshot(), aim = next() < .8 ? live.targets[Math.floor(next() * live.targets.length)] : live.ambient[Math.floor(next() * live.ambient.length)]; const x = aim?.x ?? 5, y = aim?.y ?? 5; engine.pointerMove(x, y); engine.pointerDown(x, y); if (!engine.pointerUp(x, y)) engine.clickAt(x, y); while (engine.snapshot().hearts < 3 && engine.restoreHeart()); }
        if (step % 50 === 0) { const live = engine.snapshot(); if (live.status === 'ACTIVE') expect(live.targets.length, `${bossId} ${step}`).toBeGreaterThan(0); for (const entity of live.targets.concat(live.ambient)) expect(Number.isFinite(entity.x + entity.y + entity.size * entity.visualScale), `${bossId} ${entity.id}`).toBe(true); expect(live.targets.length).toBeLessThan(40); }
      }
      expect(patrons).toHaveLength(6);
      expect(['ACTIVE', 'COMPLETE', 'BAD_END']).toContain(engine.snapshot().status);
    }
  }, 120_000);
});
