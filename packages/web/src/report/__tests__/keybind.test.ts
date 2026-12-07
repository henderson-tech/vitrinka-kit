/**
 * The reporter's shortcut (vt-8020): ⌥⇧A until the person records another or
 * removes it — and a removed shortcut stays removed.
 */
import { describe, expect, it } from 'bun:test';

import { DEFAULT_KEYBIND, type KeyPress, keybindAria, keybindLabel, readKeybindPress, resolveKeybind } from '../keybind';

describe('resolveKeybind', () => {
  it('answers ⌥⇧A when nothing is stored, or what is stored cannot be read', () => {
    expect(resolveKeybind(null)).toEqual(DEFAULT_KEYBIND);
    expect(resolveKeybind('{not json')).toEqual(DEFAULT_KEYBIND);
  });

  it('keeps a removed shortcut removed', () => {
    expect(resolveKeybind('off')).toBeNull();
  });

  it('answers the shortcut the person recorded', () => {
    const own = { code: 'KeyR', alt: false, ctrl: true, meta: false, shift: true };
    expect(resolveKeybind(JSON.stringify(own))).toEqual(own);
  });

  it('names the default the way each platform writes it', () => {
    expect(keybindLabel(DEFAULT_KEYBIND, true)).toBe('⌥⇧A');
    expect(keybindLabel(DEFAULT_KEYBIND, false)).toBe('Alt+Shift+A');
  });

  it('names the chord in aria-keyshortcuts words, never a glyph', () => {
    expect(keybindAria(DEFAULT_KEYBIND)).toBe('Alt+Shift+A');
    expect(keybindAria({ code: 'KeyR', alt: false, ctrl: true, meta: true, shift: false })).toBe('Control+Meta+R');
  });
});

describe('readKeybindPress', () => {
  it('waits on a keydown without a key or code (Chrome autofill) instead of throwing or binding', () => {
    const autofill = { key: undefined, code: undefined, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false } as unknown as KeyPress;
    expect(readKeybindPress(autofill)).toEqual({ kind: 'wait' });
    expect(readKeybindPress({ ...autofill, altKey: true } as KeyPress)).toEqual({ kind: 'wait' });
  });

  it('still binds a real chord', () => {
    expect(readKeybindPress({ key: 'r', code: 'KeyR', altKey: false, ctrlKey: true, metaKey: false, shiftKey: true })).toEqual({
      kind: 'bind',
      bind: { code: 'KeyR', alt: false, ctrl: true, meta: false, shift: true },
    });
  });
});
