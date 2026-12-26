import type { GameState } from '../core/GameStateMachine';

export function shopPausesGameplay(phase: GameState, overlayOpen: boolean): boolean {
  return overlayOpen || phase === 'SHOP';
}

/** The phase badge belongs to a fight. The last fight's phase must not hang over the shop or the menus after it. */
export function showsBossPhase(phase: GameState): boolean {
  return phase === 'BOSS_ACTIVE' || phase === 'GAUNTLET_ROUND' || phase === 'AZATHOTH';
}

export function snapshotShopSouls(balance: number): number {
  return Number.isFinite(balance) ? Math.max(0, Math.floor(balance)) : 0;
}
export function rollbackShopSouls(shopStartBalance: number): number { return snapshotShopSouls(shopStartBalance); }

export function usesPricedBoonBundleShop(nyaRcolepticShopOpen: boolean, nyarlathotepBossDraft: boolean, shopOverlayOpen: boolean): boolean {
  return nyaRcolepticShopOpen || nyarlathotepBossDraft && shopOverlayOpen;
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
  return 1 / (Math.floor(stacks) + 1);
}

export interface NyaRcolepticSchedule {
  readonly lastProgress: number;
  readonly fired: readonly number[];
  readonly pending: readonly number[];
}

export const initialNyaRcolepticSchedule: NyaRcolepticSchedule = { lastProgress: 0, fired: [], pending: [] };

export function nyaRcolepticMilestones(stacks: number): readonly number[] {
  const stackCount = Math.max(0, Math.floor(stacks));
  return stackCount ? Array.from({ length: stackCount }, (_, index) => (index + 1) / (stackCount + 1)) : [];
}

/** Queue each crossed within-round milestone once; never schedule a threshold at the end-of-round shop. */
export function advanceNyaRcolepticSchedule(stacks: number, current: NyaRcolepticSchedule, progress: number, roundActive: boolean): { readonly schedule: NyaRcolepticSchedule; readonly trigger: number | null } {
  if (!roundActive || !Number.isFinite(progress)) return { schedule: current, trigger: null };
  const boundedProgress = Math.min(1, Math.max(0, progress));
  const crossed = nyaRcolepticMilestones(stacks).filter(threshold => threshold > current.lastProgress && threshold <= boundedProgress && !current.fired.includes(threshold));
  const fired = [...current.fired, ...crossed];
  const pending = [...current.pending, ...crossed];
  const trigger = pending.shift() ?? null;
  return {
    schedule: { lastProgress: Math.max(current.lastProgress, boundedProgress), fired, pending },
    trigger,
  };
}

export function runProgress(round: number, totalRounds: number, remainingMs: number, roundDurationMs: number): number {
  if (![round, totalRounds, remainingMs, roundDurationMs].every(Number.isFinite) || totalRounds <= 0 || roundDurationMs <= 0) return 0;
  const elapsedFraction = 1 - Math.min(1, Math.max(0, remainingMs / roundDurationMs));
  return Math.min(1, Math.max(0, (Math.max(1, round) - 1 + elapsedFraction) / totalRounds));
}

export function roundProgress(remainingMs: number, roundDurationMs: number): number {
  if (!Number.isFinite(remainingMs) || !Number.isFinite(roundDurationMs) || roundDurationMs <= 0) return 0;
  return Math.min(1, Math.max(0, 1 - remainingMs / roundDurationMs));
}
