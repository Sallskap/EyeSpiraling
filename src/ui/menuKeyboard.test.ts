import { describe, expect, it } from 'vitest';
import { escapeMenuAction, isTextEntryTarget, shouldIgnoreHotkey } from './menuKeyboard';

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

describe('global hotkey guard', () => {
  it('blocks text inputs, editable content, modal overlays, repeats, and duplicate same-tick dispatches', async () => {
    const documentRoot = { querySelector: () => null } as unknown as Document;
    expect(shouldIgnoreHotkey({ target: { tagName: 'TEXTAREA' } as unknown as EventTarget, repeat: false, key: '1' }, documentRoot)).toBe(true);
    expect(shouldIgnoreHotkey({ target: { isContentEditable: true } as unknown as EventTarget, repeat: false, key: '2' }, documentRoot)).toBe(true);
    expect(shouldIgnoreHotkey({ target: null, repeat: true, key: '1' }, documentRoot)).toBe(true);
    const modalDocument = { querySelector: () => ({}) } as unknown as Document;
    expect(shouldIgnoreHotkey({ target: null, repeat: false, key: '1' }, modalDocument)).toBe(true);
    const first = { target: null, repeat: false, key: '1' };
    expect(shouldIgnoreHotkey(first, documentRoot)).toBe(false);
    expect(shouldIgnoreHotkey({ target: null, repeat: false, key: '1' }, documentRoot)).toBe(true);
    await Promise.resolve();
    expect(shouldIgnoreHotkey({ target: null, repeat: false, key: '2' }, documentRoot)).toBe(false);
  });
});
