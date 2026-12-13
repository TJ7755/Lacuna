import { act, render, screen, waitFor } from '@testing-library/react';
import { domAnimation, LazyMotion } from 'motion/react';
import { afterEach, expect, it, vi } from 'vitest';
import { SessionSegments } from './SessionSegments';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('snaps backwards across a boundary and recomputes the window after resizing', async () => {
  let width = 810;
  let measure = () => {};
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => width);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        measure = callback;
      }
      observe() {}
      disconnect() {}
    },
  );
  const cardIds = Array.from({ length: 322 }, (_, index) => `card-${index}`);
  const props = { cardIds, outcomes: new Map(), value: 0.1, label: 'Session progress', m: 0 };
  const { rerender } = render(<SessionSegments {...props} currentCardIds={['card-12']} />, {
    wrapper: ({ children }) => <LazyMotion features={domAnimation}>{children}</LazyMotion>,
  });
  const row = screen.getByRole('progressbar').querySelector('[data-session-segment-row]')!;
  const pips = row.querySelectorAll('[data-session-card-status]');
  expect(pips).toHaveLength(322);
  expect(pips[0]).toHaveStyle({ width: '42px' });
  expect(row).toHaveStyle({ gap: '6px' });
  expect(row.parentElement).toHaveClass('h-2.5');

  rerender(<SessionSegments {...props} currentCardIds={['card-13']} />);
  await waitFor(() => expect(row).toHaveStyle({ transform: 'translateX(-480px)' }));
  rerender(<SessionSegments {...props} currentCardIds={['card-12']} />);
  await waitFor(() => expect(row).toHaveStyle({ transform: 'none' }));
  rerender(<SessionSegments {...props} currentCardIds={['card-13']} />);
  await waitFor(() => expect(row).toHaveStyle({ transform: 'translateX(-480px)' }));
  act(() => {
    width = 156;
    measure();
  });
  await waitFor(() => expect(row).toHaveStyle({ transform: 'translateX(-200px)' }));
  expect(pips[0]).toHaveStyle({ width: '16px' });
  expect(row).toHaveStyle({ gap: '4px' });
  expect(row.parentElement).toHaveClass('h-2');
  expect(screen.getByText('Card 14 of 322')).toBeInTheDocument();
});

it('slides five more reviews into a ten-slot strip and reverses on Undo', async () => {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(814);
  const strip = (total: number, index: number) => (
    <SessionSegments
      cardIds={Array.from({ length: total }, (_, id) => String(id))}
      currentCardIds={[String(index)]}
      outcomes={new Map()}
      value={index / total}
      label="Session progress"
      windowLimit={10}
      m={0}
    />
  );
  const { rerender } = render(strip(10, 9), {
    wrapper: ({ children }) => <LazyMotion features={domAnimation}>{children}</LazyMotion>,
  });
  const row = screen.getByRole('progressbar').querySelector('[data-session-segment-row]')!;
  const first = row.firstElementChild;
  rerender(strip(15, 10));
  expect(row.firstElementChild).toBe(first);
  expect(first).toHaveStyle({ width: '76px' });
  await waitFor(() => expect(row).toHaveStyle({ transform: 'translateX(-410px)' }));
  rerender(strip(10, 9));
  await waitFor(() => expect(row).toHaveStyle({ transform: 'none' }));
});
