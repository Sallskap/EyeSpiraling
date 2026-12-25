import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { clickEffect } from '../ui/FieldFx';
import { MODIFIER_REGISTRY } from '../modifiers/ModifierCatalog';
import { RoundEngine } from './RoundEngine';

const catalog = JSON.parse(readFileSync(new URL('../../public/data/emoji_catalog.json', import.meta.url), 'utf8'));
const bubble = (id?: string, copies = 1) => { const engine = new RoundEngine(catalog, 'ends', { cultStack: ['CTHULHU'], shrinkDurationMs: 60_000, modifiers: id ? Array.from({ length: copies }, () => ({ modifier: (MODIFIER_REGISTRY.getBoon(id) ?? MODIFIER_REGISTRY.getHazard(id))! })) : [] }); engine.startRound(900, 600, 'CTHULHU'); return engine; };
/** One click on a target that takes two, let go after `held`. */
const click = (engine: RoundEngine, held: number) => { const { id, x, y } = engine.snapshot().target!; engine.pointerDown(x, y); engine.pressAt(x, y); const grace = engine.releaseAt(x, y, held); return { grace, cleared: engine.snapshot().target?.id !== id }; };
describe('both ends of a click', () => {
  it('count once when quick and twice when slow', () => {
    expect(click(bubble(), 90)).toEqual({ grace: true, cleared: false }); expect(click(bubble(), 260)).toEqual({ grace: false, cleared: true });
  });
  it('are what Heavy Hand and Steady Hand change', () => {
    expect(click(bubble('HEAVY_HAND', 3), 90)).toEqual({ grace: false, cleared: true }); expect(click(bubble('STEADY_HAND', 5), 450)).toEqual({ grace: true, cleared: false });
  });
  it('do nothing after a hold, and grabbing something is no click', () => {
    const engine = new RoundEngine(catalog, 'hold', { shrinkDurationMs: 60_000, modifiers: [{ modifier: MODIFIER_REGISTRY.getHazard('PLEASE_HOLD')! }] }); engine.startRound(900, 600, 'TEST');
    const { x, y, id } = engine.snapshot().target!; engine.pointerDown(x, y); engine.pressAt(x, y); for (let ms = 0; ms < 700; ms += 16) engine.tick(16); engine.pointerUp(x, y);
    const hearts = engine.snapshot().hearts; expect(engine.snapshot().target?.id).not.toBe(id); expect(engine.releaseAt(x, y, 700)).toBe(false); expect(engine.snapshot().hearts).toBe(hearts);
  });
  it('show grace in its own color', () => { const same = { souls: 1, hearts: 3, corruption: 0 }; expect(clickEffect(same, same, true).kind).toBe('grace'); expect(clickEffect(same, same).kind).toBe('plain'); });
  it('burn on Scorched Ground when they count, not under grace, and only once', () => {
    const scorched = (copies = 1) => { const engine = new RoundEngine(catalog, 'scorch', { shrinkDurationMs: 60_000, modifiers: Array.from({ length: copies }, () => ({ modifier: MODIFIER_REGISTRY.getHazard('SCORCHED_GROUND')! })) }); engine.startRound(900, 600, 'TEST'); const { x, y } = engine.snapshot().target!; engine.pressAt(x, y); return { engine, x, y }; };
    const quick = scorched(); expect(quick.engine.releaseAt(quick.x, quick.y, 90)).toBe(true); expect(quick.engine.snapshot()).toMatchObject({ corruption: 0, scorches: [{ left: 1 }] });
    const wait = (engine: RoundEngine, ms: number) => { for (let left = ms; left > 0; left -= 16) engine.tick(16); };
    const slow = scorched(); wait(slow.engine, 260); slow.engine.releaseAt(slow.x, slow.y, 260); expect(slow.engine.snapshot().corruption).toBeCloseTo(1 / 3); expect(slow.engine.snapshot().scorches).toEqual([]);
    const later = scorched(); wait(later.engine, 2_050); expect(later.engine.snapshot().scorches).toEqual([]); const more = scorched(3); wait(more.engine, 3_900); expect(more.engine.snapshot().scorches).toHaveLength(1);
  });
});
