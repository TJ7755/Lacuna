import { useLeaveFlow } from '../utils/editorOrigin';
import { PageLoading } from '../components/ui/PageLoadingBoundary';
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { PomodoroProvider, usePomodoroFlowContext } from '../hooks/PomodoroContext';
import { useCourseStudyFlow, type PreloadedCourseSource } from '../state/useCourseStudyFlow';
import {
  clearActiveStudyFlow,
  proposeStudyFlow,
  saveActiveStudyFlow,
  touchActiveStudyFlow,
} from '../state/activeStudyFlow';
import {
  DUE_REVIEW_STEP,
  STUDY_REVIEW_BLOCK_SIZE,
  CATCH_UP_STEP,
  EXAM_PRACTICE_STEP,
  type StudyFlowStep,
} from '../course/studyFlowPlanner';
import type {
  SessionSummary,
  StudyStepSummary,
  QuestionStudySummary,
} from '../course/sessionSummary';
import { Button } from '../components/ui/Button';
import { StudyDone, StudyOnwards } from '../components/learn/StudyDone';
import { StudyFlowMessage } from '../components/learn/StudyFlowMessage';
import { StudyFrame } from '../components/learn/StudyFrame';
import { StudyLeaveActions } from '../components/learn/StudyLeave';
import { StudyNote } from '../components/learn/StudyNote';
import { useStudySheet } from '../components/learn/StudySheetContext';
import { StudyQuestionStep } from '../components/learn/StudyQuestionStep';
import { StepSwap } from '../components/ui/StepSwap';
import { continuesWithoutPause, mayContinueWithoutPause } from '../course/studyFlowContinuation';
import { LearnMode, type LearnSessionRequest } from './LearnMode';
const SpecificationStudyFlow = lazy(() =>
  import('./SpecificationStudyFlow').then((module) => ({
    default: module.SpecificationStudyFlow,
  })),
);

interface TransitionState {
  summary: StudyStepSummary;
  completedStep: StudyFlowStep;
  completedGeneration: number;
}

/** A resting page plans again when it is looked at after this long. */
const STALE_PLAN_MS = 5 * 60_000;
const started = () => {};

export function CourseStudyFlow() {
  const { courseId } = useParams<{ courseId: string }>();
  const [params] = useSearchParams();
  // Finishing brings the page back to rest with a fresh plan.
  const [sitting, setSitting] = useState(0);
  const rest = useCallback(() => setSitting((value) => value + 1), []);
  const point = params.get('specificationPoint');
  return (
    <PomodoroProvider>
      {point !== null && courseId ? (
        <StudyFrame courseId={courseId} started onStart={started} leaveLabel="Back">
          <Suspense fallback={<PageLoading />}>
            <SpecificationStudyFlow
              key={`${courseId}:${point}:${params.get('assessmentId') ?? ''}`}
              courseId={courseId}
              pointId={point}
              assessmentId={params.get('assessmentId') ?? undefined}
            />
          </Suspense>
        </StudyFrame>
      ) : (
        <CourseStudyFlowInner key={`${courseId}:${params}:${sitting}`} onRest={rest} />
      )}
    </PomodoroProvider>
  );
}

function CourseStudyFlowInner({ onRest }: { onRest: () => void }) {
  const { courseId } = useParams<{ courseId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { openStudySheet } = useStudySheet();
  const [flowIdentity] = useState(() => (courseId ? proposeStudyFlow(courseId) : null));
  const [refreshKey, setRefreshKey] = useState(0);
  const [previousStep, setPreviousStep] = useState<StudyFlowStep | null>(null);
  const entryAssessmentId = searchParams.get('assessmentId');
  const [currentStep, setCurrentStep] = useState<StudyFlowStep | null>(() => {
    if (searchParams.get('review') === 'earlier') return CATCH_UP_STEP;
    if (searchParams.get('review') === 'due') return DUE_REVIEW_STEP;
    if (searchParams.get('review') === 'exam') return EXAM_PRACTICE_STEP;
    return entryAssessmentId
      ? {
          kind: 'practice',
          nodeKey: `assessment-${entryAssessmentId}`,
          mode: 'assessment',
          assessmentId: entryAssessmentId,
          label: 'Assessment revision',
        }
      : null;
  });
  // Progress can ask for particular cards. Whatever follows them is planned as usual.
  const chosenCards = searchParams.get('cards');
  const entryPracticeNodeKey = searchParams.get('practiceNode');
  const quietStudy = !entryAssessmentId && !entryPracticeNodeKey && !searchParams.has('review');
  // Opening a course shows its next question at rest. A chosen session begins at once.
  const [begun, setBegun] = useState(!quietStudy);
  const begin = useCallback(() => setBegun(true), []);
  useEffect(() => {
    if (begun && flowIdentity) saveActiveStudyFlow(flowIdentity);
  }, [begun, flowIdentity]);
  // The choice is made in the study sheet before this route is entered and arrives as a
  // query parameter, so the flow no longer presents an entry screen of its own.
  const [transition, setTransition] = useState<TransitionState | null>(null);
  // Keep the outgoing block during planning. The next generation needs a fresh
  // Learn instance even when the planner returns the same step object again.
  const stepGeneration = transition?.completedGeneration ?? refreshKey;
  const flow = useCourseStudyFlow(
    courseId,
    refreshKey,
    currentStep === null || transition !== null,
    previousStep,
    flowIdentity?.startedAt,
  );
  const pomodoro = usePomodoroFlowContext();

  // Leaving a chosen session returns to whichever page opened it (see utils/editorOrigin.ts).
  const leaveFlow = useLeaveFlow(courseId ? `/course/${courseId}/study` : '/');
  const finishFlow = useCallback(() => {
    clearActiveStudyFlow();
    if (quietStudy) onRest();
    else leaveFlow();
  }, [leaveFlow, onRest, quietStudy]);

  // A page left open overnight, or while other work arrived, should not ask a stale question.
  useEffect(() => {
    if (begun) return;
    let hiddenAt = 0;
    const onChange = () => {
      if (document.visibilityState === 'hidden') hiddenAt = Date.now();
      else if (hiddenAt > 0 && Date.now() - hiddenAt > STALE_PLAN_MS) onRest();
    };
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, [begun, onRest]);

  // The URL-seeded step is available on the first paint; the planner's next step
  // is not, because it arrives with `flow`. Derive it here rather than waiting
  // for the effect — otherwise the conductor renders "You are caught up" for a
  // frame and StepSwap turns that into a visible crossfade into Learn.
  const displayStep = useMemo<StudyFlowStep | null>(() => {
    if (currentStep) return currentStep;
    if (transition || !flow) return null;
    // A deep link may name the practice node to run; honour it while it is still active,
    // and otherwise fall through to whatever the planner says comes next.
    if (entryPracticeNodeKey) {
      const requestedPractice = flow.snapshot.practiceByKey.get(entryPracticeNodeKey);
      if (requestedPractice?.active) {
        return {
          kind: 'practice',
          nodeKey: requestedPractice.nodeKey,
          mode: 'curricular',
          label: requestedPractice.label,
        };
      }
    }
    // 'choice' means an assessment overlaps the next step. The sheet already offered
    // that alternative before entry, and choosing it arrives as ?assessmentId, so
    // reaching here means the curriculum branch was the one chosen.
    if (flow.decision.kind === 'step' || flow.decision.kind === 'choice') {
      return flow.decision.step;
    }
    return null;
  }, [currentStep, entryPracticeNodeKey, flow, transition]);

  useEffect(() => {
    if (currentStep || transition || !displayStep) return;
    // Reuse the render-derived object. Building a second practice-node step here
    // used to change `displayStep`'s identity, rebuild `request`, and restart Learn.
    setCurrentStep(displayStep);
  }, [currentStep, displayStep, transition]);

  // Freeze scope and heading with the committed step. An in-flight Learn
  // request must not depend on the live practiceByKey map: answering writes a
  // milestone, the live query emits a new Map, and a fresh scope array would
  // restart the session.
  const frozenScopeRef = useRef<{
    step: StudyFlowStep | null;
    generation: number;
    serial: number;
    heading?: string;
    ids?: string[];
    milestoneIds?: string[];
    courseSource?: PreloadedCourseSource;
  }>({
    step: null,
    generation: 0,
    serial: 0,
  });
  if (
    frozenScopeRef.current.step !== displayStep ||
    frozenScopeRef.current.generation !== stepGeneration
  ) {
    const followsExamPractice =
      displayStep?.kind === 'practice' &&
      displayStep.mode === 'recurring' &&
      previousStep?.kind === 'practice' &&
      (previousStep.mode === 'exam' || previousStep.mode === 'assessment');
    frozenScopeRef.current = {
      step: displayStep,
      generation: stepGeneration,
      serial: frozenScopeRef.current.serial + 1,
      heading: followsExamPractice ? 'Other due reviews' : undefined,
      ids:
        displayStep?.kind === 'practice' && displayStep.mode === 'curricular'
          ? [
              ...(flow?.snapshot.practiceByKey.get(displayStep.nodeKey)?.sessionScopeLessonIds ??
                []),
            ]
          : undefined,
      milestoneIds:
        displayStep?.kind === 'practice' && displayStep.mode === 'curricular'
          ? [...(flow?.snapshot.practiceByKey.get(displayStep.nodeKey)?.scopeLessonIds ?? [])]
          : undefined,
      courseSource: flow && flow.generation === stepGeneration ? flow.courseSource : undefined,
    };
  }
  const committedScopeLessonIds = frozenScopeRef.current.ids;
  const committedMilestoneLessonIds = frozenScopeRef.current.milestoneIds;
  const completedGenerationRef = useRef(-1);
  // Keep one LearnMode scene across contiguous quiet Card practice steps so
  // StudyCardTransition and Undo survive when one practice pool hands on to the next.
  const quietPracticeSceneRef = useRef<string | null>(null);
  const chainedFromStepRef = useRef<StudyFlowStep | null>(null);
  const completedStepOverrideRef = useRef<StudyFlowStep | null>(null);

  const request = useMemo<LearnSessionRequest | null>(() => {
    if (!displayStep) return null;
    if (displayStep.kind === 'lesson') {
      return { kind: 'lesson', lessonId: displayStep.lessonId };
    }
    if (displayStep.kind === 'practice') {
      if (displayStep.mode === 'assessment') {
        if (!displayStep.assessmentId) return null;
        return {
          kind: 'practice',
          courseId: courseId ?? '',
          mode: 'assessment',
          assessmentId: displayStep.assessmentId,
          reviewLimit: STUDY_REVIEW_BLOCK_SIZE,
        };
      }
      return {
        kind: 'practice',
        courseId: courseId ?? '',
        nodeKey: displayStep.mode === 'curricular' ? displayStep.nodeKey : undefined,
        scopeLessonIds: committedScopeLessonIds,
        milestoneLessonIds: committedMilestoneLessonIds,
        mode: displayStep.mode,
        cardIds:
          displayStep === EXAM_PRACTICE_STEP && previousStep === null && chosenCards
            ? chosenCards.split(',')
            : undefined,
        reviewLimit: STUDY_REVIEW_BLOCK_SIZE,
      };
    }
    return null;
  }, [
    chosenCards,
    committedMilestoneLessonIds,
    committedScopeLessonIds,
    courseId,
    displayStep,
    previousStep,
  ]);

  const handleStepFinished = useCallback(
    (summary: SessionSummary) => {
      const completed = completedStepOverrideRef.current ?? currentStep ?? displayStep;
      completedStepOverrideRef.current = null;
      if (!completed || !courseId) return;
      // Explicit report continuation may repeat completion; an outgoing Learn
      // instance must never re-plan or overwrite the next step's transition.
      if (stepGeneration <= completedGenerationRef.current) return;
      completedGenerationRef.current = stepGeneration;
      touchActiveStudyFlow(courseId);
      setPreviousStep(completed);
      setTransition({ summary, completedStep: completed, completedGeneration: stepGeneration });
      setRefreshKey((value) => value + 1);
    },
    [courseId, currentStep, displayStep, stepGeneration],
  );

  const handleQuestionFinished = useCallback(
    (summary: QuestionStudySummary) => {
      const completed = currentStep ?? displayStep;
      if (!completed || !courseId || stepGeneration <= completedGenerationRef.current) return;
      completedGenerationRef.current = stepGeneration;
      touchActiveStudyFlow(courseId);
      setPreviousStep(completed);
      setTransition({ summary, completedStep: completed, completedGeneration: stepGeneration });
      setRefreshKey((value) => value + 1);
    },
    [courseId, currentStep, displayStep, stepGeneration],
  );

  const transitionComplete =
    transition !== null &&
    (!('events' in transition.summary) ||
      transition.summary.reachedGoal ||
      transition.summary.limitReached ||
      transition.summary.blockComplete === true);

  const continueFlow = useCallback(() => {
    if (!transition) return;
    const readyFlow = flow?.generation === refreshKey ? flow : null;
    if (transitionComplete && !readyFlow) return;
    if (pomodoro.breakPending) pomodoro.deferBreak();
    if (!transitionComplete) {
      setTransition(null);
      return;
    }
    // As on entry, a 'choice' decision continues the curriculum: the revision
    // alternative is offered by the study sheet, not mid-flow.
    if (readyFlow?.decision.kind === 'step' || readyFlow?.decision.kind === 'choice') {
      setCurrentStep(readyFlow.decision.step);
      setTransition(null);
      return;
    }
    setCurrentStep(null);
    setTransition(null);
  }, [flow, pomodoro, refreshKey, transition, transitionComplete]);

  // Contiguous Practice continues without the full-screen hand-off once the planner
  // has the next step; see continuesWithoutPause for the boundaries that still pause.
  const nextFlow = flow?.generation === refreshKey ? flow : null;
  // A fresh Learn block starts a new timer. Timed study requires a deliberate restart.
  const pauseAfterBlock = pomodoro.breakPending || (flow?.course.sessionTimeLimitMinutes ?? 0) > 0;
  const awaitingContinuation =
    transition !== null &&
    'events' in transition.summary &&
    mayContinueWithoutPause(
      transition.completedStep,
      transition.summary,
      pauseAfterBlock,
      quietStudy,
    ) &&
    (nextFlow === null ||
      continuesWithoutPause(
        transition.completedStep,
        transition.summary,
        nextFlow.decision,
        pauseAfterBlock,
        quietStudy,
      ));
  useEffect(() => {
    if (!transition || !nextFlow || !('events' in transition.summary)) return;
    const { decision } = nextFlow;
    if (
      continuesWithoutPause(
        transition.completedStep,
        transition.summary,
        decision,
        pauseAfterBlock,
        quietStudy,
      )
    ) {
      chainedFromStepRef.current = transition.completedStep;
      completedStepOverrideRef.current = null;
      setCurrentStep(decision.step);
      setTransition(null);
    }
  }, [nextFlow, pauseAfterBlock, quietStudy, transition]);

  const handleCarriedUndo = useCallback(() => {
    if (chainedFromStepRef.current) {
      completedStepOverrideRef.current = chainedFromStepRef.current;
    }
  }, []);

  const reviewDueCards = useCallback(() => {
    if (!courseId) return;
    if (pomodoro.breakPending) pomodoro.deferBreak();
    setCurrentStep(DUE_REVIEW_STEP);
    setTransition(null);
  }, [courseId, pomodoro]);

  if (!courseId || flow === null) {
    return <StudyFlowMessage title="Course not found" onExit={() => void navigate('/')} />;
  }

  const frame = (children: ReactNode) => (
    <StudyFrame
      courseId={courseId}
      started={begun}
      onStart={begin}
      leaveLabel={quietStudy ? 'Courses' : 'Back'}
    >
      {children}
    </StudyFrame>
  );

  if (!transition && flow === undefined)
    return frame(
      <>
        {begun && <StudyLeaveActions onLeave={finishFlow} />}
        <PageLoading />
      </>,
    );

  let scene: string;
  let body: ReactNode;
  if (transition && !awaitingContinuation) {
    quietPracticeSceneRef.current = null;
    const planningNextStep = transitionComplete && flow?.generation !== refreshKey;
    const catchUpIsNext =
      flow?.decision.kind === 'step' &&
      flow.decision.step.kind === 'practice' &&
      flow.decision.step.mode === 'catch-up';
    const nextStep =
      transitionComplete &&
      !planningNextStep &&
      (flow?.decision.kind === 'step' || flow?.decision.kind === 'choice')
        ? flow.decision.step
        : undefined;
    scene = 'transition';
    body = (
      <StudyDone
        courseId={courseId}
        completedStep={transition.completedStep}
        nextStep={nextStep}
        summary={transition.summary}
        canReviewDueCards={
          transition.completedStep !== DUE_REVIEW_STEP &&
          nextStep !== DUE_REVIEW_STEP &&
          !planningNextStep &&
          !flow?.snapshot.reviewLimitReached &&
          (flow?.snapshot.recurringPracticeEligibleCount ?? 0) > 0
        }
        canReviewEarlierMaterial={
          !planningNextStep &&
          !catchUpIsNext &&
          !flow?.snapshot.reviewLimitReached &&
          (flow?.snapshot.catchUpEligibleCount ?? 0) > 0
        }
        onReviewEarlierMaterial={() => {
          if (pomodoro.breakPending) pomodoro.deferBreak();
          setCurrentStep(CATCH_UP_STEP);
          setTransition(null);
        }}
        breakPending={pomodoro.breakPending}
        planning={planningNextStep}
        onContinue={continueFlow}
        onTakeBreak={pomodoro.acceptBreak}
        onReviewDueCards={reviewDueCards}
        onFinish={finishFlow}
      />
    );
  } else if (!begun && displayStep && displayStep.kind !== 'practice') {
    quietPracticeSceneRef.current = null;
    scene = 'ready';
    body = (
      <StudyNote title={displayStep.label}>
        <Button variant="primary" size="lg" className="w-full max-w-md" onClick={begin}>
          {displayStep.kind === 'lesson' ? 'Start lesson' : 'Start questions'}
        </Button>
      </StudyNote>
    );
  } else if (displayStep?.kind === 'exam-questions') {
    quietPracticeSceneRef.current = null;
    scene = `questions-${frozenScopeRef.current.serial}-${stepGeneration}`;
    body = (
      <StudyQuestionStep
        key={scene}
        courseId={courseId}
        conceptId={displayStep.conceptId}
        techniqueId={displayStep.techniqueId}
        scopeLessonIds={displayStep.scopeLessonIds}
        examDate={displayStep.examDate}
        scopeConceptIds={displayStep.scopeConceptIds}
        allowFamiliar={displayStep.allowFamiliar}
        sittingStartedAt={flowIdentity?.startedAt}
        onComplete={handleQuestionFinished}
        onExit={finishFlow}
      />
    );
  } else if (request && displayStep && flowIdentity) {
    const isQuietPractice = quietStudy && displayStep.kind === 'practice';
    if (isQuietPractice) {
      quietPracticeSceneRef.current ??= `learn-${frozenScopeRef.current.serial}-${stepGeneration}`;
      scene = quietPracticeSceneRef.current;
    } else {
      quietPracticeSceneRef.current = null;
      // One scene per committed step. A finished session never serves another card,
      // so StepSwap must not hand the next step to the outgoing Learn instance when
      // the planner answers before its exit completes (#402).
      scene = `learn-${frozenScopeRef.current.serial}-${stepGeneration}`;
    }
    body = (
      <LearnMode
        request={request}
        quietCardPractice={isQuietPractice}
        stepSerial={frozenScopeRef.current.serial}
        preloadedCourseSource={frozenScopeRef.current.courseSource}
        pauseAtReviewCheckpoint={
          // Due reviews retain priority while the same pool has work. Other practice
          // steps return to the planner to reconsider lessons, questions and Catch-up.
          isQuietPractice && displayStep.mode === 'recurring' ? pauseAfterBlock : undefined
        }
        studyHeading={frozenScopeRef.current.heading}
        showConfirmedReport={false}
        onStepFinished={handleStepFinished}
        onCarriedUndo={handleCarriedUndo}
        onFlowExit={finishFlow}
        sessionId={flowIdentity?.sessionId}
      />
    );
  } else {
    quietPracticeSceneRef.current = null;
    scene = 'message';
    const decision = flow?.decision;
    const empty = decision?.kind === 'empty';
    const locked = decision?.kind === 'blocked' && decision.reason !== 'archived';
    const leave = (to: string) => {
      clearActiveStudyFlow();
      void navigate(to);
    };
    body = (
      <>
        <StudyLeaveActions onLeave={finishFlow} />
        <StudyNote
          title={
            decision?.kind === 'blocked'
              ? locked
                ? 'Next lesson locked'
                : 'Course archived'
              : empty
                ? 'No lessons yet'
                : 'Nothing due'
          }
          detail={decision?.kind === 'waiting' ? 'More cards are due later.' : undefined}
        >
          {empty || locked ? (
            <Button
              variant="primary"
              size="lg"
              className="w-full max-w-md"
              onClick={() => leave(`/course/${courseId}`)}
            >
              {empty ? 'Add a lesson' : 'View lessons'}
            </Button>
          ) : (
            <>
              <StudyOnwards courseId={courseId} onLeave={leave} />
              {decision?.kind !== 'blocked' && (
                <Button
                  variant="ghost"
                  onClick={(event) => openStudySheet(courseId, event.currentTarget)}
                >
                  Other ways to study
                </Button>
              )}
            </>
          )}
        </StudyNote>
      </>
    );
  }

  return frame(
    <StepSwap stepKey={scene} className="h-full min-h-0">
      {body}
    </StepSwap>,
  );
}
