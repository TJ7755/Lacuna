import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ShortcutsSection } from './ShortcutsSection';
import { loadBindings } from '../../state/shortcutBindings';
import { useLearnKeyboardShortcuts } from '../learn/useLearnKeyboardShortcuts';

const notify = vi.fn();

vi.mock('../../components/ui/Toast', () => ({
  useToast: () => ({ notify }),
}));

const expectListening = () =>
  expect(screen.getByRole('button', { name: 'Yes: press a key' })).toBeInTheDocument();

describe('ShortcutsSection', () => {
  beforeEach(() => {
    localStorage.clear();
    notify.mockReset();
  });

  it('rejects a key already assigned to another study action', () => {
    render(<ShortcutsSection />);
    fireEvent.click(screen.getByRole('button', { name: /^Yes:/ }));
    fireEvent.keyDown(window, { key: 'n' });

    expect(notify).toHaveBeenCalledWith('That key is already used for No.', 'negative');
    expectListening();
  });

  it.each(['ArrowDown', 'ArrowUp', 'ArrowLeft', '/', 'h', 'r', 'F1'])(
    'rejects the reserved alias %s and keeps capture open',
    (key) => {
      render(<ShortcutsSection />);
      const trigger = screen.getByRole('button', { name: /^Yes:/ });
      fireEvent.click(trigger);
      fireEvent.keyDown(window, { key });
      expect(notify).toHaveBeenCalledWith(expect.stringContaining('reserved'), 'negative');
      expectListening();
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(trigger).toHaveTextContent('y');
    },
  );

  it.each([{ ctrlKey: true }, { metaKey: true }, { altKey: true }])(
    'rejects a modified key instead of saving its plain character: %j',
    (modifiers) => {
      render(<ShortcutsSection />);
      fireEvent.click(screen.getByRole('button', { name: /^Yes:/ }));
      fireEvent.keyDown(window, { key: 'q', ...modifiers });
      expectListening();
      expect(notify).toHaveBeenCalledWith('Press one key without Ctrl, Cmd or Alt.', 'negative');
      expect(loadBindings().yes).toBe('y');
    },
  );

  it.each([
    { key: 'q', isComposing: true },
    { key: 'q', keyCode: 229 },
    { key: 'Escape', isComposing: true },
    { key: 'Process' },
  ])('leaves input-method composition to its owner: %j', (event) => {
    render(<ShortcutsSection />);
    fireEvent.click(screen.getByRole('button', { name: /^Yes:/ }));
    expect(fireEvent.keyDown(window, { ...event, cancelable: true })).toBe(true);
    expectListening();
    expect(notify).not.toHaveBeenCalled();
  });

  it('rejects case-insensitive collisions with another study action', () => {
    localStorage.setItem('lacuna-shortcut-bindings', JSON.stringify({ no: 'Q' }));
    render(<ShortcutsSection />);
    fireEvent.click(screen.getByRole('button', { name: /^Yes:/ }));
    fireEvent.keyDown(window, { key: 'q' });
    expect(notify).toHaveBeenCalledWith('That key is already used for No.', 'negative');
    expectListening();
  });

  it('persists a shifted letter assignment that performs the advertised study action', async () => {
    vi.useFakeTimers();
    try {
      const { unmount } = render(<ShortcutsSection />);
      fireEvent.click(screen.getByRole('button', { name: /^Yes:/ }));
      fireEvent.keyDown(window, { key: 'Q', shiftKey: true });
      expect(screen.queryByText('Press a key')).not.toBeInTheDocument();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(350);
      });
      unmount();
      expect(loadBindings().yes).toBe('q');
      const answer = vi.fn();
      renderHook(() =>
        useLearnKeyboardShortcuts({
          phase: 'answer',
          reveal: vi.fn(),
          hide: vi.fn(),
          cardDeparting: false,
          answer,
          canUndo: false,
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
          bindings: loadBindings(),
          m: 0,
          focusMode: false,
          setFocusMode: vi.fn(),
          setFocusChromeVisible: vi.fn(),
        }),
      );
      fireEvent.keyDown(window, { key: 'Q', shiftKey: true });
      expect(answer).toHaveBeenCalledWith(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('captures a key and keeps focus on the shortcut', () => {
    render(<ShortcutsSection />);
    const trigger = screen.getByRole('button', { name: /^Yes:/ });
    trigger.focus();
    fireEvent.click(trigger);

    fireEvent.keyDown(window, { key: 'q' });

    expect(screen.queryByText('Press a key')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    expect(trigger).toHaveTextContent('q');
  });

  it.each(['Escape', 'Tab'])('stops listening on %s without changing the key', (key) => {
    render(<ShortcutsSection />);
    const trigger = screen.getByRole('button', { name: /^Yes:/ });
    fireEvent.click(trigger);
    // Tab still moves focus on; Escape is spent on cancelling.
    expect(fireEvent.keyDown(trigger, { key, cancelable: true })).toBe(key === 'Tab');
    expect(screen.queryByText('Press a key')).not.toBeInTheDocument();
    expect(loadBindings().yes).toBe('y');
  });

  it('stops listening when focus leaves the key', () => {
    render(<ShortcutsSection />);
    const trigger = screen.getByRole('button', { name: /^Yes:/ });
    fireEvent.click(trigger);
    fireEvent.blur(trigger);
    fireEvent.keyDown(window, { key: 'q' });
    expect(loadBindings().yes).toBe('y');
  });
});
