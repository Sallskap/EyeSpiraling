import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { FieldEntity } from '../core/RoundEngine';
import { drawOmniscientLabelOverlay, lineNoiseBlurPixels, omniscientLabelLayout, omniscientLabelValues, pleaseHoldRingProgress, targetHighlightRegions } from './RitualCanvas';

const entity = (id: string, role: FieldEntity['role'], x: number, y: number, side?: FieldEntity['side']) => ({
  id, role, x, y, side,
} as FieldEntity);

describe('what the draw loop reads', () => {
  it('follows copies, synergies and boss patterns that change while the field is up', () => {
    const source = readFileSync(new URL('./RitualCanvas.tsx', import.meta.url), 'utf8'), loop = source.slice(source.indexOf("canvas?.getContext('2d')"), source.indexOf('  }, []);'));
    for (const name of ['omniscientStacks', 'synergyIds', 'bossPatternIndex']) { expect(loop).toContain(`liveRef.current.${name}`); expect(loop.replaceAll(`liveRef.current.${name}`, '').replaceAll(`${name}:`, '')).not.toContain(name); }
  });
});

describe('Quadrant Lock target highlighting', () => {
  it('highlights each half occupied by targets in Spot the Difference', () => {
    expect(targetHighlightRegions([
      entity('left', 'TARGET', 20, 20, 'LEFT'), entity('right', 'TARGET', 80, 20, 'RIGHT'), entity('ambient', 'AMBIENT', 80, 80),
    ], false, 100, 100)).toEqual([{ axis: 'half', index: 0 }, { axis: 'half', index: 1 }]);
  });
  it('highlights the occupied quadrants, including multiple target quadrants', () => {
    expect(targetHighlightRegions([
      entity('tl', 'TARGET', 20, 20), entity('br', 'TARGET', 80, 80), entity('ambient', 'AMBIENT', 20, 80),
    ], true, 100, 100)).toEqual([{ axis: 'quadrant', index: 0 }, { axis: 'quadrant', index: 3 }]);
  });
});

describe('Line Noise canvas blur', () => {
  it('converts the additive 10% per-stack modifier delta into visible blur while guarding invalid values', () => {
    expect(lineNoiseBlurPixels(.1)).toBe(1);
    expect(lineNoiseBlurPixels(.3)).toBe(3);
    expect(lineNoiseBlurPixels(Number.NaN)).toBe(0);
    expect(lineNoiseBlurPixels(-.1)).toBe(0);
  });
});

describe('Please Hold progress ring', () => {
  it('keeps released progress attached and drains the visible arc until completion', () => {
    expect(pleaseHoldRingProgress({ elapsedMs: 0, requiredMs: 500, active: true })).toBe(1);
    expect(pleaseHoldRingProgress({ elapsedMs: 250, requiredMs: 500, active: false })).toBe(.5);
    expect(pleaseHoldRingProgress({ elapsedMs: 0, requiredMs: 500, active: false })).toBeNull();
    expect(pleaseHoldRingProgress({ elapsedMs: 500, requiredMs: 500, active: true })).toBe(0);
  });
});

describe('Omniscient Lens progressive labels', () => {
  const emoji = { primaryCategories: ['Food'], subCategories: ['Fruit'], colorCategories: ['Red'] };
  it('reveals main at one copy, main plus sub at two, then color at three or more', () => {
    expect(omniscientLabelValues(emoji, 1)).toEqual(['Food']);
    expect(omniscientLabelValues(emoji, 2)).toEqual(['Food', 'Fruit']);
    expect(omniscientLabelValues(emoji, 3)).toEqual(['Food', 'Fruit', 'Red']);
    expect(omniscientLabelValues(emoji, 5)).toEqual(['Food', 'Fruit', 'Red']);
  });
  it('does not skip a missing tier to reveal a later category', () => {
    expect(omniscientLabelValues({ primaryCategories: ['Food'], subCategories: [], colorCategories: ['Red'] }, 2)).toEqual(['Food']);
  });
  it('draws each stack tier in a centered translucent pill over the emoji without changing hit geometry', () => {
    const calls: unknown[][] = [];
    const context = {
      save: () => calls.push(['save']), restore: () => calls.push(['restore']), beginPath: () => calls.push(['beginPath']),
      roundRect: (...args: number[]) => calls.push(['roundRect', ...args]), fill: () => calls.push(['fill']),
      strokeText: (...args: unknown[]) => calls.push(['strokeText', ...args]), fillText: (...args: unknown[]) => calls.push(['fillText', ...args]),
    } as unknown as CanvasRenderingContext2D;
    const x1 = omniscientLabelLayout(['Food'], 50, 50, 40, 100, 100)!;
    const x3 = drawOmniscientLabelOverlay(context, ['Food', 'Fruit', 'Red'], 50, 50, 40, 100, 100)!;
    expect(x1.x).toBe(50);
    expect(x1.y).toBe(50);
    expect(x3.text).toBe('Food · Fruit · Red');
    expect(x3.x).toBe(50);
    expect(x3.y).toBe(50);
    expect(calls.some(call => call[0] === 'roundRect')).toBe(true);
    expect(calls.find(call => call[0] === 'fillText')?.[1]).toBe('Food · Fruit · Red');
    expect(context.textAlign).toBe('center');
    expect(context.textBaseline).toBe('middle');
    expect(context.fillStyle).toBe('#fff');
  });
});
