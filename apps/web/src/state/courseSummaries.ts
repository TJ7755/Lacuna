import type { Concept } from '@lacuna/core/questions/types';
import {
  coreCourseCards,
  lessonCardMembershipByLesson,
} from '@lacuna/core/course/lessonMembership';
import type {
  Card,
  Course,
  CourseAssessment,
  Lesson,
  LessonCardLink,
  LessonCardExposure,
  LessonCompletion,
} from '@lacuna/core/db/types';
import { progressValue } from '@lacuna/core/fsrs/objective';
import { makeExamDateContext } from '@lacuna/core/fsrs/examDate';
import { availableCards, dueReviewPool, examPracticePool } from '@lacuna/core/fsrs/eligibility';
import { lessonTaught } from '../course/unlock';
import { startOfDay } from '@lacuna/core/utils/datetime';
import { cardReviewTimestamps, type ReviewActivity } from '@lacuna/core/fsrs/heatmap';

export interface CourseSummary {
  /** Count of non-extension lessons in the course. */
  lessonCount: number;
  /** Count of core cards (extension-lesson cards excluded). */
  cardCount: number;
  /** Objective-aware progress (0..1): mean predicted R, or fraction secured. */
  mastery: number | null;
  /** Number of core cards that have never been reviewed. */
  unreviewed: number;
  /** Available scheduled reviews due now across the whole course. */
  eligible: number;
  /** Optional practice below a future exam target, separate from the due count. */
  examPracticeEligible: number;
  /** Number of core lessons whose material has been taught. */
  completedLessonCount: number;
  /** Number of core cards reviewed at least once. */
  reviewedCardCount: number;
  /** Unique core cards with at least one review today in the course time zone. */
  reviewedTodayCount: number;
}

export interface CourseSummaryProgress {
  links: LessonCardLink[];
  exposures: LessonCardExposure[];
  completions: LessonCompletion[];
}

const EMPTY_SUMMARY_PROGRESS: CourseSummaryProgress = {
  links: [],
  exposures: [],
  completions: [],
};

/**
 * Per-course summary statistics for dashboard and course-header surfaces.
 * Extension-lesson cards are excluded from progress figures; review pools include
 * the whole course. Cards with a null or missing primaryLessonId are included.
 * Iterating the supplied courses keeps cards from deleted courses out of the result.
 *
 * Pure — accepts only already-loaded arrays so it can be reused by combined hooks
 * and called in tests without a database. Exam dates are optional for backwards-
 * compatible callers; lesson overrides still apply when lessons provide them.
 */
export function computeCourseSummaries(
  courses: Course[],
  lessons: Lesson[],
  cards: Card[],
  assessments: CourseAssessment[] = [],
  now: number = Date.now(),
  progress: CourseSummaryProgress = EMPTY_SUMMARY_PROGRESS,
  activity?: ReviewActivity,
  concepts: readonly Concept[] = [],
): Record<string, CourseSummary> {
  // Build a set of lesson ids that are extensions, for O(1) exclusion.
  const extensionLessonIds = new Set(lessons.filter((l) => l.isExtension).map((l) => l.id));

  const cardsByCourse: Record<string, Card[]> = {};
  for (const card of cards) {
    if (card.courseId) (cardsByCourse[card.courseId] ??= []).push(card);
  }

  const lessonsByCourse: Record<string, Lesson[]> = {};
  const lessonToCourse = new Map<string, string>();
  for (const lesson of lessons) {
    (lessonsByCourse[lesson.courseId] ??= []).push(lesson);
    lessonToCourse.set(lesson.id, lesson.courseId);
  }

  const linksByCourse: Record<string, LessonCardLink[]> = {};
  for (const link of progress.links) {
    const courseId = lessonToCourse.get(link.lessonId);
    if (courseId) (linksByCourse[courseId] ??= []).push(link);
  }

  const conceptsByCourse: Record<string, Concept[]> = {};
  for (const concept of concepts) {
    if (concept.courseId) (conceptsByCourse[concept.courseId] ??= []).push(concept);
  }

  const assessmentsByCourse: Record<string, CourseAssessment[]> = {};
  for (const assessment of assessments) {
    (assessmentsByCourse[assessment.courseId] ??= []).push(assessment);
  }

  const exposuresByLesson = new Map<string, LessonCardExposure[]>();
  for (const exposure of progress.exposures) {
    const rows = exposuresByLesson.get(exposure.lessonId);
    if (rows) rows.push(exposure);
    else exposuresByLesson.set(exposure.lessonId, [exposure]);
  }
  const completedLessonIds = new Set(progress.completions.map((row) => row.lessonId));

  const summaries: Record<string, CourseSummary> = {};
  for (const course of courses) {
    const courseCards = cardsByCourse[course.id] ?? [];
    const courseLessons = lessonsByCourse[course.id] ?? [];
    const courseLinks = linksByCourse[course.id] ?? [];
    const coreCards = coreCourseCards(courseCards, extensionLessonIds);
    const available = availableCards(coreCards, now);
    const coreLessons = courseLessons.filter((lesson) => !lesson.isExtension);
    const lessonCards = lessonCardMembershipByLesson(coreLessons, courseCards, courseLinks);
    const completedLessonCount = coreLessons.filter(({ id }) => {
      const members = lessonCards.get(id) ?? [];
      return members.length
        ? lessonTaught(id, members, exposuresByLesson.get(id) ?? [], [])
        : completedLessonIds.has(id);
    }).length;
    const today = startOfDay(now, course.timeZone);
    const examDateContext = makeExamDateContext(
      course,
      courseLessons,
      assessmentsByCourse[course.id] ?? [],
      courseLinks,
      conceptsByCourse[course.id] ?? [],
    );
    summaries[course.id] = {
      lessonCount: coreLessons.length,
      cardCount: coreCards.length,
      mastery: progressValue(available, course, now, examDateContext),
      unreviewed: available.filter((c) => c.lastReviewed === null).length,
      eligible: dueReviewPool(courseCards, course, now).length,
      examPracticeEligible: examPracticePool(courseCards, course, examDateContext, now).length,
      completedLessonCount,
      reviewedCardCount: coreCards.filter((card) => card.lastReviewed !== null).length,
      reviewedTodayCount: coreCards.filter((card) =>
        cardReviewTimestamps(card, activity).some(
          (timestamp) => timestamp >= today && timestamp <= now,
        ),
      ).length,
    };
  }

  return summaries;
}

/**
 * Overlay completed-lesson counts onto existing summaries without recomputing FSRS
 * mastery, due pools or daily review counts when the underlying card set is unchanged.
 */
export function withCourseSummaryCompletions(
  baseSummaries: Record<string, CourseSummary>,
  courses: Course[],
  lessons: Lesson[],
  cards: Card[],
  progress: CourseSummaryProgress,
): Record<string, CourseSummary> {
  const cardsByCourse: Record<string, Card[]> = {};
  for (const card of cards) {
    if (card.courseId) (cardsByCourse[card.courseId] ??= []).push(card);
  }
  const lessonsByCourse: Record<string, Lesson[]> = {};
  for (const lesson of lessons) {
    (lessonsByCourse[lesson.courseId] ??= []).push(lesson);
  }
  const exposuresByLesson = new Map<string, LessonCardExposure[]>();
  for (const exposure of progress.exposures) {
    const rows = exposuresByLesson.get(exposure.lessonId);
    if (rows) rows.push(exposure);
    else exposuresByLesson.set(exposure.lessonId, [exposure]);
  }
  const completedLessonIds = new Set(progress.completions.map((row) => row.lessonId));

  const summaries: Record<string, CourseSummary> = {};
  for (const course of courses) {
    const base = baseSummaries[course.id];
    if (!base) continue;
    const courseCards = cardsByCourse[course.id] ?? [];
    const coreLessons = (lessonsByCourse[course.id] ?? []).filter((lesson) => !lesson.isExtension);
    const lessonCards = lessonCardMembershipByLesson(coreLessons, courseCards, progress.links);
    const completedLessonCount = coreLessons.filter(({ id }) => {
      const members = lessonCards.get(id) ?? [];
      return members.length
        ? lessonTaught(id, members, exposuresByLesson.get(id) ?? [], [])
        : completedLessonIds.has(id);
    }).length;
    summaries[course.id] =
      completedLessonCount === base.completedLessonCount ? base : { ...base, completedLessonCount };
  }
  return summaries;
}
