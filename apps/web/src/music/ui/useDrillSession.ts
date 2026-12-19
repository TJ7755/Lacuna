import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { recordSkillReview, type MusicHighScore } from '../store/musicDb';
import type { MusicModuleId } from '../store/musicCourse';
import type { PracticeMode } from './DrillShell';
import { useTimedSprint } from './useTimedSprint';
import { useMusicShortcuts } from './useMusicShortcuts';

export interface CommonDrillProps {
  mode: PracticeMode;
  onModeChange: (mode: PracticeMode) => void;
  onProgressChange: () => void;
  modalOpen: boolean;
  initialSkillId?: string;
  scores?: readonly MusicHighScore[];
  onExit: () => void;
}

interface Review {
  title: string;
  guess?: string;
  example: ReactNode;
}

interface Mistake extends Review {
  attempts: number;
  guesses: string[];
  done: boolean;
}

export interface DrillFeedback {
  review?: Review;
  correct: boolean;
  summary: string;
  detail?: string;
  gaveUp?: boolean;
}

export function useDrillSession(
  { mode, scores, modalOpen: toolOpen, onModeChange, onProgressChange, onExit }: CommonDrillProps,
  moduleId: MusicModuleId,
  variant: string,
  duration: number,
  options?: { retryOnWrong?: boolean; retryForMastery?: boolean },
) {
  const retryOnWrong = Boolean(options?.retryOnWrong);
  const sprint = useTimedSprint(moduleId, variant, duration, onProgressChange);
  const [feedback, setFeedback] = useState<DrillFeedback | null>(null);
  const [locked, setLocked] = useState(false);
  const [mistakes, setMistakes] = useState<Mistake[]>([]);
  const missed = useRef(false);
  const shownAt = useRef(Date.now());
  const next = useRef<(() => void) | null>(null);
  const pending = useRef<Promise<unknown> | null>(null);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const modalOpen = toolOpen || optionsOpen;
  const [studying, setStudying] = useState(false);
  const active = mode === 'fsrs' ? studying : sprint.phase === 'active';

  const generation = useRef(0);
  const reset = useCallback(() => {
    const current = ++generation.current;
    next.current = null;
    pending.current = null;
    missed.current = false;
    shownAt.current = Date.now();
    setFeedback(null);
    setLocked(false);
    setPaused(false);
    return () => current === generation.current;
  }, []);

  const advance = useCallback(async () => {
    const proceed = next.current;
    if (!proceed) return;
    const save = pending.current;
    await save;
    if (next.current !== proceed || pending.current !== save) return;
    next.current = null;
    setQuestionIndex((index) => index + 1);
    proceed();
  }, []);

  useEffect(
    () => () => {
      next.current = null;
      generation.current++;
    },
    [],
  );

  useEffect(() => {
    if (!feedback || !locked || !active || paused || modalOpen) return;
    const delay =
      mode === 'timed' ? (feedback.correct ? 250 : 1050) : feedback.correct ? 350 : 4000;
    const timer = window.setTimeout(() => void advance(), delay);
    return () => window.clearTimeout(timer);
  }, [active, advance, feedback, locked, modalOpen, mode, paused]);

  const answer = useCallback(
    (id: string, result: DrillFeedback, proceed: () => void) => {
      if (!active || next.current) return;
      if (mode === 'timed') {
        const firstTry = !missed.current;
        const completed = result.correct || Boolean(result.gaveUp) || !retryOnWrong;
        if (!sprint.recordAnswer(result.correct, { firstTry, completed })) return;
        const review = result.review;
        if (!result.correct && review) {
          setMistakes((items) => {
            const last = items[0];
            const current =
              firstTry || !last ? { ...review, guesses: [], attempts: 0, done: false } : last;
            const guesses =
              review.guess && !current.guesses.includes(review.guess)
                ? [...current.guesses, review.guess]
                : current.guesses;
            return [
              { ...current, attempts: current.attempts + 1, guesses, done: completed },
              ...items.slice(firstTry ? 0 : 1),
            ];
          });
        } else if (!firstTry && completed) {
          setMistakes((items) =>
            items[0] ? [{ ...items[0], done: true }, ...items.slice(1)] : items,
          );
        }
        if (!result.correct && !result.gaveUp && retryOnWrong) {
          missed.current = true;
          setFeedback(result);
          return;
        }
        next.current = proceed;
        setLocked(true);
        setFeedback(result);
      } else {
        if (options?.retryForMastery && !result.correct && !result.gaveUp) {
          if (!missed.current)
            pending.current = recordSkillReview(id, 1, Date.now() - shownAt.current)
              .then(onProgressChange)
              .catch(() =>
                setFeedback({ ...result, detail: 'Could not save this review on this device.' }),
              );
          missed.current = true;
          setFeedback(result);
          return;
        }
        next.current = proceed;
        setLocked(true);
        setFeedback(result);
        if (missed.current) return;
        pending.current = recordSkillReview(
          id,
          result.correct ? 3 : 1,
          Date.now() - shownAt.current,
        )
          .then(onProgressChange)
          .catch(() => {
            if (next.current !== proceed) return;
            // Cancel advances waiting on this save. The pupil can still choose Continue.
            pending.current = null;
            setPaused(true);
            setFeedback({ ...result, detail: 'Could not save this review on this device.' });
          });
      }
    },
    [active, mode, onProgressChange, retryOnWrong, sprint, options?.retryForMastery],
  );

  function configure() {
    reset();
    setStudying(false);
    sprint.resetToReady();
  }

  function start() {
    setMistakes([]);
    if (mode === 'timed') sprint.start();
    else setStudying(true);
  }

  function changeMode(value: PracticeMode) {
    if (value === mode || sprint.phase === 'active') return;
    configure();
    onModeChange(value);
  }

  useMusicShortcuts(
    (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (sprint.phase === 'active') sprint.end();
        else onExit();
      } else if (event.key.toLowerCase() === 'm') {
        event.preventDefault();
        changeMode(mode === 'fsrs' ? 'timed' : 'fsrs');
      } else if (locked && feedback && mode === 'fsrs' && event.key === 'Enter') {
        event.preventDefault();
        void advance();
      } else if (locked && feedback && mode === 'fsrs' && event.key.toLowerCase() === 'p') {
        event.preventDefault();
        setPaused(!paused);
      }
    },
    { enabled: !modalOpen },
  );

  return {
    sprint,
    questionIndex,
    modalOpen,
    active,
    locked,
    reset,
    feedback,
    mistakes: mode === 'timed' ? mistakes.filter((item) => item.done || !active) : [],
    retryForMastery: options?.retryForMastery,
    clearFeedback: () => setFeedback(null),
    answer,
    start,
    configure,
    variant,
    best: Math.max(
      0,
      scores?.find((s) => s.moduleId === moduleId && s.variant === variant)?.score ?? 0,
    ),
    optionsOpen,
    setOptionsOpen,
    advance,
    paused,
    setPaused,
  };
}
