import { useEffect, useRef } from 'preact/hooks';

interface SavedDock { x: number; y: number; free: boolean; }
interface DragState { pointerId: number; startX: number; startY: number; originX: number; originY: number; baseLeft: number; baseTop: number; }
export interface DockRect { left: number; top: number; width: number; height: number; }

export function clampPanelTranslation(rect: DockRect, offsetX: number, offsetY: number, viewportWidth: number, viewportHeight: number, gutter = 12): { x: number; y: number } {
  const minX = gutter - rect.left;
  const minY = gutter - rect.top;
  const maxX = viewportWidth - gutter - rect.left - rect.width;
  const maxY = viewportHeight - gutter - rect.top - rect.height;
  return {
    x: maxX < minX ? (viewportWidth - rect.width) / 2 - rect.left : Math.max(minX, Math.min(offsetX, maxX)),
    y: maxY < minY ? (viewportHeight - rect.height) / 2 - rect.top : Math.max(minY, Math.min(offsetY, maxY)),
  };
}

export function separatePanelTranslation(rect: DockRect, offsetX: number, offsetY: number, viewportWidth: number, viewportHeight: number, obstacles: readonly DockRect[], gutter = 12, gap = 10): { x: number; y: number } {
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

export function snapDockOffsets(rect: DockRect, offsetX: number, offsetY: number, viewportWidth: number, viewportHeight: number, gutter = 12): { x: number; y: number } {
  const rightEdge = Math.max(gutter, viewportWidth - rect.width - gutter);
  const snappedLeft = Math.abs(rect.left - gutter) <= Math.abs(rect.left - rightEdge) ? gutter : rightEdge;
  const baseTop = rect.top - offsetY;
  const minY = gutter - baseTop;
  const maxY = viewportHeight - rect.height - gutter - baseTop;
  return {
    x: offsetX + snappedLeft - rect.left,
    y: Math.max(minY, Math.min(offsetY, maxY)),
  };
}

/** Makes a HUD panel movable; releasing normally docks it to a screen edge. Right-click during a drag keeps its exact position. */
let nextFocusZIndex = 50;
export function useDraggableDock(storageKey: string, active = true, freePlacement = false, preventOverlap = false) {
  const panelRef = useRef<HTMLElement>(null);
  const handleRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const panel = panelRef.current;
    const handle = handleRef.current;
    if (!active || !panel || !handle) return;
    let x = 0;
    let y = 0;
    let drag: DragState | null = null;
    panel.style.zIndex ||= String(nextFocusZIndex++);
    try {
      const saved = localStorage.getItem(`eyespiraling-hud:${storageKey}`);
      if (saved) {
        const parsed = JSON.parse(saved) as SavedDock;
        if (Number.isFinite(parsed.x) && Number.isFinite(parsed.y)) {
          x = parsed.x; y = parsed.y;
          panel.style.translate = `${x}px ${y}px`;
        }
      }
    } catch { /* An invalid or unavailable storage entry leaves the default layout. */ }

    const clampCurrentPosition = () => {
      if (drag) return;
      const bounds = panel.getBoundingClientRect();
      const clamped = clampPanelTranslation({ left: bounds.left - x, top: bounds.top - y, width: bounds.width, height: bounds.height }, x, y, window.innerWidth, window.innerHeight);
      x = clamped.x; y = clamped.y;
      panel.style.translate = x || y ? `${x}px ${y}px` : 'none';
    };
    clampCurrentPosition();

    const save = (free: boolean) => {
      try { localStorage.setItem(`eyespiraling-hud:${storageKey}`, JSON.stringify({ x, y, free } satisfies SavedDock)); } catch { /* Storage is optional. */ }
    };
    const begin = (event: PointerEvent) => {
      if (event.button !== 0 || (event.target instanceof Element && event.target.closest('button:not(.drag-grip), a, input'))) return;
      event.preventDefault();
      const bounds = panel.getBoundingClientRect();
      drag = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, originX: x, originY: y, baseLeft: bounds.left - x, baseTop: bounds.top - y };
      panel.classList.add('is-dragging');
      panel.style.zIndex = String(nextFocusZIndex++);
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
    };
    const end = (event: PointerEvent) => {
      if (!drag || event.pointerId !== drag.pointerId) return;
      if (!freePlacement) {
        const bounds = panel.getBoundingClientRect();
        const snapped = snapDockOffsets(bounds, x, y, window.innerWidth, window.innerHeight);
        x = snapped.x; y = snapped.y;
      }
      panel.style.translate = `${x}px ${y}px`;
      panel.classList.remove('is-dragging');
      panel.style.touchAction = '';
      save(freePlacement);
      drag = null;
    };
    const resetLayout = () => {
      x = 0; y = 0; drag = null;
      panel.style.translate = 'none';
      panel.classList.remove('is-dragging');
      panel.style.touchAction = '';
      try { localStorage.removeItem(`eyespiraling-hud:${storageKey}`); } catch { /* Storage is optional. */ }
    };
    const resize = () => { clampCurrentPosition(); save(freePlacement); };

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
    };
  }, [storageKey, active]);

  return { panelRef, handleRef };
}
