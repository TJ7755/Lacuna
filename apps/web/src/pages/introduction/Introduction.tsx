import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Grade } from '@lacuna/core/db/types';
import { JevPermit } from '../../components/learn/JevPermit';
import { StudyFrame } from '../../components/learn/StudyFrame';
import { FrameActions, StudyLeaveButton } from '../../components/learn/StudyLeave';
import { StudyNote } from '../../components/learn/StudyNote';
import { useOwnStudyFrame } from '../../components/learn/studyFrameContext';
import { Button } from '../../components/ui/Button';
import { KeyHints } from '../../components/ui/KeyHints';
import { useJevPermission } from '../../jev/permission';
import { finishOnboarding } from '../../onboarding/onboardingState';
import { useAnswerStrictness } from '../../state/answerStrictness';
import type { CourseBar } from '../../state/courseBars';
import { useGradingMode } from '../../state/gradingMode';
import { useIsTouchMode } from '../../state/inputMode';
import { speedMultiplier, useMotionSpeed } from '../../state/motionSpeed';
import { formatBinding, loadBindings } from '../../state/shortcutBindings';
import { useOptionalSidebarData } from '../../state/ShellCourseData';
import type { StudyCardTransitionHandle } from '../learn/StudyCardTransition';
import type { StudyGradeFeedback } from '../learn/StudyGradeButton';
import { StudyControls } from '../learn/StudyControls';
import { StudyWords } from '../learn/StudyWords';
import { StudyWordsTransition } from '../learn/StudyWordsTransition';
import { useLearnKeyboardShortcuts } from '../learn/useLearnKeyboardShortcuts';
import { useStudyFocus } from '../learn/useStudyFocus';
import type { Phase } from '../learn/types';
import { introAnswerMatches, introCards, SINKING_ID, TYPED_ID } from './introCards';
import { sinkBars } from './sinkBars';
import '../learn/studyLayout.css';
import './Introduction.css';

/** The bars are described as blue, so they are blue whatever colours the courses have. */
const HUE = '#2a62d6';
const VERDICT_MS = 700;
const noop = () => {};
/** As printed on the keyboard. */
const keyName = (binding: string) =>
  binding.length === 1 ? binding.toUpperCase() : formatBinding(binding);

interface Progress {
  /** Card ids still to answer, in the order they will be asked. */
  queue: string[];
  sunk: boolean;
}

/** Five cards about Lacuna itself, answered exactly as a learner's own will be. */
export function Introduction() {
  return (
    <StudyFrame courseId="intro" started onStart={noop} leaveLabel="Skip">
      <IntroSession />
    </StudyFrame>
  );
}

function IntroSession() {
  const navigate = useNavigate();
  const frame = useOwnStudyFrame();
  const touch = useIsTouchMode();
  const [gradingMode] = useGradingMode();
  const [answerStrictness] = useAnswerStrictness();
  const [speed] = useMotionSpeed();
  const m = speedMultiplier(speed);
  const [bindings] = useState(loadBindings);
  const cards = useMemo(() => introCards(gradingMode), [gradingMode]);
  const hasCourses = Boolean(useOptionalSidebarData()?.courses.length);

  const [progress, setProgress] = useState<Progress>(() => ({
    queue: cards.map((card) => card.id),
    sunk: false,
  }));
  const [past, setPast] = useState<{ progress: Progress; typed: string }[]>([]);
  const [phase, setPhase] = useState<Phase>('question');
  const [typed, setTyped] = useState('');
  const [departing, setDeparting] = useState(false);
  const [feedback, setFeedback] = useState<StudyGradeFeedback>();
  const [hintsOpen, setHintsOpen] = useState(false);
  /** An answer brought back by Undo is left for the learner to grade. */
  const [restored, setRestored] = useState(false);
  const transition = useRef<StudyCardTransitionHandle>(null);
  const field = useRef<HTMLInputElement>(null);
  const leaving = useRef(false);
  const permission = useJevPermission();
  const [skipping, setSkipping] = useState(false);
  const [settled, setSettled] = useState(false);
  /** Where the controls last stood, for the question about AI to grow out of. */
  const controls = useRef<DOMRect>(undefined);
  const holdControls = () => {
    controls.current = main.current?.querySelector('.study-controls')?.getBoundingClientRect();
  };

  const card = cards.find(({ id }) => id === progress.queue[0]) ?? null;
  const typing = card?.id === TYPED_ID;
  const right = typing && phase === 'answer' && !restored && introAnswerMatches(typed);

  const { show } = frame;
  useLayoutEffect(() => {
    const bars = cards.map(({ id }, index): CourseBar => {
      const done = !progress.queue.includes(id);
      return {
        cardId: id,
        recall: done ? 1 : progress.sunk && index > 0 ? 0.25 : 0.35,
        state: done ? 'done' : 'due',
      };
    });
    show({ title: 'How Lacuna works', bars, hue: HUE });
  }, [cards, progress, show]);

  const reveal = () => {
    setPhase('answer');
    if (card?.id === SINKING_ID) setProgress((now) => ({ ...now, sunk: true }));
  };
  const hide = useCallback(() => setPhase('question'), []);

  const answer = (input: boolean | Grade) => {
    if (!card) return;
    const correct = typeof input === 'number' ? input > 1 : input;
    holdControls();
    const commit = () => {
      setPast((before) => [...before, { progress, typed }]);
      setProgress(({ queue, sunk }) => ({
        queue: correct ? queue.slice(1) : [...queue.slice(1), card.id],
        sunk,
      }));
      setPhase('question');
      setTyped('');
      setRestored(false);
    };
    if (transition.current) {
      if (!transition.current.dismiss(correct, commit)) return;
    } else commit();
    setFeedback((before) => ({ input, serial: (before?.serial ?? 0) + 1 }));
  };
  const answerRef = useRef(answer);
  useEffect(() => {
    answerRef.current = answer;
  });

  // A right typed answer marks itself, after long enough to be seen.
  useEffect(() => {
    if (!right || hintsOpen) return;
    const timer = window.setTimeout(
      () => answerRef.current(true),
      VERDICT_MS * Math.max(m, 0.3) + 600,
    );
    return () => window.clearTimeout(timer);
  }, [right, hintsOpen, m]);

  const undo = () => {
    transition.current?.flush();
    const last = past.at(-1);
    if (!last) return;
    transition.current?.cancel({ undo: true });
    setPast(past.slice(0, -1));
    setProgress(last.progress);
    setTyped(last.typed);
    setRestored(true);
    setPhase('answer');
  };

  const leave = async () => {
    if (leaving.current) return;
    leaving.current = true;
    finishOnboarding();
    await sinkBars(m);
    // Learners who opened this from Help go back there.
    const { idx } = (window.history.state ?? {}) as { idx?: number };
    if (hasCourses && idx) void navigate(-1);
    else void navigate('/', { replace: true });
  };

  const skip = () => {
    if (!permission.needed()) return void leave();
    holdControls();
    setSkipping(true);
  };

  const finished = card === null;
  // Asked before the first lesson, whose multiple-choice options are the first use of it.
  const asking = !settled && (skipping || (finished && permission.needed()));
  const main = useStudyFocus(card?.id, phase, hintsOpen, true);
  useLearnKeyboardShortcuts({
    phase: finished ? 'finished' : phase,
    reveal,
    hide,
    cardDeparting: departing,
    answer,
    canUndo: past.length > 0,
    isLinesModeCard: false,
    hintStep: 0,
    setHintStep: noop,
    undoLast: undo,
    menuOpen: false,
    setMenuOpen: noop,
    editing: asking || settled,
    current: card,
    automaticGrading: right,
    suppressClassicGrading: false,
    canEditCurrent: false,
    openEdit: noop,
    hintsOpen,
    setHintsOpen,
    gradingMode,
    bindings,
    m,
    focusMode: false,
    setFocusMode: noop,
    setFocusChromeVisible: noop,
  });

  const manual = gradingMode === 'manual';
  const coach =
    typing && phase === 'question'
      ? touch
        ? 'Type your answer.'
        : 'Type your answer and press Enter.'
      : card?.id !== cards[0].id
        ? undefined
        : phase === 'question'
          ? touch
            ? 'Tap to reveal the answer.'
            : `Press ${keyName(bindings.reveal)} or click below.`
          : manual
            ? touch
              ? 'Choose a grade.'
              : `Choose a grade or press ${keyName(bindings.again)} to ${keyName(bindings.easy)}.`
            : touch
              ? 'Did you remember it?'
              : `Did you remember it? Press ${keyName(bindings.yes)} or ${keyName(bindings.no)}.`;

  return (
    <div className="study-session flex h-full min-h-0 flex-col">
      <FrameActions>
        {past.length > 0 && !skipping && !settled && (
          <Button variant="ghost" size="sm" className="h-11 px-4" onClick={undo}>
            Undo
          </Button>
        )}
        {!finished && !skipping && <StudyLeaveButton label={frame.leaveLabel} onLeave={skip} />}
      </FrameActions>
      <KeyHints open={hintsOpen} onClose={() => setHintsOpen(false)} />
      {asking ? (
        <section data-study-main aria-label="AI marking" className="intro-permit">
          <JevPermit
            title="Turn on AI marking?"
            yes="Agree and turn on"
            no="No thanks"
            from={controls.current}
            m={m}
            onChoose={(agreed) => {
              permission.choose(agreed);
              setSettled(true);
              void leave();
            }}
          />
        </section>
      ) : settled ? null : finished ? (
        <StudyNote title="Introduction complete">
          <Button
            variant="primary"
            size="lg"
            className="w-full max-w-md"
            onClick={() => void leave()}
          >
            {hasCourses ? 'Done' : 'Add a course'}
          </Button>
        </StudyNote>
      ) : (
        <section
          ref={main}
          data-study-main
          tabIndex={-1}
          aria-label="Study card"
          className="flex min-h-0 w-full flex-1 flex-col outline-none focus-visible:shadow-none"
        >
          <div className="study-words scroll-edge-fade">
            <StudyWordsTransition
              ref={transition}
              cardId={card.id}
              phase={phase}
              multiplier={m}
              onDepartureChange={setDeparting}
              onPredict={frame.predict}
            >
              <StudyWords
                card={card}
                revealed={phase === 'answer'}
                phase={phase}
                multiplier={m}
                menuOpen={false}
                editing={false}
                hintsOpen={hintsOpen}
                onReveal={reveal}
                onHide={hide}
                onAnswer={answer}
                typedAnswer={typed}
                typedJudgement={
                  right
                    ? {
                        state: 'judged',
                        outcome: 'correct',
                        expected: card.back,
                        feedback: { kind: null, parts: [] },
                      }
                    : undefined
                }
                isTypingCard={typing}
                answerStrictness={answerStrictness}
              />
            </StudyWordsTransition>
            <p className="intro-coach" key={coach}>
              {!departing && coach}
            </p>
          </div>
          {typing && (
            <div role="status" className="sr-only">
              {right ? 'Marked correct.' : ''}
            </div>
          )}
          <StudyControls
            phase={phase}
            departing={departing}
            feedback={feedback}
            isTypingCard={typing}
            isTouchMode={touch}
            gradingMode={gradingMode}
            autoMark={right ? { pending: false, correct: true } : undefined}
            typedAnswer={typed}
            typingInputRef={field}
            onTypedAnswer={setTyped}
            onReveal={reveal}
            onAnswer={answer}
            m={m}
          />
        </section>
      )}
    </div>
  );
}
