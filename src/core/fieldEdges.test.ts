import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { BLIGHT_CATALOG, BOON_CATALOG } from '../modifiers/ModifierCatalog';
import { RoundEngine } from './RoundEngine';
import { SoulWallet } from './SoulWallet';
import { MECHANICS } from '../practice/mechanics';
import { PracticeWorld } from '../practice/world';
import { SCENES, SYNERGY_SCENES } from '../practice/scenes';

const catalog = JSON.parse(readFileSync(new URL('../../public/data/emoji_catalog.json', import.meta.url), 'utf8'));
/** How many pixels of an emoji are drawn past the edge of the field. */
const past = (engine: RoundEngine, width: number, height: number): string[] => {
  const { targets, ambient } = engine.snapshot();
  return [...targets, ...ambient].filter(item => !item.modifierMarker?.includes('ARROW')).flatMap(item => {
    const half = Math.min(item.size * item.visualScale / 2, width / 2, height / 2), out = Math.max(half - item.x, half - item.y, item.x + half - width, item.y + half - height);
    return out > .5 ? [`${item.role}${item.modifierMarker ? ` ${item.modifierMarker}` : ''} by ${Math.round(out)}px`] : [];
  });
};
describe('the edges of the field', () => {
  it('hold every emoji, whole, with every Boon and Blight, while things move, grow and the window changes size', () => {
    const found: Record<string, string> = {};
    for (const cult of ['LILITH', 'CTHULHU', 'TECH', 'HASTUR', 'BROTHERHOOD', 'NYARLATHOTEP'] as const) for (const modifier of [...BOON_CATALOG, ...BLIGHT_CATALOG]) {
      const engine = new RoundEngine(catalog, `edge-${cult}-${modifier.id}`, { roundNumber: 5, soulWallet: new SoulWallet(50), cultStack: [cult], modifiers: Array.from({ length: Math.min(4, modifier.stackLimit) }, () => ({ modifier })) });
      let width = 830, height = 387; engine.startRound(width, height, cult);
      for (let step = 0; step < 260 && engine.snapshot().status === 'ACTIVE'; step += 1) {
        engine.tick(50);
        if (step === 90) { width = 620; height = 330; engine.resizeField(width, height); }
        if (step % 40 === 39) { const target = engine.snapshot().targets[0]; if (target) engine.clickAt(target.x, target.y); };
        const out = past(engine, width, height); if (out.length) { found[`${cult} ${modifier.id}`] = out[0]!; break; }
      }
    }
    expect(found).toEqual({});
  }, 240_000);
  it('are kept when a practice room starts over in a small window', () => {
    for (const id of [...Object.keys(SCENES), ...Object.keys(SYNERGY_SCENES), ...MECHANICS.map(one => one.id)]) {
      const world = new PracticeWorld(id, catalog, undefined, { width: 640, height: 340 });
      for (let step = 0; step < 40 && world.engine; step += 1) { world.tick(100); if (world.engine) expect(past(world.engine, 640, 340), id).toEqual([]); }
    }
  }, 120_000);
  it('turn Bubble Drift around instead of letting it stick, even while the emoji grows', () => {
    const modifier = BLIGHT_CATALOG.find(item => item.id === 'BUBBLE_DRIFT')!, longest: Record<string, number> = {}, stuck: Record<string, number> = {}; let turns = 0;
    const engine = new RoundEngine(catalog, 'drift', { shrinkDurationMs: 60_000, modifiers: Array.from({ length: modifier.stackLimit }, () => ({ modifier })) }); engine.startRound(500, 300, 'CTHULHU');
    const before = new Map<string, number>();
    for (let step = 0; step < 3_000 && engine.snapshot().status === 'ACTIVE'; step += 1) {
      engine.tick(16);
      for (const item of (engine as unknown as { ambientEntities: { id: string; x: number; size: number; visualScale: number; driftX: number }[] }).ambientEntities) {
        const half = item.size * item.visualScale / 2, touching = item.x - half < .01 || item.x + half > 499.99;
        if (before.has(item.id) && Math.sign(before.get(item.id)!) !== Math.sign(item.driftX)) turns += 1;
        before.set(item.id, item.driftX); stuck[item.id] = touching && Math.abs(item.driftX) > .01 ? (stuck[item.id] ?? 0) + 1 : 0; longest[item.id] = Math.max(longest[item.id] ?? 0, stuck[item.id]!);
      }
    }
    expect(turns).toBeGreaterThan(5); expect(Math.max(...Object.values(longest))).toBeLessThan(40);
  }, 60_000);
});
