import { useLiveQuery } from 'dexie-react-hooks';
import { finalAssessmentForCourse, hydrateCourse } from '../db/assessmentMigration';
import { readReviewActivity } from '../db/reviewActivityRead';
import { db } from '../db/schema';
import type { Card, Course, CourseAssessment, Lesson, LessonCardLink } from '@lacuna/core/db/types';
import type { ReviewActivity } from '@lacuna/core/fsrs/heatmap';
import type { Concept } from '@lacuna/core/questions/types';

/** The records behind the Progress report, without the Path's practice and question data. */
export interface CourseProgressRecords {
  course: Course | null;
  lessons: Lesson[];
  cards: Card[];
  assessments: CourseAssessment[];
  links: LessonCardLink[];
  concepts: Concept[];
  activity?: ReviewActivity;
}

const missing: CourseProgressRecords = {
  course: null,
  lessons: [],
  cards: [],
  assessments: [],
  links: [],
  concepts: [],
};

async function readCourseProgressRecords(
  courseId: string | undefined,
): Promise<CourseProgressRecords> {
  if (!courseId) return missing;
  const [courseRecord, assessments] = await db.transaction(
    'r',
    [db.courses, db.courseAssessments],
    () =>
      Promise.all([
        db.courses.get(courseId),
        db.courseAssessments.where('courseId').equals(courseId).toArray(),
      ]),
  );
  if (!courseRecord) return missing;
  const [lessons, cards, concepts] = await Promise.all([
    db.lessons.where('courseId').equals(courseId).sortBy('orderIndex'),
    db.cards.where('courseId').equals(courseId).toArray(),
    db.concepts.where('courseId').equals(courseId).toArray(),
  ]);
  const lessonIds = lessons.map((lesson) => lesson.id);
  const [activity, links] = await Promise.all([
    readReviewActivity(cards),
    lessonIds.length > 0 ? db.lessonCards.where('lessonId').anyOf(lessonIds).toArray() : [],
  ]);
  return {
    course: hydrateCourse(courseRecord, finalAssessmentForCourse(courseId, assessments)),
    lessons,
    cards,
    assessments,
    links,
    concepts,
    activity,
  };
}

export function useCourseProgressRecords(
  courseId: string | undefined,
): CourseProgressRecords | undefined {
  return useLiveQuery(() => readCourseProgressRecords(courseId), [courseId]);
}
