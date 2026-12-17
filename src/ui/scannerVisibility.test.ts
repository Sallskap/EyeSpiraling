import { describe, expect, it } from 'vitest';
import { persistScannersHidden, readScannersHidden, SCANNER_VISIBILITY_STORAGE_KEY } from './scannerVisibility';

describe('scanner visibility preference', () => {
  it('survives UI re-mounts and game transitions until the menu toggles it back on', () => {
    const values = new Map<string, string>();
    const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); } };
    persistScannersHidden(true, storage);
    for (const transition of ['ritual', 'mode', 'shop', 'round', 'HUD remount']) {
      expect(readScannersHidden(storage), transition).toBe(true);
    }
    expect(values.get(SCANNER_VISIBILITY_STORAGE_KEY)).toBe('true');
    persistScannersHidden(false, storage);
    expect(readScannersHidden(storage)).toBe(false);
  });
});
