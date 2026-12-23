import 'fake-indexeddb/auto';
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { createCourse, createCourseCard } from '../db/repository';
import { createLesson } from '../db/lessonRepository';
import { db } from '../db/schema';
import { createConcept } from '../questions/repository';
import { createQuestionSet } from '../questions/questionSetRepository';
import { useCoursePathRecords, useCourseStudyFlowRecords } from './useCourseStudyFlowRecords';
import { reviewHistoryEntryForCard } from '@lacuna/core/db/reviewHistory';
import type { ReviewLog } from '@lacuna/core/db/types';

beforeEach(async () => {
  await Promise.all(db.tables.map((table) => table.clear()));
});

const review = (timestamp: number, eventId = 'review'): ReviewLog => ({
  eventId,
  timestamp,
  grade: 3,
  responseTimeSec: 4,
  distracted: false,
  stabilityBefore: null,
  stabilityAfter: 2,
  difficultyBefore: null,
  difficultyAfter: 5,
  retrievabilityAtReview: null,
});

it.each([
  ['Path', useCoursePathRecords],
  ['Study', useCourseStudyFlowRecords],
] as const)(
  'scopes %s exposures to its lessons in stable order and observes changes',
  async (_name, useRecords) => {
    const course = await createCourse('Exposure reads');
    const other = await createCourse('Other course');
    const last = await createLesson(course.id, 'First in course', { id: 'lesson-z' });
    const first = await createLesson(course.id, 'Last in course', { id: 'lesson-a' });
    const outside = await createLesson(other.id, 'Outside');
    const card = await createCourseCard(course.id, 'front_back', 'Linked card', 'Answer');
    await db.lessonCardExposures.bulkPut(
      [last, first, outside].map((lesson) => ({
        lessonId: lesson.id,
        cardId: card.id,
        taughtAt: 100,
        updatedAt: 100,
      })),
    );
    const expected = [first, last].map((lesson) => ({
      lessonId: lesson.id,
      cardId: card.id,
      taughtAt: 100,
      updatedAt: 100,
    }));
    const { result, unmount } = renderHook(() => useRecords(course.id));
    try {
      await waitFor(() => expect(result.current?.exposures).toEqual(expected));
      await db.lessonCardExposures.update([first.id, card.id], { taughtAt: 200 });
      await waitFor(() => expect(result.current?.exposures[0].taughtAt).toBe(200));
      await db.lessonCardExposures.delete([last.id, card.id]);
      await waitFor(() => expect(result.current?.exposures).toHaveLength(1));
      expect(result.current?.exposures[0].lessonId).toBe(first.id);
    } finally {
      unmount();
    }
  },
);

it('counts Study reviews towards the daily limit under their historical course', async () => {
  const course = await createCourse('Daily limit', { dailyReviewGoal: 2 });
  const other = await createCourse('Other course');
  const current = await createCourseCard(course.id, 'front_back', 'Current', 'Answer');
  const moved = await createCourseCard(other.id, 'front_back', 'Moved away', 'Answer');
  const now = Date.now();
  await db.reviewHistory.bulkPut([
    { ...reviewHistoryEntryForCard(current, review(now, 'old-owner-1')), courseId: other.id },
    { ...reviewHistoryEntryForCard(current, review(now, 'old-owner-2')), courseId: other.id },
    { ...reviewHistoryEntryForCard(moved, review(now, 'this-owner')), courseId: course.id },
  ]);
  const { result, unmount } = renderHook(() => useCourseStudyFlowRecords(course.id));
  try {
    await waitFor(() => expect(result.current?.reviewsToday).toBe(1));
  } finally {
    unmount();
  }
});

async function courseWithQuestions(withCard: boolean) {
  const course = await createCourse('Biology', { learnFirst: false });
  const concept = await createConcept(course.id, 'Cells');
  if (withCard) await createCourseCard(course.id, 'front_back', 'Cell', 'Unit of life');
  await createQuestionSet({
    id: `set-${course.id}`,
    courseId: course.id,
    title: 'Cell application',
    lessonIds: [],
    assessmentIds: [],
    questions: [
      {
        id: 'question',
        prompt: 'Explain cell structure.',
        parts: [],
        answer: {
          maxMarks: 1,
          response: { kind: 'written' },
          prerequisiteConceptIds: [],
          allocations: [
            {
              id: 'criterion',
              criterion: 'Relates structure to function.',
              maxMarks: 1,
              dimension: 'application',
              targetConceptIds: [concept.id],
            },
          ],
        },
      },
    ],
  });
  return course;
}

it('still plans questions for a course with no cards or lessons so its Study entry remains available', async () => {
  const course = await courseWithQuestions(false);
  const { result, unmount } = renderHook(() => useCoursePathRecords(course.id));
  try {
    await waitFor(() =>
      expect(result.current?.questionPractice?.some((item) => item.availableCount === 1)).toBe(
        true,
      ),
    );
  } finally {
    unmount();
  }
});

it('keeps question planning in the active study conductor for a populated course without scanning reviewHistory', async () => {
  const course = await courseWithQuestions(true);
  const card = (await db.cards.where('courseId').equals(course.id).first())!;
  await db.reviewHistory.add(reviewHistoryEntryForCard(card, review(100)));
  const historyReads = vi.spyOn(db.reviewHistory, 'where');
  const { result, unmount } = renderHook(() => useCourseStudyFlowRecords(course.id));
  try {
    await waitFor(() =>
      expect(result.current?.questionPractice?.some((item) => item.availableCount === 1)).toBe(
        true,
      ),
    );
    expect(historyReads).not.toHaveBeenCalled();
  } finally {
    historyReads.mockRestore();
    unmount();
  }
});

it('reads reviewActivity when direct-FSRS courses enforce a daily new-card cap', async () => {
  const course = await createCourse('Capped direct FSRS', { learnFirst: false, newCardsPerDay: 2 });
  const card = await createCourseCard(course.id, 'front_back', 'Q', 'A');
  const now = Date.now();
  await db.reviewHistory.add(reviewHistoryEntryForCard(card, review(now, 'intro-today')));
  const { result, unmount } = renderHook(() => useCourseStudyFlowRecords(course.id));
  try {
    await waitFor(() => expect(result.current?.reviewActivity?.get(card.id)).toEqual([now]));
  } finally {
    unmount();
  }
});

it('hands off an unchanged course snapshot synchronously across StudySheet to CourseStudyFlow and revalidates on mutation', async () => {
  const course = await createCourse('Chemistry');
  const card = await createCourseCard(course.id, 'front_back', 'Atom', 'Smallest unit');
  const cardReads = vi.spyOn(db.cards, 'where');
  try {
    const sheet = renderHook(() => useCourseStudyFlowRecords(course.id));
    await waitFor(() => expect(sheet.result.current?.cards).toHaveLength(1));
    const readsAfterSheet = cardReads.mock.calls.length;
    sheet.unmount();

    // Mounting CourseStudyFlow immediately after StudySheet reuses the proven-fresh snapshot on frame 1.
    const flow = renderHook(() => useCourseStudyFlowRecords(course.id));
    try {
      expect(flow.result.current?.cards.map((entry) => entry.id)).toEqual([card.id]);
      expect(flow.result.current?.generation).toBe(0);
      expect(cardReads.mock.calls.length).toBe(readsAfterSheet);

      // A database mutation invalidates the retained snapshot and triggers live revalidation.
      await db.cards.update(card.id, { front: 'Updated atom' });
      await waitFor(() => expect(flow.result.current?.cards[0].front).toBe('Updated atom'));
    } finally {
      flow.unmount();
    }
  } finally {
    cardReads.mockRestore();
  }
});

it('does not leak sitting-scoped snapshots back into StudySheet or across midnight', async () => {
  const day = 86_400_000;
  const beforeMidnight = new Date(2027, 5, 1, 23, 59, 0).getTime();
  const afterMidnight = beforeMidnight + 2 * 60_000;
  const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(beforeMidnight);
  try {
    const course = await createCourse('Boundaries');
    await createCourseCard(course.id, 'front_back', 'Q', 'A');

    // A sitting-scoped snapshot (with sittingStartedAt) must not seed StudySheet (undefined).
    const sitting = renderHook(() => useCourseStudyFlowRecords(course.id, 0, true, beforeMidnight));
    await waitFor(() => expect(sitting.result.current?.cards).toHaveLength(1));
    sitting.unmount();

    const sheet = renderHook(() => useCourseStudyFlowRecords(course.id));
    expect(sheet.result.current).toBeUndefined();
    await waitFor(() => expect(sheet.result.current?.cards).toHaveLength(1));
    sheet.unmount();

    // Crossing local midnight invalidates a previously retained StudySheet snapshot.
    nowSpy.mockReturnValue(afterMidnight + day * 0);
    const nextDaySheet = renderHook(() => useCourseStudyFlowRecords(course.id));
    try {
      expect(nextDaySheet.result.current).toBeUndefined();
      await waitFor(() => expect(nextDaySheet.result.current?.cards).toHaveLength(1));
    } finally {
      nextDaySheet.unmount();
    }
  } finally {
    nowSpy.mockRestore();
  }
});
