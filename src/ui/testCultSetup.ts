import type { CultId } from '../core/RoundEngine';

export const TEST_INVENTORY_STORAGE_KEY = 'eyespiraling-test-inventory:v1';
export interface SavedTestInventory { readonly boons: readonly string[]; readonly hazards: readonly string[]; readonly cultStack?: readonly CultId[]; }

export function parseSavedTestInventory(value: string | null): SavedTestInventory {
  if (!value) return { boons: [], hazards: [] };
  try {
    const parsed = JSON.parse(value) as Partial<SavedTestInventory>;
    return {
      boons: Array.isArray(parsed.boons) ? parsed.boons.filter((id): id is string => typeof id === 'string') : [],
      hazards: Array.isArray(parsed.hazards) ? parsed.hazards.filter((id): id is string => typeof id === 'string') : [],
      cultStack: Array.isArray(parsed.cultStack) ? parsed.cultStack.filter((id): id is CultId => typeof id === 'string' && id !== 'TEST') : [],
    };
  } catch { return { boons: [], hazards: [] }; }
}

export function serializeTestInventory(inventory: SavedTestInventory): string {
  return JSON.stringify({ boons: [...inventory.boons], hazards: [...inventory.hazards], cultStack: [...(inventory.cultStack ?? [])] });
}

/** TEST setup accepts zero or more real cult mechanics, never the TEST patron itself. */
export function toggleTestActiveCult(current: readonly CultId[], cult: CultId): CultId[] {
  if (cult === 'TEST') return [...current];
  return current.includes(cult) ? current.filter(item => item !== cult) : [...current, cult];
}

export function nextTestRoundNumber(currentRound: number): number {
  return Number.isFinite(currentRound) ? Math.max(1, Math.floor(currentRound)) + 1 : 1;
}

/** Campaign endings clear run inventory, while TEST keeps its editable loadout for re-entry. */
export function clearInventoryAfterCollapse(cult: CultId, clearInventory: () => void): void {
  if (cult !== 'TEST') clearInventory();
}
