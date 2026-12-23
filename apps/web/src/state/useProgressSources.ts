import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import type { ProgressSource } from '../course/progressCards';
import { readReviewActivity } from '../db/reviewActivityRead';
import { db } from '../db/schema';
import type { Card, Course } from '@lacuna/core/db/types';

/** What the Progress chart reads for each of these courses, once it has all loaded. */
export function useProgressSources(
  courses: readonly Course[],
  cards: readonly Card[],
): ProgressSource[] | undefined {
  const records = useLiveQuery(async () => {
    const [lessons, assessments, links, concepts, activity] = await Promise.all([
      db.lessons.toArray(),
      db.courseAssessments.toArray(),
      db.lessonCards.toArray(),
      db.concepts.toArray(),
      readReviewActivity(cards),
    ]);
    return { lessons, assessments, links, concepts, activity };
  }, [cards]);
  return useMemo(
    () =>
      records &&
      courses.map((course) => {
        const own = <T extends { courseId?: string | null }>(rows: readonly T[]) =>
          rows.filter((row) => row.courseId === course.id);
        const lessons = own(records.lessons);
        const ids = new Set(lessons.map((lesson) => lesson.id));
        return {
          course,
          lessons,
          cards: own(cards),
          assessments: own(records.assessments),
          links: records.links.filter((link) => ids.has(link.lessonId)),
          concepts: own(records.concepts),
          activity: records.activity,
        };
      }),
    [records, courses, cards],
  );
}
