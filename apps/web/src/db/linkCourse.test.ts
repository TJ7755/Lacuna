import 'fake-indexeddb/auto';
import { beforeEach, expect, it } from 'vitest';
import { db } from './schema';
import { detachCourse } from './coursePublication';
import { importLineageFirstTime } from './mergeImport';
import { coursePayload, lessonOne, questionPayloadV4 } from './mergeImport.testFixtures';
import { linkCourse, previewCourseLink } from './linkCourse';
import type { CourseFile } from './courseFile';
import { recordTombstone } from './mutationStamp';
import { createNote } from './noteRepository';
import { deleteLesson } from './lessonRepository';
import { acceptAllMergeReview } from './mergeReview';

const shareId = 'a'.repeat(32);
const source = (payload = coursePayload({ lessons: [lessonOne()] })): CourseFile => ({
  format: 'lacuna-course',
  version: 1,
  payload,
  assets: [],
});

beforeEach(async () => {
  await db.delete();
  await db.open();
});

it('links the same course, queues an edited card as a conflict and keeps study progress', async () => {
  const { course } = await importLineageFirstTime(source().payload);
  await detachCourse(course.id);
  await db.cards.update('card-1', { back: 'Local answer', reps: 9 });
  const latest = lessonOne();
  latest.cards[0].b = 'Published answer';
  const file = source(coursePayload({ rv: 2, lessons: [latest] }));
  const preview = await previewCourseLink(course.id, file, shareId);
  expect(preview.conflicts).toBe(1);
  expect((await db.courses.get(course.id))?.distributedCopy).toBeUndefined();
  await expect(linkCourse(course.id, file, shareId, preview.fingerprint)).resolves.toMatchObject({
    queuedForReview: true,
  });
  expect(await db.cards.get('card-1')).toMatchObject({ back: 'Local answer', reps: 9 });
  expect(await db.courses.get(course.id)).toMatchObject({
    distributedCopy: { shareId, revision: 2, autoAcceptUpdates: false },
  });
  expect(await db.courses.count()).toBe(1);
  expect(await db.pendingMergeReviews.where('courseId').equals(course.id).count()).toBe(1);
});

it('relinks without a conflict when a saved optional answer field is absent from JSON', async () => {
  const original = lessonOne();
  const payload = {
    v: 1,
    kind: 'numeric',
    answer: { kind: 'exact', value: '2' },
  } as const;
  original.cards[0].p = payload;
  const file = source(coursePayload({ lessons: [original] }));
  const { course } = await importLineageFirstTime(file.payload);
  await detachCourse(course.id);
  await db.cards.update('card-1', { payload: { ...payload, fixtures: undefined }, reps: 7 });

  const preview = await previewCourseLink(course.id, file, shareId);
  expect(preview).toMatchObject({ conflicts: 0, changes: 0 });
  await expect(linkCourse(course.id, file, shareId, preview.fingerprint)).resolves.toMatchObject({
    queuedForReview: false,
  });
  expect(await db.cards.get('card-1')).toMatchObject({ payload, reps: 7 });
});

it('can recover a legacy detach from stable item identities and clears the old deletion receipt', async () => {
  const payload = questionPayloadV4();
  const file = source(payload);
  const { course } = await importLineageFirstTime(file.payload);
  const questionSet = await db.questionSets.get('set-quadratics');
  expect(questionSet).toBeDefined();
  await db.transaction('rw', [db.courses, db.lineageIdMappings, db.tombstones], async (tx) => {
    await db.courses.update(course.id, { distributedCopy: undefined });
    await db.lineageIdMappings.delete(payload.li!);
    await recordTombstone(tx, 'lineageIdMappings', payload.li!);
  });
  const preview = await previewCourseLink(course.id, file, shareId);
  await linkCourse(course.id, file, shareId, preview.fingerprint);
  expect(await db.tombstones.get(['lineageIdMappings', payload.li!])).toBeUndefined();
  expect(await db.lineageIdMappings.get(payload.li!)).toMatchObject({ courseId: course.id });
  expect(await db.questionSets.get('set-quadratics')).toEqual(questionSet);
});

it('keeps a lesson with a local note and a studied card when the publisher removes the lesson', async () => {
  const { course } = await importLineageFirstTime(source().payload);
  await detachCourse(course.id);
  const localNote = await createNote('lesson-1', 'My summary', 'A note written while detached.');
  await db.cards.update('card-1', { reps: 9 });
  const file = source(coursePayload({ rv: 2, lessons: [] }));
  const preview = await previewCourseLink(course.id, file, shareId);
  await linkCourse(course.id, file, shareId, preview.fingerprint);
  const review = await db.pendingMergeReviews.where('courseId').equals(course.id).first();
  if (review) await acceptAllMergeReview(review.id);
  expect(await db.lessons.get('lesson-1')).toBeDefined();
  expect(await db.notes.get(localNote.id)).toMatchObject({ name: 'My summary' });
  expect(await db.cards.get('card-1')).toMatchObject({ reps: 9 });
});

it('creates follow-up lessons without restoring a prerequisite deleted while detached', async () => {
  const { course } = await importLineageFirstTime(source().payload);
  await detachCourse(course.id);
  await deleteLesson('lesson-1');
  const file = source(
    coursePayload({
      rv: 2,
      lessons: [
        lessonOne(),
        { i: 'follow-up', n: 'Follow-up', pr: ['lesson-1'], notes: [], cards: [] },
      ],
    }),
  );
  const preview = await previewCourseLink(course.id, file, shareId);
  expect(preview.additions).toBe(1);
  await linkCourse(course.id, file, shareId, preview.fingerprint);
  expect(await db.lessons.get('lesson-1')).toBeUndefined();
  expect(await db.lessons.get('follow-up')).toMatchObject({ prerequisiteLessonIds: [] });
});

it('leaves content in its current lesson when an incoming move points to a deleted lesson', async () => {
  const original = lessonOne();
  const second = lessonOne({ i: 'lesson-2', n: 'Cell division', cards: [], notes: [] });
  const { course } = await importLineageFirstTime(coursePayload({ lessons: [original, second] }));
  await detachCourse(course.id);
  await deleteLesson('lesson-2');
  // Exercise a clean note move and a card move that would otherwise be a conflict.
  await db.cards.update('card-1', { back: 'Local answer', reps: 5 });
  const file = source(
    coursePayload({
      rv: 2,
      lessons: [
        { ...original, d: 'Revised description', cards: [], notes: [] },
        { ...second, cards: original.cards, notes: original.notes },
      ],
    }),
  );
  const preview = await previewCourseLink(course.id, file, shareId);
  expect(preview.conflicts).toBe(0);
  await linkCourse(course.id, file, shareId, preview.fingerprint);
  const review = await db.pendingMergeReviews.where('courseId').equals(course.id).first();
  expect(review).toBeDefined();
  await acceptAllMergeReview(review!.id);
  expect(await db.notes.get('note-1')).toMatchObject({ lessonId: 'lesson-1' });
  expect(await db.cards.get('card-1')).toMatchObject({
    primaryLessonId: 'lesson-1',
    back: 'Local answer',
    reps: 5,
  });
  expect(await db.lessons.get('lesson-2')).toBeUndefined();
});
