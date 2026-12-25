import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('./App.tsx', import.meta.url), 'utf8');
const canvas = readFileSync(new URL('./RitualCanvas.tsx', import.meta.url), 'utf8');
const config = readFileSync(new URL('../config/GameConfig.ts', import.meta.url), 'utf8');

describe('boss live UI wiring', () => {
  it('renders single-slot blocking prompts and consumes phase/overdrive events', () => {
    expect(app).toContain('ModalPauseGate');
    expect(app).toContain('aria-modal="true" aria-labelledby="boss-prompt-title"');
    expect(app).toContain("roundEvents.on('OVERDRIVE_STARTED'");
    expect(app).toContain("roundEvents.on('PHASE_CHANGED'");
  });
  it('mounts the configured Puzzle Prison and maps flipped viewport input back to game coordinates', () => {
    expect(app).toContain('<PuzzlePrison rows={GAME_CONFIG.godMachine.puzzleRows} columns={GAME_CONFIG.godMachine.puzzleColumns}');
    expect(canvas).toContain('return flipped ? [width - x, height - y] : [x, y];');
    expect(config).toContain('blurStrength: 0.25');
  });
  it('retires the unused Nyarlathotep reduced OddOut cluster setting', () => {
    expect(config).not.toContain('nyarlathotepReducedClusterSize');
  });
});
