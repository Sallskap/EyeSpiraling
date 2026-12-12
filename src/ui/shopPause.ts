import type { GameState } from '../core/GameStateMachine';

export function shopPausesGameplay(phase: GameState, overlayOpen: boolean): boolean {
  return overlayOpen || phase === 'SHOP';
}

export function canOpenMidRoundShop(phase: GameState, options: { readonly cult: string; readonly bossActive: boolean; readonly modifierTrigger: boolean }): boolean {
  const activeRound = phase === 'ROUND_ACTIVE' || phase === 'BOSS_ACTIVE' || phase === 'GAUNTLET_ROUND';
  return activeRound && (options.cult === 'NYARLATHOTEP' || options.bossActive || options.modifierTrigger);
}

export function shopCanvasClass(pausedForShop: boolean): string {
  return pausedForShop ? 'shop-paused-blur' : '';
}

export function nyaRcolepticShopThreshold(stacks: number): number | null {
  if (stacks <= 0) return null;
  return stacks === 1 ? 0.5 : stacks === 2 ? 1 / 3 : 0.25;
}

export function runProgress(round: number, totalRounds: number, remainingMs: number, roundDurationMs: number): number {
  if (![round, totalRounds, remainingMs, roundDurationMs].every(Number.isFinite) || totalRounds <= 0 || roundDurationMs <= 0) return 0;
  const elapsedFraction = 1 - Math.min(1, Math.max(0, remainingMs / roundDurationMs));
  return Math.min(1, Math.max(0, (Math.max(1, round) - 1 + elapsedFraction) / totalRounds));
}
