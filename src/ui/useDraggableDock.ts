import { useEffect, useRef } from 'preact/hooks';

interface SavedDock { x: number; y: number; free: boolean; }
interface DragState { pointerId: number; startX: number; startY: number; originX: number; originY: number; free: boolean; }
export interface DockRect { left: number; top: number; width: number; height: number; }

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
export function useDraggableDock(storageKey: string, active = true) {
  const panelRef = useRef<HTMLElement>(null);
  const handleRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const panel = panelRef.current;
    const handle = handleRef.current;
    if (!active || !panel || !handle) return;
    let x = 0;
    let y = 0;
    let drag: DragState | null = null;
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

    const save = (free: boolean) => {
      try { localStorage.setItem(`eyespiraling-hud:${storageKey}`, JSON.stringify({ x, y, free } satisfies SavedDock)); } catch { /* Storage is optional. */ }
    };
    const begin = (event: PointerEvent) => {
      if (event.button !== 0 || (event.target instanceof Element && event.target.closest('button:not(.drag-grip), a, input'))) return;
      event.preventDefault();
      drag = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, originX: x, originY: y, free: false };
      panel.classList.add('is-dragging');
      panel.style.zIndex = '40';
      try { handle.setPointerCapture(event.pointerId); } catch { /* Window listeners continue the drag when capture is unavailable. */ }
    };
    const markFree = (event: PointerEvent) => {
      if (drag && event.button === 2) drag.free = true;
    };
    const move = (event: PointerEvent) => {
      if (!drag || event.pointerId !== drag.pointerId) return;
      if ((event.buttons & 2) === 2) drag.free = true;
      x = drag.originX + event.clientX - drag.startX;
      y = drag.originY + event.clientY - drag.startY;
      panel.style.translate = `${x}px ${y}px`;
    };
    const end = (event: PointerEvent) => {
      if (!drag || event.pointerId !== drag.pointerId) return;
      if (event.button === 2 && (event.buttons & 1) === 1) return;
      if (!drag.free) {
        const bounds = panel.getBoundingClientRect();
        const snapped = snapDockOffsets(bounds, x, y, window.innerWidth, window.innerHeight);
        x = snapped.x; y = snapped.y;
      }
      panel.style.translate = `${x}px ${y}px`;
      panel.classList.remove('is-dragging');
      save(drag.free);
      drag = null;
    };
    const contextMenu = (event: MouseEvent) => {
      if (!drag) return;
      event.preventDefault();
      drag.free = true;
    };
    const resetLayout = () => {
      x = 0; y = 0; drag = null;
      panel.style.translate = 'none';
      panel.classList.remove('is-dragging');
      try { localStorage.removeItem(`eyespiraling-hud:${storageKey}`); } catch { /* Storage is optional. */ }
    };

    handle.addEventListener('pointerdown', begin);
    window.addEventListener('pointerdown', markFree);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    panel.addEventListener('contextmenu', contextMenu);
    window.addEventListener('eyespiraling-reset-hud', resetLayout);
    return () => {
      handle.removeEventListener('pointerdown', begin);
      window.removeEventListener('pointerdown', markFree);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      panel.removeEventListener('contextmenu', contextMenu);
      window.removeEventListener('eyespiraling-reset-hud', resetLayout);
    };
  }, [storageKey, active]);

  return { panelRef, handleRef };
}
