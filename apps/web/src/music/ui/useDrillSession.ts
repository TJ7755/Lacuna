import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { recordSkillReview, selectNextDueSkill, type MusicHighScore } from '../store/musicDb';
import { MUSIC_SKILLS_BY_ID, type MusicModuleId } from '../store/musicCourse';
import type { PracticeMode } from './DrillShell';
import { useTimedSprint } from './useTimedSprint';
import { useMusicShortcuts } from './useMusicShortcuts';

export interface CommonDrillProps {
  mode: PracticeMode;
  onModeChange: (mode: PracticeMode) => void;
  onProgressChange: () => void;
  modalOpen: boolean;
  /** The skill to ask about first. */
  initialSkillId?: string;
  /** Practice keeps to this topic of the module. */
  topic?: string;
  /** Replaces the next question when practice moves between modules. */
  onNext?: () => void;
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
  {
    mode,
    scores,
    modalOpen: toolOpen,
    initialSkillId,
    topic,
    onNext,
    onModeChange,
    onProgressChange,
    onExit,
  }: CommonDrillProps,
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
  // A round's clock starts with the first answer, so its first question is already there to read.
  const active = mode === 'fsrs' ? studying : sprint.phase !== 'summary';
  const [answered, setAnswered] = useState<string | null>(null);
  const asked = useRef(0);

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
    asked.current++;
    setQuestionIndex((index) => index + 1);
    if (onNext) onNext();
    else proceed();
  }, [onNext]);

  const nextSkill = useCallback(
    async (options: Parameters<typeof selectNextDueSkill>[0] = {}) => {
      const first = asked.current ? undefined : MUSIC_SKILLS_BY_ID.get(initialSkillId ?? '');
      if (first) return { skillId: first.id, moduleId: first.moduleId, isNew: false };
      return selectNextDueSkill({
        ...options,
        moduleId,
        matches: (id) =>
          (!topic || MUSIC_SKILLS_BY_ID.get(id)?.topic === topic) &&
          (options.matches?.(id) ?? true),
      });
    },
    [initialSkillId, moduleId, topic],
  );

  useEffect(
    () => () => {
      next.current = null;
      generation.current++;
    },
    [],
  );

  useEffect(() => {
    if (!feedback || !locked || !active || paused || modalOpen) return;
    // A wrong answer in practice waits to be read.
    if (mode === 'fsrs' && !feedback.correct) return;
    const delay = mode === 'timed' ? (feedback.correct ? 250 : 1050) : feedback.detail ? 1500 : 620;
    const timer = window.setTimeout(() => void advance(), delay);
    return () => window.clearTimeout(timer);
  }, [active, advance, feedback, locked, modalOpen, mode, paused]);

  const answer = useCallback(
    (id: string, result: DrillFeedback, proceed: () => void) => {
      if (!active || next.current) return;
      setAnswered(mode === 'timed' || !missed.current ? id : null);
      if (mode === 'timed') {
        if (sprint.phase === 'ready') sprint.start();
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

  /** Clears the last round or question, ready for a new first answer. */
  function ready() {
    setMistakes([]);
    asked.current = 0;
    if (mode === 'timed') sprint.resetToReady();
    else setStudying(true);
  }

  function changeMode(value: PracticeMode) {
    if (value === mode) return;
    // Leaving a round part way still counts what it scored.
    sprint.end();
    reset();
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
    mistakes: mode === 'timed' && !active ? mistakes : [],
    answered,
    nextSkill,
    topic,
    /** Practice moves between modules, so this one has no options of its own. */
    mixed: Boolean(onNext),
    retryForMastery: options?.retryForMastery,
    clearFeedback: () => setFeedback(null),
    answer,
    ready,
    changeMode,
    variant,
    best: Math.max(
      0,
      scores?.find((s) => s.moduleId === moduleId && s.variant === variant)?.score ?? 0,
    ),
    optionsOpen,
    setOptionsOpen,
    advance,
    paused,
  };
}
