import type { Card, CourseAssessment, LessonCardLink } from '@lacuna/core/db/types';
import { lessonCardMembershipForLessons } from '@lacuna/core/course/lessonMembership';

/** The lessons after choosing one, or everything up to it. An exam always keeps at least one. */
export function lessonsAfter(
  order: readonly string[],
  chosen: ReadonlySet<string>,
  lessonId: string,
  upTo: boolean,
): Set<string> | null {
  const next = upTo ? new Set(order.slice(0, order.indexOf(lessonId) + 1)) : new Set(chosen);
  if (!upTo && !next.delete(lessonId)) next.add(lessonId);
  return next.size ? next : null;
}

/** What an exam followed before its lessons were chosen by hand, so putting them back restores it. */
export interface CoverageBefore {
  /** The lessons "everything so far" meant, when it was following the course. */
  following?: readonly string[];
  excludedCardIds: readonly string[];
}

/** The change that makes an exam cover exactly these lessons. */
export function coverageChanges(
  lessons: ReadonlySet<string>,
  order: readonly string[],
  before: CoverageBefore,
  cards: Card[],
  links: LessonCardLink[],
): Partial<CourseAssessment> {
  const held = new Set(lessonCardMembershipForLessons(lessons, cards, links).map(({ id }) => id));
  const excludedCardIds = before.excludedCardIds.filter((id) => held.has(id));
  const { following } = before;
  const whole = following?.length === lessons.size && following.every((id) => lessons.has(id));
  return {
    excludedCardIds,
    specificationPaperId: undefined,
    specificationPointIds: undefined,
    ...(whole
      ? { coverageMode: 'prefix' as const, lessonIds: undefined }
      : { coverageMode: 'custom' as const, lessonIds: order.filter((id) => lessons.has(id)) }),
  };
}

/** A name no exam of this course has yet. */
export function newExamName(exams: readonly Pick<CourseAssessment, 'name'>[]): string {
  const names = new Set(exams.map(({ name }) => name));
  let name = 'New exam';
  for (let count = 2; names.has(name); count++) name = `New exam ${count}`;
  return name;
}
