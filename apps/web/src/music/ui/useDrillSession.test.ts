import 'fake-indexeddb/auto';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { pianoSynth } from '../audio/pianoSynth';
import { musicDb } from '../store/musicDb';
import { stepSplitPianoCursor } from './Piano';
import { useDrillSession, type CommonDrillProps } from './useDrillSession';

function session(mode: CommonDrillProps['mode'], retry = false) {
  const props = {
    mode,
    modalOpen: false,
    onExit: vi.fn(),
    onModeChange: vi.fn(),
    onProgressChange: vi.fn(),
  };
  return renderHook(() =>
    useDrillSession(props, 'terms', 'All topics', 60, {
      retryOnWrong: retry,
      retryForMastery: retry,
    }),
  );
}

afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
  await Promise.all(musicDb.tables.map((table) => table.clear()));
});

describe('music practice', () => {
  it('keeps the first attempt, charges every retry and only reveals an unfinished answer at the end', async () => {
    const { result } = session('timed', true);
    act(() => result.current.ready());
    for (const guess of ['C', 'C', 'D']) {
      act(() =>
        result.current.answer(
          'term:test',
          { correct: false, summary: 'Try again', review: { title: 'E', guess, example: guess } },
          vi.fn(),
        ),
      );
      expect(result.current.mistakes).toHaveLength(0);
    }
    act(() => result.current.sprint.end());
    expect(result.current.mistakes).toMatchObject([
      { title: 'E', guesses: ['C', 'D'], attempts: 3, example: 'C', done: false },
    ]);
    expect(result.current.sprint).toMatchObject({ score: -15, answered: 0, correctCount: 0 });
    await waitFor(async () => expect(await musicDb.highScores.count()).toBe(1));
    act(() => result.current.ready());
    expect(result.current.mistakes).toHaveLength(0);
  });
  it('sounds the end cue once on expiry and stays quiet when ended early', async () => {
    vi.useFakeTimers();
    const cue = vi.spyOn(pianoSynth, 'timeUp');
    const { result } = session('timed', true);
    act(() => result.current.sprint.start());
    act(() => result.current.sprint.end());
    expect(cue).not.toHaveBeenCalled();
    act(() => result.current.sprint.start());
    await act(async () => vi.advanceTimersByTimeAsync(61000));
    expect(cue).toHaveBeenCalledOnce();
    expect(result.current.sprint.phase).toBe('summary');
  });

  it('keeps the definition and save error visible when immediate advance races a failed write', async () => {
    vi.spyOn(musicDb.skills, 'put').mockRejectedValueOnce(new Error('Storage full'));
    const { result } = session('fsrs');
    const next = vi.fn();
    act(() => result.current.ready());
    await act(async () => {
      result.current.answer('term:ascending', { correct: true, summary: 'Got it' }, next);
      await result.current.advance();
    });
    expect(next).not.toHaveBeenCalled();
    expect(result.current.paused).toBe(true);
    expect(result.current.feedback?.detail).toContain('Could not save');
    expect(await musicDb.reviews.count()).toBe(0);
    await act(async () => {
      await result.current.advance();
    });
    expect(next).toHaveBeenCalledOnce();
  });

  it('counts showing a term as a completed miss after a retry', async () => {
    const { result } = session('timed', true);
    const next = vi.fn();
    act(() => result.current.ready());
    for (const gaveUp of [false, true])
      act(() =>
        result.current.answer(
          'term:ascending',
          { correct: false, summary: 'Try again', gaveUp },
          next,
        ),
      );
    expect(result.current.sprint).toMatchObject({ score: -10, answered: 1, correctCount: 0 });
    await act(async () => {
      await result.current.advance();
    });
    expect(next).toHaveBeenCalledOnce();
  });

  it.each(['timed', 'fsrs'] as const)('counts a corrected phrase once in %s', async (mode) => {
    const { result } = session(mode, true);
    const next = vi.fn();
    act(() => result.current.ready());
    for (const correct of [false, false, true]) {
      expect(result.current.locked).toBe(false);
      act(() => result.current.answer('term:ascending', { correct, summary: 'Answer' }, next));
    }
    await act(async () => {
      await result.current.advance();
    });
    expect(next).toHaveBeenCalledTimes(1);
    if (mode === 'timed')
      expect(result.current.sprint).toMatchObject({ score: 0, correctCount: 0, answered: 1 });
    else expect(await musicDb.reviews.toArray()).toMatchObject([{ grade: 1 }]);
  });

  it.each([
    [true, 3],
    [false, 1],
  ] as const)('automatically records a %s answer once as grade %i', async (correct, grade) => {
    const { result } = session('fsrs');
    expect(result.current.active).toBe(false);
    act(() => result.current.ready());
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
    act(() => result.current.ready());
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

  it('retries on wrong answers in timed sprint when retryOnWrong is enabled', async () => {
    vi.useFakeTimers();
    const props = {
      mode: 'timed' as const,
      modalOpen: false,
      onExit: vi.fn(),
      onModeChange: vi.fn(),
      onProgressChange: vi.fn(),
    };
    const { result } = renderHook(() =>
      useDrillSession(props, 'note-reading', 'Treble · Easier', 60, { retryOnWrong: true }),
    );
    const next = vi.fn();
    act(() => result.current.ready());
    act(() =>
      result.current.answer('note:treble:staff', { correct: false, summary: 'Try again' }, next),
    );
    expect(result.current.locked).toBe(false);
    expect(result.current.sprint.score).toBe(-5);
    await act(() => vi.advanceTimersByTimeAsync(1500));
    expect(next).not.toHaveBeenCalled();

    act(() =>
      result.current.answer('note:treble:staff', { correct: true, summary: 'Correct' }, next),
    );
    expect(result.current.locked).toBe(true);
    expect(result.current.sprint).toMatchObject({ score: 5, answered: 1, correctCount: 0 });
    await act(() => vi.advanceTimersByTimeAsync(200));
    expect(next).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(60));
    expect(next).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('auto-advances quickly after a correct answer in fsrs mode', async () => {
    vi.useFakeTimers();
    const { result } = session('fsrs');
    const next = vi.fn();
    act(() => result.current.ready());
    act(() =>
      result.current.answer('term:ascending', { correct: true, summary: 'Ascending' }, next),
    );
    await act(() => vi.advanceTimersByTimeAsync(600));
    expect(next).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(60));
    expect(next).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('navigates valid enharmonic keys on the split piano cursor', () => {
    const majorNoSeven = new Set([
      'C',
      'Db',
      'D',
      'Eb',
      'E',
      'F',
      'F#',
      'Gb',
      'G',
      'Ab',
      'A',
      'Bb',
      'B',
    ]);
    expect(stepSplitPianoCursor('F', 'right', majorNoSeven)).toBe('F#');
    expect(stepSplitPianoCursor('F#', 'down', majorNoSeven)).toBe('Gb');
    expect(stepSplitPianoCursor('Gb', 'up', majorNoSeven)).toBe('F#');
    expect(stepSplitPianoCursor('F#', 'right', majorNoSeven)).toBe('G');
    // Skips C# (disabled) and auto-picks Db
    expect(stepSplitPianoCursor('C', 'right', majorNoSeven)).toBe('Db');
  });
});
