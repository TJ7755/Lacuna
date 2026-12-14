import 'fake-indexeddb/auto';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { musicDb } from '../store/musicDb';
import { useDrillSession, type CommonDrillProps } from './useDrillSession';

function session(mode: CommonDrillProps['mode']) {
  const props = {
    mode,
    modalOpen: false,
    onExit: vi.fn(),
    onModeChange: vi.fn(),
    onProgressChange: vi.fn(),
  };
  return renderHook(() => useDrillSession(props, 'terms', 'All topics', 60));
}

afterEach(async () => {
  cleanup();
  vi.useRealTimers();
  await Promise.all(musicDb.tables.map((table) => table.clear()));
});

describe('music practice', () => {
  it.each([
    [true, 3],
    [false, 1],
  ] as const)('automatically records a %s answer once as grade %i', async (correct, grade) => {
    const { result } = session('fsrs');
    expect(result.current.active).toBe(false);
    act(() => result.current.start());
    expect(result.current.active).toBe(true);
    const next = vi.fn();
    const submit = () =>
      result.current.answer('term:ascending', { correct, summary: 'Ascending' }, next);
    act(() => {
      submit();
      submit();
    });
    await waitFor(async () => {
      expect(await musicDb.reviews.toArray()).toMatchObject([{ grade, skillId: 'term:ascending' }]);
    });
    expect(next).not.toHaveBeenCalled();
    await act(async () => {
      await result.current.advance();
    });
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('cancels the automatic next question when a sprint ends', async () => {
    vi.useFakeTimers();
    const { result } = session('timed');
    const next = vi.fn();
    act(() => result.current.start());
    act(() =>
      result.current.answer('term:ascending', { correct: false, summary: 'Ascending' }, next),
    );
    act(() => result.current.sprint.end());
    await act(() => vi.advanceTimersByTimeAsync(1500));
    expect(result.current.sprint.answered).toBe(1);
    expect(result.current.sprint.phase).toBe('summary');
    expect(next).not.toHaveBeenCalled();
    vi.useRealTimers();
    expect(await musicDb.reviews.count()).toBe(0);
  });
});
