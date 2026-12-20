export type EscapeMenuAction = 'IGNORE' | 'OPEN_MENU' | 'CLOSE_MENU';

const dispatchedKeyEvents = new WeakSet<object>();
let keyHandledThisTick = false;
let lastHandledKey = '';

/** Shared gate for window-level game shortcuts. */
export function shouldIgnoreHotkey(event: Pick<KeyboardEvent, 'target' | 'repeat' | 'key'>, documentRoot: Pick<Document, 'querySelector'> = document): boolean {
  if (event.repeat || isTextEntryTarget(event.target)) return true;
  if (documentRoot.querySelector('[role="dialog"], [aria-modal="true"], dialog[open], [data-modal="true"], .menu-backdrop')) return true;
  const identity = event as object;
  if (dispatchedKeyEvents.has(identity) || (keyHandledThisTick && lastHandledKey === event.key)) return true;
  dispatchedKeyEvents.add(identity);
  keyHandledThisTick = true;
  lastHandledKey = event.key;
  queueMicrotask(() => { keyHandledThisTick = false; lastHandledKey = ''; });
  return false;
}

export function isTextEntryTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const element = target as EventTarget & {
    readonly isContentEditable?: boolean;
    readonly tagName?: string;
    closest?: (selector: string) => unknown;
  };
  if (element.isContentEditable) return true;
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(element.tagName?.toUpperCase() ?? '')) return true;
  return !!element.closest?.('input, textarea, select, [contenteditable="true"], [role="textbox"]');
}

export function escapeMenuAction(key: string, target: EventTarget | null, menuOpen: boolean): EscapeMenuAction {
  if (key !== 'Escape' || isTextEntryTarget(target)) return 'IGNORE';
  return menuOpen ? 'CLOSE_MENU' : 'OPEN_MENU';
}
