export type EscapeMenuAction = 'IGNORE' | 'OPEN_MENU' | 'CLOSE_MENU';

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
