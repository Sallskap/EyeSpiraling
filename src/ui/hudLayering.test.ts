import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const styles = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');

function declarations(selector: string): string {
  const start = styles.indexOf(`${selector}{`);
  if (start < 0) throw new Error(`Missing CSS rule for ${selector}`);
  const bodyStart = start + selector.length + 1;
  const end = styles.indexOf('}', bodyStart);
  if (end < 0) throw new Error(`Unclosed CSS rule for ${selector}`);
  return styles.slice(bodyStart, end);
}

function zIndex(selector: string): number {
  const value = declarations(selector).match(/z-index\s*:\s*(\d+)/)?.[1];
  if (!value) throw new Error(`Missing numeric z-index for ${selector}`);
  return Number(value);
}

describe('HUD drag and menu layers', () => {
  it('keeps page panels draggable above sibling HUDs and scanners above page panels', () => {
    expect(zIndex('.dockable-panel.is-dragging')).toBeGreaterThan(99);
    expect(zIndex('.scanner-stack,.scanner.dockable-panel')).toBeGreaterThan(zIndex('.dockable-panel.is-dragging'));
  });

  it('places a blocking blurred menu backdrop above page HUDs, scanners, and fixed notices', () => {
    const backdrop = declarations('.menu-backdrop');
    expect(zIndex('.menu-backdrop')).toBeGreaterThan(zIndex('.scanner-stack,.scanner.dockable-panel'));
    expect(zIndex('.menu-backdrop')).toBeGreaterThan(zIndex('.simulation-error'));
    expect(backdrop).toMatch(/backdrop-filter\s*:\s*blur\(/);
    expect(backdrop).toMatch(/pointer-events\s*:\s*auto/);
  });
});
