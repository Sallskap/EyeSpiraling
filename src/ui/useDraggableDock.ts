import { useEffect, useRef } from 'preact/hooks';

interface SavedDock { left: number; top: number; }
interface LegacyDock { x: number; y: number; }
interface DragState { pointerId: number; startX: number; startY: number; originX: number; originY: number; baseLeft: number; baseTop: number; }
export interface DockRect { left: number; top: number; width: number; height: number; }

export function clampDockPosition(left: number, top: number, width: number, height: number, viewportWidth: number, viewportHeight: number): { left: number; top: number } {
  return {
    left: Math.max(0, Math.min(left, Math.max(0, viewportWidth - width))),
    top: Math.max(0, Math.min(top, Math.max(0, viewportHeight - height))),
  };
}

export function dockTranslationForAnchor(rect: DockRect, left: number, top: number, viewportWidth: number, viewportHeight: number): { x: number; y: number } {
  const position = clampDockPosition(left, top, rect.width, rect.height, viewportWidth, viewportHeight);
  return { x: position.left - rect.left, y: position.top - rect.top };
}

export function saveDockPosition(rect: DockRect, viewportWidth: number, viewportHeight: number): { left: number; top: number } {
  return clampDockPosition(rect.left, rect.top, rect.width, rect.height, viewportWidth, viewportHeight);
}

export function dockPositionStorageKey(storageKey: string): string { return `eyespiraling-hud:v2:${storageKey}`; }

export function readSavedDockPosition(value: string | null, viewportWidth: number, viewportHeight: number): { left: number; top: number } | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as SavedDock;
    return Number.isFinite(parsed.left) && Number.isFinite(parsed.top)
      ? clampDockPosition(parsed.left, parsed.top, 0, 0, viewportWidth, viewportHeight)
      : null;
  } catch { return null; }
}

export function serializeDockPosition(rect: DockRect, viewportWidth: number, viewportHeight: number): string {
  return JSON.stringify(saveDockPosition(rect, viewportWidth, viewportHeight));
}

export function clampPanelTranslation(rect: DockRect, offsetX: number, offsetY: number, viewportWidth: number, viewportHeight: number, gutter = 0): { x: number; y: number } {
  const minX = gutter - rect.left;
  const minY = gutter - rect.top;
  const maxX = viewportWidth - gutter - rect.left - rect.width;
  const maxY = viewportHeight - gutter - rect.top - rect.height;
  return {
    x: maxX < minX ? gutter - rect.left : Math.max(minX, Math.min(offsetX, maxX)),
    y: maxY < minY ? gutter - rect.top : Math.max(minY, Math.min(offsetY, maxY)),
  };
}

export function separatePanelTranslation(rect: DockRect, offsetX: number, offsetY: number, viewportWidth: number, viewportHeight: number, obstacles: readonly DockRect[], gutter = 0, gap = 10): { x: number; y: number } {
  const clamped = clampPanelTranslation(rect, offsetX, offsetY, viewportWidth, viewportHeight, gutter);
  const overlaps = (x: number, y: number, obstacle: DockRect) => rect.left + x < obstacle.left + obstacle.width + gap
    && rect.left + x + rect.width + gap > obstacle.left
    && rect.top + y < obstacle.top + obstacle.height + gap
    && rect.top + y + rect.height + gap > obstacle.top;
  if (obstacles.every(obstacle => !overlaps(clamped.x, clamped.y, obstacle))) return clamped;
  const candidates = obstacles.flatMap(obstacle => [
    clampPanelTranslation(rect, obstacle.left - gap - rect.width - rect.left, clamped.y, viewportWidth, viewportHeight, gutter),
    clampPanelTranslation(rect, obstacle.left + obstacle.width + gap - rect.left, clamped.y, viewportWidth, viewportHeight, gutter),
    clampPanelTranslation(rect, clamped.x, obstacle.top - gap - rect.height - rect.top, viewportWidth, viewportHeight, gutter),
    clampPanelTranslation(rect, clamped.x, obstacle.top + obstacle.height + gap - rect.top, viewportWidth, viewportHeight, gutter),
  ]);
  return candidates
    .filter(candidate => obstacles.every(obstacle => !overlaps(candidate.x, candidate.y, obstacle)))
    .sort((a, b) => (a.x - clamped.x) ** 2 + (a.y - clamped.y) ** 2 - ((b.x - clamped.x) ** 2 + (b.y - clamped.y) ** 2))[0] ?? clamped;
}

export function snapDockOffsets(rect: DockRect, offsetX: number, offsetY: number, viewportWidth: number, viewportHeight: number, threshold = 10): { x: number; y: number } {
  let x = offsetX;
  let y = offsetY;
  const leftGap = rect.left;
  const rightGap = viewportWidth - rect.left - rect.width;
  const topGap = rect.top;
  const bottomGap = viewportHeight - rect.top - rect.height;
  if (leftGap >= 0 && leftGap <= threshold) x -= leftGap;
  else if (rightGap >= 0 && rightGap <= threshold) x += rightGap;
  if (topGap >= 0 && topGap <= threshold) y -= topGap;
  else if (bottomGap >= 0 && bottomGap <= threshold) y += bottomGap;
  return clampPanelTranslation({ left: rect.left - offsetX, top: rect.top - offsetY, width: rect.width, height: rect.height }, x, y, viewportWidth, viewportHeight, 0);
}

/** Makes a HUD panel freely movable, snapping only when released within 10px of an edge. */
let nextFocusZIndex = 50;
export function useDraggableDock(storageKey: string, active = true, preventOverlap = false) {
  const panelRef = useRef<HTMLElement>(null);
  const handleRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const panel = panelRef.current;
    const handle = handleRef.current;
    if (!active || !panel || !handle) return;
    let x = 0;
    let y = 0;
    let drag: DragState | null = null;
    if (getComputedStyle(panel).position === 'static') panel.style.position = 'relative';
    if (!panel.style.zIndex) panel.style.zIndex = String(nextFocusZIndex++);
    const savedKey = dockPositionStorageKey(storageKey);
    const legacyKey = `eyespiraling-hud:${storageKey}`;
    let lastLeft = Number.NaN;
    let lastTop = Number.NaN;
    const initialBounds = panel.getBoundingClientRect();
    try {
      const saved = readSavedDockPosition(localStorage.getItem(savedKey), window.innerWidth, window.innerHeight);
      if (saved) {
        ({ x, y } = dockTranslationForAnchor(initialBounds, saved.left, saved.top, window.innerWidth, window.innerHeight));
      } else {
        const legacy = localStorage.getItem(legacyKey);
        if (legacy) {
          const parsed = JSON.parse(legacy) as LegacyDock;
          if (Number.isFinite(parsed.x) && Number.isFinite(parsed.y)) { x = parsed.x; y = parsed.y; }
        }
      }
    } catch { /* An invalid or unavailable storage entry leaves the default layout. */ }
    panel.style.translate = x || y ? `${x}px ${y}px` : 'none';

    const clampCurrentPosition = () => {
      if (drag) return;
      const bounds = panel.getBoundingClientRect();
      const clamped = clampPanelTranslation({ left: bounds.left - x, top: bounds.top - y, width: bounds.width, height: bounds.height }, x, y, window.innerWidth, window.innerHeight);
      x = clamped.x; y = clamped.y;
      panel.style.translate = x || y ? `${x}px ${y}px` : 'none';
    };
    clampCurrentPosition();
    const rememberPosition = () => {
      const bounds = panel.getBoundingClientRect();
      lastLeft = bounds.left;
      lastTop = bounds.top;
    };
    const save = () => {
      try {
        const bounds = panel.getBoundingClientRect();
        localStorage.setItem(savedKey, serializeDockPosition(bounds, window.innerWidth, window.innerHeight));
      } catch { /* Storage is optional. */ }
    };
    const preserveAnchor = () => {
      if (drag || !Number.isFinite(lastLeft) || !Number.isFinite(lastTop)) return;
      const bounds = panel.getBoundingClientRect();
      if (Math.abs(bounds.left - lastLeft) < 0.5 && Math.abs(bounds.top - lastTop) < 0.5) return;
      const baseRect = { left: bounds.left - x, top: bounds.top - y, width: bounds.width, height: bounds.height };
      ({ x, y } = dockTranslationForAnchor(baseRect, lastLeft, lastTop, window.innerWidth, window.innerHeight));
      panel.style.translate = x || y ? `${x}px ${y}px` : 'none';
      rememberPosition();
      save();
    };
    rememberPosition();
    save();

    const focusPanel = () => {
      if (nextFocusZIndex > 99) nextFocusZIndex = 50;
      panel.style.zIndex = String(nextFocusZIndex++);
    };
    const begin = (event: PointerEvent) => {
      if (event.button !== 0 || (event.target instanceof Element && event.target.closest('button:not(.drag-grip), a, input'))) return;
      event.preventDefault();
      const bounds = panel.getBoundingClientRect();
      drag = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, originX: x, originY: y, baseLeft: bounds.left - x, baseTop: bounds.top - y };
      panel.classList.add('is-dragging');
      focusPanel();
      panel.style.touchAction = 'none';
      try { handle.setPointerCapture(event.pointerId); } catch { /* Window listeners continue the drag when capture is unavailable. */ }
    };
    const move = (event: PointerEvent) => {
      if (!drag || event.pointerId !== drag.pointerId) return;
      const bounds = panel.getBoundingClientRect();
      const baseRect = { left: drag.baseLeft, top: drag.baseTop, width: bounds.width, height: bounds.height };
      const desiredX = drag.originX + event.clientX - drag.startX;
      const desiredY = drag.originY + event.clientY - drag.startY;
      const obstacles = preventOverlap ? Array.from(document.querySelectorAll<HTMLElement>('.scanner.dockable-panel')).filter(item => item !== panel).map(item => {
        const other = item.getBoundingClientRect();
        return { left: other.left, top: other.top, width: other.width, height: other.height };
      }) : [];
      const translated = preventOverlap
        ? separatePanelTranslation(baseRect, desiredX, desiredY, window.innerWidth, window.innerHeight, obstacles)
        : clampPanelTranslation(baseRect, desiredX, desiredY, window.innerWidth, window.innerHeight);
      x = translated.x;
      y = translated.y;
      panel.style.translate = `${x}px ${y}px`;
      rememberPosition();
    };
    const end = (event: PointerEvent) => {
      if (!drag || event.pointerId !== drag.pointerId) return;
      const bounds = panel.getBoundingClientRect();
      const snapped = snapDockOffsets(bounds, x, y, window.innerWidth, window.innerHeight);
      const baseRect = { left: bounds.left - x, top: bounds.top - y, width: bounds.width, height: bounds.height };
      const obstacles = preventOverlap ? Array.from(document.querySelectorAll<HTMLElement>('.scanner.dockable-panel')).filter(item => item !== panel).map(item => {
        const other = item.getBoundingClientRect();
        return { left: other.left, top: other.top, width: other.width, height: other.height };
      }) : [];
      const resolved = preventOverlap ? separatePanelTranslation(baseRect, snapped.x, snapped.y, window.innerWidth, window.innerHeight, obstacles) : snapped;
      x = resolved.x; y = resolved.y;
      panel.style.translate = `${x}px ${y}px`;
      panel.classList.remove('is-dragging');
      panel.style.touchAction = '';
      save();
      rememberPosition();
      drag = null;
    };
    const resetLayout = () => {
      x = 0; y = 0; drag = null;
      panel.style.translate = 'none';
      panel.classList.remove('is-dragging');
      panel.style.touchAction = '';
      try { localStorage.removeItem(savedKey); localStorage.removeItem(legacyKey); } catch { /* Storage is optional. */ }
      rememberPosition();
    };
    const resize = () => { preserveAnchor(); clampCurrentPosition(); rememberPosition(); save(); };
    const observer = typeof MutationObserver === 'undefined' ? null : new MutationObserver(preserveAnchor);
    observer?.observe(panel.parentElement ?? document.body, { subtree: true, childList: true, attributes: true, characterData: true });

    handle.addEventListener('pointerdown', begin);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    window.addEventListener('resize', resize);
    window.addEventListener('eyespiraling-reset-hud', resetLayout);
    return () => {
      handle.removeEventListener('pointerdown', begin);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      window.removeEventListener('resize', resize);
      window.removeEventListener('eyespiraling-reset-hud', resetLayout);
      observer?.disconnect();
    };
  }, [storageKey, active]);

  return { panelRef, handleRef };
}
