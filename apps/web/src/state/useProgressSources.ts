import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import type { ProgressSource } from '../course/progressCards';
import { readReviewActivity } from '../db/reviewActivityRead';
import { db } from '../db/schema';
import type { Card, Course, CourseAssessment, Lesson, LessonCardLink } from '@lacuna/core/db/types';
import type { ReviewActivity } from '@lacuna/core/fsrs/heatmap';
import type { Concept } from '@lacuna/core/questions/types';

function groupByCourseId<T extends { courseId?: string | null }>(
  rows: readonly T[],
): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    if (!row.courseId) continue;
    const list = map.get(row.courseId);
    if (list) list.push(row);
    else map.set(row.courseId, [row]);
  }
  return map;
}

function buildSources(
  courses: readonly Course[],
  cards: readonly Card[],
  lessons: readonly Lesson[],
  assessments: readonly CourseAssessment[],
  links: readonly LessonCardLink[],
  concepts: readonly Concept[],
  activity: ReviewActivity,
): ProgressSource[] {
  const lessonsByCourse = groupByCourseId(lessons);
  const cardsByCourse = groupByCourseId(cards);
  const assessmentsByCourse = groupByCourseId(assessments);
  const conceptsByCourse = groupByCourseId(concepts);
  const linksByLesson = new Map<string, LessonCardLink[]>();
  for (let i = 0; i < links.length; i += 1) {
    const link = links[i];
    const list = linksByLesson.get(link.lessonId);
    if (list) list.push(link);
    else linksByLesson.set(link.lessonId, [link]);
  }
  return courses.map((course) => {
    const courseLessons = lessonsByCourse.get(course.id) ?? [];
    const courseLinks: LessonCardLink[] = [];
    for (let i = 0; i < courseLessons.length; i += 1) {
      const lessonLinks = linksByLesson.get(courseLessons[i].id);
      if (lessonLinks) courseLinks.push(...lessonLinks);
    }
    return {
      course,
      lessons: courseLessons,
      cards: cardsByCourse.get(course.id) ?? [],
      assessments: assessmentsByCourse.get(course.id) ?? [],
      links: courseLinks,
      concepts: conceptsByCourse.get(course.id) ?? [],
      activity,
    };
  });
}

interface ProgressShellSnapshot {
  lessons: Lesson[];
  assessments: CourseAssessment[];
  activity: ReviewActivity;
  lessonLinks: LessonCardLink[];
  concepts: Concept[];
  hasAllLinksAndConcepts: boolean;
}

/** What the Progress chart reads for each of these courses, once it has all loaded. */
export function useProgressSources(
  courses: readonly Course[],
  cards: readonly Card[],
  enabled = true,
  shell?: ProgressShellSnapshot,
): ProgressSource[] | undefined {
  const needsShellSupplement = Boolean(
    enabled && shell && !shell.hasAllLinksAndConcepts && courses.length > 0,
  );
  const shellSupplement = useLiveQuery(async () => {
    if (!needsShellSupplement) return undefined;
    const [links, concepts] = await db.transaction('r', [db.lessonCards, db.concepts], () =>
      Promise.all([db.lessonCards.toArray(), db.concepts.toArray()]),
    );
    return { links, concepts };
  }, [needsShellSupplement]);

  const records = useLiveQuery(async () => {
    if (!enabled || shell !== undefined) return undefined;
    if (courses.length === 0) {
      return {
        lessons: [] as Lesson[],
        assessments: [] as CourseAssessment[],
        links: [] as LessonCardLink[],
        concepts: [] as Concept[],
        activity: new Map<string, number[]>(),
      };
    }
    const [lessons, assessments, links, concepts, activity] = await db.transaction(
      'r',
      [db.lessons, db.courseAssessments, db.lessonCards, db.concepts, db.reviewActivity],
      () =>
        Promise.all([
          db.lessons.toArray(),
          db.courseAssessments.toArray(),
          db.lessonCards.toArray(),
          db.concepts.toArray(),
          readReviewActivity(cards),
        ]),
    );
    return { lessons, assessments, links, concepts, activity };
  }, [enabled, shell !== undefined, courses.length, cards]);

  return useMemo(() => {
    if (shell) {
      if (needsShellSupplement && !shellSupplement) return undefined;
      const links = needsShellSupplement ? shellSupplement!.links : shell.lessonLinks;
      const concepts = needsShellSupplement ? shellSupplement!.concepts : shell.concepts;
      return buildSources(
        courses,
        cards,
        shell.lessons,
        shell.assessments,
        links,
        concepts,
        shell.activity,
      );
    }
    return (
      records &&
      buildSources(
        courses,
        cards,
        records.lessons,
        records.assessments,
        records.links,
        records.concepts,
        records.activity,
      )
    );
  }, [shell, needsShellSupplement, shellSupplement, records, courses, cards]);
}
