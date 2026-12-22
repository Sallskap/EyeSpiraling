import { describe, expect, it } from 'vitest';
import { GAME_CONFIG } from '../config/GameConfig';

describe('Puzzle Prison dimensions', () => {
  it('uses the configured three by three God-Machine puzzle', () => {
    expect(GAME_CONFIG.godMachine.puzzleRows * GAME_CONFIG.godMachine.puzzleColumns).toBe(9);
    expect(GAME_CONFIG.godMachine.puzzleRows).toBe(3);
    expect(GAME_CONFIG.godMachine.puzzleColumns).toBe(3);
  });
});
