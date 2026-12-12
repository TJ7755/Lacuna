import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type * as ReactRouterDom from 'react-router-dom';
import type { Course } from '@lacuna/core/db/types';
import type { SessionSummary } from '../components/learn/types';
import type { QuestionStudySummary } from '../course/sessionSummary';
import {
  CATCH_UP_STEP,
  DUE_REVIEW_STEP,
  EXAM_PRACTICE_STEP,
  type StudyFlowStep,
} from '../course/studyFlowPlanner';
import type { CourseStudyFlowSnapshot, StudyFlowPracticeState } from '../course/studyFlowSnapshot';
import type { AssessmentPracticeOption } from '../course/assessmentPractice';
import { defaultFsrsParameters, FSRS_VERSION } from '@lacuna/core/fsrs/params';
import type { useCourseStudyFlow } from '../state/useCourseStudyFlow';
import { CourseStudyFlow } from './CourseStudyFlow';
import { LazyMotion, domAnimation } from 'motion/react';
import { beginStudyTransition, LandingTransition } from '../components/layout/LandingTransition';
import { readActiveStudyFlow } from '../state/activeStudyFlow';

type FlowData = NonNullable<ReturnType<typeof useCourseStudyFlow>>;

const mockNavigate = vi.fn();
const mockAcceptBreak = vi.fn();
const mockDeferBreak = vi.fn();
let mockFlows: FlowData[] = [];
const mockFlowListeners = new Set<() => void>();
const seenLearnRequests: unknown[] = [];
let learnMounts = 0;
const seenCompletions: ((summary: SessionSummary) => void)[] = [];
const planningStates: boolean[] = [];

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof ReactRouterDom>('react-router-dom');
  function TestMemoryRouter(props: React.ComponentProps<typeof actual.MemoryRouter>) {
    return React.createElement(actual.MemoryRouter, {
      ...props,
    });
  }
  return { ...actual, MemoryRouter: TestMemoryRouter, useNavigate: () => mockNavigate };
});

vi.mock('../state/useCourseStudyFlow', () => ({
  useCourseStudyFlow: (_courseId: string | undefined, refreshKey = 0, enabled = true) => {
    planningStates.push(enabled);
    const subscribe = (onStoreChange: () => void) => {
      mockFlowListeners.add(onStoreChange);
      return () => {
        mockFlowListeners.delete(onStoreChange);
      };
    };
    return React.useSyncExternalStore(subscribe, () => mockFlows[refreshKey]);
  },
}));

vi.mock('../hooks/PomodoroContext', () => ({
  PomodoroProvider: ({ children }: { children: React.ReactNode }) => children,
  usePomodoroFlowContext: () => ({
    breakPending: false,
    acceptBreak: mockAcceptBreak,
    deferBreak: mockDeferBreak,
  }),
}));

vi.mock('../components/learn/PomodoroTimer', () => ({
  PomodoroTimer: () => <div data-testid="pomodoro" />,
}));

vi.mock('../components/learn/StudyQuestionStep', () => ({
  StudyQuestionStep: ({
    conceptId,
    onComplete,
  }: {
    conceptId: string;
    onComplete: (summary: QuestionStudySummary) => void;
  }) => (
    <button
      onClick={() =>
        onComplete({
          kind: 'question',
          marking: 'Self-marked',
          score: {
            status: 'complete',
            total: { awarded: 1, available: 2 },
            resolvedCount: 1,
            unsureCount: 0,
            unmarkedCount: 0,
            dimensions: {
              knowledge: { awarded: 0, available: 0 },
              application: { awarded: 1, available: 2 },
              'exam-execution': { awarded: 0, available: 0 },
              mixed: { awarded: 0, available: 0 },
            },
          },
        })
      }
    >
      Complete question {conceptId}
    </button>
  ),
}));

vi.mock('./LearnMode', () => ({
  LearnMode: ({
    request,
    studyHeading,
    onStepFinished,
    onFlowExit,
    sessionId,
  }: {
    request: unknown;
    studyHeading?: string;
    onStepFinished: (summary: SessionSummary) => void;
    onFlowExit: () => void;
    sessionId?: string;
  }) => {
    seenLearnRequests.push(request);
    seenCompletions.push(onStepFinished);
    React.useEffect(() => {
      learnMounts += 1;
    }, []);
    return (
      <div>
        {studyHeading && <h1>{studyHeading}</h1>}
        <pre data-testid="learn-request">{JSON.stringify(request)}</pre>
        <span data-testid="learn-session">{sessionId}</span>
        <button type="button" onClick={() => onStepFinished(summary(true))}>
          Complete step
        </button>
        <button type="button" onClick={() => onStepFinished(summary(false))}>
          Pause step
        </button>
        <button type="button" onClick={() => onStepFinished(answeredSummary())}>
          Clear step
        </button>
        <button
          type="button"
          onClick={() => onStepFinished(answeredSummary({ dailyGoalReached: true }))}
        >
          Reach review goal
        </button>
        <button
          type="button"
          onClick={() =>
            onStepFinished(answeredSummary({ reachedGoal: false, limitReached: true }))
          }
        >
          Reach review limit
        </button>
        <button type="button" onClick={onFlowExit}>
          Exit flow
        </button>
      </div>
    );
  },
}));

const course: Course = {
  id: 'course-1',
  name: 'Chemistry',
  description: '',
  createdAt: 0,
  updatedAt: 0,
  examDate: Date.now() + 86_400_000,
  timeZone: 'UTC',
  fsrsVersion: FSRS_VERSION,
  fsrsParameters: defaultFsrsParameters(),
  examObjective: 'expectedMarks',
  unlockMode: 'open',
  autoPractice: false,
  practiceThresholdMinutesFar: 30,
  practiceThresholdMinutesNear: 15,
  practiceUrgentWindowDays: 7,
  practiceMaxGap: 5,
};

function summary(reachedGoal: boolean): SessionSummary {
  return {
    events: [],
    masteryBefore: 0,
    masteryAfter: reachedGoal ? 1 : 0.5,
    objectiveLabel: 'Readiness',
    focusFraction: 1,
    reachedGoal,
    limitReached: false,
  };
}

function answeredSummary(overrides: Partial<SessionSummary> = {}): SessionSummary {
  return {
    ...summary(true),
    events: [{ grade: 3, correct: true, responseTimeSec: 4, distracted: false }],
    ...overrides,
  };
}

function practiceState(
  nodeKey: string,
  label: string,
  scopeLessonIds: string[] = [],
): StudyFlowPracticeState {
  return {
    nodeKey,
    nodeType: 'practice-manual',
    label,
    scopeLessonIds: new Set(scopeLessonIds),
    sessionScopeLessonIds: new Set(scopeLessonIds),
    assessmentOptions: [],
    scopeVersion: 'scope-1',
    totalCount: 2,
    securedCount: 0,
    eligibleCount: 2,
    completed: false,
    active: true,
  };
}

function snapshot(
  practices: StudyFlowPracticeState[] = [],
  assessmentOptions: AssessmentPracticeOption[] = [],
  recurringPracticeEligibleCount = 0,
): CourseStudyFlowSnapshot {
  return {
    hasStudyHistory: true,
    courseId: course.id,
    archived: false,
    priorKnowledgeLessonIds: new Set(),
    nodes: [],
    practiceByKey: new Map(practices.map((practice) => [practice.nodeKey, practice])),
    activeManualNodeKeys: new Set(),
    completedManualNodeKeys: new Set(),
    recurringPracticeEligibleCount,
    examPracticeEligibleCount: 0,
    cardCount: 0,
    dueReviewCardIds: new Set(),
    assessmentOptions,
  };
}

function flow(
  step: StudyFlowStep,
  generation: number,
  practices: StudyFlowPracticeState[] = [],
): FlowData {
  return {
    course,
    snapshot: snapshot(practices),
    decision: { kind: 'step', step },
    generation,
    lessonCardsById: new Map(),
    meanReviewSeconds: 8,
  };
}

function choiceFlow(
  step: StudyFlowStep,
  generation: number,
  assessments: AssessmentPracticeOption[],
): FlowData {
  return {
    course,
    snapshot: snapshot([], assessments),
    decision: { kind: 'choice', step, assessments },
    generation,
    lessonCardsById: new Map(),
    meanReviewSeconds: 8,
  };
}

function renderFlow(entry = '/course/course-1/study') {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/course/:courseId/study" element={<CourseStudyFlow />} />
      </Routes>
    </MemoryRouter>,
  );
}

function request(): Record<string, unknown> {
  return JSON.parse(screen.getByTestId('learn-request').textContent ?? '{}') as Record<
    string,
    unknown
  >;
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  mockNavigate.mockClear();
  mockAcceptBreak.mockClear();
  mockDeferBreak.mockClear();
  mockFlows = [];
  mockFlowListeners.clear();
  seenLearnRequests.length = 0;
  seenCompletions.length = 0;
  learnMounts = 0;
  planningStates.length = 0;
});

describe('CourseStudyFlow', () => {
  it('pauses planning during a committed step and resumes for the post-step generation', async () => {
    mockFlows = [flow({ kind: 'lesson', lessonId: 'lesson-1', label: 'Atomic structure' }, 0)];
    renderFlow();
    await screen.findByTestId('learn-request');
    await waitFor(() => expect(planningStates.at(-1)).toBe(false));
    fireEvent.click(screen.getByRole('button', { name: 'Complete step' }));
    expect(planningStates.at(-1)).toBe(true);
    expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled();
    mockFlows[1] = flow({ kind: 'lesson', lessonId: 'lesson-2', label: 'Bonding' }, 1);
    act(() => mockFlowListeners.forEach((notify) => notify()));
    fireEvent.click(await screen.findByRole('button', { name: /^Continue$/ }));
    await waitFor(() => expect(request().lessonId).toBe('lesson-2'));
    expect(planningStates.at(-1)).toBe(false);
  });

  it('keeps Exit available until the initial embedded LearnMode request is ready', async () => {
    renderFlow();
    fireEvent.click(screen.getByRole('button', { name: 'Exit' }));
    expect(mockNavigate).toHaveBeenCalledWith('/course/course-1', { state: { returning: true } });

    mockFlows[0] = flow({ kind: 'lesson', lessonId: 'lesson-1', label: 'Atomic structure' }, 0);
    act(() => mockFlowListeners.forEach((listener) => listener()));

    // No entry screen here: these flows offer a single way in, so the study flow
    // opens the only session directly. The planned step must be on the first
    // paint — a later effect would flash "You are caught up" into Learn.
    expect(screen.queryByRole('heading', { name: 'You are caught up' })).not.toBeInTheDocument();
    await screen.findByTestId('learn-request');
    expect(request()).toMatchObject({ kind: 'lesson', lessonId: 'lesson-1' });
  });

  it('uses the mounted conductor Exit when a covered launch is waiting for its first plan', () => {
    render(
      <LazyMotion features={domAnimation}>
        <LandingTransition />
      </LazyMotion>,
    );
    const cancelBeforeMount = vi.fn();
    act(() =>
      beginStudyTransition(
        new DOMRect(20, 40, 400, 300),
        { colour: 'white', radius: '24px', paper: 'white' },
        vi.fn(),
        cancelBeforeMount,
      ),
    );
    renderFlow();
    expect(readActiveStudyFlow()?.courseId).toBe('course-1');
    fireEvent.click(screen.getByRole('button', { name: 'Exit' }));
    expect(readActiveStudyFlow()).toBeNull();
    expect(mockNavigate).toHaveBeenCalledWith('/course/course-1', { state: { returning: true } });
    expect(cancelBeforeMount).not.toHaveBeenCalled();
  });

  it('replans after a completed step and continues without leaving the conductor', async () => {
    const nextPractice = practiceState('auto-1', 'Practice', ['lesson-1']);
    mockFlows = [
      flow({ kind: 'lesson', lessonId: 'lesson-1', label: 'Atomic structure' }, 0),
      flow({ kind: 'practice', nodeKey: 'auto-1', mode: 'curricular', label: 'Practice' }, 1, [
        nextPractice,
      ]),
    ];
    renderFlow();
    await screen.findByTestId('learn-request');

    fireEvent.click(screen.getByRole('button', { name: 'Complete step' }));
    expect(
      await screen.findByRole('heading', { name: 'Card practice', level: 1 }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Up next')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Continue$/ }));

    await waitFor(() =>
      expect(request()).toMatchObject({
        kind: 'practice',
        courseId: 'course-1',
        nodeKey: 'auto-1',
        scopeLessonIds: ['lesson-1'],
        milestoneLessonIds: ['lesson-1'],
        mode: 'curricular',
      }),
    );
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('ignores repeated completion and late callbacks from an outgoing step', async () => {
    mockFlows = [
      flow({ kind: 'lesson', lessonId: 'lesson-1', label: 'First lesson' }, 0),
      flow({ kind: 'lesson', lessonId: 'lesson-2', label: 'Second lesson' }, 1),
      flow({ kind: 'lesson', lessonId: 'lesson-3', label: 'Third lesson' }, 2),
    ];
    renderFlow();
    await screen.findByTestId('learn-request');
    const outgoing = seenCompletions[seenCompletions.length - 1];
    act(() => {
      outgoing(summary(true));
      outgoing(summary(true));
    });
    fireEvent.click(await screen.findByRole('button', { name: /^Continue$/ }));
    await waitFor(() => expect(request()).toMatchObject({ kind: 'lesson', lessonId: 'lesson-2' }));
    act(() => outgoing(summary(true)));
    expect(request()).toMatchObject({ kind: 'lesson', lessonId: 'lesson-2' });
    fireEvent.click(screen.getByRole('button', { name: 'Complete step' }));
    expect(
      await screen.findByRole('heading', { name: 'Third lesson', level: 1 }),
    ).toBeInTheDocument();
  });

  it('keeps the same Learn instance mounted across contiguous quiet Practice', async () => {
    mockFlows = [
      flow({ kind: 'practice', nodeKey: 'auto-1', mode: 'curricular', label: 'Practice' }, 0, [
        practiceState('auto-1', 'Practice', ['lesson-1']),
      ]),
    ];
    renderFlow();
    const current = await screen.findByTestId('learn-request');

    fireEvent.click(screen.getByRole('button', { name: 'Clear step' }));

    expect(screen.getByTestId('learn-request')).toBe(current);
    expect(learnMounts).toBe(1);
    expect(screen.getByRole('button', { name: 'Exit flow' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: /^Continue$/ })).not.toBeInTheDocument();

    mockFlows[1] = flow(
      { kind: 'practice', nodeKey: 'auto-2', mode: 'curricular', label: 'Practice' },
      1,
      [practiceState('auto-2', 'Practice', ['lesson-2'])],
    );
    act(() => mockFlowListeners.forEach((listener) => listener()));

    await waitFor(() => expect(request()).toMatchObject({ nodeKey: 'auto-2' }));
    expect(learnMounts).toBe(1);
    expect(screen.queryByRole('button', { name: /^Continue$/ })).not.toBeInTheDocument();
  });

  it.each(['Clear step', 'Reach review goal', 'Pause step'])(
    'keeps one catch-up continuation after %s while cards remain eligible',
    async (stop) => {
      const after = flow(CATCH_UP_STEP, 1);
      after.snapshot.catchUpEligibleCount = 1;
      after.snapshot.cardCount = 1;
      mockFlows = [flow(CATCH_UP_STEP, 0), after];
      renderFlow('/course/course-1/study?review=earlier');
      await screen.findByTestId('learn-request');
      fireEvent.click(screen.getByRole('button', { name: stop }));
      const review = await screen.findByRole('button', {
        name: stop === 'Pause step' ? 'Resume' : /^Continue$/,
      });
      expect(screen.queryByTestId('learn-request')).not.toBeInTheDocument();
      expect(learnMounts).toBe(1);
      expect(
        screen.queryByRole('button', { name: 'Review earlier material' }),
      ).not.toBeInTheDocument();
      fireEvent.click(review);
      await waitFor(() => expect(request()).toMatchObject({ mode: 'catch-up' }));
      expect(learnMounts).toBe(2);
    },
  );

  it('offers one way to continue when catch-up is already the next planned step', async () => {
    const nextCatchUp = flow(CATCH_UP_STEP, 1);
    nextCatchUp.snapshot.catchUpEligibleCount = 2;
    mockFlows = [
      flow({ kind: 'lesson', lessonId: 'lesson-1', label: 'Current lesson' }, 0),
      nextCatchUp,
    ];
    renderFlow();
    await screen.findByTestId('learn-request');
    fireEvent.click(screen.getByRole('button', { name: 'Complete step' }));
    const next = await screen.findByRole('button', { name: /^Continue$/ });
    expect(
      screen.queryByRole('button', { name: 'Review earlier material' }),
    ).not.toBeInTheDocument();
    fireEvent.click(next);
    await waitFor(() => expect(request()).toMatchObject({ mode: 'catch-up' }));
  });

  it('labels due reviews when Study continues directly from exam practice', async () => {
    mockFlows = [flow(EXAM_PRACTICE_STEP, 0), flow(DUE_REVIEW_STEP, 1)];
    renderFlow();
    await screen.findByTestId('learn-request');
    expect(request()).toMatchObject({ mode: 'exam' });
    expect(screen.queryByRole('heading', { name: 'Other due reviews' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Clear step' }));

    await screen.findByRole('heading', { name: 'Other due reviews' });
    expect(request()).toMatchObject({ mode: 'recurring' });
    expect(screen.queryByRole('button', { name: /^Continue$/ })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Clear step' }));

    expect(screen.getByRole('heading', { name: 'Other due reviews' })).toBeInTheDocument();
  });

  it('starts a fresh Learn session when the next step is another due review', async () => {
    mockFlows = [flow(DUE_REVIEW_STEP, 0), flow(DUE_REVIEW_STEP, 1)];
    renderFlow('/course/course-1/study?review=due');
    await screen.findByTestId('learn-request');
    expect(learnMounts).toBe(1);

    fireEvent.click(screen.getByRole('button', { name: 'Clear step' }));

    // A finished Learn session never serves another card, so reusing its
    // instance for the next step leaves an empty card area (#402).
    await waitFor(() => expect(request()).toMatchObject({ mode: 'recurring' }));
    await waitFor(() => expect(learnMounts).toBe(2));
  });

  it('keeps the hand-off when Practice stops at the daily review goal', async () => {
    mockFlows = [
      flow({ kind: 'practice', nodeKey: 'auto-1', mode: 'curricular', label: 'Practice' }, 0, [
        practiceState('auto-1', 'Practice', ['lesson-1']),
      ]),
      flow({ kind: 'practice', nodeKey: 'auto-2', mode: 'curricular', label: 'Practice' }, 1, [
        practiceState('auto-2', 'Practice', ['lesson-2']),
      ]),
    ];
    renderFlow();
    await screen.findByTestId('learn-request');

    fireEvent.click(screen.getByRole('button', { name: 'Reach review goal' }));

    expect(await screen.findByRole('button', { name: /^Continue$/ })).toBeEnabled();
    expect(screen.queryByTestId('learn-request')).not.toBeInTheDocument();
  });

  it('continues to a lesson when the daily limit stops scheduled reviews', async () => {
    mockFlows = [
      flow(DUE_REVIEW_STEP, 0),
      flow({ kind: 'lesson', lessonId: 'lesson-2', label: 'Bonding' }, 1),
    ];
    renderFlow('/course/course-1/study?review=due');

    fireEvent.click(await screen.findByRole('button', { name: 'Reach review limit' }));

    expect(await screen.findByRole('heading', { name: 'Bonding' })).toBeInTheDocument();
    expect(screen.getByText('Daily review limit reached')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Continue$/ }));
    await waitFor(() => expect(request()).toMatchObject({ lessonId: 'lesson-2' }));
  });

  it('keeps scheduled reviews available separately when Resume returns to paused exam practice', async () => {
    const after = flow(DUE_REVIEW_STEP, 1);
    after.snapshot.recurringPracticeEligibleCount = 1;
    mockFlows = [flow(DUE_REVIEW_STEP, 0), after];
    renderFlow('/course/course-1/study?review=exam');

    fireEvent.click(await screen.findByRole('button', { name: 'Pause step' }));

    expect(await screen.findByRole('button', { name: 'Resume' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Review due cards' }));
    await waitFor(() => expect(request()).toMatchObject({ mode: 'recurring' }));
  });

  it('keeps the marked question hand-off and waits for fresh planning before continuing', async () => {
    const question: StudyFlowStep = {
      kind: 'exam-questions',
      nodeKey: 'question-cells',
      conceptId: 'cells',
      scopeConceptIds: ['cells'],
      label: 'Practise cells',
    };
    mockFlows = [flow(question, 0), flow(question, 0)];
    renderFlow();
    fireEvent.click(await screen.findByRole('button', { name: 'Complete question cells' }));
    expect(
      screen.queryByRole('button', { name: 'Complete question cells' }),
    ).not.toBeInTheDocument();
    expect(screen.queryByTestId('learn-request')).not.toBeInTheDocument();
    mockFlows[1] = flow({ kind: 'lesson', lessonId: 'lesson-2', label: 'Next lesson' }, 1);
    act(() => mockFlowListeners.forEach((listener) => listener()));
    expect(await screen.findByRole('img', { name: '1 of 2 marks' })).toBeInTheDocument();
    expect(screen.queryByTestId('learn-request')).not.toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: 'Continue' }));
    await waitFor(() => expect(request()).toMatchObject({ kind: 'lesson', lessonId: 'lesson-2' }));
    expect(learnMounts).toBe(1);
  });

  it('keeps Continue disabled while the next planner generation is pending', async () => {
    mockFlows = [flow({ kind: 'lesson', lessonId: 'lesson-1', label: 'Atomic structure' }, 0)];
    renderFlow();
    await screen.findByTestId('learn-request');

    fireEvent.click(screen.getByRole('button', { name: 'Complete step' }));

    const pending = await screen.findByRole('button', { name: 'Continue' });
    expect(pending).toBeDisabled();
    expect(pending).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByLabelText('Loading course study flow')).not.toBeInTheDocument();

    mockFlows[1] = flow({ kind: 'lesson', lessonId: 'lesson-2', label: 'Bonding' }, 1);
    await act(async () => {
      mockFlowListeners.forEach((listener) => listener());
    });

    expect(await screen.findByRole('button', { name: 'Continue' })).toBeEnabled();
  });

  it('waits for fresh progress after pausing without blocking Resume', async () => {
    const step: StudyFlowStep = { kind: 'lesson', lessonId: 'lesson-1', label: 'Cells' };
    const stale = flow(step, 0);
    stale.progress = {
      fsrs: {
        newCards: 0,
        learningCards: 0,
        reviewCards: 4,
        dueCards: 4,
        totalCards: 4,
        meanStability: 2,
        recallNow: 0.8,
      },
      priorities: [],
    };
    mockFlows = [stale, stale];
    renderFlow();
    fireEvent.click(await screen.findByRole('button', { name: 'Pause step' }));
    expect(await screen.findByRole('button', { name: 'Resume' })).toBeEnabled();
    expect(
      screen.queryByRole('region', { name: 'Progress and priorities' }),
    ).not.toBeInTheDocument();
    mockFlows[1] = {
      ...stale,
      generation: 1,
      progress: { ...stale.progress, fsrs: { ...stale.progress.fsrs, dueCards: 3 } },
    };
    act(() => mockFlowListeners.forEach((listener) => listener()));
    const panel = await screen.findByRole('region', { name: 'Progress and priorities' });
    expect(panel).toHaveTextContent('3cards due');
  });

  it('resumes the same step when the embedded session is incomplete', async () => {
    mockFlows = [
      flow({ kind: 'lesson', lessonId: 'lesson-1', label: 'Atomic structure' }, 0),
      flow({ kind: 'lesson', lessonId: 'lesson-2', label: 'Bonding' }, 1),
    ];
    renderFlow();
    await screen.findByTestId('learn-request');

    fireEvent.click(screen.getByRole('button', { name: 'Pause step' }));
    expect(await screen.findByText('Step paused')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Resume' }));

    await waitFor(() => expect(request()).toMatchObject({ kind: 'lesson', lessonId: 'lesson-1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Complete step' }));
    expect(await screen.findByRole('button', { name: 'Continue' })).toBeDisabled();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('starts optional course-wide exam practice from its query', async () => {
    mockFlows = [flow({ kind: 'lesson', lessonId: 'lesson-1', label: 'Atomic structure' }, 0)];
    renderFlow('/course/course-1/study?review=exam');
    await screen.findByTestId('learn-request');
    expect(request()).toMatchObject({ kind: 'practice', courseId: 'course-1', mode: 'exam' });
  });

  it('runs due review rather than the next step when the sheet asked for it', async () => {
    // Choosing between progression and due review is now the study sheet's job; what
    // this route must still honour is the choice arriving as a query parameter.
    const entryFlow = flow({ kind: 'lesson', lessonId: 'lesson-1', label: 'Atomic structure' }, 0);
    entryFlow.snapshot = snapshot([], [], 3);
    mockFlows = [entryFlow];
    renderFlow('/course/course-1/study?review=due');

    await screen.findByTestId('learn-request');
    expect(request()).toMatchObject({ kind: 'practice', courseId: 'course-1', mode: 'recurring' });
  });

  it('starts an exact manual Practice node from its direct query', async () => {
    const manual = practiceState('manual-1', 'Checkpoint', ['lesson-1']);
    mockFlows = [flow({ kind: 'lesson', lessonId: 'lesson-2', label: 'Bonding' }, 0, [manual])];
    renderFlow('/course/course-1/study?practiceNode=manual-1');

    await screen.findByTestId('learn-request');
    expect(request()).toMatchObject({
      kind: 'practice',
      courseId: 'course-1',
      nodeKey: 'manual-1',
      scopeLessonIds: ['lesson-1'],
      milestoneLessonIds: ['lesson-1'],
      mode: 'curricular',
    });
    expect(screen.queryByRole('heading', { name: 'Choose what to study' })).not.toBeInTheDocument();
  });

  it('does not rebuild the Learn request after committing a render-derived practice node', async () => {
    const manual = practiceState('manual-1', 'Checkpoint', ['lesson-1']);
    mockFlows = [flow({ kind: 'lesson', lessonId: 'lesson-2', label: 'Bonding' }, 0, [manual])];
    renderFlow('/course/course-1/study?practiceNode=manual-1');

    await screen.findByTestId('learn-request');
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(new Set(seenLearnRequests).size).toBe(1);

    // A live-query snapshot with a new Map identity but the same lesson ids
    // must keep the in-flight Learn request. Identity is the property under
    // test, not deep equality.
    const sameIds = practiceState('manual-1', 'Checkpoint', ['lesson-1']);
    mockFlows = [
      flow({ kind: 'practice', nodeKey: 'manual-1', mode: 'curricular', label: 'Checkpoint' }, 0, [
        sameIds,
      ]),
    ];
    await act(async () => {
      mockFlowListeners.forEach((listener) => listener());
    });
    expect(new Set(seenLearnRequests).size).toBe(1);
  });

  it('starts exact-assessment Practice from the assessment query', async () => {
    mockFlows = [flow({ kind: 'lesson', lessonId: 'lesson-1', label: 'Atomic structure' }, 0)];
    renderFlow('/course/course-1/study?assessmentId=paper-1');

    await screen.findByTestId('learn-request');
    expect(request()).toMatchObject({
      kind: 'practice',
      courseId: 'course-1',
      mode: 'assessment',
      assessmentId: 'paper-1',
      reviewLimit: 10,
    });
  });

  it('shows an explicit Study choice and preserves the curriculum branch', async () => {
    const option = {
      assessmentId: 'paper-1',
      name: 'Paper 1',
      examDate: Date.now() + 86_400_000,
      eligibleCount: 2,
    };
    const lessonStep: StudyFlowStep = {
      kind: 'lesson',
      lessonId: 'lesson-1',
      label: 'Atomic structure',
    };
    mockFlows = [choiceFlow(lessonStep, 0, [option])];
    renderFlow();

    // An overlapping assessment no longer diverts this route: the sheet offered the
    // revision option before entry, so arriving here means the curriculum was chosen.
    await screen.findByTestId('learn-request');
    expect(request()).toMatchObject({ kind: 'lesson', lessonId: 'lesson-1' });
  });

  it('starts the chosen assessment branch and does not retain it as a preference', async () => {
    const option = {
      assessmentId: 'paper-1',
      name: 'Paper 1',
      examDate: Date.now() + 86_400_000,
      eligibleCount: 2,
    };
    const firstLesson: StudyFlowStep = {
      kind: 'lesson',
      lessonId: 'lesson-1',
      label: 'Atomic structure',
    };
    const secondLesson: StudyFlowStep = {
      kind: 'lesson',
      lessonId: 'lesson-2',
      label: 'Bonding',
    };
    mockFlows = [choiceFlow(firstLesson, 0, [option]), choiceFlow(secondLesson, 1, [option])];
    // The revision branch is chosen in the study sheet, which enters the route with the
    // assessment named in the query.
    renderFlow('/course/course-1/study?assessmentId=paper-1');

    await waitFor(() =>
      expect(request()).toMatchObject({
        kind: 'practice',
        courseId: 'course-1',
        mode: 'assessment',
        assessmentId: 'paper-1',
        reviewLimit: 10,
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Complete step' }));
    fireEvent.click(await screen.findByRole('button', { name: /^Continue$/ }));

    // Not retained as a preference: what follows is the curriculum's next step rather
    // than another round of revision.
    await waitFor(() => expect(request()).toMatchObject({ kind: 'lesson', lessonId: 'lesson-2' }));
  });

  it('clears the active flow and returns to the course when finished', async () => {
    mockFlows = [
      flow({ kind: 'lesson', lessonId: 'lesson-1', label: 'Atomic structure' }, 0),
      flow({ kind: 'lesson', lessonId: 'lesson-2', label: 'Bonding' }, 1),
    ];
    renderFlow();
    await screen.findByTestId('learn-request');
    await waitFor(() => expect(localStorage.getItem('lacuna.activeStudyFlow')).not.toBeNull());

    fireEvent.click(screen.getByRole('button', { name: 'Complete step' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Finish for now' }));

    expect(localStorage.getItem('lacuna.activeStudyFlow')).toBeNull();
    // Opened directly, so it falls back to the course as a return.
    expect(mockNavigate).toHaveBeenCalledWith('/course/course-1', { state: { returning: true } });
  });

  it('moves through a manual Practice transition without leaving the conductor', async () => {
    const manual = practiceState('manual-1', 'Checkpoint', ['lesson-1']);
    mockFlows = [
      flow({ kind: 'practice', nodeKey: 'manual-1', mode: 'curricular', label: 'Checkpoint' }, 0, [
        manual,
      ]),
      flow({ kind: 'lesson', lessonId: 'lesson-2', label: 'Bonding' }, 1),
    ];
    renderFlow();
    await screen.findByTestId('learn-request');
    expect(request()).toMatchObject({ kind: 'practice', nodeKey: 'manual-1' });
    const sessionId = screen.getByTestId('learn-session').textContent;
    expect(sessionId).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Complete step' }));
    fireEvent.click(await screen.findByRole('button', { name: /^Continue$/ }));

    await waitFor(() => expect(request()).toMatchObject({ kind: 'lesson', lessonId: 'lesson-2' }));
    expect(screen.getByTestId('learn-session')).toHaveTextContent(sessionId!);
    expect(mockNavigate).not.toHaveBeenCalled();
  });
});
