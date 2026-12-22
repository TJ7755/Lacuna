import {
  forwardRef,
  useCallback,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { m as motion, useMotionValue } from 'motion/react';
import { StudyCardMotionContext } from './studyCardMotion';
import type { StudyCardTransitionHandle } from './StudyCardTransition';
import type { Phase } from './types';

const FLIGHT_MS = 300;
const RETURN_MS = 280;
const COMMIT_MS = 60;
const STEPS = 12;

interface Flight {
  cardId: string;
  frames: Keyframe[];
  origin: string;
  copy: HTMLElement;
  animation: Animation;
}

/** The drawn bar for a card, when the strip is on show. */
function barOf(cardId: string): DOMRect | undefined {
  const bar = document.querySelector<HTMLElement>(
    `.study-chart [data-cards~="${CSS.escape(cardId)}"]`,
  );
  if (!bar || getComputedStyle(bar).visibility === 'hidden') return;
  const box = bar.getBoundingClientRect();
  return box.width > 0 ? box : undefined;
}

/** Gathers the question into the foot of its bar, or lifts it away when it has none. */
function flightPath(text: DOMRect, bar: DOMRect | undefined): Keyframe[] {
  if (!bar)
    return [
      { transform: 'none', opacity: 1 },
      { transform: 'translateY(-24px)', opacity: 0 },
    ];
  const dx = bar.left + bar.width / 2 - (text.left + text.width / 2);
  const dy = bar.bottom - (text.top + text.height / 2);
  const end = Math.min(0.12, (2 * bar.width) / Math.max(1, text.width));
  return Array.from({ length: STEPS + 1 }, (_, index) => {
    const t = index / STEPS;
    const p = t * t * (3 - 2 * t);
    return {
      transform: `translate(${dx * p ** 1.5}px, ${dy * p}px) scale(${1 + (end - 1) * p})`,
      opacity: t > 0.75 ? 1 - (t - 0.75) * 3 : 1,
    };
  });
}

/**
 * Turns an answered question into its bar in the strip above, and brings it back out on Undo.
 * Saving starts while the words are moving, so the next question never waits for them.
 */
export const StudyWordsTransition = forwardRef<
  StudyCardTransitionHandle,
  {
    cardId: string;
    phase: Phase;
    multiplier: number;
    onDepartureChange?: (departing: boolean) => void;
    /** The answer just given to this card, or null once it has been taken back. */
    onPredict?: (cardId: string, correct: boolean | null) => void;
    children: ReactNode;
  }
>(function StudyWordsTransition(
  { cardId, phase, multiplier: m, onDepartureChange, onPredict, children },
  ref,
) {
  const element = useRef<HTMLDivElement>(null);
  const busy = useRef(false);
  const commitTimer = useRef<number | null>(null);
  const pendingCommit = useRef<(() => void) | null>(null);
  const flights = useRef(new Set<Flight>());
  const last = useRef<Flight | null>(null);
  const returning = useRef<{ flight: Flight; from: number } | null>(null);
  const predicted = useRef<string | null>(null);
  const x = useMotionValue(0);
  const [presentation, setPresentation] = useState({ cardId, phase, serial: 0, arrives: false });
  const [departing, setDeparting] = useState(false);

  const flush = useCallback(() => {
    if (commitTimer.current !== null) window.clearTimeout(commitTimer.current);
    commitTimer.current = null;
    const commit = pendingCommit.current;
    pendingCommit.current = null;
    commit?.();
  }, []);

  useLayoutEffect(() => {
    onDepartureChange?.(departing);
  }, [departing, onDepartureChange]);

  // A repeated id is still a new presentation when grading returns to the question.
  // So is the same card coming back with its answer.
  const comesBack =
    returning.current?.flight.cardId === cardId &&
    phase === 'answer' &&
    presentation.phase !== 'answer';
  if (cardId !== presentation.cardId || (busy.current && phase === 'question') || comesBack) {
    setPresentation({
      cardId,
      phase,
      serial: presentation.serial + 1,
      arrives: returning.current?.flight.cardId !== cardId,
    });
    setDeparting(false);
    busy.current = false;
    if (commitTimer.current !== null) window.clearTimeout(commitTimer.current);
    commitTimer.current = null;
    pendingCommit.current = null;
  } else if (phase !== presentation.phase) {
    setPresentation({ ...presentation, phase });
  }

  // Undo plays the flight backwards, from wherever it had reached.
  useLayoutEffect(() => {
    x.jump(0);
    const back = returning.current;
    returning.current = null;
    const question = element.current?.querySelector<HTMLElement>('[data-study-question]');
    if (!back || !question?.animate || back.flight.cardId !== cardId) return;
    question.style.transformOrigin = back.flight.origin;
    const animation = question.animate([...back.flight.frames].reverse(), {
      duration: RETURN_MS * m,
    });
    animation.currentTime = (1 - back.from) * RETURN_MS * m;
    return () => animation.cancel();
    // A flight belongs to the presentation it returns to, not to later speed changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cardId, presentation.serial]);

  useLayoutEffect(() => {
    const active = flights.current;
    return () => {
      if (commitTimer.current !== null) window.clearTimeout(commitTimer.current);
      active.forEach((flight) => flight.copy.remove());
    };
  }, []);

  const takeOff = useCallback(
    (correct: boolean) => {
      const question = element.current?.querySelector<HTMLElement>('[data-study-question]');
      if (!question?.animate) return;
      const box = question.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(question);
      const words = range.getBoundingClientRect();
      const text = words.width > 0 ? words : box;
      const copy = document.createElement('div');
      copy.className = 'study-flight study-words-face';
      copy.setAttribute('aria-hidden', 'true');
      copy.inert = true;
      const origin = `${text.left + text.width / 2 - box.left}px ${text.top + text.height / 2 - box.top}px`;
      Object.assign(copy.style, {
        left: `${box.left}px`,
        top: `${box.top}px`,
        width: `${box.width}px`,
        transformOrigin: origin,
        transitionDuration: `${200 * m}ms`,
      });
      const clone = question.cloneNode(true) as HTMLElement;
      clone.querySelectorAll('[id]').forEach((node) => node.removeAttribute('id'));
      clone.querySelectorAll('audio').forEach((node) => node.remove());
      copy.append(clone);
      document.body.append(copy);
      const frames = flightPath(text, barOf(cardId));
      const animation = copy.animate(frames, { duration: FLIGHT_MS * m, fill: 'forwards' });
      if (correct) requestAnimationFrame(() => copy.setAttribute('data-correct', ''));
      const flight = { cardId, frames, origin, copy, animation };
      flights.current.add(flight);
      last.current = flight;
      const land = () => {
        copy.remove();
        flights.current.delete(flight);
      };
      animation.addEventListener('finish', land);
      animation.addEventListener('cancel', land);
    },
    [cardId, m],
  );

  useImperativeHandle(ref, () => ({
    flush,
    cancel({ undo = false } = {}) {
      if (commitTimer.current !== null) window.clearTimeout(commitTimer.current);
      commitTimer.current = null;
      pendingCommit.current = null;
      const flight = last.current;
      if (undo && flight && m > 0) {
        const progress = flight.animation.effect?.getComputedTiming().progress;
        returning.current = { flight, from: progress ?? 1 };
      }
      if (undo || busy.current) {
        if (predicted.current !== null) onPredict?.(predicted.current, null);
        predicted.current = null;
      }
      flight?.animation.cancel();
      last.current = null;
      if (busy.current) x.jump(0);
      busy.current = false;
      setDeparting(false);
    },
    dismiss(correct, commit) {
      if (busy.current) return false;
      busy.current = true;
      predicted.current = cardId;
      onPredict?.(cardId, correct);
      if (m === 0) {
        commit();
        return true;
      }
      takeOff(correct);
      setDeparting(true);
      pendingCommit.current = commit;
      commitTimer.current = window.setTimeout(flush, COMMIT_MS * m);
      return true;
    },
  }));

  return (
    <StudyCardMotionContext.Provider value={x}>
      <motion.div
        key={`${cardId}:${presentation.serial}`}
        ref={element}
        data-study-card-id={cardId}
        data-departing={departing || undefined}
        data-arriving={(m > 0 && presentation.arrives) || undefined}
        className="study-words-face"
        inert={departing}
        aria-hidden={departing || undefined}
        style={{ x }}
      >
        {children}
      </motion.div>
    </StudyCardMotionContext.Provider>
  );
});
