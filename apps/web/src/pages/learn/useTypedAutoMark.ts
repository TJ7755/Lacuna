import { useEffect, useRef, useState } from 'react';
import type { Card, Grade } from '@lacuna/core/db/types';
import { markdownPlainText } from '../../components/markdown/MarkdownView';
import type { AnswerStrictness } from '../../state/answerStrictness';
import { renderClozeFront } from '../../utils/cloze';
import {
  JEV_JUDGING_MS,
  JEV_TYPED_TIMEOUT_MS,
  useJevTypedMarker,
  type JevMarkProvenance,
  type JevTypedFeedback,
} from '../../jev';
import type { TypedAnswerJudgement } from '../../components/markdown/typedAnswerFeedback';
import { typingExpectedAnswer } from './sessionCardCapabilities';
import type { Phase } from './types';
import { matchesTypedRecall } from './typedRecall';

export type TypedAutoMark =
  | { state: 'off' }
  | { state: 'idle' }
  | { state: 'checking' }
  /** The marker could not decide, but may still say which parts were missed. */
  | { state: 'unsure'; feedback: JevTypedFeedback; expected: string }
  | {
      state: 'marked';
      correct: boolean;
      grade?: Grade;
      provenance: JevMarkProvenance | null;
      feedback?: JevTypedFeedback;
      expected?: string;
    };

/** What the revealed card shows about a typed answer while automatic marking is on. */
export function typedAnswerJudgement(mark: TypedAutoMark): TypedAnswerJudgement | undefined {
  if (mark.state === 'checking') return { state: 'checking' };
  if (mark.state === 'unsure')
    return { state: 'judged', outcome: 'unsure', expected: mark.expected, feedback: mark.feedback };
  if (mark.state === 'marked' && mark.feedback && mark.expected !== undefined)
    return {
      state: 'judged',
      outcome: mark.correct ? 'correct' : 'incorrect',
      expected: mark.expected,
      feedback: mark.feedback,
      confidence: mark.provenance?.confidence,
    };
  return undefined;
}

const OFF: TypedAutoMark = { state: 'off' };
const IDLE: TypedAutoMark = { state: 'idle' };

/** How long a mark stays visible before the card is dismissed with it, before motion scaling. */
export const STUDY_VERDICT_HOLD_MS = 700;

/** Highlights take reading, which motion speed does not change. */
function highlightReadingMs(correct: boolean, expected: string): number {
  return 1500 + (correct ? 0 : Math.min(45 * expected.length, 6500));
}

/** How long a submitted answer waits before it is marked, before motion scaling. */
export const TYPED_AUTO_MARK_DELAY_MS = 500;

/**
 * Marks a revealed typed answer without the learner grading it, while automatic marking is on.
 * A word-for-word match is marked correct locally; anything else asks the marker, and an unsure
 * or late verdict leaves the ordinary grade controls in charge.
 */
export function useTypedAutoMark({
  card,
  phase,
  isTypingCard,
  typedAnswer,
  answerStrictness,
  lessonRequiresCorrectSpelling,
  occlusionAnswerText,
  paused,
  manual = false,
  m,
  onMarked,
  onHold,
}: {
  card: Card | null;
  phase: Phase;
  isTypingCard: boolean;
  typedAnswer: string;
  answerStrictness: AnswerStrictness;
  lessonRequiresCorrectSpelling?: boolean;
  occlusionAnswerText?: string;
  /** Menus, editing and hints suspend automatic dismissal. */
  paused: boolean;
  /** Undo leaves the restored answer with the learner instead of grading it again. */
  manual?: boolean;
  m: number;
  onMarked: (correct: boolean, provenance: JevMarkProvenance | null, grade?: Grade) => void;
  onHold?: () => void;
}): TypedAutoMark {
  const marker = useJevTypedMarker();
  const [mark, setMark] = useState<TypedAutoMark>({ state: 'idle' });
  const [holding, setHolding] = useState(false);
  const dismissAt = useRef<number | null>(null);
  const onMarkedRef = useRef(onMarked);
  const onHoldRef = useRef(onHold);
  useEffect(() => {
    onMarkedRef.current = onMarked;
    onHoldRef.current = onHold;
  }, [onMarked, onHold]);

  const active = !manual && marker !== null && isTypingCard && phase === 'answer' && card !== null;
  const cardId = card?.id;
  const canHold = active && (mark.state === 'checking' || mark.state === 'marked');

  useEffect(() => {
    if (!canHold || paused) {
      setHolding(false);
      return;
    }
    const down = (event: KeyboardEvent) => {
      if (
        event.code !== 'Space' ||
        event.isComposing ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey
      )
        return;
      const target = event.target;
      if (
        target instanceof Element &&
        target.closest(
          'input, textarea, select, button, a, [role="button"], [contenteditable]:not([contenteditable="false"]), [role="dialog"], [role="menu"]',
        )
      )
        return;
      event.preventDefault();
      if (!event.repeat) onHoldRef.current?.();
      setHolding(true);
    };
    const up = (event: KeyboardEvent) => {
      if (event.code === 'Space') setHolding(false);
    };
    const release = () => setHolding(false);
    window.addEventListener('keydown', down, true);
    window.addEventListener('keyup', up, true);
    window.addEventListener('blur', release);
    document.addEventListener('visibilitychange', release);
    return () => {
      window.removeEventListener('keydown', down, true);
      window.removeEventListener('keyup', up, true);
      window.removeEventListener('blur', release);
      document.removeEventListener('visibilitychange', release);
    };
  }, [canHold, paused]);

  // Decide the mark once per revealed answer, after the pause that keeps a verdict from
  // landing in the same breath as the submission.
  useEffect(() => {
    dismissAt.current = null;
    setMark({ state: 'idle' });
    if (!active || !card || typedAnswer.trim() === '') return;
    const expected = typingExpectedAnswer(card, occlusionAnswerText);
    setMark({ state: 'checking' });
    const controller = new AbortController();
    const scale = Math.max(m, 0.3);
    // A verdict, however quick, waits until the answer has visibly been judged.
    const shownAt = performance.now() + JEV_JUDGING_MS * scale;
    let settle: number | undefined;
    let reveal: number | undefined;
    const show = (next: TypedAutoMark) => {
      reveal = window.setTimeout(() => setMark(next), Math.max(0, shownAt - performance.now()));
    };
    const pause = window.setTimeout(() => {
      if (
        matchesTypedRecall(
          card,
          typedAnswer,
          answerStrictness,
          occlusionAnswerText,
          lessonRequiresCorrectSpelling,
        )
      ) {
        show({ state: 'marked', correct: true, provenance: null });
        return;
      }
      settle = window.setTimeout(() => {
        setMark(IDLE);
        controller.abort();
      }, JEV_TYPED_TIMEOUT_MS);
      const expectedText = markdownPlainText(expected);
      marker({
        cardId: card.id,
        prompt: markdownPlainText(
          card.type === 'cloze' ? renderClozeFront(card.front) : card.front,
        ),
        expected: expectedText,
        answer: typedAnswer,
        ...((card.requireCorrectSpelling ?? lessonRequiresCorrectSpelling)
          ? { requireCorrectSpelling: true }
          : {}),
        signal: controller.signal,
      })
        .then((verdict) => {
          if (controller.signal.aborted) return;
          window.clearTimeout(settle);
          show(
            verdict.outcome === 'unsure' ||
              (answerStrictness === 'exact' && verdict.outcome === 'correct')
              ? verdict.feedback
                ? { state: 'unsure', feedback: verdict.feedback, expected: expectedText }
                : { state: 'idle' }
              : {
                  state: 'marked',
                  correct: verdict.outcome === 'correct',
                  grade:
                    verdict.outcome === 'incorrect' ? jevPartialGrade(verdict.feedback) : undefined,
                  provenance: verdict.provenance,
                  feedback: verdict.feedback,
                  expected: expectedText,
                },
          );
        })
        .catch(() => {
          if (!controller.signal.aborted) setMark({ state: 'idle' });
        })
        .finally(() => window.clearTimeout(settle));
    }, TYPED_AUTO_MARK_DELAY_MS * scale);
    return () => {
      window.clearTimeout(pause);
      window.clearTimeout(settle);
      window.clearTimeout(reveal);
      controller.abort();
    };
    // Content edits invalidate an in-flight request or a verdict held behind the editor.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    active,
    cardId,
    card?.front,
    card?.back,
    card?.type,
    card?.requireCorrectSpelling,
    lessonRequiresCorrectSpelling,
    typedAnswer,
    answerStrictness,
    occlusionAnswerText,
    marker,
  ]);

  // A visible mark dismisses the card after a short hold, unless something interrupts.
  useEffect(() => {
    if (mark.state !== 'marked' || paused || !active) {
      dismissAt.current = null;
      return;
    }
    const hold =
      mark.feedback && mark.expected !== undefined
        ? highlightReadingMs(mark.correct, mark.expected)
        : STUDY_VERDICT_HOLD_MS * Math.max(m, 0.3);
    dismissAt.current ??= performance.now() + hold;
    if (holding) return;
    const timer = window.setTimeout(
      () =>
        mark.grade === undefined
          ? onMarkedRef.current(mark.correct, mark.provenance)
          : onMarkedRef.current(mark.correct, mark.provenance, mark.grade),
      Math.max(0, dismissAt.current - performance.now()),
    );
    return () => window.clearTimeout(timer);
  }, [mark, paused, active, m, holding]);

  if (marker === null) return OFF;
  return active ? mark : IDLE;
}

/** Partial recall requires a known majority of expected parts, never a guess. */
function jevPartialGrade(feedback: JevTypedFeedback | undefined): Grade | undefined {
  if (!feedback) return undefined;
  if (feedback.kind === 'imprecise') return 2;
  if (feedback.kind !== 'partial') return undefined;
  const parts = feedback.parts;
  return parts.length > 0 &&
    parts.every((part) => part.covered !== null) &&
    parts.filter((part) => part.covered === true).length > parts.length / 2
    ? 2
    : undefined;
}
