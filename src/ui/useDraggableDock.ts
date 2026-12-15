import { useEffect, useRef } from 'preact/hooks';

interface SavedDock { left: number; top: number; }
interface LegacyDock { x: number; y: number; }
interface DragState { pointerId: number; startX: number; startY: number; originX: number; originY: number; baseLeft: number; baseTop: number; }
export interface DockRect { left: number; top: number; width: number; height: number; }
export type DockCoordinateSpace = 'document' | 'viewport';
export interface DockOptions { readonly preventOverlap?: boolean; readonly coordinateSpace?: DockCoordinateSpace; }

export function dockRectInSpace(rect: DockRect, coordinateSpace: DockCoordinateSpace, scrollX: number, scrollY: number): DockRect {
  return coordinateSpace === 'document' ? { ...rect, left: rect.left + scrollX, top: rect.top + scrollY } : rect;
}

export function dockPointerPosition(clientX: number, clientY: number, coordinateSpace: DockCoordinateSpace, scrollX: number, scrollY: number): { x: number; y: number } {
  return coordinateSpace === 'document' ? { x: clientX + scrollX, y: clientY + scrollY } : { x: clientX, y: clientY };
}

export function dockDragOffset(originX: number, originY: number, startX: number, startY: number, currentX: number, currentY: number): { x: number; y: number } {
  return { x: originX + currentX - startX, y: originY + currentY - startY };
}

export function dockTransform(offsetX: number, offsetY: number): string {
  return offsetX || offsetY ? `translate3d(${offsetX}px, ${offsetY}px, 0)` : 'none';
}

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

export function dockPositionStorageKey(storageKey: string, coordinateSpace: DockCoordinateSpace = 'document'): string { return `eyespiraling-hud:v3:${coordinateSpace}:${storageKey}`; }

export function documentAnchorCssPosition(left: number, top: number, containingLeft: number, containingTop: number): { left: number; top: number } {
  return { left: left - containingLeft, top: top - containingTop };
}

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

export function snapDockOffsets(rect: DockRect, offsetX: number, offsetY: number, viewportWidth: number, viewportHeight: number, threshold = 10, clampToViewport = true): { x: number; y: number } {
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
  if (!clampToViewport) return { x, y };
  return clampPanelTranslation({ left: rect.left - offsetX, top: rect.top - offsetY, width: rect.width, height: rect.height }, x, y, viewportWidth, viewportHeight, 0);
}

function installDocumentAnchorDock(panel: HTMLElement, handle: HTMLElement, storageKey: string): () => void {
  const savedKey = dockPositionStorageKey(storageKey, 'document');
  const previousSavedKey = `eyespiraling-hud:v2:${storageKey}`;
  const legacyKey = `eyespiraling-hud:${storageKey}`;
  const getBounds = () => ({
    width: Math.max(document.documentElement.scrollWidth, document.body?.scrollWidth ?? 0),
    height: Math.max(document.documentElement.scrollHeight, document.body?.scrollHeight ?? 0),
  });
  const panelRect = () => dockRectInSpace(panel.getBoundingClientRect(), 'document', window.scrollX, window.scrollY);
  const containingOrigin = () => {
    const parent = panel.offsetParent as HTMLElement | null;
    if (!parent) return { left: 0, top: 0 };
    const rect = parent.getBoundingClientRect();
    return { left: rect.left + window.scrollX + parent.clientLeft, top: rect.top + window.scrollY + parent.clientTop };
  };
  const layoutStyle = getComputedStyle(panel);
  const initialRect = panelRect();
  const defaultAnchor = { left: initialRect.left, top: initialRect.top };
  const placeholder = document.createElement('div');
  placeholder.setAttribute('aria-hidden', 'true');
  placeholder.dataset.hudAnchorPlaceholder = storageKey;
  Object.assign(placeholder.style, {
    boxSizing: 'border-box', visibility: 'hidden', pointerEvents: 'none',
    width: `${initialRect.width}px`, height: `${initialRect.height}px`,
    marginTop: layoutStyle.marginTop, marginRight: layoutStyle.marginRight,
    marginBottom: layoutStyle.marginBottom, marginLeft: layoutStyle.marginLeft,
    flex: layoutStyle.flex, gridColumn: layoutStyle.gridColumn, gridRow: layoutStyle.gridRow,
    alignSelf: layoutStyle.alignSelf, justifySelf: layoutStyle.justifySelf,
  });
  panel.parentElement?.insertBefore(placeholder, panel);

  let left = initialRect.left;
  let top = initialRect.top;
  let drag: { pointerId: number; startX: number; startY: number; originLeft: number; originTop: number } | null = null;
  if (!panel.style.zIndex) panel.style.zIndex = String(nextFocusZIndex++);
  const applyAnchor = (nextLeft: number, nextTop: number) => {
    const origin = containingOrigin();
    const cssPosition = documentAnchorCssPosition(nextLeft, nextTop, origin.left, origin.top);
    panel.style.position = 'absolute';
    panel.style.width = `${initialRect.width}px`;
    panel.style.transform = 'none';
    panel.style.left = `${cssPosition.left}px`;
    panel.style.top = `${cssPosition.top}px`;
    left = nextLeft;
    top = nextTop;
  };
  const clampAnchor = () => {
    const bounds = panelRect();
    const area = getBounds();
    return clampDockPosition(left, top, bounds.width, bounds.height, area.width, area.height);
  };
  const rememberSize = () => {
    const rect = panel.getBoundingClientRect();
    placeholder.style.width = `${rect.width}px`;
    placeholder.style.height = `${rect.height}px`;
  };
  const save = () => {
    try {
      const rect = panelRect();
      const area = getBounds();
      localStorage.setItem(savedKey, serializeDockPosition({ ...rect, left, top }, area.width, area.height));
    } catch { /* Storage is optional. */ }
  };
  const focusPanel = () => {
    if (nextFocusZIndex > 99) nextFocusZIndex = 50;
    panel.style.zIndex = String(nextFocusZIndex++);
  };

  try {
    const area = getBounds();
    const saved = readSavedDockPosition(localStorage.getItem(savedKey), area.width, area.height);
    if (saved) ({ left, top } = clampDockPosition(saved.left, saved.top, initialRect.width, initialRect.height, area.width, area.height));
    else {
      const previous = readSavedDockPosition(localStorage.getItem(previousSavedKey), window.innerWidth, window.innerHeight);
      if (previous) ({ left, top } = clampDockPosition(previous.left + window.scrollX, previous.top + window.scrollY, initialRect.width, initialRect.height, area.width, area.height));
      else {
        const legacyValue = localStorage.getItem(legacyKey);
        if (legacyValue) {
          const legacy = JSON.parse(legacyValue) as LegacyDock;
          if (Number.isFinite(legacy.x) && Number.isFinite(legacy.y)) ({ left, top } = clampDockPosition(initialRect.left + legacy.x, initialRect.top + legacy.y, initialRect.width, initialRect.height, area.width, area.height));
        }
      }
    }
  } catch { /* Invalid or unavailable storage leaves the current layout anchor. */ }
  applyAnchor(left, top);
  rememberSize();
  save();

  const begin = (event: PointerEvent) => {
    if (event.button !== 0 || event.target instanceof Element && event.target.closest('button:not(.drag-grip), a, input')) return;
    event.preventDefault();
    const pointer = dockPointerPosition(event.clientX, event.clientY, 'document', window.scrollX, window.scrollY);
    drag = { pointerId: event.pointerId, startX: pointer.x, startY: pointer.y, originLeft: left, originTop: top };
    panel.classList.add('is-dragging');
    focusPanel();
    panel.style.touchAction = 'none';
    try { handle.setPointerCapture(event.pointerId); } catch { /* Window listeners continue the drag if capture is unavailable. */ }
  };
  const move = (event: PointerEvent) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const pointer = dockPointerPosition(event.clientX, event.clientY, 'document', window.scrollX, window.scrollY);
    const desired = dockDragOffset(drag.originLeft, drag.originTop, drag.startX, drag.startY, pointer.x, pointer.y);
    const rect = panelRect();
    const area = getBounds();
    const clamped = clampDockPosition(desired.x, desired.y, rect.width, rect.height, area.width, area.height);
    applyAnchor(clamped.left, clamped.top);
  };
  const end = (event: PointerEvent) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const clientRect = panel.getBoundingClientRect();
    const snapped = snapDockOffsets(clientRect, 0, 0, window.innerWidth, window.innerHeight, 10, false);
    const rect = panelRect();
    const area = getBounds();
    const clamped = clampDockPosition(left + snapped.x, top + snapped.y, rect.width, rect.height, area.width, area.height);
    applyAnchor(clamped.left, clamped.top);
    panel.classList.remove('is-dragging');
    panel.style.touchAction = '';
    drag = null;
    save();
  };
  const preserveAnchor = () => {
    rememberSize();
    if (drag) return;
    const clamped = clampAnchor();
    applyAnchor(clamped.left, clamped.top);
  };
  const resetLayout = () => {
    left = defaultAnchor.left;
    top = defaultAnchor.top;
    drag = null;
    applyAnchor(left, top);
    panel.classList.remove('is-dragging');
    panel.style.touchAction = '';
    try { localStorage.removeItem(savedKey); localStorage.removeItem(previousSavedKey); localStorage.removeItem(legacyKey); } catch { /* Storage is optional. */ }
  };
  const observer = typeof MutationObserver === 'undefined' ? null : new MutationObserver(preserveAnchor);
  observer?.observe(panel.parentElement ?? document.body, { subtree: true, childList: true, attributes: true, characterData: true });
  const resizeObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(preserveAnchor);
  resizeObserver?.observe(panel);
  handle.addEventListener('pointerdown', begin);
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', end);
  window.addEventListener('resize', preserveAnchor);
  window.addEventListener('eyespiraling-reset-hud', resetLayout);
  return () => {
    handle.removeEventListener('pointerdown', begin);
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', end);
    window.removeEventListener('pointercancel', end);
    window.removeEventListener('resize', preserveAnchor);
    window.removeEventListener('eyespiraling-reset-hud', resetLayout);
    observer?.disconnect();
    resizeObserver?.disconnect();
    placeholder.remove();
  };
}

/** Makes a HUD panel freely movable, snapping only when released within 10px of an edge. */
let nextFocusZIndex = 50;
export function useDraggableDock(storageKey: string, active = true, options: DockOptions = {}) {
  const panelRef = useRef<HTMLElement>(null);
  const handleRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const panel = panelRef.current;
    const handle = handleRef.current;
    if (!active || !panel || !handle) return;
    if ((options.coordinateSpace ?? 'document') === 'document') return installDocumentAnchorDock(panel, handle, storageKey);
    const preventOverlap = options.preventOverlap ?? false;
    const coordinateSpace = options.coordinateSpace ?? 'document';
    const readPanelRect = () => dockRectInSpace(panel.getBoundingClientRect(), coordinateSpace, window.scrollX, window.scrollY);
    const getBounds = () => coordinateSpace === 'document'
      ? { width: Math.max(document.documentElement.scrollWidth, document.body?.scrollWidth ?? 0), height: Math.max(document.documentElement.scrollHeight, document.body?.scrollHeight ?? 0) }
      : { width: window.innerWidth, height: window.innerHeight };
    let x = 0;
    let y = 0;
    let drag: DragState | null = null;
    if (getComputedStyle(panel).position === 'static') panel.style.position = 'relative';
    if (!panel.style.zIndex) panel.style.zIndex = String(nextFocusZIndex++);
    const savedKey = dockPositionStorageKey(storageKey, coordinateSpace);
    const previousSavedKey = `eyespiraling-hud:v2:${storageKey}`;
    const legacyKey = `eyespiraling-hud:${storageKey}`;
    let lastLeft = Number.NaN;
    let lastTop = Number.NaN;
    const initialBounds = readPanelRect();
    try {
      const area = getBounds();
      const saved = readSavedDockPosition(localStorage.getItem(savedKey), area.width, area.height);
      if (saved) {
        ({ x, y } = dockTranslationForAnchor(initialBounds, saved.left, saved.top, area.width, area.height));
      } else {
        const previous = readSavedDockPosition(localStorage.getItem(previousSavedKey), window.innerWidth, window.innerHeight);
        if (previous) {
          const migrated = coordinateSpace === 'document' ? { left: previous.left + window.scrollX, top: previous.top + window.scrollY } : previous;
          ({ x, y } = dockTranslationForAnchor(initialBounds, migrated.left, migrated.top, area.width, area.height));
        } else {
          const legacy = localStorage.getItem(legacyKey);
          if (legacy) {
            const parsed = JSON.parse(legacy) as LegacyDock;
            if (Number.isFinite(parsed.x) && Number.isFinite(parsed.y)) { x = parsed.x; y = parsed.y; }
          }
        }
      }
    } catch { /* An invalid or unavailable storage entry leaves the default layout. */ }
    panel.style.transform = dockTransform(x, y);

    const clampCurrentPosition = () => {
      if (drag) return;
      const bounds = readPanelRect();
      const area = getBounds();
      const clamped = clampPanelTranslation({ left: bounds.left - x, top: bounds.top - y, width: bounds.width, height: bounds.height }, x, y, area.width, area.height);
      x = clamped.x; y = clamped.y;
      panel.style.transform = dockTransform(x, y);
    };
    clampCurrentPosition();
    const rememberPosition = () => {
      const bounds = readPanelRect();
      lastLeft = bounds.left;
      lastTop = bounds.top;
    };
    const save = () => {
      try {
        const bounds = readPanelRect();
        const area = getBounds();
        localStorage.setItem(savedKey, serializeDockPosition(bounds, area.width, area.height));
      } catch { /* Storage is optional. */ }
    };
    const preserveAnchor = () => {
      if (drag || !Number.isFinite(lastLeft) || !Number.isFinite(lastTop)) return;
      const bounds = readPanelRect();
      if (Math.abs(bounds.left - lastLeft) < 0.5 && Math.abs(bounds.top - lastTop) < 0.5) return;
      const baseRect = { left: bounds.left - x, top: bounds.top - y, width: bounds.width, height: bounds.height };
      const area = getBounds();
      ({ x, y } = dockTranslationForAnchor(baseRect, lastLeft, lastTop, area.width, area.height));
      panel.style.transform = dockTransform(x, y);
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
      const bounds = readPanelRect();
      const pointer = dockPointerPosition(event.clientX, event.clientY, coordinateSpace, window.scrollX, window.scrollY);
      drag = { pointerId: event.pointerId, startX: pointer.x, startY: pointer.y, originX: x, originY: y, baseLeft: bounds.left - x, baseTop: bounds.top - y };
      panel.classList.add('is-dragging');
      focusPanel();
      panel.style.touchAction = 'none';
      try { handle.setPointerCapture(event.pointerId); } catch { /* Window listeners continue the drag when capture is unavailable. */ }
    };
    const move = (event: PointerEvent) => {
      if (!drag || event.pointerId !== drag.pointerId) return;
      const bounds = readPanelRect();
      const baseRect = { left: drag.baseLeft, top: drag.baseTop, width: bounds.width, height: bounds.height };
      const pointer = dockPointerPosition(event.clientX, event.clientY, coordinateSpace, window.scrollX, window.scrollY);
      const desired = dockDragOffset(drag.originX, drag.originY, drag.startX, drag.startY, pointer.x, pointer.y);
      const desiredX = desired.x;
      const desiredY = desired.y;
      const area = getBounds();
      const obstacles = preventOverlap ? Array.from(document.querySelectorAll<HTMLElement>('.scanner.dockable-panel')).filter(item => item !== panel).map(item => {
        const other = item.getBoundingClientRect();
        return { left: other.left, top: other.top, width: other.width, height: other.height };
      }) : [];
      const translated = preventOverlap
        ? separatePanelTranslation(baseRect, desiredX, desiredY, area.width, area.height, obstacles)
        : clampPanelTranslation(baseRect, desiredX, desiredY, area.width, area.height);
      x = translated.x;
      y = translated.y;
      panel.style.transform = dockTransform(x, y);
      rememberPosition();
    };
    const end = (event: PointerEvent) => {
      if (!drag || event.pointerId !== drag.pointerId) return;
      const clientBounds = panel.getBoundingClientRect();
      const bounds = readPanelRect();
      const snapped = snapDockOffsets(clientBounds, x, y, window.innerWidth, window.innerHeight, 10, coordinateSpace === 'viewport');
      const baseRect = { left: bounds.left - x, top: bounds.top - y, width: bounds.width, height: bounds.height };
      const area = getBounds();
      const obstacles = preventOverlap ? Array.from(document.querySelectorAll<HTMLElement>('.scanner.dockable-panel')).filter(item => item !== panel).map(item => {
        const other = item.getBoundingClientRect();
        return { left: other.left, top: other.top, width: other.width, height: other.height };
      }) : [];
      const resolved = preventOverlap ? separatePanelTranslation(baseRect, snapped.x, snapped.y, area.width, area.height, obstacles) : clampPanelTranslation(baseRect, snapped.x, snapped.y, area.width, area.height);
      x = resolved.x; y = resolved.y;
      panel.style.transform = dockTransform(x, y);
      panel.classList.remove('is-dragging');
      panel.style.touchAction = '';
      save();
      rememberPosition();
      drag = null;
    };
    const resetLayout = () => {
      x = 0; y = 0; drag = null;
      panel.style.transform = 'none';
      panel.classList.remove('is-dragging');
      panel.style.touchAction = '';
      try { localStorage.removeItem(savedKey); localStorage.removeItem(previousSavedKey); localStorage.removeItem(legacyKey); } catch { /* Storage is optional. */ }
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
