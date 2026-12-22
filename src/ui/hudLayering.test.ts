import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const styles = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');
const appSource = readFileSync(new URL('./App.tsx', import.meta.url), 'utf8');
const scannerSource = readFileSync(new URL('./BottomScanner.tsx', import.meta.url), 'utf8');
const dockSource = readFileSync(new URL('./useDraggableDock.ts', import.meta.url), 'utf8');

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

  it('gives scanner cards nonshrinking readable dimensions and keeps their content scrollable', () => {
    expect(styles).toMatch(/\.scanner\{[^}]*flex:0 0 auto[^}]*min-width:min\(220px,calc\(100vw - 24px\)\)[^}]*min-height:min\(180px,calc\(100vh - 24px\)\)/);
    expect(styles).toMatch(/\.scanner\{[^}]*overflow-x:hidden;overflow-y:auto/);
    expect(scannerSource).toContain('minWidth: `${cardBounds.minWidth}px`');
    expect(scannerSource).toContain('minHeight: `${cardBounds.minHeight}px`');
    expect(scannerSource).toContain("coordinateSpace: 'viewport'");
  });

  it('places a blocking blurred menu backdrop above page HUDs, scanners, and fixed notices', () => {
    const backdrop = declarations('.menu-backdrop');
    expect(zIndex('.menu-backdrop')).toBeGreaterThan(zIndex('.scanner-stack,.scanner.dockable-panel'));
    expect(zIndex('.menu-backdrop')).toBeGreaterThan(zIndex('.simulation-error'));
    expect(backdrop).toMatch(/backdrop-filter\s*:\s*blur\(/);
    expect(backdrop).toMatch(/pointer-events\s*:\s*auto/);
  });

  it('places Scanner 1 on Vital Signs layer during inspection and below the menu otherwise', () => {
    expect(zIndex('.scanner.dockable-panel')).toBeLessThan(zIndex('.menu-backdrop'));
    expect(zIndex('.scanner.dockable-panel.scanner-modifier-inspection')).toBe(zIndex('.vitals.menu-vitals-visible'));
    expect(scannerSource).toContain("scannerIsModifierInspection(unitIndex, modifierPreview) ? ' scanner-modifier-inspection' : ''");
    expect(scannerSource).toContain('<ScannerUnit style={cardStyle}');
    expect(scannerSource).toContain('<div class="scanner-stack"');
    expect(scannerSource.indexOf('<ScannerUnit style={cardStyle}')).toBeLessThan(scannerSource.indexOf('<div class="scanner-stack"'));
  });

  it('raises Vital Signs above the blurred menu backdrop without applying blur to the panel', () => {
    const vitals = declarations('.vitals.menu-vitals-visible');
    expect(zIndex('.vitals.menu-vitals-visible')).toBeGreaterThan(zIndex('.menu-backdrop'));
    expect(vitals).toMatch(/filter\s*:\s*none\s*!important/);
    expect(vitals).toMatch(/pointer-events\s*:\s*auto\s*!important/);
    expect(appSource).toMatch(/vitalsDock\.panelRef[^>]*showMenu \? ' menu-vitals-visible'/);
  });

  it('exposes a persisted HUD collision checkbox in the menu', () => {
    expect(appSource).toMatch(/class="hud-collision-toggle"/);
    expect(appSource).toMatch(/checked=\{hudCollision\}/);
    expect(appSource).toMatch(/setHudCollisionEnabled\(enabled\)/);
    expect(styles).toMatch(/\.hud-collision-toggle input\{[^}]*accent-color/);
  });

  it('exposes persisted wall snapping and registers alternate bottom-right grips for movable panels', () => {
    expect(appSource).toContain('checked={hudSnapToWalls}');
    expect(appSource).toContain('setHudSnapToWallsEnabled(enabled)');
    expect(dockSource).toContain('snapToWallsEnabled');
    expect(dockSource).toContain('secondaryHandleRef');
    expect(styles).toContain('.dockable-panel>.dock-secondary-grip');
    for (const key of ['topbar', 'field', 'vitals', 'contract', 'patron', 'pinball', 'chess', 'pool', 'footer', 'menu']) {
      expect(appSource).toContain(`${key}Dock.secondaryHandleRef`);
    }
    expect(appSource).toContain('onPointerDown={event => event.stopPropagation()}');
    expect(appSource).toContain('RESET HUD POSITIONS · RECOVERY');
    expect(appSource).toContain('Allow free placement beyond the viewport');
    expect(dockSource).toContain('constrainToBounds');
  });

  it('wires all persistent page HUD panels through the same direct-anchor hook with fixed-size defaults', () => {
    for (const key of ['topbar', 'field', 'vitals', 'contract', 'patron', 'pinball', 'footer']) {
      expect(appSource).toContain(`useDraggableDock('${key}'`);
    }
    expect(dockSource).toContain("panel.style.position = space === 'document' ? 'absolute' : 'fixed'");
    expect(dockSource).toContain('panel.style.left = `${css.left}px`');
    expect(dockSource).toContain('panel.style.top = `${css.top}px`');
    expect(styles).toMatch(/\.field-frame\{height:480px;min-height:0\}/);
    expect(styles).toMatch(/\.pinball-table\{max-height:700px\}/);
  });
});
