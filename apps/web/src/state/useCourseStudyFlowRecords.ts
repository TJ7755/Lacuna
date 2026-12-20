import Dexie from 'dexie';
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState } from 'react';
import { useExamClock } from './useExamClock';
import { db } from '../db/schema';
import { replacementLifecycle } from '../db/replacementLifecycle';
import type { Concept } from '@lacuna/core/questions/types';
import { startOfDay } from '@lacuna/core/utils/datetime';
import { dailyReviewCounts, hydrateCardsWithHistory } from '../db/reviewHistoryRead';
import { performanceForCourseBackingDecks } from '../db/backingDecks';
import { finalAssessmentForCourse, hydrateCourse } from '../db/assessmentMigration';
import { retainedLiveQuery } from './retainedLiveQuery';
import type { ExamSkillPracticeItem } from '../questions/examSkillPractice';
import type { ConceptPracticeItem } from '../questions/conceptPractice';
import { questionStudyScope, questionStudyLessonScope } from '../course/questionStudyScope';
import type {
  Course,
  Lesson,
  Card,
  CourseAssessment,
  LessonCardLink,
  LessonCardExposure,
  LessonCompletion,
  PracticeNode,
  PracticeMilestone,
  UserPerformance,
} from '@lacuna/core/db/types';

interface CourseStudyFlowRecords {
  course: Course | null;
  lessons: Lesson[];
  cards: Card[];
  concepts?: Concept[];
  questionPractice?: ConceptPracticeItem[];
  examSkillPractice?: ExamSkillPracticeItem[];
  questionScopeLessonIds?: string[];
  questionScopeConceptIds?: string[];
  assessments: CourseAssessment[];
  links: LessonCardLink[];
  exposures: LessonCardExposure[];
  completions: LessonCompletion[];
  practiceNodes: PracticeNode[];
  milestones: PracticeMilestone[];
  performance: UserPerformance[];
  reviewsToday?: number;
  /** The refresh key this read answered, so callers can tell a stale result from a fresh one. */
  generation: number;
}

const RETAINED_STUDY_FLOW_TTL_MS = 5 * 60_000;
const RETAINED_STUDY_FLOW_LIMIT = 4;
const retainedStudyFlowRecords = new Map<
  string,
  {
    records: CourseStudyFlowRecords;
    epoch: number;
    dayStart: number;
    sittingStartedAt: number | undefined;
    cachedAt: number;
  }
>();
let studyFlowMutationEpoch = 0;
const studyFlowMutationListeners = new Set<() => void>();

function clearRetainedStudyFlowRecords(): void {
  retainedStudyFlowRecords.clear();
  studyFlowMutationEpoch += 1;
  studyFlowMutationListeners.forEach((notify) => notify());
}

db.on('close', clearRetainedStudyFlowRecords);
replacementLifecycle.register({
  invalidate: clearRetainedStudyFlowRecords,
  quiesce() {},
  clear: clearRetainedStudyFlowRecords,
});
Dexie.on('storagemutated', () => {
  studyFlowMutationEpoch += 1;
  studyFlowMutationListeners.forEach((notify) => notify());
});

function readFreshRetainedStudyFlow(
  courseId: string | undefined,
  sittingStartedAt: number | undefined,
): CourseStudyFlowRecords | undefined {
  if (!courseId) return undefined;
  const entry = retainedStudyFlowRecords.get(courseId);
  if (!entry) return undefined;
  const now = Date.now();
  const todayStart = startOfDay(now);
  if (
    entry.epoch !== studyFlowMutationEpoch ||
    entry.dayStart !== todayStart ||
    now - entry.cachedAt > RETAINED_STUDY_FLOW_TTL_MS
  ) {
    retainedStudyFlowRecords.delete(courseId);
    return undefined;
  }
  // A sitting-scoped snapshot suppresses questions practised in that sitting and
  // must never leak into StudySheet (no sitting) or a different sitting. A
  // StudySheet snapshot (no sitting) can still hand off to a brand-new sitting
  // starting at or after the snapshot when no database mutations occurred.
  const sittingMatches =
    entry.sittingStartedAt === sittingStartedAt ||
    (entry.sittingStartedAt === undefined &&
      sittingStartedAt !== undefined &&
      sittingStartedAt >= entry.cachedAt);
  if (!sittingMatches) return undefined;
  return entry.records;
}

function storeRetainedStudyFlow(
  courseId: string | undefined,
  records: CourseStudyFlowRecords,
  epoch: number,
  sittingStartedAt: number | undefined,
): void {
  if (!courseId || epoch !== studyFlowMutationEpoch) return;
  const now = Date.now();
  retainedStudyFlowRecords.delete(courseId);
  retainedStudyFlowRecords.set(courseId, {
    records,
    epoch,
    dayStart: startOfDay(now),
    sittingStartedAt,
    cachedAt: now,
  });
  while (retainedStudyFlowRecords.size > RETAINED_STUDY_FLOW_LIMIT) {
    const oldestKey = retainedStudyFlowRecords.keys().next().value;
    if (oldestKey === undefined) break;
    retainedStudyFlowRecords.delete(oldestKey);
  }
}

/** Shared course reads for the path preview and the active study conductor. */
export function useCourseStudyFlowRecords(
  courseId: string | undefined,
  refreshKey = 0,
  enabled = true,
  sittingStartedAt?: number,
) {
  const clock = useExamClock([]);
  const cache = useMemo(() => {
    const retained =
      refreshKey === 0 ? readFreshRetainedStudyFlow(courseId, sittingStartedAt) : undefined;
    const initial = retained ? { courseId, records: { ...retained, generation: 0 } } : undefined;
    return {
      courseId,
      value: initial as
        { courseId: string | undefined; records: CourseStudyFlowRecords } | undefined,
      version: 0,
      retainedEpoch: retained ? studyFlowMutationEpoch : -1,
      retainedClock: clock,
      retainedDayStart: startOfDay(Date.now()),
      retainedSittingStartedAt: sittingStartedAt,
      seededFromRetained: Boolean(retained),
    };
    // Only seed from the retained module cache when the course changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId]);
  // URL-seeded steps still need an initial snapshot. Once committed, stop observing
  // review writes until the conductor requests fresh planning at the step boundary.
  const live = enabled || cache.value === undefined;
  const [revalidationTick, setRevalidationTick] = useState(0);
  const usingRetained =
    live &&
    cache.seededFromRetained &&
    cache.retainedEpoch === studyFlowMutationEpoch &&
    cache.retainedClock === clock &&
    cache.retainedDayStart === startOfDay(Date.now()) &&
    cache.retainedSittingStartedAt === sittingStartedAt;
  useEffect(() => {
    if (!usingRetained) return;
    const notify = () => setRevalidationTick((tick) => tick + 1);
    studyFlowMutationListeners.add(notify);
    return () => {
      studyFlowMutationListeners.delete(notify);
    };
  }, [usingRetained]);
  const result = useLiveQuery(
    async () => {
      const version = ++cache.version;
      if (!live) return cache.value;
      const cached = cache.value;
      if (
        cached &&
        cache.seededFromRetained &&
        cached.courseId === cache.courseId &&
        refreshKey === cached.records.generation &&
        cache.retainedEpoch === studyFlowMutationEpoch &&
        cache.retainedClock === clock &&
        cache.retainedDayStart === startOfDay(Date.now()) &&
        cache.retainedSittingStartedAt === sittingStartedAt
      ) {
        return cached;
      }
      const startEpoch = studyFlowMutationEpoch;
      const previousCards =
        cached && cached.courseId === cache.courseId && refreshKey > cached.records.generation
          ? cached.records.cards
          : undefined;
      const records = await readCourseStudyFlowRecords(
        cache.courseId,
        refreshKey,
        sittingStartedAt,
        'study',
        previousCards,
      );
      const value = { courseId: cache.courseId, records };
      if (version === cache.version) {
        cache.value = value;
        cache.retainedEpoch = startEpoch;
        cache.retainedClock = clock;
        cache.retainedDayStart = startOfDay(Date.now());
        cache.retainedSittingStartedAt = sittingStartedAt;
        cache.seededFromRetained = false;
        storeRetainedStudyFlow(cache.courseId, records, startEpoch, sittingStartedAt);
      }
      return value;
    },
    [cache, refreshKey, live, sittingStartedAt, clock, revalidationTick],
    cache.value,
  );
  return result?.courseId === courseId ? result?.records : undefined;
}

// Presentation retains results; the study conductor keeps its existing fresh-generation contract.
export const useCoursePathRecords = retainedLiveQuery((courseId) =>
  readCourseStudyFlowRecords(courseId, 0, undefined, 'path'),
);

async function hydrateStudyFlowCards(
  rawCards: Card[],
  previousCards?: readonly Card[],
): Promise<Card[]> {
  if (!previousCards || previousCards.length === 0) return hydrateCardsWithHistory(rawCards);
  const prevById = new Map(previousCards.map((card) => [card.id, card]));
  const changed: Card[] = [];
  const reused = new Map<string, Card['history']>();
  for (const card of rawCards) {
    const prev = prevById.get(card.id);
    if (
      prev &&
      card.history.length === 0 &&
      prev.updatedAt === card.updatedAt &&
      prev.reps === card.reps &&
      prev.lastReviewed === card.lastReviewed &&
      prev.state === card.state &&
      prev.lapses === card.lapses
    ) {
      reused.set(card.id, prev.history);
    } else {
      changed.push(card);
    }
  }
  if (changed.length === rawCards.length) return hydrateCardsWithHistory(rawCards);
  const hydratedChanged = changed.length > 0 ? await hydrateCardsWithHistory(changed) : [];
  const hydratedById = new Map(hydratedChanged.map((card) => [card.id, card]));
  return rawCards.map((card) => {
    const updated = hydratedById.get(card.id);
    if (updated) return updated;
    return { ...card, history: reused.get(card.id) ?? card.history };
  });
}

async function readCourseStudyFlowRecords(
  courseId: string | undefined,
  refreshKey = 0,
  sittingStartedAt?: number,
  mode: 'path' | 'study' = 'study',
  previousCards?: readonly Card[],
): Promise<CourseStudyFlowRecords> {
  if (!courseId) {
    return {
      course: null,
      lessons: [],
      cards: [],
      concepts: [],
      assessments: [],
      links: [],
      exposures: [],
      completions: [],
      practiceNodes: [],
      milestones: [],
      performance: [],
      generation: refreshKey,
    };
  }
  // Keep the card and lesson reads implicit so Dexie's live query cache can
  // share them with other routes. The hydrated course still needs its atomic
  // course/assessment read.
  const [[courseRecord, assessments], lessons, rawCards, practiceNodes, milestones, concepts] =
    await Promise.all([
      db.transaction('r', [db.courses, db.courseAssessments], () =>
        Promise.all([
          db.courses.get(courseId),
          db.courseAssessments.where('courseId').equals(courseId).toArray(),
        ]),
      ),
      db.lessons.where('courseId').equals(courseId).sortBy('orderIndex'),
      db.cards.where('courseId').equals(courseId).toArray(),
      db.practiceNodes.where('courseId').equals(courseId).toArray(),
      db.practiceMilestones.where('courseId').equals(courseId).toArray(),
      db.concepts.where('courseId').equals(courseId).toArray(),
    ]);
  if (!courseRecord) {
    return {
      course: null,
      lessons: [],
      cards: [],
      concepts: [],
      assessments: [],
      links: [],
      exposures: [],
      completions: [],
      practiceNodes: [],
      milestones: [],
      performance: [],
      generation: refreshKey,
    };
  }
  const course = hydrateCourse(courseRecord, finalAssessmentForCourse(courseId, assessments));
  // The Path only plans question practice when it is the course's sole study content.
  const study = mode === 'study';
  const planQuestions = study || (rawCards.length === 0 && lessons.length === 0);
  const lessonIds = lessons.map((lesson) => lesson.id);
  const [cards, links, exposures, completions, performance, reviewCounts, questionSetCount] =
    await Promise.all([
      study ? hydrateStudyFlowCards(rawCards, previousCards) : rawCards,
      lessonIds.length > 0 ? db.lessonCards.where('lessonId').anyOf(lessonIds).toArray() : [],
      lessonIds.length > 0
        ? db.transaction('r', db.lessonCardExposures, async () => {
            // Exact ranges use getAll rather than a cursor callback for every card.
            // Sort lesson IDs to retain the anyOf index/primary-key result order.
            const exposures = await Promise.all(
              [...lessonIds]
                .sort()
                .map((id) => db.lessonCardExposures.where('lessonId').equals(id).toArray()),
            );
            return exposures.flat();
          })
        : [],
      lessonIds.length > 0 ? db.lessonCompletions.where('lessonId').anyOf(lessonIds).toArray() : [],
      study || practiceNodes.some((node) => node.type === 'manual')
        ? performanceForCourseBackingDecks(courseId, rawCards)
        : [],
      study && (course.dailyReviewGoal || course.maxReviewsPerDay)
        ? dailyReviewCounts('course')
        : new Map<string, number>(),
      planQuestions ? db.questionSets.where('courseId').equals(courseId).count() : 0,
    ]);
  const questionContext = {
    course,
    lessons,
    cards,
    links,
    exposures,
    assessments,
    practiceNodes,
    concepts,
    completions,
  };
  const questionScopeConceptIds = planQuestions ? questionStudyScope(questionContext) : [];
  const questionScopeLessonIds = study
    ? questionStudyLessonScope({ ...questionContext, completions })
    : [];
  const practiceNow = Date.now();
  const practiceSnapshot =
    questionSetCount > 0 && (study || questionScopeConceptIds.length > 0)
      ? await import('../questions/questionPracticeSnapshot').then(
          ({ loadQuestionPracticeSnapshot }) =>
            loadQuestionPracticeSnapshot(courseId, { course, assessments, lessons, concepts }),
        )
      : undefined;
  const questionPractice =
    questionScopeConceptIds.length && questionSetCount > 0
      ? await import('../questions/conceptPractice').then(({ listConceptPractice }) =>
          listConceptPractice(
            courseId,
            practiceNow,
            questionScopeConceptIds,
            {
              sittingStartedAt,
              scopeLessonIds: questionScopeLessonIds,
            },
            practiceSnapshot,
          ),
        )
      : [];
  const examSkillPractice =
    study && questionSetCount > 0
      ? await import('../questions/examSkillPractice').then(({ listExamSkillPractice }) =>
          listExamSkillPractice(
            courseId,
            practiceNow,
            {
              sittingStartedAt,
              scopeConceptIds: questionScopeConceptIds,
              scopeLessonIds: questionScopeLessonIds,
            },
            practiceSnapshot,
          ),
        )
      : [];
  return {
    course,
    lessons,
    cards,
    concepts,
    questionPractice,
    examSkillPractice,
    questionScopeLessonIds,
    questionScopeConceptIds,
    assessments,
    links,
    exposures,
    completions,
    practiceNodes,
    milestones,
    performance,
    reviewsToday: reviewCounts.get(courseId) ?? 0,
    generation: refreshKey,
  };
}
