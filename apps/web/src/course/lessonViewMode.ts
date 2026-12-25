// Resolution logic for LessonView's study/edit mode, plus the single gate
// that decides whether edit mode is available at all. Every course carries
// its own explicit lessonViewMode (see Course.lessonViewMode, db/types.ts);
// the 'study' fallback here only covers courses that predate the field
// (e.g. an old backup restored later) — see the one-shot migration in App.tsx
// that stamps every existing course with the (now-removed) global default's
// last value on first run after this change.

import type { Course } from '@lacuna/core/db/types';
import type { LessonViewMode } from '../state/lessonViewMode';

/**
 * Whether editing lessons (notes/cards CRUD) is available for this course at
 * all. Returns false iff the course is a distributed copy the student has not
 * detached from (`course.distributedCopy?.locked === true`). An absent
 * `distributedCopy` (locally authored courses) or a detached copy
 * (`locked: false`) both remain editable. Every call site that decides whether
 * edit mode is available (LessonView, settings toggles, anywhere else) should
 * go through this gate rather than reading locking fields directly.
 */
export function canEditLessons(course: Pick<Course, 'distributedCopy'>): boolean {
  return course.distributedCopy?.locked !== true;
}

/**
 * Resolve the effective study/edit mode for a course. Forced to 'study' when
 * canEditLessons() returns false, regardless of the course's own setting.
 * Falls back to 'study' for courses without an explicit lessonViewMode
 * (e.g. an old backup restored after this field became mandatory).
 */
export function resolveLessonViewMode(
  course: Pick<Course, 'distributedCopy' | 'lessonViewMode'>,
): LessonViewMode {
  if (!canEditLessons(course)) return 'study';
  return course.lessonViewMode ?? 'study';
}

/** Whether course-path lesson nodes should expose authoring and reordering controls. */
export function isLessonAuthoringMode(
  course: Pick<Course, 'distributedCopy' | 'lessonViewMode'>,
): boolean {
  return resolveLessonViewMode(course) === 'edit';
}
