import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { MODIFIER_REGISTRY } from '../modifiers/ModifierCatalog';
import { RoundEngine } from './RoundEngine';

const catalog = JSON.parse(readFileSync(new URL('../../public/data/emoji_catalog.json', import.meta.url), 'utf8'));
const round = (id?: string, options = {}) => { const engine = new RoundEngine(catalog, `finger-${id}`, { modifiers: id ? [{ modifier: MODIFIER_REGISTRY.getBoon(id) ?? MODIFIER_REGISTRY.getHazard(id)! }] : [], ...options }); engine.startRound(360, 300, 'LILITH'); return engine; };
const wait = (engine: RoundEngine, ms: number) => { for (let left = ms; left > 0; left -= 16) engine.tick(16); };
/** Lets one sweep pass a finger resting in the given half. */
const sweep = (y: number, dodge?: number) => {
  const engine = round('THE_MACHINE_IS_A_DEADLY_LASER', { shrinkDurationMs: 60_000 }); engine.pointerMove(180, y, 'touch'); engine.pointerLeave('touch');
  let said = false; for (let step = 0; step < 900; step += 1) { engine.tick(16); const shot = engine.snapshot(); if (dodge !== undefined && shot.laserTelegraphing && shot.laserHalf === 'UPPER') engine.pointerMove(180, dodge, 'touch'); if (shot.laserHalf === 'LOWER' && shot.laserX !== null) break; said ||= shot.lastOutcome.includes('finger ring'); }
  return said;
};
describe('a finger on the field', () => {
  it('leaves a ring where it last touched, only while something reads the cursor', () => {
    const plain = round(), bubble = round('HELPING_BUBBLE');
    for (const engine of [plain, bubble]) { engine.pointerMove(120, 90, 'touch'); engine.pointerLeave('touch'); }
    expect([plain.snapshot().cursorMatters, plain.snapshot().fingerMark]).toEqual([false, null]);
    expect(bubble.snapshot().cursorMatters).toBe(true); expect(bubble.snapshot().fingerMark).toMatchObject({ x: 120, y: 90 });
    bubble.pointerMove(100, 90, 'mouse'); expect(bubble.snapshot().fingerMark).toBeNull();
    bubble.pointerLeave('mouse'); expect(bubble.snapshot().fingerMark).toBeNull();
  });
  it('is burned by the laser where it rests, and safe once it slides to the other half', () => {
    expect(sweep(60)).toBe(true); expect(sweep(60, 240)).toBe(false);
  });
  it('gets the Helping Bubble ring by resting beside a target', () => {
    const engine = round('HELPING_BUBBLE', { shrinkDurationMs: 60_000 }), target = engine.snapshot().target!, reach = target.size * target.visualScale / 2 + 12;
    engine.pointerMove(target.x + (target.x > 180 ? -reach : reach), target.y, 'touch'); wait(engine, 700);
    expect(engine.snapshot().target).toMatchObject({ id: target.id, helpingRing: true });
  });
});
