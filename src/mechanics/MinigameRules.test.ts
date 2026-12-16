import { describe, expect, it } from 'vitest';
import { advanceHold, chessMovesPerTurn, chessVictorySouls, poolShotSeconds, poolVictorySouls, pleaseHoldSeconds, resolveChessResult } from './MinigameRules';

describe('TEST cult rule profiles', () => {
  it('scales chess cadence and floors it at two valid target clears', () => {
    expect([0, 1, 5, 8, 20].map(chessMovesPerTurn)).toEqual([10, 9, 5, 2, 2]);
    expect(chessVictorySouls(3)).toBe(120);
  });
  it('scales the pool shot timer with a four second floor and rewards', () => {
    expect([0, 1, 5, 8, 20].map(poolShotSeconds)).toEqual([10, 9, 5, 4, 4]);
    expect(poolVictorySouls(2)).toBe(60);
  });
  it('retains partial hold progress across pointer exits', () => {
    const first = advanceHold({ elapsedMs: 0, requiredMs: pleaseHoldSeconds(2) * 1_000 }, 400, true);
    expect(advanceHold(first, 500, false).elapsedMs).toBe(400);
    expect(advanceHold(first, 600, true).elapsedMs).toBe(1_000);
  });
  it('maps chess outcomes to reset, clear, and heart loss flows', () => {
    expect(resolveChessResult('STALEMATE')).toBe('RESET_BOARD');
    expect(resolveChessResult('CHECKMATE_WIN')).toBe('CLEAR_RITUAL');
    expect(resolveChessResult('CHECKMATE_LOSS')).toBe('LOSE_HEART_AND_RESTART');
  });
});
