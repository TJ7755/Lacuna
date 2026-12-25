import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ToastProvider, useToast } from './Toast';
import { renderHook } from '@testing-library/react';
import { Profiler } from 'react';
import * as motionSpeed from '../../state/motionSpeed';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function TestComponent() {
  const { notify } = useToast();
  return (
    <div>
      <button onClick={() => notify('Hello world')}>Notify</button>
      <button onClick={() => notify('Error', 'negative')}>Error</button>
      <button onClick={() => notify('First answer', 'neutral', { replaceKey: 'answer' })}>
        First answer
      </button>
      <button onClick={() => notify('Second answer', 'neutral', { replaceKey: 'answer' })}>
        Second answer
      </button>
    </div>
  );
}

describe('ToastProvider', () => {
  it('times out error notices by default', async () => {
    vi.useFakeTimers();
    render(
      <ToastProvider>
        <TestComponent />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Error' }));
    expect(screen.getByText('Error', { selector: 'span' })).toBeInTheDocument();
    await act(async () => {
      vi.advanceTimersByTime(4500);
    });
    expect(screen.queryByText('Error', { selector: 'span' })).not.toBeInTheDocument();
  });

  it('honours explicit timed error notices', async () => {
    vi.useFakeTimers();
    function TimedErrors() {
      const { notify } = useToast();
      return (
        <>
          <button onClick={() => notify('Short error', 'negative', { duration: 20 })}>
            Short error
          </button>
        </>
      );
    }
    render(
      <ToastProvider>
        <TimedErrors />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Short error' }));
    await act(async () => {
      vi.advanceTimersByTime(500);
    });
    expect(screen.queryByText('Short error', { selector: 'span' })).not.toBeInTheDocument();
  });

  it('keeps a focused, protected action available through a burst of notifications', async () => {
    vi.useFakeTimers();
    const onDismiss = vi.fn();
    function ActionToast() {
      const { notify } = useToast();
      return (
        <>
          <button
            onClick={() =>
              notify('Undoable change', 'neutral', {
                actionLabel: 'Undo',
                onAction: vi.fn(),
                duration: 150,
                onDismiss,
                keepVisible: true,
              })
            }
          >
            Show undo toast
          </button>
          <button
            onClick={() => {
              for (let index = 0; index < 5; index++) notify(`Notification ${index}`);
            }}
          >
            More notifications
          </button>
        </>
      );
    }
    render(
      <ToastProvider>
        <ActionToast />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Show undo toast' }));
    const undo = screen.getByRole('button', { name: 'Undo' });
    const toast = screen.getByText('Undoable change').closest('.relative') as HTMLElement;
    fireEvent.mouseEnter(toast);
    fireEvent.focus(undo);
    fireEvent.mouseLeave(toast);
    fireEvent.click(screen.getByRole('button', { name: 'More notifications' }));

    await act(async () => {
      vi.advanceTimersByTime(220);
    });
    expect(screen.getByRole('button', { name: 'Undo' })).toBeInTheDocument();
    expect(onDismiss).not.toHaveBeenCalled();

    fireEvent.blur(undo, {
      relatedTarget: screen.getByRole('button', { name: 'Show undo toast' }),
    });
    await act(async () => {
      vi.advanceTimersByTime(250);
    });
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it('shows notifications immediately when motion is disabled', () => {
    const multiplier = vi.spyOn(motionSpeed, 'speedMultiplier').mockReturnValue(0);
    render(
      <ToastProvider>
        <TestComponent />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByText('Notify'));
    expect(screen.getByText('Hello world').closest('.relative')).toBeVisible();
    multiplier.mockRestore();
  });

  it('announces each toast through the visible notification stack only once', async () => {
    render(
      <ToastProvider>
        <TestComponent />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByText('Notify'));

    await waitFor(() => {
      expect(screen.getAllByText('Hello world', { selector: 'span' })).toHaveLength(1);
    });
    expect(document.querySelectorAll('[aria-live="polite"]')).toHaveLength(1);
    expect(screen.getByLabelText('Notifications')).toHaveAttribute('aria-live', 'polite');
  });

  it('replaces a keyed toast so stale actions cannot remain visible', async () => {
    render(
      <ToastProvider>
        <TestComponent />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'First answer' }));
    await screen.findByText('First answer', { selector: 'span' });
    fireEvent.click(screen.getByRole('button', { name: 'Second answer' }));

    await waitFor(() => {
      expect(screen.queryByText('First answer', { selector: 'span' })).not.toBeInTheDocument();
      expect(screen.getByText('Second answer', { selector: 'span' })).toBeInTheDocument();
    });
  });

  it('does not commit a React render for each countdown frame', async () => {
    vi.useFakeTimers();
    const onRender = vi.fn();
    render(
      <Profiler id="toast" onRender={onRender}>
        <ToastProvider>
          <TestComponent />
        </ToastProvider>
      </Profiler>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Notify' }));
    const commitsAfterOpening = onRender.mock.calls.length;

    await act(async () => {
      vi.advanceTimersByTime(80);
    });
    expect(onRender).toHaveBeenCalledTimes(commitsAfterOpening);
  });

  it('pauses dismissal on hover and resumes with the remaining time', async () => {
    vi.useFakeTimers();
    const onDismiss = vi.fn();
    function TimedToast() {
      const { notify } = useToast();
      return (
        <button onClick={() => notify('Timed', 'neutral', { duration: 500, onDismiss })}>
          Show timed toast
        </button>
      );
    }
    render(
      <ToastProvider>
        <TimedToast />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Show timed toast' }));
    const toast = screen.getByText('Timed').closest('.relative') as HTMLElement;
    fireEvent.mouseEnter(toast);
    await act(async () => {
      vi.advanceTimersByTime(550);
    });
    expect(screen.getByText('Timed')).toBeInTheDocument();
    expect(onDismiss).not.toHaveBeenCalled();

    fireEvent.mouseLeave(toast);
    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Timed')).not.toBeInTheDocument();
  });

  it('throws when useToast is called outside provider', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      expect(() => renderHook(() => useToast())).toThrow(
        'useToast must be used within a ToastProvider',
      );
    } finally {
      consoleError.mockRestore();
    }
  });
});
