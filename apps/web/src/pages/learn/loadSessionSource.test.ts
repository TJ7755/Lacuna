import 'fake-indexeddb/auto';
import { beforeEach, expect, it, vi, type MockInstance } from 'vitest';
import { MS_PER_DAY } from '@lacuna/core/fsrs/params';
import { deleteLesson } from '../../db/lessonDeletion';
import {
  createCourse,
  createCourseAssessment,
  createLesson,
  createLessonCard,
  upsertLessonCardExposure,
} from '../../db/repository';
import { db } from '../../db/schema';
import { loadSessionSource, type SessionSourceRequest } from './loadSessionSource';

const base: SessionSourceRequest = {
  lessonId: undefined,
  courseId: undefined,
  standaloneSimple: false,
  requestScopeLessonIds: undefined,
  requestSpecificationPointId: undefined,
  practiceNodeKeyParam: null,
  requestAssessmentId: undefined,
  filterParams: [],
  examPractice: false,
  catchUpPractice: false,
  plannedRevision: false,
  requestPlanId: undefined,
  requestWindowId: undefined,
  requestMilestoneLessonIds: undefined,
};

beforeEach(async () => {
  await db.transaction('rw', db.tables, () => Promise.all(db.tables.map((table) => table.clear())));
  localStorage.clear();
});

async function courseWithPapers() {
  const now = Date.now();
  const course = await createCourse('Biology', { examDate: now + 30 * MS_PER_DAY });
  const kept = await createLesson(course.id, 'Kept');
  const deleted = await createLesson(course.id, 'Deleted');
  const card = await createLessonCard(course.id, kept.id, 'front_back', 'Question', 'Answer');
  await upsertLessonCardExposure(kept.id, card.id, now);
  const later = await createCourseAssessment(course.id, 'Later', now + 20 * MS_PER_DAY, {
    afterLessonId: deleted.id,
  });
  const sooner = await createCourseAssessment(course.id, 'Sooner', now + 10 * MS_PER_DAY, {
    afterLessonId: deleted.id,
  });
  return { course, kept, deleted, card, later, sooner };
}

it.each(['lesson', 'course'] as const)(
  'orders assessments by exam date in a %s session',
  async (kind) => {
    const { course, kept, later, sooner } = await courseWithPapers();
    const loaded = await loadSessionSource({
      ...base,
      ...(kind === 'lesson' ? { lessonId: kept.id } : { courseId: course.id }),
    });
    if ('redirect' in loaded) throw new Error('Expected a session.');
    const dated = loaded.sessionUnits[0].examDateContext?.courseAssessments ?? [];
    expect(dated.slice(0, 2).map(({ id }) => id)).toEqual([sooner.id, later.id]);
    expect(dated).toHaveLength(3);
  },
);

it.each(['lesson', 'course'] as const)(
  'keeps assessments anchored when a lesson is deleted during a %s session load',
  async (kind) => {
    const { course, kept, deleted } = await courseWithPapers();
    // Hold back the result of the first read transaction, which carries the course and its
    // assessments, until the deletion commits. Lessons requested only afterwards would no
    // longer include the one these assessments are anchored to.
    const transaction = db.transaction.bind(db) as (...args: unknown[]) => Promise<unknown>;
    const spy = vi.spyOn(db, 'transaction') as unknown as MockInstance<typeof transaction>;
    spy.mockImplementationOnce(async (...args) => {
      const read = await transaction(...args);
      await deleteLesson(deleted.id);
      return read;
    });
    try {
      const loaded = await loadSessionSource({
        ...base,
        ...(kind === 'lesson' ? { lessonId: kept.id } : { courseId: course.id }),
      });
      if ('redirect' in loaded) throw new Error('Expected a session.');
      const context = loaded.sessionUnits[0].examDateContext!;
      const anchors = context.courseAssessments.flatMap(({ afterLessonId }) => afterLessonId ?? []);
      expect(anchors).not.toHaveLength(0);
      expect(anchors.filter((id) => !context.lessonsById.has(id))).toEqual([]);
    } finally {
      spy.mockRestore();
    }
    expect(await db.lessons.get(deleted.id)).toBeUndefined();
  },
);

it('redirects when the course is missing, before checking its final assessment', async () => {
  const { course, kept } = await courseWithPapers();
  await db.courses.delete(course.id);
  await db.courseAssessments.clear();
  expect(await loadSessionSource({ ...base, lessonId: kept.id })).toEqual({ redirect: '/' });
  expect(await loadSessionSource({ ...base, courseId: course.id })).toEqual({ redirect: '/' });
});

it('rejects a course without exactly one final assessment before redirecting for a missing paper', async () => {
  const { course, kept } = await courseWithPapers();
  await db.courseAssessments.where('courseId').equals(course.id).delete();
  const message = 'must have exactly one final assessment; found 0';
  await expect(loadSessionSource({ ...base, lessonId: kept.id })).rejects.toThrow(message);
  await expect(
    loadSessionSource({ ...base, courseId: course.id, requestAssessmentId: 'missing' }),
  ).rejects.toThrow(message);
});
