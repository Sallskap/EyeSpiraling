import { describe, expect, it } from 'vitest';
import { escapeMenuAction, isTextEntryTarget } from './menuKeyboard';

describe('Escape menu shortcut', () => {
  it('opens and closes the menu from ordinary page targets', () => {
    expect(escapeMenuAction('Escape', null, false)).toBe('OPEN_MENU');
    expect(escapeMenuAction('Escape', null, true)).toBe('CLOSE_MENU');
    expect(escapeMenuAction('Enter', null, false)).toBe('IGNORE');
  });

  it('leaves text fields and editable content to their normal Escape behavior', () => {
    const input = { tagName: 'INPUT' } as unknown as EventTarget;
    const contentEditable = { isContentEditable: true } as unknown as EventTarget;
    const textbox = { closest: (selector: string) => selector.includes('[role="textbox"]') ? {} : null } as unknown as EventTarget;
    expect(isTextEntryTarget(input)).toBe(true);
    expect(isTextEntryTarget(contentEditable)).toBe(true);
    expect(isTextEntryTarget(textbox)).toBe(true);
    expect(escapeMenuAction('Escape', input, false)).toBe('IGNORE');
  });
});
