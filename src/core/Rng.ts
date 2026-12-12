export interface ISeededRng {
  next(): number;
  int(minInclusive: number, maxExclusive: number): number;
  pick<T>(items: readonly T[]): T;
  shuffle<T>(items: readonly T[]): T[];
  fork(label: string): ISeededRng;
}

function hashSeed(seed: string | number): number {
  const text = String(seed);
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Mulberry32 stream with label-derived child streams for subsystem isolation. */
export class SeededRng implements ISeededRng {
  private state: number;
  private readonly rootSeed: number;

  constructor(seed: string | number) {
    this.rootSeed = hashSeed(seed);
    this.state = this.rootSeed;
  }

  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let value = this.state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 0x1_0000_0000;
  }

  int(minInclusive: number, maxExclusive: number): number {
    const min = Number.isFinite(minInclusive) ? Math.ceil(minInclusive) : 0;
    const max = Number.isFinite(maxExclusive) ? Math.floor(maxExclusive) : min;
    // A collapsed or inverted range can result from a small viewport or an
    // empty candidate set. Resolve it to the nearest safe lower bound.
    if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || max <= min) return Number.isSafeInteger(min) ? min : 0;
    return min + Math.floor(this.next() * (max - min));
  }

  pick<T>(items: readonly T[]): T {
    if (items.length === 0) throw new RangeError('Cannot pick from an empty list');
    return items[this.int(0, items.length)] as T;
  }

  shuffle<T>(items: readonly T[]): T[] {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i -= 1) {
      const j = this.int(0, i + 1);
      [result[i], result[j]] = [result[j] as T, result[i] as T];
    }
    return result;
  }

  fork(label: string): SeededRng {
    return new SeededRng(`${this.rootSeed}:${label}`);
  }
}
