import { describe, expect, it } from 'vitest';
import { clampDockPosition, defaultScannerPosition, dockCssPosition, dockPointerPoint, dockPositionStorageKey, dockReleasePosition, edgeSnapDockPosition, HUD_COLLISION_STORAGE_KEY, HUD_SNAP_STORAGE_KEY, persistHudCollisionSetting, persistHudSnapSetting, readHudCollisionSetting, readHudSnapSetting, readSavedDockPosition, resolveDockLayout } from './useDraggableDock';

describe('HUD anchor layout', () => {
  it('uses stable CSS-pixel scanner dimensions across ordinary laptop and desktop heights', () => {
    expect(defaultScannerPosition(0, 1_366, 768, 260, 420)).toEqual({ left: 1_094, top: 12 });
    expect(defaultScannerPosition(0, 1_920, 1_080, 260, 420)).toEqual({ left: 1_648, top: 12 });
    expect(defaultScannerPosition(1, 1_366, 768, 260, 420)).toEqual({ left: 822, top: 12 });
  });

  it('snaps near or past a viewport edge and preserves an interior drop', () => {
    const bounds = { width: 1_000, height: 800 };
    expect(edgeSnapDockPosition({ left: 9, top: 140, width: 200, height: 120 }, bounds.width, bounds.height)).toEqual({ left: 0, top: 140 });
    expect(edgeSnapDockPosition({ left: 400, top: 300, width: 200, height: 120 }, bounds.width, bounds.height)).toEqual({ left: 400, top: 300 });
    expect(edgeSnapDockPosition({ left: -24, top: 900, width: 200, height: 120 }, bounds.width, bounds.height)).toEqual({ left: 0, top: 680 });
    expect(clampDockPosition(900, 750, 200, 120, bounds.width, bounds.height)).toEqual({ left: 800, top: 680 });
  });

  it('persists the wall-snap setting and clamps without magnetizing when disabled', () => {
    expect(readHudSnapSetting(null)).toBe(true);
    expect(readHudSnapSetting('false')).toBe(false);
    expect(readHudSnapSetting('true')).toBe(true);
    const storage = new Map<string, string>();
    persistHudSnapSetting(false, { setItem: (key, value) => storage.set(key, value) });
    expect(storage.get(HUD_SNAP_STORAGE_KEY)).toBe('false');
    expect(dockReleasePosition({ left: 9, top: 140, width: 200, height: 120 }, 1_000, 800, false)).toEqual({ left: 9, top: 140 });
    expect(dockReleasePosition({ left: 9, top: 140, width: 200, height: 120 }, 1_000, 800, true)).toEqual({ left: 0, top: 140 });
    expect(readSavedDockPosition(JSON.stringify({ left: 9, top: 140 }), 1_000, 800, 200, 120)).toEqual({ left: 9, top: 140 });
    const outside = { left: -340, top: 940 };
    expect(dockReleasePosition({ ...outside, width: 200, height: 120 }, 1_000, 800, false)).toEqual(outside);
    expect(readSavedDockPosition(JSON.stringify(outside), 1_000, 800, 200, 120, false)).toEqual(outside);
    expect(readSavedDockPosition(JSON.stringify(outside), 1_000, 800, 200, 120, true)).toEqual({ left: 0, top: 680 });
    const offscreen = resolveDockLayout([], 'contract', { ...outside, width: 200, height: 120 }, 1_000, 800, false, false);
    expect(offscreen.contract).toEqual(outside);
  });

  it('keeps scanner positions viewport-bound and page HUD anchors document-bound', () => {
    expect(dockPositionStorageKey('scanner-abc', 'viewport')).toContain(':viewport:scanner-abc');
    expect(dockPositionStorageKey('vitals', 'document')).toContain(':document:vitals');
    const saved = JSON.stringify({ left: 430, top: 650 });
    expect(readSavedDockPosition(saved, 1_000, 800, 260, 120)).toEqual({ left: 430, top: 650 });
    expect(dockCssPosition({ left: 430, top: 650 }, 'viewport', { left: 300, top: 200 })).toEqual({ left: 430, top: 650 });
    expect(dockPointerPoint(40, 80, 'document', 0, 200)).toEqual({ left: 40, top: 280 });
    expect(dockPointerPoint(40, 80, 'viewport', 0, 200)).toEqual({ left: 40, top: 80 });
  });

  it('keeps the document anchor stable through phase and container reflow', () => {
    const anchor = { left: 700, top: 520 };
    const initialShell = { left: 180, top: 30 };
    const phaseShell = { left: 220, top: 90 };
    const initialCss = dockCssPosition(anchor, 'document', initialShell);
    const phaseCss = dockCssPosition(anchor, 'document', phaseShell);
    expect({ left: initialCss.left + initialShell.left, top: initialCss.top + initialShell.top }).toEqual(anchor);
    expect({ left: phaseCss.left + phaseShell.left, top: phaseCss.top + phaseShell.top }).toEqual(anchor);
  });

  it('restores a saved anchor after a panel is removed and later re-added', () => {
    const key = dockPositionStorageKey('contract');
    const storage = new Map<string, string>();
    storage.set(key, JSON.stringify({ left: 515, top: 275 }));
    const readdedPosition = readSavedDockPosition(storage.get(key) ?? null, 1_200, 900, 280, 260);
    expect(readdedPosition).toEqual({ left: 515, top: 275 });
  });

  it('pushes overlapping panels when collision is enabled and allows overlap when disabled', () => {
    const panels = [
      { key: 'field', left: 100, top: 100, width: 200, height: 100 },
      { key: 'vitals', left: 340, top: 100, width: 160, height: 100 },
    ];
    const proposed = { left: 320, top: 100, width: 200, height: 100 };
    const pushed = resolveDockLayout(panels, 'field', proposed, 800, 600, true);
    expect(pushed.field).toEqual({ left: 320, top: 100 });
    expect(pushed.vitals).not.toEqual({ left: 340, top: 100 });
    const pushedRect = { ...pushed.vitals!, width: 160, height: 100 };
    expect(pushedRect.left >= pushed.field!.left + 200 + 12 || pushedRect.left + 160 + 12 <= pushed.field!.left
      || pushedRect.top >= pushed.field!.top + 100 + 12 || pushedRect.top + 100 + 12 <= pushed.field!.top).toBe(true);
    const overlapping = resolveDockLayout(panels, 'field', proposed, 800, 600, false);
    expect(overlapping.field).toEqual({ left: 320, top: 100 });
    expect(overlapping.vitals).toEqual({ left: 340, top: 100 });
  });

  it('reconciles an expanded editor against same-space HUDs while keeping viewport scanners isolated', () => {
    const documentPanels = [
      { key: 'pinball-editor', left: 100, top: 80, width: 260, height: 180 },
      { key: 'patron-signal', left: 380, top: 80, width: 200, height: 140 },
      { key: 'vitals', left: 100, top: 280, width: 220, height: 120 },
    ];
    const expandedEditor = { left: 100, top: 80, width: 360, height: 340 };
    const resolved = resolveDockLayout(documentPanels, 'pinball-editor', expandedEditor, 1_000, 800, true);
    const editor = { ...resolved['pinball-editor']!, width: expandedEditor.width, height: expandedEditor.height };
    for (const key of ['patron-signal', 'vitals']) {
      const original = documentPanels.find(panel => panel.key === key)!;
      const pushed = { ...original, ...resolved[key]! };
      expect(pushed.left >= editor.left + editor.width + 12 || pushed.left + pushed.width + 12 <= editor.left
        || pushed.top >= editor.top + editor.height + 12 || pushed.top + pushed.height + 12 <= editor.top).toBe(true);
    }
    // The live scanner occupies its own viewport collision group and is never part of this pass.
    expect(resolveDockLayout(documentPanels, 'pinball-editor', expandedEditor, 1_000, 800, true)).not.toHaveProperty('scanner-1');
    expect(dockPositionStorageKey('pinball', 'document')).not.toBe(dockPositionStorageKey('scanner-1', 'viewport'));
  });

  it('persists the collision menu setting and defaults to enabled', () => {
    expect(readHudCollisionSetting(null)).toBe(true);
    expect(readHudCollisionSetting('true')).toBe(true);
    expect(readHudCollisionSetting('false')).toBe(false);
    const storage = new Map<string, string>();
    persistHudCollisionSetting(false, { setItem: (key, value) => storage.set(key, value) });
    expect(storage.get(HUD_COLLISION_STORAGE_KEY)).toBe('false');
  });
});
