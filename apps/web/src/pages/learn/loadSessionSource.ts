import { db } from '../../db/schema';
import { getCourse } from '../../db/read';
import { readReviewActivity } from '../../db/reviewActivityRead';
import { getSchedulingUnit } from '../../db/backingDecks';
import { refreshRevisionPlan, startRevisionWindow } from '../../db/revisionPlanRepository';
import type { Card, Course, Lesson, RevisionPlan, SchedulerConfig } from '@lacuna/core/db/types';
import {
  countsForDirectLessonCompletion,
  directLessonStudyPool,
  lessonStudyPool,
  practiceCardScope,
  practiceScopeVersion,
} from '../../course/studyPools';
import {
  initiallyUnlockedLessonIds,
  isLessonUnlockedWithInitialLessons,
  lessonEffectiveReleaseDates,
} from '../../course/pathRules';
import { projectionForFsrs7 } from '@lacuna/core/fsrs/fsrs7CramModel';
import { makeExamDateContext } from '@lacuna/core/fsrs/examDate';
import { studyPool } from '@lacuna/core/fsrs/eligibility';
import type { SessionUnit } from '@lacuna/core/fsrs/session';
import type { StudyUnit } from './types';
import type { PracticeSession } from './sessionCompletionPersistence';
import {
  loadLessonSessionSource,
  loadCourseSessionSource,
  resolveCourseSessionSelection,
  prepareCourseSessionPool,
} from './sessionPool';
import type { ReviewActivity } from '@lacuna/core/fsrs/heatmap';
import type { CoursePoolRequest, CourseSessionSource } from './sessionPool';
import { savedSimpleSessionQueueIds } from './simpleSessionPersistence';

type SessionSchedulingConfig = SchedulerConfig & {
  dailyReviewGoal?: number;
  sessionTimeLimitMinutes?: number;
};

export interface SessionSourceRequest extends CoursePoolRequest {
  requestSpecificationPointId: string | undefined;
  requestCardIds?: string[];
  lessonId: string | undefined;
  courseId: string | undefined;
  requestPlanId: string | undefined;
  requestWindowId: string | undefined;
  plannedRevision: boolean;
  requestMilestoneLessonIds: string[] | undefined;
  preloadedCourseSource?: {
    course: Course;
    source: CourseSessionSource & { reviewActivity?: ReviewActivity };
  };
}

export interface LoadedSessionSource {
  units: StudyUnit[];
  sessionUnits: SessionUnit[];
  cards: Card[];
  resolvedCourseId: string | null;
  lessonHasCompletionMembers: boolean;
  courseChoiceCards?: Card[];
  lessonMembers?: Card[];
  reviewKind: 'course';
  ratchetCourseId: string | null;
  ratchetLessonId: string | null;
  lessonExposureId: string | null;
  unitDisplayName: string | null;
  firstStudyLessonId?: string;
  firstStudyLessonName?: string;
  revisionPlan: RevisionPlan | null;
  revisionInitialRevision: number;
  revisionWindowStartedAt: number;
  revisionWindowBudgetSeconds: number;
  revisionSecondsRemaining: number;
  revisionNextWindowDay: string | undefined;
  practiceSession: PracticeSession | null;
}

/** Resolve the persisted study scope without publishing partially loaded React state. */
export async function loadSessionSource(
  request: SessionSourceRequest,
): Promise<LoadedSessionSource | { redirect: string }> {
  const {
    lessonId,
    courseId,
    standaloneSimple,
    requestScopeLessonIds,
    requestCardIds,
    requestSpecificationPointId,
    practiceNodeKeyParam,
    requestAssessmentId,
    filterParams,
    examPractice,
    catchUpPractice,
    plannedRevision,
    requestPlanId,
    requestWindowId,
    requestMilestoneLessonIds,
    preloadedCourseSource,
  } = request;
  const result: Omit<LoadedSessionSource, 'units' | 'sessionUnits' | 'cards'> = {
    resolvedCourseId: null,
    lessonHasCompletionMembers: false,
    reviewKind: 'course',
    ratchetCourseId: null,
    ratchetLessonId: null,
    lessonExposureId: null,
    unitDisplayName: null,
    revisionPlan: null,
    revisionInitialRevision: 0,
    revisionWindowStartedAt: 0,
    revisionWindowBudgetSeconds: 0,
    revisionSecondsRemaining: 0,
    revisionNextWindowDay: undefined,
    practiceSession: null,
  };
  let units: StudyUnit[];
  let sessionUnits: SessionUnit[];
  let cards: Card[];
  let firstStudyLessonId: string | undefined;
  let firstStudyLessonName: string | undefined;
  if (lessonId) {
    const lesson: Lesson | undefined = await db.lessons.get(lessonId);
    if (!lesson) {
      return { redirect: '/' };
    }
    const course = await getCourse(lesson.courseId);
    if (!course) {
      return { redirect: '/' };
    }
    result.resolvedCourseId = course.id;
    const {
      courseLessons,
      examDates,
      links,
      courseLinks,
      concepts,
      allCourseCards,
      lessonExposures,
      linkedCardIds,
      membership,
    } = await loadLessonSessionSource(course.id, lessonId);
    result.courseChoiceCards = allCourseCards;
    result.lessonMembers = membership;
    const examDateContext = makeExamDateContext(
      course,
      courseLessons,
      examDates,
      courseLinks,
      concepts,
    );
    const schedulingUnit = (await getSchedulingUnit(course.id, lessonId)) ?? course;
    cards = standaloneSimple
      ? course.archived
        ? []
        : membership
      : course.learnFirst === false
        ? directLessonStudyPool(
            lessonId,
            allCourseCards,
            links,
            schedulingUnit,
            Date.now(),
            undefined,
            examDateContext,
          )
        : lessonStudyPool(
            lessonId,
            allCourseCards,
            links,
            lessonExposures,
            savedSimpleSessionQueueIds({ kind: 'lesson', lessonId }),
          );
    result.lessonHasCompletionMembers = membership.length > 0;
    // A tag or search filter can hide reviewable cards without making the lesson empty.
    if (
      result.lessonHasCompletionMembers &&
      cards.length === 0 &&
      !standaloneSimple &&
      course.learnFirst === false &&
      course.unlockMode === 'semi-linear'
    ) {
      const initialLessonIds = initiallyUnlockedLessonIds(course, courseLessons);
      const releaseDates = lessonEffectiveReleaseDates(course, courseLessons);
      const now = Date.now();
      const unlockedLessonIds = new Set(
        courseLessons
          .filter((candidate) =>
            isLessonUnlockedWithInitialLessons(
              course,
              candidate,
              releaseDates,
              initialLessonIds,
              now,
            ),
          )
          .map(({ id }) => id),
      );
      result.lessonHasCompletionMembers = membership.some((card) =>
        countsForDirectLessonCompletion(card, lessonId, unlockedLessonIds),
      );
    }
    units = [course];
    sessionUnits = [
      {
        config: schedulingUnit,
        scope: { kind: 'lesson', courseId: course.id, lessonId, linkedCardIds },
        examDateContext,
      },
    ];
    if (!standaloneSimple) {
      result.ratchetCourseId = course.id;
      result.ratchetLessonId = lessonId;
      result.lessonExposureId = lessonId;
    }
    result.unitDisplayName = lesson.name;
    firstStudyLessonId = standaloneSimple ? undefined : lessonId;
    firstStudyLessonName = lesson.name;
  } else if (courseId) {
    const canReusePreloaded =
      !standaloneSimple &&
      !plannedRevision &&
      preloadedCourseSource !== undefined &&
      preloadedCourseSource.course.id === courseId;
    const course = canReusePreloaded ? preloadedCourseSource.course : await getCourse(courseId);
    if (!course) {
      return { redirect: '/' };
    }
    const poolRequest = {
      standaloneSimple,
      requestScopeLessonIds,
      requestSpecificationPointId,
      practiceNodeKeyParam,
      requestAssessmentId,
      filterParams,
      examPractice,
      catchUpPractice,
    };
    const source: CourseSessionSource & { reviewActivity?: ReviewActivity } = canReusePreloaded
      ? preloadedCourseSource.source
      : await loadCourseSessionSource(courseId, standaloneSimple, plannedRevision);
    const { allCards, courseLinks, courseExposures } = source;
    const selection = resolveCourseSessionSelection(course, source, poolRequest);
    const { practiceNode, selectedAssessment } = selection;
    if (requestAssessmentId && !selectedAssessment) {
      return { redirect: `/course/${courseId}` };
    }
    let activeRevisionPlan: RevisionPlan | null = null;
    if (plannedRevision && requestPlanId && requestWindowId && selectedAssessment) {
      const refreshed = await refreshRevisionPlan(
        requestPlanId,
        projectionForFsrs7(course.fsrsParameters),
      );
      if (
        refreshed.assessmentId !== selectedAssessment.id ||
        refreshed.courseId !== course.id ||
        !refreshed.windows.some((window) => window.id === requestWindowId)
      ) {
        throw new Error('The revision plan does not match this assessment window.');
      }
      activeRevisionPlan = await startRevisionWindow(requestPlanId, requestWindowId);
      const activeWindow = activeRevisionPlan.windows.find(
        (window) => window.id === requestWindowId,
      );
      result.revisionPlan = activeRevisionPlan;
      result.revisionInitialRevision = activeRevisionPlan.revision;
      result.revisionWindowStartedAt = activeWindow?.startedAt ?? Date.now();
      const budgetSeconds = (activeWindow?.budgetMinutes ?? 0) * 60;
      result.revisionWindowBudgetSeconds = budgetSeconds;
      result.revisionSecondsRemaining = Math.max(
        0,
        budgetSeconds - (Date.now() - result.revisionWindowStartedAt) / 1000,
      );
      result.revisionNextWindowDay = activeRevisionPlan.windows.find(
        (window) => window.status === 'scheduled' && window.id !== requestWindowId,
      )?.day;
    }
    const prepared: ReturnType<typeof prepareCourseSessionPool> & { scopeTitle?: string } =
      requestSpecificationPointId === undefined
        ? prepareCourseSessionPool(course, source, selection, poolRequest, activeRevisionPlan)
        : (await import('./specificationSessionPool')).prepareSpecificationSessionPool(
            course,
            source,
            selection,
            { ...poolRequest, requestSpecificationPointId },
            activeRevisionPlan,
          );
    const chosen = requestCardIds && new Set(requestCardIds);
    cards = chosen ? prepared.cards.filter((card) => chosen.has(card.id)) : prepared.cards;
    const { examDateContext } = prepared;
    const schedulingUnit = (await getSchedulingUnit(course.id)) ?? course;
    const practiceConfig: SessionSchedulingConfig = {
      ...schedulingUnit,
      // Catch-up is admitted by its adaptive pacing policy. Reapplying the fixed
      // course cap here would silently undo acceleration near an exam.
      newCardsPerDay:
        course.learnFirst === false && !catchUpPractice ? schedulingUnit.newCardsPerDay : undefined,
    };
    if (course.learnFirst === false && !catchUpPractice && !plannedRevision && !standaloneSimple) {
      const activity =
        Math.floor(practiceConfig.newCardsPerDay ?? 0) > 0
          ? (source.reviewActivity ?? (await readReviewActivity(allCards)))
          : undefined;
      cards = studyPool(cards, practiceConfig, Date.now(), activity, allCards, examDateContext);
    }
    units = [course];
    sessionUnits = [
      {
        config: practiceConfig,
        scope: { kind: 'course', courseId },
        examDateContext,
      },
    ];
    if (!standaloneSimple) result.ratchetCourseId = course.id;
    result.unitDisplayName = prepared.scopeTitle ?? selectedAssessment?.name ?? course.name;
    // The milestone is measured against the node's fixed lesson prefix, exactly as
    // the study-flow snapshot checks it; the wider live pool above is only what is
    // studied. Without a prefix there is no safe fingerprint, so nothing is recorded.
    if (practiceNodeKeyParam && requestMilestoneLessonIds) {
      const milestoneScope = practiceCardScope(
        allCards,
        courseLinks,
        courseExposures,
        {
          reachedLessonIds: new Set(requestMilestoneLessonIds),
          practiceNode,
          requireExposure: course.learnFirst !== false,
        },
        Date.now(),
        course.leechThreshold,
      );
      result.practiceSession = {
        nodeKey: practiceNodeKeyParam,
        courseId,
        scopeVersion: practiceScopeVersion(milestoneScope),
        scopeCards: milestoneScope,
        course,
        examDateContext,
      };
    }
  } else {
    return { redirect: '/' };
  }
  return { ...result, units, sessionUnits, cards, firstStudyLessonId, firstStudyLessonName };
}
