import { useEffect, useRef } from 'preact/hooks';

export interface DockRect { left: number; top: number; width: number; height: number; }
export type DockCoordinateSpace = 'document' | 'viewport';
export interface DockOptions {
  readonly coordinateSpace?: DockCoordinateSpace;
  readonly defaultPosition?: (width: number, height: number, panelWidth: number, panelHeight: number) => { left: number; top: number };
}
export interface DockPanelState extends DockRect { readonly key: string; }
interface SavedDock { left: number; top: number; }
interface DockRecord {
  readonly key: string;
  readonly space: DockCoordinateSpace;
  readonly panel: HTMLElement;
  position: SavedDock;
  /** The player (or a push) has moved it. Until then it follows its place in the page. */
  pinned: boolean;
  follow: () => void;
  apply: (position: SavedDock) => void;
  save: () => void;
  bounds: () => { width: number; height: number };
}

export const HUD_COLLISION_STORAGE_KEY = 'eyespiraling-hud-collision:v1';
export const HUD_SNAP_STORAGE_KEY = 'eyespiraling-hud-snap:v1';
const DOCK_STORAGE_PREFIX = 'eyespiraling-hud:v5';
const records = new Map<HTMLElement, DockRecord>();
let focusZIndex = 50;
let collisionEnabled = true;
let snapToWallsEnabled = true;

export function readHudCollisionSetting(value: string | null): boolean {
  return value === null ? true : value === 'true';
}

export function initializeHudCollisionSetting(): boolean {
  try { return readHudCollisionSetting(localStorage.getItem(HUD_COLLISION_STORAGE_KEY)); }
  catch { return true; }
}

export function persistHudCollisionSetting(enabled: boolean, storage: Pick<Storage, 'setItem'>): void {
  storage.setItem(HUD_COLLISION_STORAGE_KEY, String(enabled));
}

export function readHudSnapSetting(value: string | null): boolean {
  return value === null ? true : value === 'true';
}

export function initializeHudSnapSetting(): boolean {
  try { return readHudSnapSetting(localStorage.getItem(HUD_SNAP_STORAGE_KEY)); }
  catch { return true; }
}

export function persistHudSnapSetting(enabled: boolean, storage: Pick<Storage, 'setItem'>): void {
  storage.setItem(HUD_SNAP_STORAGE_KEY, String(enabled));
}

collisionEnabled = typeof window === 'undefined' ? true : initializeHudCollisionSetting();
snapToWallsEnabled = typeof window === 'undefined' ? true : initializeHudSnapSetting();

export function setHudCollisionEnabled(enabled: boolean): void {
  collisionEnabled = enabled;
  try { persistHudCollisionSetting(enabled, localStorage); }
  catch { /* The setting still applies for this session when storage is unavailable. */ }
}

export function setHudSnapToWallsEnabled(enabled: boolean): void {
  snapToWallsEnabled = enabled;
  try { persistHudSnapSetting(enabled, localStorage); }
  catch { /* The setting still applies for this session when storage is unavailable. */ }
}

export function dockPositionStorageKey(key: string, space: DockCoordinateSpace = 'document'): string {
  return `${DOCK_STORAGE_PREFIX}:${space}:${key}`;
}

export function dockCssPosition(position: SavedDock, space: DockCoordinateSpace, rootOrigin = { left: 0, top: 0 }): SavedDock {
  return space === 'document'
    ? { left: position.left - rootOrigin.left, top: position.top - rootOrigin.top }
    : position;
}

export function dockPointerPoint(clientX: number, clientY: number, space: DockCoordinateSpace, scrollX: number, scrollY: number): SavedDock {
  return space === 'document'
    ? { left: clientX + scrollX, top: clientY + scrollY }
    : { left: clientX, top: clientY };
}

export function clampDockPosition(left: number, top: number, width: number, height: number, boundsWidth: number, boundsHeight: number): SavedDock {
  return {
    left: Math.max(0, Math.min(left, Math.max(0, boundsWidth - width))),
    top: Math.max(0, Math.min(top, Math.max(0, boundsHeight - height))),
  };
}

export function readSavedDockPosition(value: string | null, boundsWidth: number, boundsHeight: number, width = 0, height = 0, constrainToBounds = true): SavedDock | null {
  if (!value) return null;
  try {
    const saved = JSON.parse(value) as SavedDock;
    return Number.isFinite(saved.left) && Number.isFinite(saved.top)
      ? constrainToBounds ? clampDockPosition(saved.left, saved.top, width, height, boundsWidth, boundsHeight) : { left: saved.left, top: saved.top }
      : null;
  } catch { return null; }
}

export function edgeSnapDockPosition(rect: DockRect, boundsWidth: number, boundsHeight: number, threshold = 12): SavedDock {
  let { left, top } = rect;
  const right = boundsWidth - left - rect.width;
  const bottom = boundsHeight - top - rect.height;
  if (left <= threshold) left = 0;
  else if (right <= threshold) left = boundsWidth - rect.width;
  if (top <= threshold) top = 0;
  else if (bottom <= threshold) top = boundsHeight - rect.height;
  return clampDockPosition(left, top, rect.width, rect.height, boundsWidth, boundsHeight);
}

export function dockReleasePosition(rect: DockRect, boundsWidth: number, boundsHeight: number, snapToWalls: boolean): SavedDock {
  return snapToWalls ? edgeSnapDockPosition(rect, boundsWidth, boundsHeight) : { left: rect.left, top: rect.top };
}

export function defaultScannerPosition(index: number, width: number, height: number, panelWidth: number, panelHeight: number, columns = Math.max(1, Math.floor((Math.min(width - 24, 900) - 8 + 10) / (Math.min(panelWidth, 260) + 10)))): SavedDock {
  const gap = 12;
  const column = index % columns;
  const row = Math.floor(index / columns);
  const left = Math.max(gap, width - gap - panelWidth - column * (panelWidth + gap));
  const top = gap + row * (panelHeight + gap);
  return clampDockPosition(left, top, panelWidth, panelHeight, width, height);
}

function overlap(a: DockRect, b: DockRect, gap: number): boolean {
  return a.left < b.left + b.width + gap && a.left + a.width + gap > b.left
    && a.top < b.top + b.height + gap && a.top + a.height + gap > b.top;
}

/** Resolve overlaps by keeping the moved panel fixed and pushing its peers to the nearest free side. */
export function resolveDockCollisionPush(panels: readonly DockPanelState[], movedKey: string, proposed: DockRect, boundsWidth: number, boundsHeight: number, gap = 12, constrainToBounds = true): Record<string, SavedDock> {
  const positions: Record<string, SavedDock> = Object.fromEntries(panels.map(panel => [panel.key, { left: panel.left, top: panel.top }]));
  const sizes = new Map(panels.map(panel => [panel.key, { width: panel.width, height: panel.height }]));
  sizes.set(movedKey, { width: proposed.width, height: proposed.height });
  positions[movedKey] = constrainToBounds ? clampDockPosition(proposed.left, proposed.top, proposed.width, proposed.height, boundsWidth, boundsHeight) : { left: proposed.left, top: proposed.top };
  const state = (key: string): DockRect => ({ ...positions[key]!, ...sizes.get(key)! });
  const keys = panels.map(panel => panel.key);
  const push = (movingKey: string, blockerKey: string) => {
    const moving = state(movingKey);
    const blocker = state(blockerKey);
    const options = [
      { left: blocker.left + blocker.width + gap, top: moving.top },
      { left: blocker.left - moving.width - gap, top: moving.top },
      { left: moving.left, top: blocker.top + blocker.height + gap },
      { left: moving.left, top: blocker.top - moving.height - gap },
    ].map(position => constrainToBounds ? clampDockPosition(position.left, position.top, moving.width, moving.height, boundsWidth, boundsHeight) : position);
    const valid = options.filter(position => keys.every(key => key === movingKey || !overlap({ ...position, ...sizes.get(movingKey)! }, state(key), gap)));
    // A peer can be blocked on all four sides after a large panel expands. Search
    // the available bounds for the nearest legal slot instead of accepting overlap.
    if (!valid.length) {
      const step = Math.max(16, gap + 1);
      const topStart = constrainToBounds ? 0 : Math.min(moving.top, blocker.top) - moving.height - gap;
      const topEnd = constrainToBounds ? Math.max(0, boundsHeight - moving.height) : Math.max(moving.top, blocker.top) + moving.height + gap;
      const leftStart = constrainToBounds ? 0 : Math.min(moving.left, blocker.left) - moving.width - gap;
      const leftEnd = constrainToBounds ? Math.max(0, boundsWidth - moving.width) : Math.max(moving.left, blocker.left) + moving.width + gap;
      for (let top = topStart; top <= topEnd; top += step) {
        for (let left = leftStart; left <= leftEnd; left += step) {
          const candidate = { left, top };
          if (keys.every(key => key === movingKey || !overlap({ ...candidate, ...sizes.get(movingKey)! }, state(key), gap))) valid.push(candidate);
        }
      }
    }
    const candidates = valid.length ? valid : options;
    candidates.sort((a, b) => distance(a, positions[movingKey]!) - distance(b, positions[movingKey]!));
    positions[movingKey] = candidates[0]!;
  };
  for (let pass = 0; pass < keys.length * keys.length; pass += 1) {
    let changed = false;
    for (let i = 0; i < keys.length; i += 1) for (let j = i + 1; j < keys.length; j += 1) {
      const first = keys[i]!;
      const second = keys[j]!;
      if (!overlap(state(first), state(second), gap)) continue;
      if (first === movedKey) push(second, first);
      else if (second === movedKey) push(first, second);
      else push(second, first);
      changed = true;
    }
    if (!changed) break;
  }
  return positions;
}

export function resolveDockLayout(panels: readonly DockPanelState[], movedKey: string, proposed: DockRect, boundsWidth: number, boundsHeight: number, enabled: boolean, constrainToBounds = true): Record<string, SavedDock> {
  if (enabled) return resolveDockCollisionPush(panels, movedKey, proposed, boundsWidth, boundsHeight, 12, constrainToBounds);
  return {
    ...Object.fromEntries(panels.map(panel => [panel.key, { left: panel.left, top: panel.top }])),
    [movedKey]: constrainToBounds ? clampDockPosition(proposed.left, proposed.top, proposed.width, proposed.height, boundsWidth, boundsHeight) : { left: proposed.left, top: proposed.top },
  };
}

function distance(a: SavedDock, b: SavedDock): number { return (a.left - b.left) ** 2 + (a.top - b.top) ** 2; }

function boundsFor(space: DockCoordinateSpace): { width: number; height: number } {
  return space === 'viewport'
    ? { width: window.innerWidth, height: window.innerHeight }
    : { width: Math.max(document.documentElement.scrollWidth, document.body?.scrollWidth ?? 0), height: Math.max(document.documentElement.scrollHeight, document.body?.scrollHeight ?? 0) };
}

function positionInSpace(panel: HTMLElement, space: DockCoordinateSpace): DockRect {
  const rect = panel.getBoundingClientRect();
  return { left: rect.left + (space === 'document' ? window.scrollX : 0), top: rect.top + (space === 'document' ? window.scrollY : 0), width: rect.width, height: rect.height };
}

function registerDock(panel: HTMLElement, record: DockRecord): void { records.set(panel, record); }

function removeDock(panel: HTMLElement): void { records.delete(panel); }

/** Puts every panel nobody has moved back in its place in the page. Returns true if some panels have been moved. */
export function reflowDocks(): boolean {
  let pinned = false;
  for (const record of records.values()) {
    if (record.space !== 'document') continue;
    if (record.pinned) pinned = true;
    else record.follow();
  }
  return pinned;
}

function applyCollisionLayout(active: DockRecord, proposed: DockRect, byPlayer = false): void {
  const sameSpace = [...records.values()].filter(record => record.space === active.space);
  if (!collisionEnabled || sameSpace.length < 2) {
    const bounds = active.bounds();
    const next = snapToWallsEnabled ? clampDockPosition(proposed.left, proposed.top, proposed.width, proposed.height, bounds.width, bounds.height) : { left: proposed.left, top: proposed.top };
    active.position = next;
    active.apply(next);
    return;
  }
  const panels = sameSpace.map(record => ({ key: record.key, ...positionInSpace(record.panel, record.space) }));
  const bounds = active.bounds();
  const resolved = resolveDockLayout(panels, active.key, proposed, bounds.width, bounds.height, collisionEnabled, snapToWallsEnabled);
  for (const record of sameSpace) {
    const position = resolved[record.key];
    if (!position) continue;
    if (byPlayer && (Math.abs(position.left - record.position.left) > 1 || Math.abs(position.top - record.position.top) > 1)) record.pinned = true;
    record.position = position;
    record.apply(position);
    record.save();
  }
}

function focus(panel: HTMLElement): void {
  if (focusZIndex > 99) focusZIndex = 50;
  panel.style.zIndex = String(focusZIndex++);
}

function installDock(panel: HTMLElement, handles: readonly HTMLElement[], key: string, space: DockCoordinateSpace, defaultPosition?: DockOptions['defaultPosition']): () => void {
  const storageKey = dockPositionStorageKey(key, space);
  const initial = positionInSpace(panel, space);
  const root = space === 'document' ? panel.closest<HTMLElement>('.game-shell') ?? document.body : null;
  const rootOrigin = () => {
    if (!root) return { left: 0, top: 0 };
    const rect = root.getBoundingClientRect();
    return { left: rect.left + window.scrollX + root.clientLeft, top: rect.top + window.scrollY + root.clientTop };
  };
  const original = getComputedStyle(panel);
  const placeholder = document.createElement('div');
  placeholder.setAttribute('aria-hidden', 'true');
  placeholder.dataset.hudAnchorPlaceholder = key;
  Object.assign(placeholder.style, {
    boxSizing: 'border-box', visibility: 'hidden', pointerEvents: 'none',
    width: `${initial.width}px`, height: `${initial.height}px`,
    marginTop: original.marginTop, marginRight: original.marginRight,
    marginBottom: original.marginBottom, marginLeft: original.marginLeft,
    flex: original.flex, gridColumn: original.gridColumn, gridRow: original.gridRow,
    alignSelf: original.alignSelf, justifySelf: original.justifySelf,
  });
  if (space === 'viewport') placeholder.style.display = 'none'; // Floating panels hold no place in the page.
  panel.parentElement?.insertBefore(placeholder, panel);
  let position = { left: initial.left, top: initial.top };
  let drag: { pointerId: number; startX: number; startY: number; originLeft: number; originTop: number } | null = null;
  let pinned = false;
  const apply = (next: SavedDock) => {
    position = next;
    const css = dockCssPosition(next, space, rootOrigin());
    panel.style.position = space === 'document' ? 'absolute' : 'fixed';
    panel.style.left = `${css.left}px`;
    panel.style.top = `${css.top}px`;
    panel.style.right = 'auto';
    panel.style.bottom = 'auto';
    panel.style.transform = 'none';
    panel.style.translate = 'none';
  };
  const record: DockRecord = {
    key, space, panel,
    get position() { return position; },
    set position(next) { position = next; },
    get pinned() { return pinned; },
    set pinned(next) { pinned = next; },
    follow: () => {
      if (drag) return;
      // Stretch with the page, so resizing the window keeps the layout whole.
      placeholder.style.width = 'auto';
      const rect = placeholder.getBoundingClientRect();
      if (!rect.width) return;
      panel.style.width = `${rect.width}px`;
      apply({ left: rect.left + window.scrollX, top: rect.top + window.scrollY });
    },
    apply,
    bounds: () => boundsFor(space),
    save: () => {
      if (!pinned) return;
      try { localStorage.setItem(storageKey, JSON.stringify(position)); } catch { /* Storage is optional. */ }
    },
  };
  /** An unmoved floating panel goes back to its own spot, then up as far as it needs to stay on screen. */
  const applyDefault = () => {
    const size = panel.getBoundingClientRect();
    const at = defaultPosition!(window.innerWidth, window.innerHeight, size.width, size.height);
    apply(clampDockPosition(at.left, at.top, size.width, size.height, window.innerWidth, window.innerHeight));
  };
  const bounds = boundsFor(space);
  const width = Math.min(initial.width, Math.max(1, (space === 'viewport' ? window.innerWidth : bounds.width) - 24));
  panel.style.width = `${width}px`;
  try {
    const saved = readSavedDockPosition(localStorage.getItem(storageKey), bounds.width, bounds.height, initial.width, initial.height, snapToWallsEnabled);
    pinned = saved !== null;
    position = saved ?? defaultPosition?.(bounds.width, bounds.height, width, initial.height) ?? position;
  } catch { position = defaultPosition?.(bounds.width, bounds.height, width, initial.height) ?? position; }
  apply(position);
  if (!pinned && space === 'viewport' && defaultPosition) applyDefault();
  placeholder.style.width = `${panel.getBoundingClientRect().width}px`;
  placeholder.style.height = `${panel.getBoundingClientRect().height}px`;
  registerDock(panel, record);
  record.save();
  if (space === 'document') reflowDocks();

  const toSpace = (event: PointerEvent) => dockPointerPoint(event.clientX, event.clientY, space, window.scrollX, window.scrollY);
  const begin = (event: PointerEvent) => {
    if (event.button !== 0 || (event.target instanceof Element && event.target.closest('button:not(.drag-grip),a,input,select,textarea'))) return;
    event.preventDefault();
    const point = toSpace(event);
    drag = { pointerId: event.pointerId, startX: point.left, startY: point.top, originLeft: position.left, originTop: position.top };
    panel.classList.add('is-dragging');
    focus(panel);
    panel.style.touchAction = 'none';
    try { (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId); } catch { /* Window listeners remain active. */ }
  };
  const move = (event: PointerEvent) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    pinned = true;
    const point = toSpace(event);
    const left = drag.originLeft + point.left - drag.startX;
    const top = drag.originTop + point.top - drag.startY;
    const rect = positionInSpace(panel, space);
    applyCollisionLayout(record, { left, top, width: rect.width, height: rect.height }, true);
  };
  const end = (event: PointerEvent) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    if (!pinned) { panel.classList.remove('is-dragging'); panel.style.touchAction = ''; drag = null; return; }
    const client = panel.getBoundingClientRect();
    const bounds = boundsFor(space);
    const snapBounds = space === 'viewport' ? bounds : { width: window.innerWidth, height: window.innerHeight };
    const snappedClient = dockReleasePosition({ left: client.left, top: client.top, width: client.width, height: client.height }, snapBounds.width, snapBounds.height, snapToWallsEnabled);
    const final = snapToWallsEnabled && space === 'document'
      ? clampDockPosition(snappedClient.left + window.scrollX, snappedClient.top + window.scrollY, client.width, client.height, bounds.width, bounds.height)
      : snapToWallsEnabled ? clampDockPosition(snappedClient.left, snappedClient.top, client.width, client.height, bounds.width, bounds.height)
        : space === 'document' ? { left: client.left + window.scrollX, top: client.top + window.scrollY } : snappedClient;
    applyCollisionLayout(record, { ...final, width: client.width, height: client.height }, true);
    panel.classList.remove('is-dragging');
    panel.style.touchAction = '';
    drag = null;
    record.save();
  };
  const resize = () => {
    if (drag) return;
    if (!pinned && space === 'document') { record.follow(); return; }
    if (!pinned && defaultPosition) { applyDefault(); return; }
    const updatedBounds = boundsFor(space);
    const size = panel.getBoundingClientRect();
    const clamped = snapToWallsEnabled ? clampDockPosition(position.left, position.top, size.width, size.height, updatedBounds.width, updatedBounds.height) : position;
    apply(clamped);
    record.save();
  };
  const reset = () => {
    drag = null;
    pinned = false;
    if (space === 'document') reflowDocks();
    else if (defaultPosition) applyDefault();
    else apply({ left: initial.left, top: initial.top });
    panel.classList.remove('is-dragging');
    panel.style.touchAction = '';
    try { localStorage.removeItem(storageKey); } catch { /* Storage is optional. */ }
  };
  const resizeObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => {
    const size = panel.getBoundingClientRect();
    const previousWidth = Number(placeholder.dataset.dockWidth ?? initial.width);
    const previousHeight = Number(placeholder.dataset.dockHeight ?? initial.height);
    placeholder.style.width = space === 'document' && !pinned ? 'auto' : `${size.width}px`;
    placeholder.style.height = `${size.height}px`;
    placeholder.dataset.dockWidth = String(size.width);
    placeholder.dataset.dockHeight = String(size.height);
    // Re-run collision resolution when an editor expands or a dock changes size.
    // This uses the record's coordinate space, so viewport scanners never push document docks.
    if (!drag && (Math.abs(previousWidth - size.width) > .5 || Math.abs(previousHeight - size.height) > .5)) {
      if (space === 'document' && !reflowDocks()) return;
      if (!pinned && defaultPosition) { applyDefault(); return; }
      const bounds = boundsFor(space);
      applyCollisionLayout(record, { ...position, width: size.width, height: size.height });
      const current = positionInSpace(panel, space);
      const clamped = snapToWallsEnabled ? clampDockPosition(current.left, current.top, size.width, size.height, bounds.width, bounds.height) : current;
      if (clamped.left !== current.left || clamped.top !== current.top) applyCollisionLayout(record, { ...clamped, width: size.width, height: size.height });
      record.save();
    }
  });
  resizeObserver?.observe(panel);
  for (const handle of handles) handle.addEventListener('pointerdown', begin);
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', end);
  window.addEventListener('resize', resize);
  window.addEventListener('eyespiraling-reset-hud', reset);
  return () => {
    removeDock(panel);
    queueMicrotask(reflowDocks);
    resizeObserver?.disconnect();
    for (const handle of handles) handle.removeEventListener('pointerdown', begin);
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', end);
    window.removeEventListener('pointercancel', end);
    window.removeEventListener('resize', resize);
    window.removeEventListener('eyespiraling-reset-hud', reset);
    placeholder.remove();
  };
}

export function useDraggableDock(storageKey: string, active = true, options: DockOptions = {}) {
  const panelRef = useRef<HTMLElement>(null);
  const handleRef = useRef<HTMLElement>(null);
  const secondaryHandleRef = useRef<HTMLElement>(null);
  const defaultPositionRef = useRef(options.defaultPosition);
  defaultPositionRef.current = options.defaultPosition;
  useEffect(() => {
    const panel = panelRef.current;
    const handles = [handleRef.current, secondaryHandleRef.current].filter((handle): handle is HTMLElement => !!handle);
    if (!active || !panel || handles.length === 0) return;
    return installDock(panel, handles, storageKey, options.coordinateSpace ?? 'document', defaultPositionRef.current);
  }, [storageKey, active, options.coordinateSpace]);
  return { panelRef, handleRef, secondaryHandleRef };
}
