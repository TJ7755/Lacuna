import { courseLessonOrderPreference } from '@lacuna/core/course/lessonOrder';
import { availableCards } from '@lacuna/core/fsrs/eligibility';
import { loadSimpleSession, type SimpleSessionScope } from './simpleSessionPersistence';
import { lessonCardMembership } from '@lacuna/core/course/lessonMembership';
import { db } from '../../db/schema';
import { getCourseWithAssessments } from '../../db/read';
import { hydrateCardsWithHistory } from '../../db/reviewHistoryRead';
import type { Card, Course, Lesson, RevisionPlan } from '@lacuna/core/db/types';
import type { SessionCardOutcome } from '../../course/sessionSummary';
import type { CardFilter } from '@lacuna/core/db/search';
import { isLessonUnlocked, lessonEffectiveReleaseDates } from '../../course/path';
import { catchUpPracticePool } from '../../course/catchUpPractice';
import { earlierCourseLessonIds } from '../../course/courseEntry';
import { assessmentPracticePool } from '../../course/assessmentPractice';
import { resolveAssessmentCoverage } from '@lacuna/core/course/assessmentCoverage';
import {
  dueReviewPool,
  eligiblePracticePool,
  examPracticePool,
  practiceCardScope,
} from '../../course/studyPools';
import { makeExamDateContext } from '@lacuna/core/fsrs/examDate';
export interface CoursePoolRequest {
  standaloneSimple: boolean;
  requestScopeLessonIds: string[] | undefined;
  practiceNodeKeyParam: string | null;
  requestAssessmentId: string | undefined;
  filterParams: CardFilter[];
  examPractice: boolean;
  catchUpPractice: boolean;
}

/**
 * Load the course and its curricular evidence once, or null if the course does not exist.
 * Assessments are read alongside lessons, never before them: a lesson deletion between the
 * two would leave assessments anchored to a missing lesson. Optional passes deliberately
 * skip practice reads.
 */
export async function loadCourseSessionSource(
  courseId: string,
  standaloneSimple: boolean,
  includeHistory = false,
) {
  const [rawAllCards, courseLessons, courseRead, manualNodes, concepts] = await Promise.all([
    db.cards.where('courseId').equals(courseId).toArray(),
    db.lessons.where('courseId').equals(courseId).sortBy('orderIndex'),
    getCourseWithAssessments(courseId),
    standaloneSimple ? [] : db.practiceNodes.where('courseId').equals(courseId).toArray(),
    db.concepts.where('courseId').equals(courseId).toArray(),
  ]);
  if (!courseRead) return null;
  const { course, assessments: examDates } = courseRead;
  const allCards = includeHistory ? await hydrateCardsWithHistory(rawAllCards) : rawAllCards;
  const courseLessonIds = courseLessons.map((lesson) => lesson.id);
  const [courseLinks, courseExposures] = await Promise.all([
    (!standaloneSimple ||
      examDates.some((assessment) => assessment.coverageMode === 'specification')) &&
    courseLessonIds.length > 0
      ? db.lessonCards.where('lessonId').anyOf(courseLessonIds).toArray()
      : [],
    !standaloneSimple && courseLessonIds.length > 0
      ? db.lessonCardExposures.where('lessonId').anyOf(courseLessonIds).toArray()
      : [],
  ]);
  return {
    course,
    source: {
      allCards,
      courseLessons,
      examDates,
      manualNodes,
      courseLinks,
      courseExposures,
      concepts,
    },
  };
}

export type CourseSessionSource = NonNullable<
  Awaited<ReturnType<typeof loadCourseSessionSource>>
>['source'];

export function resolveCourseSessionSelection(
  course: Course,
  source: CourseSessionSource,
  {
    standaloneSimple,
    requestScopeLessonIds,
    practiceNodeKeyParam,
    requestAssessmentId,
  }: CoursePoolRequest,
) {
  const { courseLessons, examDates, manualNodes } = source;
  const effectiveDates = standaloneSimple
    ? new Map<string, number>()
    : lessonEffectiveReleaseDates(course, courseLessons);
  const reachedLessonIds: Set<string> = standaloneSimple
    ? new Set<string>()
    : requestScopeLessonIds
      ? new Set<string>(requestScopeLessonIds)
      : new Set(
          courseLessons
            .filter((lesson) => isLessonUnlocked(course, lesson, effectiveDates, courseLessons))
            .map((lesson) => lesson.id),
        );
  const practiceNode = practiceNodeKeyParam
    ? manualNodes.find((node) => node.id === practiceNodeKeyParam)
    : undefined;
  const selectedAssessment = requestAssessmentId
    ? examDates.find((assessment) => assessment.id === requestAssessmentId)
    : undefined;
  return { reachedLessonIds, practiceNode, selectedAssessment };
}

/** Select the study pool without changing the session's refs or starting a revision window. */
export function prepareCourseSessionPool(
  course: Course,
  source: CourseSessionSource,
  selection: ReturnType<typeof resolveCourseSessionSelection>,
  {
    standaloneSimple,
    practiceNodeKeyParam,
    filterParams,
    examPractice,
    catchUpPractice,
  }: CoursePoolRequest,
  activeRevisionPlan: RevisionPlan | null,
) {
  const {
    allCards,
    courseLessons,
    examDates,
    manualNodes,
    courseLinks,
    courseExposures,
    concepts,
  } = source;
  const { reachedLessonIds, practiceNode, selectedAssessment } = selection;
  // Optional passes need scheduling context, but no curricular eligibility planning.
  const dueReview = !selectedAssessment && !practiceNodeKeyParam && filterParams.includes('due');
  const fullScope =
    standaloneSimple || dueReview || examPractice
      ? allCards
      : selectedAssessment
        ? resolveAssessmentCoverage(
            selectedAssessment,
            courseLessons,
            allCards,
            courseLinks,
            courseLessonOrderPreference(course),
            { course, concepts },
          ).cards
        : practiceCardScope(
            allCards,
            courseLinks,
            courseExposures,
            {
              reachedLessonIds,
              practiceNode,
              requireExposure: course.learnFirst !== false,
            },
            Date.now(),
            course.leechThreshold,
          );
  const examDateContext = selectedAssessment
    ? {
        courseExamDate: selectedAssessment.examDate,
        lessonsById: new Map<string, Lesson>(),
        courseAssessments: [],
      }
    : makeExamDateContext(course, courseLessons, examDates, courseLinks, concepts);
  const cards = catchUpPractice
    ? catchUpPracticePool(
        allCards,
        course,
        courseLessons,
        courseLinks,
        examDateContext,
        reachedLessonIds,
        Date.now(),
        earlierCourseLessonIds(course, courseLessons, examDates, manualNodes),
        true,
      )
    : standaloneSimple
      ? course.archived
        ? []
        : allCards
      : selectedAssessment
        ? activeRevisionPlan
          ? allCards.filter((card) => activeRevisionPlan.scope.eligibleCardIds.includes(card.id))
          : assessmentPracticePool(selectedAssessment, {
              course,
              concepts,
              assessments: examDates,
              practiceNodes: manualNodes,
              lessons: courseLessons,
              cards: allCards,
              links: courseLinks,
              exposures: courseExposures,
              reachedLessonIds,
            })
        : dueReview
          ? dueReviewPool(fullScope, course)
          : examPractice
            ? examPracticePool(fullScope, course, examDateContext)
            : eligiblePracticePool(fullScope, course, examDateContext);
  return { cards, examDateContext };
}

/** Lesson counterpart of {@link loadCourseSessionSource}, with the same read ordering. */
export async function loadLessonSessionSource(courseId: string, lessonId: string) {
  const [courseLessons, courseRead, allCourseCards, lessonExposures, concepts] = await Promise.all([
    db.lessons.where('courseId').equals(courseId).toArray(),
    getCourseWithAssessments(courseId),
    db.cards.where('courseId').equals(courseId).toArray(),
    db.lessonCardExposures.where('lessonId').equals(lessonId).toArray(),
    db.concepts.where('courseId').equals(courseId).toArray(),
  ]);
  if (!courseRead) return null;
  const { course, assessments: examDates } = courseRead;
  const courseLinks = courseLessons.length
    ? await db.lessonCards
        .where('lessonId')
        .anyOf(courseLessons.map((lesson) => lesson.id))
        .toArray()
    : [];
  const links = courseLinks.filter((link) => link.lessonId === lessonId);
  const linkedCardIds = new Set(links.map((link) => link.cardId));
  const membership = lessonCardMembership(lessonId, allCourseCards, links);
  return {
    course,
    courseLessons,
    examDates,
    links,
    courseLinks,
    concepts,
    allCourseCards,
    lessonExposures,
    linkedCardIds,
    membership,
  };
}

export { availableCards as filterSimpleLearnCardPool };

/** Restore the saved pass without shuffling it again; new passes shuffle exactly once. */
export function prepareSimpleSessionQueue(
  cards: Card[],
  scope: SimpleSessionScope,
  createQueue: (cards: Card[]) => Card[],
) {
  const cardsById = new Map(cards.map((card) => [card.id, card]));
  const resumed = loadSimpleSession(
    scope,
    cards.map((card) => card.id),
  );
  const queue = resumed
    ? resumed.queueCardIds.flatMap((cardId) => {
        const card = cardsById.get(cardId);
        return card ? [card] : [];
      })
    : createQueue(cards);
  return {
    queue,
    introduction: resumed?.introduction,
    mastered: new Set(resumed?.masteredCardIds ?? []),
    wrong: new Set(
      [...(resumed?.outcomes ?? [])]
        .filter(([, outcome]) => outcome === 'wrong')
        .map(([cardId]) => cardId),
    ),
    events: resumed?.events ?? [],
    recitations: resumed?.recitations ?? new Map<string, unknown>(),
    outcomes: resumed?.outcomes ?? new Map<string, SessionCardOutcome>(),
  };
}
