import { describe, expect, it } from 'vitest';
import type {
  Card,
  Course,
  CourseAssessment,
  Lesson,
  LessonCardExposure,
  PracticeNode,
} from '@lacuna/core/db/types';
import { makeExamDateContext } from '@lacuna/core/fsrs/examDate';
import { defaultFsrsParameters, FSRS_VERSION, MS_PER_DAY } from '@lacuna/core/fsrs/params';
import { buildPath, type PathNode } from './path';
import { planNextStudyStep } from './studyFlowPlanner';
import {
  buildCourseStudyFlowSnapshot,
  courseMeanReviewSeconds,
  practicePrefixLessonIds,
} from './studyFlowSnapshot';
import { makeSessionContext, sessionComplete } from '@lacuna/core/fsrs/session';
import { directLessonStudyPool, practiceScopeVersion } from './studyPools';
import type { Concept } from '@lacuna/core/questions/types';
import {
  paperSpecification,
  paperSpecificationReference,
} from '../specifications/paperFixture.testFixtures';

const NOW = 1_000_000;

it.each([
  'separate cards',
  'notes only',
  'shared card',
  'excluded paper card',
  'excluded checkpoint card',
])('prioritises covered exam lessons over unrelated available lessons: %s', (scenario) => {
  const c = course({
    specificationRef: paperSpecificationReference,
    specificationData: paperSpecification,
    ...(scenario === 'excluded checkpoint card' ? { examDate: undefined } : {}),
  });
  const unrelated = lesson('nervous-hormonal-communication', 0);
  const selected = lesson('pupil-light-response', 1);
  const assessment: CourseAssessment = {
    id: 'test',
    courseId: c.id,
    name: 'Test',
    kind: scenario === 'excluded checkpoint card' ? 'checkpoint' : 'final',
    ...(scenario === 'excluded checkpoint card'
      ? ({ coverageMode: 'prefix' } as const)
      : scenario === 'excluded paper card'
        ? ({
            coverageMode: 'specification',
            specificationPointIds: ['example-science:cells'],
          } as const)
        : ({ coverageMode: 'custom', lessonIds: [selected.id] } as const)),
    afterLessonId: scenario === 'excluded checkpoint card' ? selected.id : null,
    examDate: NOW + MS_PER_DAY,
    excludedCardIds: scenario.startsWith('excluded') ? [`${unrelated.id}-card`] : [],
    createdAt: NOW,
    updatedAt: NOW,
  };
  const lessons = [unrelated, selected];
  const cards =
    scenario === 'notes only' ? [] : lessons.map((lesson) => card(`${lesson.id}-card`, lesson.id));
  const links =
    scenario === 'shared card'
      ? [
          {
            id: 'shared',
            lessonId: selected.id,
            cardId: cards[0].id,
            createdAt: NOW,
            updatedAt: NOW,
          },
        ]
      : [];
  if (scenario === 'shared card') cards.pop();
  const concepts: Concept[] = cards.map((card) => ({
    id: card.conceptId,
    scope: 'course',
    courseId: c.id,
    scopeKey: `course:${c.id}`,
    name: card.conceptId,
    provisional: false,
    createdAt: NOW,
    updatedAt: NOW,
    specificationPointIds: ['example-science:cells'],
  }));
  const snapshot = buildCourseStudyFlowSnapshot({
    course: c,
    nodes: lessons.map((lesson): PathNode => ({
      id: lesson.id,
      nodeType: 'lesson',
      lesson,
      status: 'available',
    })),
    cards,
    links,
    exposures: [],
    examDateContext: makeExamDateContext(c, lessons, [assessment], links, concepts),
    meanReviewSeconds: 30,
    now: NOW,
  });
  expect(planNextStudyStep(snapshot)).toMatchObject({
    kind: 'step',
    step: { kind: 'lesson', lessonId: selected.id },
  });
});

it('prepares the nearest exam cards before later due reviews or unfinished questions', () => {
  const c = course();
  const near = { ...lesson('near', 1), examDate: NOW + 2 * MS_PER_DAY };
  const later = { ...lesson('later', 0), examDate: NOW + 20 * MS_PER_DAY };
  const nearCard = card('near-card', near.id);
  const laterCard = { ...card('later-card', later.id), due: NOW - 1 };
  const input = {
    course: c,
    nodes: [later, near].map((lesson): PathNode => ({
      id: lesson.id,
      nodeType: 'lesson',
      lesson,
      status: 'available',
    })),
    cards: [laterCard, nearCard],
    links: [],
    exposures: [],
    examDateContext: makeExamDateContext(c, [later, near], []),
    meanReviewSeconds: 30,
    now: NOW,
  };
  const snapshot = buildCourseStudyFlowSnapshot(input);
  snapshot.questionOptions = [
    { conceptId: 'later-question', name: 'Later', examDate: later.examDate, unfinished: true },
  ];
  expect(planNextStudyStep(snapshot)).toMatchObject({
    kind: 'step',
    step: { kind: 'lesson', lessonId: near.id },
  });
});

function course(overrides: Partial<Course> = {}): Course {
  return {
    id: 'course',
    name: 'Course',
    description: '',
    createdAt: 0,
    updatedAt: 0,
    examDate: NOW + 30 * MS_PER_DAY,
    fsrsVersion: FSRS_VERSION,
    fsrsParameters: defaultFsrsParameters(),
    examObjective: 'expectedMarks',
    unlockMode: 'open',
    autoPractice: false,
    practiceThresholdMinutesFar: 8,
    practiceThresholdMinutesNear: 4,
    practiceUrgentWindowDays: 7,
    practiceMaxGap: 2,
    ...overrides,
  };
}

function lesson(id: string, orderIndex: number): Lesson {
  return {
    id,
    courseId: 'course',
    name: id,
    orderIndex,
    createdAt: 0,
    updatedAt: 0,
    isExtension: false,
  };
}

function card(id: string, lessonId: string): Card {
  return {
    id,
    conceptId: `concept-${id}`,
    deckId: 'deck',
    schedulingUnitId: 'deck',
    courseId: 'course',
    primaryLessonId: lessonId,
    type: 'front_back',
    front: id,
    back: id,
    stability: null,
    stabilityFast: null,
    difficulty: null,
    lastReviewed: null,
    reps: 0,
    lapses: 0,
    state: 0,
    due: null,
    scheduledDays: 0,
    learningSteps: 0,
    history: [],
    createdAt: 0,
    updatedAt: 0,
  };
}

function manual(id: string, position: number): PracticeNode {
  return { id, courseId: 'course', type: 'manual', position, name: id, createdAt: 0, updatedAt: 0 };
}

function exposure(lessonId: string, cardId: string): LessonCardExposure {
  return { lessonId, cardId, taughtAt: NOW, updatedAt: NOW };
}

function assessment(id: string, examDate: number, afterLessonId: string): CourseAssessment {
  return {
    id,
    courseId: 'course',
    name: id,
    kind: 'final',
    examDate,
    afterLessonId,
    coverageMode: 'prefix',
    excludedCardIds: [],
    createdAt: 0,
    updatedAt: 0,
  };
}

describe('buildCourseStudyFlowSnapshot', () => {
  it.each([MS_PER_DAY, 0, -MS_PER_DAY])(
    'keeps due recall separate while recommending available early exam practice (%ims)',
    (dueOffset) => {
      const c = course({ examDate: NOW + 5 * MS_PER_DAY });
      const finalLesson = lesson('final', 0);
      const futureCard: Card = {
        ...card('future', 'final'),
        state: 2,
        stability: 0.5,
        stabilityFast: null,
        difficulty: 5,
        reps: 1,
        lastReviewed: NOW - MS_PER_DAY,
        due: NOW + dueOffset,
      };
      const snapshot = buildCourseStudyFlowSnapshot({
        course: c,
        nodes: [{ id: 'final', nodeType: 'lesson', lesson: finalLesson, status: 'completed' }],
        cards: [futureCard],
        links: [],
        exposures: [exposure('final', 'future')],
        examDateContext: makeExamDateContext(c, [finalLesson], []),
        meanReviewSeconds: 30,
        now: NOW,
      });

      expect(snapshot.recurringPracticeEligibleCount).toBe(dueOffset > 0 ? 0 : 1);
      expect(planNextStudyStep(snapshot)).toEqual(
        dueOffset > 0
          ? {
              kind: 'step',
              step: {
                kind: 'practice',
                nodeKey: 'exam-practice',
                mode: 'exam',
                label: 'Practise for exam',
              },
            }
          : {
              kind: 'step',
              step: {
                kind: 'practice',
                nodeKey: 'due-review',
                mode: 'recurring',
                label: 'Review due cards',
              },
            },
      );
      if (dueOffset > 0) {
        const nextLesson = lesson('next', 1);
        snapshot.nodes.push({
          id: 'next',
          nodeType: 'lesson',
          lesson: nextLesson,
          status: 'available',
        });
        expect(planNextStudyStep(snapshot)).toEqual({
          kind: 'step',
          step: { kind: 'lesson', lessonId: 'next', label: 'next' },
        });
      }
    },
  );

  it('keeps exposed introductions in curricular practice without offering them as recurring reviews', () => {
    const c = course({ newCardsPerDay: 1, examDate: NOW + 5 * MS_PER_DAY });
    const l = lesson('l1', 0);
    const cards = [card('new-1', 'l1'), card('new-2', 'l1')];
    const input = {
      course: c,
      nodes: [
        { id: 'l1', nodeType: 'lesson' as const, lesson: l, status: 'completed' as const },
        { id: 'auto', nodeType: 'practice-auto' as const, nodeKey: 'auto', afterLessonId: 'l1' },
      ],
      cards,
      links: [],
      exposures: cards.map((card) => exposure('l1', card.id)),
      examDateContext: makeExamDateContext(c, [l], []),
      meanReviewSeconds: 30,
      now: NOW,
    };
    const unseenSnapshot = buildCourseStudyFlowSnapshot(input);
    expect(unseenSnapshot.recurringPracticeEligibleCount).toBe(0);
    expect(unseenSnapshot.practiceByKey.get('auto')?.eligibleCount).toBe(2);

    const snapshot = buildCourseStudyFlowSnapshot({
      ...input,
      cards: cards.map((card) => ({
        ...card,
        state: 2,
        stability: 0.5,
        stabilityFast: null,
        lastReviewed: NOW - MS_PER_DAY,
        due: NOW + MS_PER_DAY,
      })),
    });
    expect(snapshot.recurringPracticeEligibleCount).toBe(0);
    expect(snapshot.practiceByKey.get('auto')?.active).toBe(true);
    expect(planNextStudyStep(snapshot)).toEqual({
      kind: 'step',
      step: { kind: 'practice', nodeKey: 'auto', mode: 'curricular', label: 'Practice' },
    });
  });

  it('averages review time once per backing deck', () => {
    const cards = [
      card('c1', 'l1'),
      { ...card('c2', 'l1'), deckId: 'other', schedulingUnitId: 'other' },
      card('c3', 'l1'),
    ];
    expect(
      courseMeanReviewSeconds(
        cards,
        new Map([
          ['deck', 10],
          ['other', 30],
        ]),
      ),
    ).toBe(20);
  });

  it('fixes curricular Practice scope to the lesson prefix', () => {
    const c = course();
    const lessons = [lesson('l1', 0), lesson('l2', 1)];
    const cards = [card('c1', 'l1'), card('c2', 'l2')];
    const nodes = buildPath(
      c,
      lessons,
      [],
      new Map([
        ['l1', [cards[0]]],
        ['l2', [cards[1]]],
      ]),
      [manual('p1', 0)],
    );
    expect([...practicePrefixLessonIds(nodes, 'p1')]).toEqual(['l1']);

    const snapshot = buildCourseStudyFlowSnapshot({
      course: c,
      nodes,
      cards,
      links: [],
      exposures: [exposure('l1', 'c1'), exposure('l2', 'c2')],
      examDateContext: makeExamDateContext(c, lessons, []),
      meanReviewSeconds: 600,
      now: NOW,
    });
    expect(snapshot.practiceByKey.get('p1')?.totalCount).toBe(1);
  });

  it('uses a fixed auto prefix only for its milestone and the reached scope for its session', () => {
    const c = course();
    const lessons = [lesson('l1', 0), lesson('l2', 1)];
    const cards = [card('c1', 'l1'), card('c2', 'l2')];
    const nodes = [
      { id: 'l1', nodeType: 'lesson' as const, lesson: lessons[0], status: 'completed' as const },
      {
        id: 'auto',
        nodeType: 'practice-auto' as const,
        afterLessonId: 'l1',
        nodeKey: 'auto',
      },
      { id: 'l2', nodeType: 'lesson' as const, lesson: lessons[1], status: 'available' as const },
    ];
    const snapshot = buildCourseStudyFlowSnapshot({
      course: c,
      nodes,
      cards,
      links: [],
      exposures: [exposure('l1', 'c1'), exposure('l2', 'c2')],
      examDateContext: makeExamDateContext(c, lessons, []),
      meanReviewSeconds: 600,
      now: NOW,
    });

    expect([...snapshot.practiceByKey.get('auto')!.scopeLessonIds]).toEqual(['l1']);
    expect([...snapshot.practiceByKey.get('auto')!.sessionScopeLessonIds]).toEqual(['l1', 'l2']);
    expect(snapshot.practiceByKey.get('auto')?.totalCount).toBe(1);
    expect(snapshot.practiceByKey.get('auto')?.eligibleCount).toBe(2);
  });

  it('honours an authored manual lesson scope for the live session', () => {
    const c = course();
    const lessons = [lesson('l1', 0), lesson('l2', 1)];
    const cards = [card('c1', 'l1'), card('c2', 'l2')];
    const node = { ...manual('p1', 0), lessonIds: ['l1'] };
    const nodes = buildPath(
      c,
      lessons,
      [],
      new Map([
        ['l1', [cards[0]]],
        ['l2', [cards[1]]],
      ]),
      [node],
    );
    const snapshot = buildCourseStudyFlowSnapshot({
      course: c,
      nodes,
      cards,
      links: [],
      exposures: [exposure('l1', 'c1'), exposure('l2', 'c2')],
      examDateContext: makeExamDateContext(c, lessons, []),
      meanReviewSeconds: 600,
      now: NOW,
    });

    expect([...snapshot.practiceByKey.get('p1')!.sessionScopeLessonIds]).toEqual(['l1']);
    expect(snapshot.practiceByKey.get('p1')?.eligibleCount).toBe(1);
  });

  it('keeps small manual workloads latent unless an intersecting assessment is urgent', () => {
    const lessons = [lesson('l1', 0)];
    const cards = [card('c1', 'l1')];
    const p = manual('p1', 0);
    const far = course();
    const farNodes = buildPath(far, lessons, [], new Map([['l1', cards]]), [p]);
    const common = {
      nodes: farNodes,
      cards,
      links: [],
      exposures: [exposure('l1', 'c1')],
      meanReviewSeconds: 30,
      practiceMilestones: [],
      now: NOW,
    };
    const farSnapshot = buildCourseStudyFlowSnapshot({
      ...common,
      course: far,
      examDateContext: makeExamDateContext(far, lessons, [assessment('far', far.examDate!, 'l1')]),
    });
    expect(farSnapshot.practiceByKey.get('p1')?.active).toBe(false);

    const urgent = course({ examDate: NOW + MS_PER_DAY });
    const urgentAssessment = assessment('urgent', urgent.examDate!, 'l1');
    const urgentSnapshot = buildCourseStudyFlowSnapshot({
      ...common,
      course: urgent,
      examDateContext: makeExamDateContext(urgent, lessons, [urgentAssessment]),
    });
    expect(urgentSnapshot.practiceByKey.get('p1')?.active).toBe(true);
  });

  it('never activates a manual Practice node with no eligible cards', () => {
    const c = course({ examDate: NOW + MS_PER_DAY });
    const lessons = [lesson('l1', 0)];
    const nodes = buildPath(c, lessons, [], new Map(), [manual('p1', 0)]);
    const snapshot = buildCourseStudyFlowSnapshot({
      course: c,
      nodes,
      cards: [],
      links: [],
      exposures: [],
      examDateContext: makeExamDateContext(c, lessons, []),
      meanReviewSeconds: 600,
      now: NOW,
    });
    expect(snapshot.practiceByKey.get('p1')?.active).toBe(false);
    expect(snapshot.activeManualNodeKeys.size).toBe(0);
  });

  it('uses the last reachable urgent checkpoint rather than one beyond a locked lesson', () => {
    const c = course({ unlockMode: 'semi-linear', examDate: NOW + MS_PER_DAY });
    const lessons = [lesson('l1', 0), lesson('l2', 1)];
    const cards = [card('c1', 'l1')];
    const taught = exposure('l1', 'c1');
    const nodes = buildPath(
      c,
      lessons,
      [],
      new Map([['l1', cards]]),
      [manual('p1', 0), manual('p2', 1)],
      0,
      0,
      NOW,
      { exposures: [taught], lessonCompletions: [], practiceMilestones: [] },
    );
    const urgentAssessment = assessment('urgent', c.examDate!, 'l1');
    const snapshot = buildCourseStudyFlowSnapshot({
      course: c,
      nodes,
      cards,
      links: [],
      exposures: [taught],
      examDateContext: makeExamDateContext(c, lessons, [urgentAssessment]),
      meanReviewSeconds: 30,
      now: NOW,
    });

    expect(snapshot.practiceByKey.get('p1')?.active).toBe(true);
    expect(snapshot.practiceByKey.get('p2')?.active).toBe(false);
  });

  describe('milestones written before the fixed-scope fix (#358)', () => {
    const c = course();
    const lessons = [lesson('l1', 0), lesson('l2', 1)];
    const cards = [card('c1', 'l1'), card('c2', 'l2')];
    const nodes: PathNode[] = [
      { id: 'l1', nodeType: 'lesson', lesson: lessons[0], status: 'completed' },
      { id: 'auto', nodeType: 'practice-auto', afterLessonId: 'l1', nodeKey: 'auto' },
      { id: 'l2', nodeType: 'lesson', lesson: lessons[1], status: 'available' },
    ];
    const build = (
      scopeVersion: string,
      completedAt: number | undefined,
      cardList: Card[] = cards,
    ) =>
      buildCourseStudyFlowSnapshot({
        course: c,
        nodes,
        cards: cardList,
        links: [],
        exposures: cardList.map((item) => exposure(item.primaryLessonId!, item.id)),
        examDateContext: makeExamDateContext(c, lessons, []),
        meanReviewSeconds: 30,
        practiceMilestones: [
          {
            nodeKey: 'auto',
            courseId: 'course',
            scopeVersion,
            securedCardCount: 2,
            totalCardCount: 2,
            updatedAt: NOW,
            ...(completedAt === undefined ? {} : { completedAt }),
          },
        ],
        now: NOW,
      });
    const wideVersion = practiceScopeVersion(cards);

    it('honours a completed live-scope fingerprint while that scope still holds', () => {
      expect(build(wideVersion, NOW).practiceByKey.get('auto')?.completed).toBe(true);
    });

    it('does not complete from an incomplete record or an unrelated fingerprint', () => {
      expect(build(wideVersion, undefined).practiceByKey.get('auto')?.completed).toBe(false);
      expect(build('v1-9-stale', NOW).practiceByKey.get('auto')?.completed).toBe(false);
    });

    it('re-offers the step once the live scope has grown past the recorded one', () => {
      const grown = [...cards, card('c3', 'l2')];
      const snapshot = build(wideVersion, NOW, grown);
      expect(snapshot.practiceByKey.get('auto')?.completed).toBe(false);
      expect(snapshot.practiceByKey.get('auto')?.active).toBe(true);
    });
  });
});

it('plans the joining lesson while independently counting capped earlier exam practice', () => {
  const c = course({ studyStartLessonId: 'l2', unlockMode: 'semi-linear', newCardsPerDay: 1 });
  const lessons = [lesson('l1', 0), lesson('l2', 1), lesson('l3', 2)];
  const cards = [card('old1', 'l1'), card('old2', 'l1'), card('current', 'l2')];
  const context = makeExamDateContext(c, lessons, []);
  const nodes = buildPath(c, lessons, [], new Map(), [], 0, 10, NOW);
  const snapshot = buildCourseStudyFlowSnapshot({
    course: c,
    nodes,
    cards,
    links: [],
    exposures: [],
    examDateContext: context,
    meanReviewSeconds: 10,
    now: NOW,
  });
  expect(snapshot.catchUpEligibleCount).toBe(2);
  expect(snapshot.catchUpPriorityCount).toBe(2);
  expect(snapshot.recurringPracticeEligibleCount).toBe(0);
  expect(planNextStudyStep(snapshot)).toMatchObject({ kind: 'step', step: { lessonId: 'l2' } });
});

it.each([true, false])(
  'keeps prior knowledge out of later curricular gates (learn first %s)',
  (learnFirst) => {
    const c = course({
      studyStartLessonId: 'l2',
      unlockMode: 'semi-linear',
      learnFirst,
      practiceThresholdMinutesFar: 0,
    });
    const lessons = [lesson('l1', 0), lesson('l2', 1), lesson('l3', 2)];
    const old = card('old', 'l1');
    const practice = manual('gate-after-current', 1);
    const exposures = [exposure('l1', old.id)];
    const nodes = buildPath(c, lessons, [], new Map(), [practice], 0, 10, NOW, {
      exposures,
      lessonCompletions: [{ lessonId: 'l2', completedAt: NOW, updatedAt: NOW }],
      practiceMilestones: [],
    });
    const snapshot = buildCourseStudyFlowSnapshot({
      course: c,
      nodes,
      cards: [old],
      links: [],
      exposures,
      examDateContext: makeExamDateContext(c, lessons, []),
      meanReviewSeconds: 10,
      now: NOW,
    });
    expect([...snapshot.practiceByKey.get(practice.id)!.scopeLessonIds]).toEqual(['l2']);
    expect(snapshot.activeManualNodeKeys.size).toBe(0);
    expect(snapshot.catchUpEligibleCount).toBe(1);
  },
);

it.each([false, true])(
  'plans unlearnt material moved before the starting lesson (locked copy: %s)',
  (locked) => {
    const c = course({
      studyStartLessonId: 'current',
      schoolCoveredLessonIds: ['prior'],
      distributedCopy: { lineageId: 'science', revision: 1, locked, autoAcceptUpdates: false },
    });
    const lessons = [lesson('later', 0), lesson('current', 1), lesson('prior', 2)];
    const nodes: PathNode[] = lessons.map((item) => ({
      id: item.id,
      nodeType: 'lesson',
      lesson: item,
      status: item.id === 'current' ? 'completed' : 'available',
    }));
    const snapshot = buildCourseStudyFlowSnapshot({
      course: c,
      nodes,
      cards: [],
      links: [],
      exposures: [],
      meanReviewSeconds: 20,
      examDateContext: makeExamDateContext(c, lessons, []),
      now: NOW,
    });
    expect(planNextStudyStep(snapshot)).toMatchObject({
      kind: 'step',
      step: { lessonId: 'later' },
    });
    expect(
      planNextStudyStep({
        ...snapshot,
        nodes: nodes.map((node) =>
          node.nodeType === 'lesson' && node.id === 'later'
            ? { ...node, status: 'completed' }
            : node,
        ),
      }),
    ).toEqual({ kind: 'complete' });
  },
);
it.each(['expectedMarks', 'securedTopics'] as const)(
  'routes away from a capped Direct Study lesson under %s',
  (examObjective) => {
    const c = course({ learnFirst: false, newCardsPerDay: 1, examObjective });
    const current = lesson('current', 0);
    const future: Card = {
      ...card('secured', current.id),
      state: 2 as const,
      due: NOW + 60 * MS_PER_DAY,
      stability: 2000,
      stabilityFast: 2000,
      difficulty: 5,
      lastReviewed: NOW - 1,
      reps: 1,
      history: [
        {
          timestamp: NOW - 1,
          grade: 4,
          responseTimeSec: 1,
          distracted: false,
          stabilityBefore: null,
          stabilityAfter: 2000,
          difficultyBefore: null,
          difficultyAfter: 5,
          retrievabilityAtReview: null,
        },
      ],
    };
    const pending = card('pending', current.id);
    const input = {
      course: c,
      nodes: [
        { id: current.id, nodeType: 'lesson', lesson: current, status: 'available' },
      ] as PathNode[],
      cards: [future, pending],
      links: [],
      exposures: [],
      examDateContext: makeExamDateContext(c, [current], []),
      meanReviewSeconds: 30,
      now: NOW,
    };
    const pool = directLessonStudyPool(current.id, input.cards, [], c, NOW);
    const session = makeSessionContext([
      {
        config: c,
        scope: { kind: 'lesson', courseId: c.id, lessonId: current.id, linkedCardIds: new Set() },
        examDateContext: input.examDateContext,
      },
    ]);
    expect(pool.map(({ id }) => id)).toEqual([future.id]);
    expect(sessionComplete(pool, session, NOW)).toBe(true);
    expect(planNextStudyStep(buildCourseStudyFlowSnapshot(input))).toEqual({ kind: 'waiting' });
    expect(
      planNextStudyStep(buildCourseStudyFlowSnapshot({ ...input, now: NOW + MS_PER_DAY })),
    ).toMatchObject({ kind: 'step', step: { kind: 'lesson', lessonId: current.id } });
    const due = { ...future, id: 'due', primaryLessonId: null, due: NOW - 1 };
    expect(
      planNextStudyStep(buildCourseStudyFlowSnapshot({ ...input, cards: [...input.cards, due] })),
    ).toMatchObject({ kind: 'step', step: { nodeKey: 'due-review' } });
  },
);
it('keeps Notes available when unavailable linked cards belong to a locked lesson', () => {
  const c = course({ learnFirst: false, unlockMode: 'semi-linear', newCardsPerDay: 1 });
  const current = lesson('current', 0);
  const locked = lesson('locked', 1);
  const linked = { ...card('linked', locked.id), suspended: true };
  const snapshot = buildCourseStudyFlowSnapshot({
    course: c,
    nodes: [
      { id: current.id, nodeType: 'lesson', lesson: current, status: 'available' },
      { id: locked.id, nodeType: 'lesson', lesson: locked, status: 'locked' },
    ],
    cards: [linked],
    links: [{ id: 'link', lessonId: current.id, cardId: linked.id, createdAt: 0, updatedAt: 0 }],
    exposures: [],
    examDateContext: makeExamDateContext(c, [current, locked], []),
    meanReviewSeconds: 30,
    now: NOW,
  });
  expect(planNextStudyStep(snapshot)).toMatchObject({
    kind: 'step',
    step: { kind: 'lesson', lessonId: current.id },
  });
});

it('does not route prior-knowledge lessons into Simple learn via exam priority', () => {
  const examDate = NOW + 30 * MS_PER_DAY;
  const c = course({
    studyStartLessonId: 'l2',
    unlockMode: 'semi-linear',
    learnFirst: true,
    examDate,
  });
  const l1 = lesson('l1', 0);
  const l2 = lesson('l2', 1);
  const oldCard = {
    ...card('old1', 'l1'),
    state: 2 as const,
    reps: 1,
    lastReviewed: NOW - MS_PER_DAY,
    due: NOW + 7 * MS_PER_DAY,
  };
  const currentCard = card('cur1', 'l2');
  const nodes: PathNode[] = [
    { id: l1.id, nodeType: 'lesson', lesson: l1, status: 'available' },
    { id: l2.id, nodeType: 'lesson', lesson: l2, status: 'available' },
  ];
  const snapshot = buildCourseStudyFlowSnapshot({
    course: c,
    nodes,
    cards: [oldCard, currentCard],
    links: [],
    exposures: [{ lessonId: 'l2', cardId: currentCard.id, taughtAt: NOW - 1000, updatedAt: NOW }],
    examDateContext: makeExamDateContext(c, [l1, l2], []),
    meanReviewSeconds: 20,
    now: NOW,
  });
  expect(snapshot.examPriority).toBeUndefined();
  expect(snapshot.unavailableLessonIds?.has('l1')).toBe(true);
  expect(planNextStudyStep(snapshot)).not.toMatchObject({
    kind: 'step',
    step: { kind: 'lesson', lessonId: 'l1' },
  });
});

it('marks a Simple learn lesson unavailable when all of its cards already have review history', () => {
  const c = course({ learnFirst: true });
  const l1 = lesson('l1', 0);
  const l2 = lesson('l2', 1);
  const reviewedCard = {
    ...card('c1', 'l1'),
    state: 2 as const,
    reps: 1,
    lastReviewed: NOW - MS_PER_DAY,
    due: NOW + 5 * MS_PER_DAY,
  };
  const freshCard = card('c2', 'l2');
  const nodes: PathNode[] = [
    { id: l1.id, nodeType: 'lesson', lesson: l1, status: 'available' },
    { id: l2.id, nodeType: 'lesson', lesson: l2, status: 'available' },
  ];
  const snapshot = buildCourseStudyFlowSnapshot({
    course: c,
    nodes,
    cards: [reviewedCard, freshCard],
    links: [],
    exposures: [],
    examDateContext: makeExamDateContext(c, [l1, l2], []),
    meanReviewSeconds: 20,
    now: NOW,
  });
  expect(snapshot.unavailableLessonIds?.has('l1')).toBe(true);
  expect(planNextStudyStep(snapshot)).toMatchObject({
    kind: 'step',
    step: { kind: 'lesson', lessonId: 'l2' },
  });
});
