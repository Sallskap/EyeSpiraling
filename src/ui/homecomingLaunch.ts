import { snapshotShopSouls } from './shopPause';

export function homecomingLaunchBlockReason(catalogLength: number, fieldWidth: number): string | null {
  if (catalogLength <= 0) return 'The emoji catalog is still loading.';
  if (!Number.isFinite(fieldWidth) || fieldWidth <= 0) return 'The ritual field is not ready yet.';
  return null;
}

export interface HomecomingOpeningShop {
  readonly round: number;
  readonly elapsedPercent: number;
  readonly carriedSouls: number;
  readonly shopSoulsSnapshot: number;
}

export function beginHomecomingOpeningShop(round: number, elapsedPercent: number, carriedSouls: number, roundCount: number): HomecomingOpeningShop {
  return {
    round: Math.max(1, Math.min(Math.max(1, Math.floor(roundCount)), Math.floor(Number.isFinite(round) ? round : 1))),
    elapsedPercent: Math.min(100, Math.max(0, Number.isFinite(elapsedPercent) ? elapsedPercent : 0)),
    carriedSouls: snapshotShopSouls(carriedSouls),
    shopSoulsSnapshot: snapshotShopSouls(carriedSouls),
  };
}

export function cancelHomecomingOpeningShop(checkpoint: HomecomingOpeningShop): number {
  return snapshotShopSouls(checkpoint.shopSoulsSnapshot);
}

export function launchHomecomingOpeningShop(checkpoint: HomecomingOpeningShop, currentSouls: number, durationMs: number): { round: number; elapsedPercent: number; souls: number; remainingMs: number } {
  const elapsedPercent = checkpoint.elapsedPercent;
  return {
    round: checkpoint.round,
    elapsedPercent,
    souls: snapshotShopSouls(currentSouls),
    remainingMs: homecomingInitialRemainingMs(elapsedPercent, durationMs),
  };
}

export function homecomingInitialRemainingMs(percentElapsed: number, durationMs: number): number {
  const safeDuration = Math.max(1, Math.round(durationMs));
  const safePercent = Number.isFinite(percentElapsed) ? Math.min(100, Math.max(0, percentElapsed)) : 0;
  return Math.max(1, Math.round(safeDuration * (1 - safePercent / 100)));
}
