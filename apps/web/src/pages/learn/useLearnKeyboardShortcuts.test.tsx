import { fireEvent, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_BINDINGS } from '../../state/shortcutBindings';
import {
  useLearnKeyboardShortcuts,
  type UseLearnKeyboardShortcutsParams,
} from './useLearnKeyboardShortcuts';

function params(
  overrides: Partial<UseLearnKeyboardShortcutsParams> = {},
): UseLearnKeyboardShortcutsParams {
  return {
    phase: 'answer',
    reveal: vi.fn(),
    hide: vi.fn(),
    cardDeparting: false,
    answer: vi.fn(),
    canUndo: true,
    isLinesModeCard: false,
    hintStep: 0,
    setHintStep: vi.fn(),
    undoLast: vi.fn(),
    menuOpen: false,
    setMenuOpen: vi.fn(),
    editing: false,
    current: null,
    automaticGrading: false,
    suppressClassicGrading: false,
    openEdit: vi.fn(),
    hintsOpen: false,
    setHintsOpen: vi.fn(),
    gradingMode: 'silent',
    bindings: DEFAULT_BINDINGS,
    m: 1,
    focusMode: false,
    setFocusMode: vi.fn(),
    setFocusChromeVisible: vi.fn(),
    ...overrides,
  };
}

describe('study keyboard ownership', () => {
  it.each(['menuOpen', 'editing', 'hintsOpen'] as const)('does not grade through %s', (overlay) => {
    const callbacks = params({ [overlay]: true });
    renderHook(() => useLearnKeyboardShortcuts(callbacks));
    fireEvent.keyDown(window, { key: 'y' });
    expect(callbacks.answer).not.toHaveBeenCalled();
  });

  it('does not reveal when Enter belongs to an editor field', () => {
    const callbacks = params({ phase: 'question', editing: true });
    renderHook(() => useLearnKeyboardShortcuts(callbacks));
    const field = document.createElement('input');
    document.body.append(field);
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(callbacks.reveal).not.toHaveBeenCalled();
    field.remove();
  });

  it('respects a consumed event and native button activation', () => {
    const callbacks = params({ phase: 'question' });
    renderHook(() => useLearnKeyboardShortcuts(callbacks));
    const button = document.createElement('button');
    document.body.append(button);
    fireEvent.keyDown(button, { key: ' ', code: 'Space' });
    const consumed = new KeyboardEvent('keydown', { key: 'y', cancelable: true });
    consumed.preventDefault();
    window.dispatchEvent(consumed);
    expect(callbacks.reveal).not.toHaveBeenCalled();
    expect(callbacks.answer).not.toHaveBeenCalled();
    button.remove();
  });

  it('leaves Enter to automatic marking while it owns the answer', () => {
    const callbacks = params({ automaticGrading: true });
    renderHook(() => useLearnKeyboardShortcuts(callbacks));
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(callbacks.answer).not.toHaveBeenCalled();
  });

  it('preserves an accepted grade when Space is pressed during departure', () => {
    const callbacks = params({ cardDeparting: true });
    renderHook(() => useLearnKeyboardShortcuts(callbacks));
    fireEvent.keyDown(window, { key: ' ', code: 'Space' });
    expect(callbacks.hide).not.toHaveBeenCalled();
    expect(callbacks.answer).not.toHaveBeenCalled();
  });

  it('keeps the revealed card shortcuts when Enter is bound to show the answer', () => {
    const callbacks = params({ bindings: { ...DEFAULT_BINDINGS, reveal: 'Enter' } });
    renderHook(() => useLearnKeyboardShortcuts(callbacks));
    fireEvent.keyDown(window, { key: ' ', code: 'Space' });
    expect(callbacks.hide).toHaveBeenCalledOnce();
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(callbacks.answer).toHaveBeenCalledWith(true);
    expect(callbacks.hide).toHaveBeenCalledOnce();
  });

  it.each(['Space', ' '])('honours the saved %j binding for a grade', (again) => {
    const callbacks = params({
      gradingMode: 'manual',
      bindings: { ...DEFAULT_BINDINGS, reveal: 'Enter', again },
    });
    renderHook(() => useLearnKeyboardShortcuts(callbacks));
    fireEvent.keyDown(window, { key: ' ', code: 'Space' });
    expect(callbacks.answer).toHaveBeenCalledWith(1);
    expect(callbacks.hide).not.toHaveBeenCalled();
  });
});

it.each([
  { key: 'y', ctrlKey: true },
  { key: 'n', metaKey: true },
  { key: 'ArrowRight', code: 'ArrowRight', altKey: true },
  { key: 'u', ctrlKey: true },
  { key: 'f', metaKey: true },
  { key: 'ArrowUp', code: 'ArrowUp', ctrlKey: true },
  { key: 'y', isComposing: true },
])('leaves modified and composing study keys to their owner: %j', (event) => {
  const callbacks = params();
  renderHook(() => useLearnKeyboardShortcuts(callbacks));
  fireEvent.keyDown(window, event);
  expect(callbacks.answer).not.toHaveBeenCalled();
  expect(callbacks.undoLast).not.toHaveBeenCalled();
  expect(callbacks.setFocusMode).not.toHaveBeenCalled();
  expect(callbacks.reveal).not.toHaveBeenCalled();
});

it.each(['ArrowLeft', 'ArrowRight', 'ArrowDown', 'y', 'n'])(
  'leaves %s to a focused select',
  (key) => {
    const callbacks = params();
    renderHook(() => useLearnKeyboardShortcuts(callbacks));
    const select = document.createElement('select');
    document.body.append(select);
    try {
      fireEvent.keyDown(select, { key, code: key });
      expect(callbacks.answer).not.toHaveBeenCalled();
      expect(callbacks.hide).not.toHaveBeenCalled();
    } finally {
      select.remove();
    }
  },
);

it('retains unmodified grading and shifted letter bindings', () => {
  const callbacks = params();
  renderHook(() => useLearnKeyboardShortcuts(callbacks));
  fireEvent.keyDown(window, { key: 'Y', shiftKey: true });
  expect(callbacks.answer).toHaveBeenCalledWith(true);
});

it('uses the configured help key to open and close study hints', () => {
  const callbacks = params({ bindings: { ...DEFAULT_BINDINGS, help: 'b' } });
  const { rerender } = renderHook(
    ({ hintsOpen }) => useLearnKeyboardShortcuts({ ...callbacks, hintsOpen }),
    { initialProps: { hintsOpen: false } },
  );
  fireEvent.keyDown(window, { key: 'b' });
  expect(callbacks.setHintsOpen).toHaveBeenCalledWith(true);
  vi.mocked(callbacks.setHintsOpen).mockClear();
  rerender({ hintsOpen: true });
  fireEvent.keyDown(window, { key: 'b' });
  expect(callbacks.setHintsOpen).toHaveBeenCalledWith(false);
});

it('keeps configured reveal and hide but withholds self-grading during introduction', () => {
  const callbacks = params({
    suppressClassicGrading: true,
    allowRevealWhenGradingSuppressed: true,
    bindings: { ...DEFAULT_BINDINGS, reveal: 'b' },
  });
  const { rerender } = renderHook(
    ({ phase }: { phase: UseLearnKeyboardShortcutsParams['phase'] }) =>
      useLearnKeyboardShortcuts({ ...callbacks, phase }),
    { initialProps: { phase: 'question' } },
  );
  fireEvent.keyDown(window, { key: 'b' });
  expect(callbacks.reveal).toHaveBeenCalledOnce();
  rerender({ phase: 'answer' });
  fireEvent.keyDown(window, { key: 'ArrowRight', code: 'ArrowRight' });
  fireEvent.keyDown(window, { key: 'n' });
  fireEvent.keyDown(window, { key: 'ArrowDown', code: 'ArrowDown' });
  expect(callbacks.answer).not.toHaveBeenCalled();
  expect(callbacks.hide).toHaveBeenCalledOnce();
});
