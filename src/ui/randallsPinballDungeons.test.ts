import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { activateTitleAction } from './titleScreen';

const component = readFileSync(new URL('./RandallsPinballDungeons.tsx', import.meta.url), 'utf8');
const styles = readFileSync(new URL('./randallsPinballDungeons.css', import.meta.url), 'utf8');

describe("Randall's Pinball Dungeons title screen", () => {
  it('has an empty background layer, a pixelation overlay, and a launcher that bleeds beyond viewport y=0', () => {
    expect(component).toContain('class="randall-dungeons-background"');
    expect(component).toContain('class="randall-dungeons-middleground"');
    expect(component).toContain('class="dungeon-launcher"');
    expect(component).toContain('class="dungeon-launcher-ball"');
    expect(component).toContain('src="/assets/openmoji/1F914.svg"');
    expect(component).toContain('U+1F914');
    expect(component).toContain('class="randall-pixelation-overlay"');
    expect(styles).toContain('.randall-dungeons-screen{position:fixed;inset:0');
    expect(styles).toMatch(/\.dungeon-launcher\{[^}]*top:-22vh[^}]*height:112vh/);
    expect(styles).toMatch(/\.randall-pixelation-overlay\{[^}]*inset:0[^}]*pointer-events:none[^}]*background-size:3px 3px/);
  });

  it('orders the five menu buttons and wires Play, back and shared Exit behavior', () => {
    const labels = ['Play', 'Settings', 'Skill Tree', 'EyeSpiraling!', 'Exit'];
    expect(component).toContain(`const MENU_ITEMS = [${labels.map(label => `'${label}'`).join(', ')}] as const`);
    expect(component).toContain("onClick={label === 'EyeSpiraling!' ? onBack : label === 'Exit' ? exit : label === 'Play' ? () => setScreen('play') : label === 'Settings' ? () => setScreen('settings') : () => setScreen('skills')}");
    expect(component).toContain("activateTitleAction('exit', () => window.close())");
    expect(component).toContain('This tab cannot be closed by the game. You can close it from your browser.');
    const close = vi.fn();
    expect(activateTitleAction('exit', close)).toBe('CLOSE_BLOCKED');
    expect(close).toHaveBeenCalledOnce();
  });
});
