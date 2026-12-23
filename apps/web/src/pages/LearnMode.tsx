import { StudyExitHeader } from '../components/learn/StudyExitHeader';
import { recordUsageAction } from '../usage/actions';
import { StudyEntrance } from '../components/learn/StudyEntrance';
import './learn/studyLayout.css';
import { typedAnswerJudgement, useTypedAutoMark } from './learn/useTypedAutoMark';
import { PageLoading, PageLoadingBoundary } from '../components/ui/PageLoadingBoundary';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AnimatePresence, m as motion } from 'motion/react';
import { LessonNotesIntro } from '../components/learn/LessonNotesIntro';
import { useDistraction } from '../components/learn/useDistraction';
import type { SessionSummary } from '../components/learn/types';
import { useGradingMode } from '../state/gradingMode';
import { useAnswerStrictness } from '../state/answerStrictness';
import { useStudyMode } from '../state/studyMode';
import { useLessonCourse } from '../state/useCourseData';
import { useStartInFocusMode } from '../state/focusModePreference';
import { useShortcutBindings } from '../state/shortcutBindings';
import { useMotionSpeed, speedMultiplier } from '../state/motionSpeed';
import { useIsTouchMode } from '../state/inputMode';
import { useToast } from '../components/ui/Toast';
import { useLessonDistractors } from '../jev';
import { canOfferChoices, lessonChoiceCandidates } from './learn/simpleLearnQuestions';
import { filterSimpleLearnCardPool } from './learn/sessionPool';
import { useLearnSession } from './learn/useLearnSession';
import { useLearnView } from './learn/useLearnView';
import { useLearnAnswerFeedback } from './learn/useLearnAnswerFeedback';
import { LearnSessionReport } from './learn/LearnSessionReport';
import { LearnStudyPhase } from './learn/LearnStudyPhase';
import { useLearnKeyboardShortcuts } from './learn/useLearnKeyboardShortcuts';
import { useMarkingPermission } from './learn/useMarkingPermission';
import { matchesTypedRecall } from './learn/typedRecall';
import { useStudyFocus } from './learn/useStudyFocus';
import {
  resolveLearnSessionIds,
  resolveLearnSessionRequest,
  type LearnSessionRequest,
} from '../course/learnSessionRequest';
import type { PreloadedCourseSource } from '../state/useCourseStudyFlow';
import { SessionExitGuard } from '../components/learn/SessionExitGuard';
import type { NavigationGuardHandle } from '../components/ui/NavigationGuard';
import { useBareFrame, useStudyFrame } from '../components/learn/studyFrameContext';
import type { CourseBar } from '../state/courseBars';

export type { LearnSessionRequest } from '../course/learnSessionRequest';

interface LearnModeProps {
  /** Supplied by CourseStudyFlow; omitted for the existing route-driven sessions. */
  request?: LearnSessionRequest;
  /** Ordinary Study's contiguous card practice. */
  quietCardPractice?: boolean;
  /** Monotonic step counter from CourseStudyFlow for in-place practice continuation. */
  stepSerial?: number;
  /** Already-loaded course records from CourseStudyFlow to avoid redundant IndexedDB scans. */
  preloadedCourseSource?: PreloadedCourseSource;
  pauseAtReviewCheckpoint?: boolean;
  studyHeading?: string;
  /** Emits only after progression writes have completed, so the caller can safely re-plan. */
  onStepFinished?: (summary: SessionSummary) => void;
  /** Emits when Undo restores the previous chained quiet Card practice step. */
  onCarriedUndo?: () => void;
  /** Leaves the whole continuous flow rather than merely ending the current step. */
  onFlowExit?: () => void;
  /** Stable identity for a containing continuous study flow. */
  sessionId?: string;
  /** A containing flow can own confirmed completion; provisional reports still offer Undo. */
  showConfirmedReport?: boolean;
}

export function LearnMode(props: LearnModeProps = {}) {
  return (
    <PageLoadingBoundary
      animateArrival={false}
      className={useStudyFrame() ? 'h-full min-h-0' : undefined}
    >
      <LearnSession {...props} />
    </PageLoadingBoundary>
  );
}

function LearnSession({
  request,
  quietCardPractice,
  stepSerial,
  preloadedCourseSource,
  pauseAtReviewCheckpoint,
  studyHeading,
  onStepFinished,
  onCarriedUndo,
  onFlowExit,
  sessionId,
  showConfirmedReport = true,
}: LearnModeProps) {
  const [
    { open: leaveConfirmationOpen, anchored: leaveConfirmationAnchored },
    setLeaveConfirmation,
  ] = useState({ open: false, anchored: false });
  const frame = useStudyFrame();
  const idle = frame !== null && !frame.started;
  const exitGuardRef = useRef<NavigationGuardHandle>(null);
  const leavingSessionRef = useRef(false);
  const exitDecisionPendingRef = useRef(false);
  const deferredCompletionRef = useRef<SessionSummary | null>(null);
  const completionDeliveriesRef = useRef(0);
  const studyStarted = useRef(false);
  const stepFinished = useCallback(
    (summary: SessionSummary) => {
      completionDeliveriesRef.current += 1;
      if (leavingSessionRef.current) return;
      if (exitDecisionPendingRef.current) deferredCompletionRef.current = summary;
      else onStepFinished?.(summary);
    },
    [onStepFinished],
  );
  const handleLeaveOpenChange = useCallback(
    (open: boolean, anchored: boolean) => {
      exitDecisionPendingRef.current = open;
      setLeaveConfirmation({ open, anchored });
      if (open || leavingSessionRef.current) return;
      const deferred = deferredCompletionRef.current;
      deferredCompletionRef.current = null;
      if (deferred) onStepFinished?.(deferred);
    },
    [onStepFinished],
  );
  const routeParams = useParams<{ courseId: string; lessonId: string }>();
  const { lessonId } = resolveLearnSessionIds(request, routeParams);
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const distraction = useDistraction();
  const [gradingMode] = useGradingMode();
  const [answerStrictness] = useAnswerStrictness();
  const { bindings } = useShortcutBindings();
  const [motionSpeed] = useMotionSpeed();
  const m = speedMultiplier(motionSpeed);
  const [cardDeparting, setCardDeparting] = useState(false);
  const isTouchMode = useIsTouchMode();
  const { notify } = useToast();
  const [studyMode] = useStudyMode();
  const lessonCourse = useLessonCourse(lessonId);
  const sessionReady = !lessonId || lessonCourse !== undefined;
  const [startInFocusMode] = useStartInFocusMode();
  const sessionOptions = useMemo(
    () =>
      resolveLearnSessionRequest({
        request,
        route: { courseId: routeParams.courseId, lessonId: routeParams.lessonId },
        searchParams,
        studyMode,
        lessonLearnFirst: lessonCourse?.learnFirst,
      }),
    [
      request,
      routeParams.courseId,
      routeParams.lessonId,
      searchParams,
      studyMode,
      lessonCourse?.learnFirst,
    ],
  );
  const { courseId, tagFilter, filterParams, isSimpleMode, plannedRevision, mode } = sessionOptions;

  const view = useLearnView(startInFocusMode, notify);
  const {
    menuOpen,
    setMenuOpen,
    focusMode,
    setFocusMode,
    focusChromeVisible,
    setFocusChromeVisible,
    hintsOpen,
    setHintsOpen,
    typedAnswer,
    setTypedAnswer,
    resetForCard,
    resetForSession,
  } = view;

  const session = useLearnSession({
    enabled: sessionReady,
    ...sessionOptions,
    quietCardPractice,
    unstarted: idle,
    stepSerial,
    preloadedCourseSource,
    pauseAtReviewCheckpoint,
    answerStrictness,
    sessionId,
    navigate,
    onFlowExit,
    onStepFinished: onStepFinished ? stepFinished : undefined,
    onCarriedUndo,
    notify,
    distraction,
    onCardServed: resetForCard,
    onSessionReset: resetForSession,
  });

  const {
    phase,
    lessonNotesScreen,
    continueFromNotes,
    current,
    introductionPresentation,
    courseChoiceCards,
    lessonChoiceCards,
    hintStep,
    setHintStep,
    isTypingCard: isTypingQuestion,
    presentedAnswerInput,
    isMachineMarkedCard,
    hasUnrenderableItemPayload,
    isLinesModeCard,
    recitationSequence,
    occlusionAnswerText,
    lessonRequiresCorrectSpelling,
    summary,
    canUndo,
    editing,
    sessionCardIds,
    sessionCardOutcomes,
    backOut,
    confirmCompletion,
    settleCompletion,
    reveal,
    hide,
    answer,
    undoLast,
    canEditCurrent,
    openEdit,
    persistSimpleResume,
  } = session;

  const choiceBank = useMemo(
    () => lessonChoiceCandidates(courseChoiceCards ?? []),
    [courseChoiceCards],
  );
  const lessonChoices = useMemo(
    () => lessonChoiceCandidates(lessonChoiceCards ?? []),
    [lessonChoiceCards],
  );
  // Only distractors broaden; target eligibility and Jev preparation stay lesson-scoped.
  const rankedChoices = useLessonDistractors(
    lessonChoiceCards ? lessonId : undefined,
    lessonChoices,
  );
  const choiceCandidates = useMemo(() => {
    const availableIds = new Set(
      filterSimpleLearnCardPool(courseChoiceCards ?? []).map(({ id }) => id),
    );
    // Copies elsewhere in the course must not remove the lesson's existing options.
    const candidates = new Map([...lessonChoices, ...choiceBank].map((card) => [card.id, card]));
    return [...candidates.values()].filter(({ id }) => availableIds.has(id));
  }, [choiceBank, lessonChoices, courseChoiceCards]);
  const familiarising = introductionPresentation.stage === 'familiarise';
  const verifyTypedRecall = introductionPresentation.stage === 'recall';
  const choiceTarget = familiarising
    ? lessonChoices.find((candidate) => candidate.id === current?.id)
    : undefined;
  const choiceQuestion =
    choiceTarget && canOfferChoices(choiceTarget, choiceCandidates) ? choiceTarget : undefined;

  const isTypingCard = phase === 'answer' ? presentedAnswerInput === 'typed' : isTypingQuestion;
  // The page holds the last card for an Undo; elsewhere the report offers it.
  const holdsLastAnswer = quietCardPractice === true || frame !== null;
  const holdingFinalAnswer = holdsLastAnswer && phase === 'finished' && canUndo;

  useEffect(() => {
    if (!idle && current && !studyStarted.current && (phase === 'question' || phase === 'answer')) {
      studyStarted.current = true;
      recordUsageAction('study-started');
    }
  }, [idle, phase, current]);

  // Showing the first answer is what begins a session on the Study page.
  const startFrame = frame?.start;
  useLayoutEffect(() => {
    if (idle && phase === 'answer') startFrame?.();
  }, [idle, phase, startFrame]);

  // A lesson being learned shows its own cards, filling in as they are recalled.
  const showInFrame = frame?.show;
  const lessonTitle = isSimpleMode
    ? (session.unitDisplayName ?? session.singleDeck?.name)
    : undefined;
  useLayoutEffect(() => {
    if (!showInFrame || lessonTitle === undefined) return;
    showInFrame({
      title: lessonTitle,
      bars: sessionCardIds.map<CourseBar>((cardId) => {
        const outcome = sessionCardOutcomes.get(cardId);
        return outcome === 'correct'
          ? { cardId, recall: 1, state: 'done' }
          : { cardId, recall: outcome ? 0.35 : 0.2, state: 'due' };
      }),
    });
  }, [showInFrame, lessonTitle, sessionCardIds, sessionCardOutcomes]);
  useLayoutEffect(() => () => showInFrame?.(null), [showInFrame]);

  useEffect(() => {
    if (phase === 'question' && !isTypingCard) setTypedAnswer('');
  }, [phase, isTypingCard, setTypedAnswer]);

  // Classic FlipCard grading (self-graded controls, keyboard shortcuts) never
  // applies to a machine-marked item, nor to one whose payload this client
  // can't render at all — see UnknownItemFace.
  const suppressClassicGrading =
    Boolean(choiceQuestion) ||
    isMachineMarkedCard ||
    hasUnrenderableItemPayload ||
    recitationSequence !== null;

  const feedback = useLearnAnswerFeedback({
    answer,
    undoLast,
    confirmCompletion,
    setMenuOpen,
    setTypedAnswer,
    leavingSessionRef,
    notify,
    presentedAnswerInput,
    current,
    typedAnswer,
    verifyTypedRecall,
    quietCardPractice,
    framed: frame !== null,
  });
  const {
    cardTransitionRef,
    manualRestoredCardId,
    confirmingCompletion,
    undoWithTransitionCancel,
    confirmReport,
    answerWithUndo,
    answerSaveStatus,
    settleAnswer,
  } = feedback;

  const typedAutoMark = useTypedAutoMark({
    card: current,
    phase: holdingFinalAnswer ? 'answer' : phase,
    isTypingCard: presentedAnswerInput === 'typed' || (holdingFinalAnswer && isTypingCard),
    typedAnswer,
    answerStrictness,
    lessonRequiresCorrectSpelling,
    occlusionAnswerText,
    // Keep the verdict visible during Undo without resubmitting the answer.
    paused: holdingFinalAnswer || editing || menuOpen || hintsOpen || leaveConfirmationOpen,
    manual: manualRestoredCardId === current?.id,
    onHold: () => cardTransitionRef.current?.cancel(),
    m,
    onMarked: (correct, provenance, grade) =>
      answerWithUndo(
        verifyTypedRecall ? correct : (grade ?? correct),
        'keyboard',
        0,
        provenance ?? undefined,
        true,
      ),
  });

  const permission = useMarkingPermission({
    card: phase === 'question' && isTypingCard ? current : null,
    answer: typedAnswer,
    matches: (card) =>
      matchesTypedRecall(
        card,
        typedAnswer,
        answerStrictness,
        occlusionAnswerText,
        lessonRequiresCorrectSpelling,
      ),
    reveal,
  });

  const typedJudgement = useMemo(() => typedAnswerJudgement(typedAutoMark), [typedAutoMark]);
  const studyFocusRef = useStudyFocus(
    current && introductionPresentation.stage
      ? `${current.id}:${introductionPresentation.serial}`
      : current?.id,
    phase,
    editing || menuOpen || hintsOpen,
    frame !== null,
  );

  useEffect(() => {
    if (editing || menuOpen || hintsOpen || leaveConfirmationOpen)
      cardTransitionRef.current?.cancel();
  }, [editing, menuOpen, hintsOpen, leaveConfirmationOpen, cardTransitionRef]);

  useLearnKeyboardShortcuts({
    phase,
    reveal: permission.reveal,
    hide,
    cardDeparting,
    answer: answerWithUndo,
    canUndo,
    isLinesModeCard,
    hintStep,
    setHintStep,
    undoLast: undoWithTransitionCancel,
    menuOpen,
    setMenuOpen,
    editing: editing || leaveConfirmationOpen || permission.asking !== null,
    current,
    automaticGrading: typedAutoMark.state === 'checking' || typedAutoMark.state === 'marked',
    suppressClassicGrading,
    allowRevealWhenGradingSuppressed: verifyTypedRecall || (familiarising && !choiceQuestion),
    canEditCurrent,
    openEdit,
    hintsOpen,
    setHintsOpen,
    gradingMode,
    bindings,
    m,
    focusMode,
    setFocusMode,
    setFocusChromeVisible,
  });

  useEffect(() => {
    if (phase === 'finished' && summary) {
      window.dispatchEvent(new CustomEvent('lacuna:study-session-end'));
    }
  }, [phase, summary]);

  const showsReport =
    !leaveConfirmationAnchored &&
    phase === 'finished' &&
    summary !== null &&
    (showConfirmedReport || (canUndo && !holdsLastAnswer));
  useBareFrame(showsReport);
  // Every scheduled answer is already saved, so leaving loses nothing worth asking about.
  const leavesFreely =
    idle ||
    (frame !== null &&
      quietCardPractice === true &&
      answerSaveStatus === undefined &&
      phase !== 'finished');

  if (!sessionReady || phase === 'loading') {
    if (frame) return <PageLoading />;
    return (
      <div className="min-h-dvh bg-paper">
        <StudyExitHeader onExit={backOut} />
        <PageLoading />
      </div>
    );
  }

  if (phase === 'notes' && lessonNotesScreen) {
    return (
      <StudyEntrance className={frame ? 'h-full min-h-0' : undefined}>
        <LessonNotesIntro
          lessonName={lessonNotesScreen.lessonName}
          notes={lessonNotesScreen.notes}
          onExit={backOut}
          onContinue={() => void continueFromNotes()}
          motionMultiplier={m}
        />
      </StudyEntrance>
    );
  }

  return (
    <StudyEntrance className={frame ? 'h-full min-h-0' : 'min-h-dvh overflow-x-clip bg-paper'}>
      <SessionExitGuard
        ref={exitGuardRef}
        onOpenChange={handleLeaveOpenChange}
        active={() =>
          !leavingSessionRef.current &&
          !leavesFreely &&
          ((current !== null && (phase === 'question' || phase === 'answer')) ||
            (phase === 'finished' && canUndo))
        }
        itemName="Card"
        resumable={isSimpleMode}
        answeredCount={sessionCardOutcomes.size}
        totalCount={sessionCardIds.length}
        answerSaveStatus={answerSaveStatus}
        onAttempt={(source) => {
          if (source === 'navigation') exitDecisionPendingRef.current = true;
          if (choiceQuestion) {
            // Choice results are saved at Check. Pause the pending advance behind the app's dialog.
            if (source === 'navigation') cardTransitionRef.current?.cancel();
          } else {
            void settleAnswer().catch(() => {});
            cardTransitionRef.current?.cancel();
          }
          persistSimpleResume();
        }}
        onConfirm={async () => {
          leavingSessionRef.current = true;
          try {
            if (answerSaveStatus !== 'failed') await settleAnswer();
            if (!(await settleCompletion())) {
              throw new Error('Session completion could not be saved.');
            }
            if (phase !== 'finished') recordUsageAction('study-exited');
          } catch (error) {
            leavingSessionRef.current = false;
            throw error;
          }
        }}
        onExplicitLeave={backOut}
      />
      <AnimatePresence mode="wait" initial={false}>
        {showsReport && summary ? (
          <motion.div
            key="finished"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.24 * m, ease: [0.16, 1, 0.3, 1] }}
            className="min-h-screen"
          >
            <LearnSessionReport
              session={session}
              summary={summary}
              onStepFinished={onStepFinished}
              confirmingCompletion={confirmingCompletion}
              undoWithTransitionCancel={undoWithTransitionCancel}
              completionDeliveriesRef={completionDeliveriesRef}
              confirmReport={confirmReport}
              stepFinished={stepFinished}
            />
          </motion.div>
        ) : (
          <motion.div
            key="study"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.24 * m, ease: [0.16, 1, 0.3, 1] }}
            data-focus={
              (frame && focusMode && !focusChromeVisible && !menuOpen && !leaveConfirmationOpen) ||
              undefined
            }
            onSubmitCapture={idle ? frame.start : undefined}
            className={
              frame
                ? 'study-session flex h-full min-h-0 flex-col'
                : 'study-session flex h-dvh flex-col overflow-hidden' +
                  (focusMode ? ' pt-[calc(84px+env(safe-area-inset-top))]' : '')
            }
          >
            <LearnStudyPhase
              session={session}
              quietCardPractice={quietCardPractice}
              studyHeading={studyHeading}
              view={view}
              feedback={feedback}
              mode={mode}
              motionSpeed={motionSpeed}
              isSimpleMode={isSimpleMode}
              isTouchMode={isTouchMode}
              suppressClassicGrading={suppressClassicGrading}
              isTypingCard={isTypingCard}
              choiceQuestion={choiceQuestion}
              choiceCandidates={choiceCandidates}
              rankedChoices={choiceQuestion ? rankedChoices.get(choiceQuestion.id) : undefined}
              gradingMode={gradingMode}
              answerStrictness={answerStrictness}
              lessonRequiresCorrectSpelling={lessonRequiresCorrectSpelling}
              permission={permission}
              typedAutoMark={typedAutoMark}
              typedJudgement={typedJudgement}
              studyFocusRef={studyFocusRef}
              exitGuardRef={exitGuardRef}
              lessonId={lessonId}
              courseId={courseId}
              plannedRevision={plannedRevision}
              filterParams={filterParams}
              tagFilter={tagFilter}
              cardDeparting={cardDeparting}
              leaveConfirmationOpen={leaveConfirmationOpen}
              setCardDeparting={setCardDeparting}
              onLeave={onFlowExit ?? backOut}
              m={m}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </StudyEntrance>
  );
}
