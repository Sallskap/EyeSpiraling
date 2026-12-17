export const SCANNER_VISIBILITY_STORAGE_KEY = 'eyespiraling-hide-scanners:v1';

export function readScannersHidden(storage: Pick<Storage, 'getItem'> | null = typeof localStorage === 'undefined' ? null : localStorage): boolean {
  try { return storage?.getItem(SCANNER_VISIBILITY_STORAGE_KEY) === 'true'; } catch { return false; }
}

export function persistScannersHidden(hidden: boolean, storage: Pick<Storage, 'setItem'> | null = typeof localStorage === 'undefined' ? null : localStorage): void {
  try { storage?.setItem(SCANNER_VISIBILITY_STORAGE_KEY, String(hidden)); } catch { /* The in-memory preference remains active for this mount. */ }
}
