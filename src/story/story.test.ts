import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CULT_ORDER } from '../meta/progress';
import { BLANK_STAGE, endingBeat, namingScene, panelText, ritualScene, type Cutscene, type RitualBeat } from './cutscenes';
import { EyeDirector, LID_MS, SHUT_MS, lidPaths, type EyeView } from './eyes';
import { NYARL_SHOP_ART, NYARL_SHOP_LINES, PATRON_LINES, lineFor, patronMood, portraitSrc, type PortraitKey } from './patronLines';

const BLINK = LID_MS * 2 + SHUT_MS;
const watch = () => { const seen: EyeView[] = [], eyes = new EyeDirector(view => seen.push(view)); return { seen, eyes }; };
const scene = (...texts: string[]): Cutscene => ({ id: 'x', panels: texts.map(text => ({ text })) });

describe('the eyes', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('change what is behind them only once shut, and stay busy until they are open', () => {
    const { eyes } = watch(), change = vi.fn(() => { expect(eyes.view.shut).toBe(true); });
    eyes.blink('chamber', change); expect(eyes.view).toMatchObject({ shut: true, busy: true, area: 'chamber' });
    vi.advanceTimersByTime(LID_MS - 1); expect(change).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1 + SHUT_MS); expect(change).toHaveBeenCalledOnce(); expect(eyes.view).toMatchObject({ shut: false, busy: true });
    vi.advanceTimersByTime(LID_MS); expect(eyes.busy).toBe(false);
  });
  it('start and end a cutscene shut, and click through its panels', () => {
    const { eyes } = watch(), then = vi.fn(() => { expect(eyes.view).toMatchObject({ shut: true, scene: null }); });
    eyes.play('screen', scene('one', 'two'), then);
    expect(eyes.view).toMatchObject({ shut: true, scene: null });
    eyes.next(); vi.advanceTimersByTime(BLINK - 1); eyes.next(); expect(eyes.view).toMatchObject({ shut: false, panel: 0 }); // Not until they are fully open.
    vi.advanceTimersByTime(60_000); expect(eyes.view.scene?.id).toBe('x'); // It waits for a click.
    eyes.next(); expect(eyes.view).toMatchObject({ panel: 1, shut: false });
    eyes.next(); eyes.next(); expect(eyes.view.shut).toBe(true);
    vi.advanceTimersByTime(BLINK); expect(then).toHaveBeenCalledOnce(); expect(eyes.busy).toBe(false);
  });
  it('take turns, blink when there is no cutscene, and open again after a mistake', () => {
    const { eyes } = watch(), order: string[] = [];
    eyes.play('chamber', null, () => order.push('a')); eyes.blink('chamber', () => order.push('b'));
    vi.advanceTimersByTime(BLINK); expect(order).toEqual(['a']); expect(eyes.busy).toBe(true);
    vi.advanceTimersByTime(BLINK); expect(order).toEqual(['a', 'b']); expect(eyes.busy).toBe(false);
    eyes.blink('screen', () => { throw new Error('oops'); });
    expect(() => vi.advanceTimersByTime(LID_MS)).toThrow('oops');
    vi.advanceTimersByTime(BLINK); expect(eyes.view).toMatchObject({ shut: false, busy: false });
  });
  it('cover everything when shut and nothing when open', () => {
    const edge = (path: string) => [...path.matchAll(/[VQ ](-?\d+\.\d+)/g)].map(m => Number(m[1]));
    expect(edge(lidPaths(0).upper)).toEqual([50, 50, 50]); expect(edge(lidPaths(0).lower)).toEqual([50, 50, 50]);
    expect(Math.max(...edge(lidPaths(1).upper))).toBeLessThan(-5); expect(Math.min(...edge(lidPaths(1).lower))).toBeGreaterThan(105);
  });
});

describe('the words and pictures', () => {
  const there = (src: string) => existsSync(resolve(process.cwd(), `public${src}`));
  it('give every ritual an opening, a boss, a good end and a repeat and a bad end, and the name one on each side', () => {
    const all = [namingScene('before'), namingScene('after'), ...CULT_ORDER.flatMap(cult => (['open', 'boss', 'good', 'again', 'bad'] as RitualBeat[]).map(beat => ritualScene(cult, beat)))];
    expect(new Set(all.map(one => one.id)).size).toBe(all.length);
    for (const one of all) { expect(one.panels.length, one.id).toBeGreaterThan(0); for (const panel of one.panels) { expect(panelText(panel, 'Nahia')).not.toMatch(/[{}]/); expect(there(panel.art ?? (panel.portrait ? portraitSrc(panel.portrait) : BLANK_STAGE))).toBe(true); } }
    for (const one of all) for (const panel of one.panels) for (const icon of panel.cast ?? []) expect(there(`/assets/openmoji/${icon}.svg`), icon).toBe(true);
    expect(namingScene('before').panels.some(panel => panel.text.includes('{name}'))).toBe(false);
    expect(panelText(namingScene('after').panels[0]!, 'Nahia')).toContain('Nahia');
  });
  it('tell a good ending once, then the visit after it, and nothing for a win that opens nothing', () => {
    for (const cult of CULT_ORDER) {
      expect(endingBeat(cult, true, true, [])).toBe('good'); expect(endingBeat(cult, true, true, [`${cult}.good`])).toBe('again');
      expect(endingBeat(cult, true, false, [])).toBeNull(); expect(endingBeat(cult, false, true, [`${cult}.good`])).toBe('bad');
    }
  });
  it('give every patron a picture and something to say in every mood', () => {
    expect(there(NYARL_SHOP_ART)).toBe(true); expect(there(BLANK_STAGE)).toBe(true); expect(NYARL_SHOP_LINES.length).toBeGreaterThan(1);
    for (const [key, moods] of Object.entries(PATRON_LINES)) { expect(there(portraitSrc(key as PortraitKey)), key).toBe(true); for (const lines of Object.values(moods)) expect(lines.every(line => line.trim())).toBe(true); }
    expect(lineFor(['a', 'b'], 'same')).toBe(lineFor(['a', 'b'], 'same')); expect(lineFor([], 'x')).toBe('');
  });
  it('read the mood off the game', () => {
    expect([patronMood('CULT_SELECT', 'READY', 3), patronMood('SHOP', 'COMPLETE', 1), patronMood('ROUND_ACTIVE', 'ACTIVE', 3), patronMood('ROUND_ACTIVE', 'ACTIVE', 1), patronMood('BOSS_ACTIVE', 'ACTIVE', 2), patronMood('GOOD_END', 'COMPLETE', 1), patronMood('TRUE_BAD_END', 'BAD_END', 0)]).toEqual(['greet', 'shop', 'round', 'danger', 'boss', 'won', 'lost']);
  });
});
