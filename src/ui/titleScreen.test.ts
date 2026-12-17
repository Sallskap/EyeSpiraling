import { describe, expect, it, vi } from 'vitest';
import { activateTitleAction, titleArtOpacity, titleMenuOpacity } from './titleScreen';

describe('phased title screen', () => {
  it('hits title art opacity milestones at 25%, 50% and 100%', () => {
    expect(titleArtOpacity(0)).toBe(.25);
    expect(titleArtOpacity(999)).toBe(.25);
    expect(titleArtOpacity(1_000)).toBe(.5);
    expect(titleArtOpacity(1_999)).toBe(.5);
    expect(titleArtOpacity(2_000)).toBe(1);
  });
  it('phases each button by 1% per 10ms tick in menu order', () => {
    expect(titleMenuOpacity(2_000, 0)).toBe(0);
    expect(titleMenuOpacity(2_010, 0)).toBe(.01);
    expect(titleMenuOpacity(3_000, 0)).toBe(1);
    expect(titleMenuOpacity(3_000, 1)).toBe(0);
    expect(titleMenuOpacity(4_000, 1)).toBe(1);
    expect(titleMenuOpacity(5_000, 2)).toBe(1);
    expect(titleMenuOpacity(6_000, 3)).toBe(1);
  });
  it('routes Play to ritual setup, leaves placeholder actions inert and handles blocked Exit', () => {
    const close = vi.fn();
    expect(activateTitleAction('play', close)).toBe('CULT_SELECT');
    expect(activateTitleAction('settings', close)).toBe('INERT');
    expect(activateTitleAction('randall', close)).toBe('INERT');
    expect(activateTitleAction('exit', close)).toBe('CLOSE_BLOCKED');
    expect(close).toHaveBeenCalledOnce();
  });
});
