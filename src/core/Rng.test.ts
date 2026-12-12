import { describe, expect, it } from 'vitest';
import { SeededRng } from './Rng';

describe('SeededRng', () => {
  it('replays the same sequence for the same seed', () => {
    const a = new SeededRng('ritual-1');
    const b = new SeededRng('ritual-1');
    expect(Array.from({ length: 8 }, () => a.next())).toEqual(Array.from({ length: 8 }, () => b.next()));
  });

  it('supports exclusive integer bounds, picks, shuffles, and independent forks', () => {
    const rng = new SeededRng(42);
    for (let i = 0; i < 100; i += 1) {
      const value = rng.int(2, 5);
      expect(value).toBeGreaterThanOrEqual(2);
      expect(value).toBeLessThan(5);
    }
    const forkA = new SeededRng('root').fork('draft');
    const forkB = new SeededRng('root').fork('draft');
    expect(Array.from({ length: 5 }, () => forkA.next())).toEqual(Array.from({ length: 5 }, () => forkB.next()));
    expect(new SeededRng(3).pick(['a', 'b', 'c'])).toMatch(/[abc]/);
    expect(new SeededRng(3).shuffle([1, 2, 3]).sort()).toEqual([1, 2, 3]);
    expect(rng.int(3, 3)).toBe(3);
    expect(rng.int(5, 2)).toBe(5);
    expect(rng.int(1.2, 1.8)).toBe(2);
    expect(rng.int(Number.NaN, Number.NaN)).toBe(0);
    expect(() => rng.pick([])).toThrow(RangeError);
  });
});
