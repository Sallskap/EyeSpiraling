import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { activateTitleAction, titleArtOpacity, titleBackgroundClickSkipsTransition, titleMenuOpacity, TITLE_MENU_ITEMS, TITLE_TRANSITION_COMPLETE_MS } from './titleScreen';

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
    expect(titleMenuOpacity(7_000, 4)).toBe(1);
  });
  it('places a disabled, inert Challenges button immediately below Settings', () => {
    const source = readFileSync(new URL('./TitleScreen.tsx', import.meta.url), 'utf8');
    expect(TITLE_MENU_ITEMS.indexOf('Challenges (Coming Soon)')).toBe(TITLE_MENU_ITEMS.indexOf('Settings') + 1);
    expect(source).toContain("class={index === 2 ? 'title-menu-upcoming' : ''}");
    expect(source).toContain("disabled={(index === 0 && titleMenuOpacity(elapsed, index) < 1) || index === 1 || index === 2}");
    expect(source).toContain("aria-disabled={index === 2 ? 'true' : undefined}");
    expect(activateTitleAction('challenges', vi.fn())).toBe('INERT');
  });
  it('fast-forwards fades when non-interactive title space is clicked, but ignores buttons', () => {
    const source = readFileSync(new URL('./TitleScreen.tsx', import.meta.url), 'utf8');
    expect(titleBackgroundClickSkipsTransition(false)).toBe(true);
    expect(titleBackgroundClickSkipsTransition(true)).toBe(false);
    expect(TITLE_TRANSITION_COMPLETE_MS).toBe(7_000);
    expect(titleArtOpacity(TITLE_TRANSITION_COMPLETE_MS)).toBe(1);
    expect(TITLE_MENU_ITEMS.every((_, index) => titleMenuOpacity(TITLE_TRANSITION_COMPLETE_MS, index) === 1)).toBe(true);
    expect(source).toContain('onClick={skipTransition}');
    expect(source).toContain("target?.closest('button')");
    expect(source).toContain('setElapsed(TITLE_TRANSITION_COMPLETE_MS)');
    expect(source).toContain('onSkip?.()');
  });
  it('routes Play and Randall, leaves Settings and Challenges inert and handles blocked Exit', () => {
    const close = vi.fn();
    expect(activateTitleAction('play', close)).toBe('SAVE_FILES');
    expect(activateTitleAction('settings', close)).toBe('INERT');
    expect(activateTitleAction('randall', close)).toBe('RANDALLS_DUNGEONS');
    expect(activateTitleAction('exit', close)).toBe('CLOSE_BLOCKED');
    expect(close).toHaveBeenCalledOnce();
  });
  it('opens Randall’s screen from its title button without changing the title timing or skip behavior', () => {
    const source = readFileSync(new URL('./TitleScreen.tsx', import.meta.url), 'utf8');
    const app = readFileSync(new URL('./App.tsx', import.meta.url), 'utf8');
    expect(source).toContain("if (action === 'randall') { onOpenRandall(); return; }");
    expect(app).toContain("titleDestination === 'RANDALL_DUNGEONS' && <RandallsPinballDungeons");
    expect(app).toContain("onBack={() => leave('screen', () => setTitleDestination('EYESPIRALING'))}");
    expect(titleArtOpacity(0)).toBe(.25);
    expect(titleArtOpacity(1_000)).toBe(.5);
    expect(titleArtOpacity(2_000)).toBe(1);
    expect(titleBackgroundClickSkipsTransition(false)).toBe(true);
  });
});
