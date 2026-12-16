/** Deterministic rule profiles shared by the TEST cult mini-games. */
export const chessMovesPerTurn = (stacks: number): number => Math.max(2, 10 - Math.max(0, Math.floor(stacks)));
export const poolShotSeconds = (stacks: number): number => Math.max(4, 10 - Math.max(0, Math.floor(stacks)));
export const pleaseHoldSeconds = (stacks: number): number => 0.5 * Math.max(0, Math.floor(stacks));
export const chessVictorySouls = (stacks: number): number => 40 * Math.max(0, Math.floor(stacks));
export const poolVictorySouls = (stacks: number): number => 30 * Math.max(0, Math.floor(stacks));

export type ChessResult = 'PLAYING' | 'STALEMATE' | 'CHECKMATE_WIN' | 'CHECKMATE_LOSS';
export const resolveChessResult = (result: ChessResult): 'RESET_BOARD' | 'CLEAR_RITUAL' | 'LOSE_HEART_AND_RESTART' | 'CONTINUE' =>
  result === 'STALEMATE' ? 'RESET_BOARD' : result === 'CHECKMATE_WIN' ? 'CLEAR_RITUAL' : result === 'CHECKMATE_LOSS' ? 'LOSE_HEART_AND_RESTART' : 'CONTINUE';

export interface HoldProgress { readonly elapsedMs: number; readonly requiredMs: number; }
/** Progress is keyed by target so leaving a hitbox never discards elapsed hold time. */
export const advanceHold = (progress: HoldProgress, deltaMs: number, pointerOnTarget: boolean): HoldProgress => ({
  ...progress,
  elapsedMs: Math.min(progress.requiredMs, progress.elapsedMs + (pointerOnTarget ? Math.max(0, deltaMs) : 0)),
});
