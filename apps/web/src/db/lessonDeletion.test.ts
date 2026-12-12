import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from './schema';
import {
  createCourse,
  createCourseAssessment,
  createLesson,
  createLessonCard,
  createNote,
  deleteLesson,
  deleteLessons,
  deleteLessonsWithSnapshot,
  createCourseCard,
  createSequence,
  linkCardToLesson,
  recordReview,
  restoreLesson,
  restoreLessons,
  snapshotLesson,
  snapshotLessons,
  updateCourseAssessment,
  updateLesson,
} from './repository';
import { listLessons } from './read';
import { hydrateCardsWithHistory } from './reviewHistoryRead';
import { reviewHistoryEntryIdForEvent } from '@lacuna/core/db/reviewHistory';
import { resolveAssessmentCoverage } from '@lacuna/core/course/assessmentCoverage';
import { createOcclusion, updateOcclusion, cardsForOcclusion } from './occlusionRepository';
import { createQuestionSet } from '../questions/questionSetRepository';
import { createQuestionSetPracticeNode } from './practiceNodeRepository';
import { reset } from './courseRepository.testFixtures';

describe('deleteLesson', () => {
  beforeEach(reset);

  it('leaves all persisted state untouched when the lesson is missing', async () => {
    const course = await createCourse('Existing course');
    const lesson = await createLesson(course.id, 'Existing lesson');
    const before = await Promise.all(db.tables.map((table) => table.toArray()));

    expect(await snapshotLesson('missing')).toBeNull();
    await deleteLesson('missing');

    expect(await Promise.all(db.tables.map((table) => table.toArray()))).toEqual(before);
    expect(await db.lessons.get(lesson.id)).toEqual(lesson);
  });

  it('prunes exclusions that lose custom coverage and restores them on Undo', async () => {
    const course = await createCourse('Exclusion coverage');
    const first = await createLesson(course.id, 'First');
    const remaining = await createLesson(course.id, 'Remaining');
    const moved = await createLessonCard(course.id, first.id, 'front_back', 'Moved', 'Answer');
    const retained = await createLessonCard(
      course.id,
      remaining.id,
      'front_back',
      'Retained',
      'Answer',
    );
    const checkpoint = await createCourseAssessment(course.id, 'Checkpoint', Date.now() + 1, {
      afterLessonId: remaining.id,
      coverageMode: 'custom',
      lessonIds: [first.id, remaining.id],
      excludedCardIds: [moved.id, retained.id],
    });
    const snapshot = (await snapshotLesson(first.id))!;

    await deleteLesson(first.id);

    expect(await db.courseAssessments.get(checkpoint.id)).toMatchObject({
      lessonIds: [remaining.id],
      excludedCardIds: [retained.id],
      needsAuthorConfirmation: true,
    });
    expect(await db.cards.get(moved.id)).toMatchObject({ primaryLessonId: null });

    await restoreLesson(snapshot);

    expect(await db.courseAssessments.get(checkpoint.id)).toEqual(checkpoint);
    expect(await db.cards.get(moved.id)).toMatchObject({ primaryLessonId: first.id });
  });

  it('removes notes and lessonCard links belonging to the lesson', async () => {
    const course = await createCourse('Lesson delete test');
    const lesson = await createLesson(course.id, 'L1');
    await createNote(lesson.id, 'Note A');
    await createNote(lesson.id, 'Note B');

    const card = await createCourseCard(course.id, 'front_back', 'q', 'a');
    await linkCardToLesson(lesson.id, card.id);

    expect(await db.notes.where('lessonId').equals(lesson.id).count()).toBe(2);
    expect(await db.lessonCards.where('lessonId').equals(lesson.id).count()).toBe(1);

    await deleteLesson(lesson.id);

    expect(await db.lessons.get(lesson.id)).toBeUndefined();
    expect(await db.notes.where('lessonId').equals(lesson.id).count()).toBe(0);
    expect(await db.lessonCards.where('lessonId').equals(lesson.id).count()).toBe(0);
  });

  it('removes lesson-scoped session history for the deleted lesson', async () => {
    const course = await createCourse('Lesson history test');
    const lesson = await createLesson(course.id, 'L1');
    const other = await createLesson(course.id, 'L2');
    await db.sessionHistory.add({
      eventId: 'event-lesson',
      timestamp: 1,
      deckId: lesson.id,
      schedulingUnitId: lesson.id,
      averagePredictedRetrievability: 0.5,
    });
    await db.sessionHistory.add({
      eventId: 'event-course',
      timestamp: 2,
      deckId: course.id,
      courseId: course.id,
      averagePredictedRetrievability: 0.5,
    });
    await db.sessionHistory.add({
      eventId: 'event-other',
      timestamp: 3,
      deckId: other.id,
      schedulingUnitId: other.id,
      averagePredictedRetrievability: 0.5,
    });

    await deleteLesson(lesson.id);

    expect(await db.sessionHistory.where('schedulingUnitId').equals(lesson.id).count()).toBe(0);
    expect(await db.sessionHistory.where('courseId').equals(course.id).count()).toBe(1);
    expect(await db.sessionHistory.where('schedulingUnitId').equals(other.id).count()).toBe(1);
  });

  it('moves lesson sequences and generated cards to the course bank', async () => {
    const course = await createCourse('Lesson delete sequence test');
    const lesson = await createLesson(course.id, 'L1');
    const sequence = await createSequence(course.id, lesson.id, 'Sequence', [
      { id: 'item', value: 'Item' },
    ]);
    const lessonDeckId = (await db.cards.where('sequenceItemId').equals('item').first())!
      .schedulingUnitId;

    await deleteLesson(lesson.id);

    const movedSequence = await db.sequences.get(sequence.id);
    const movedCard = await db.cards.where('sequenceItemId').equals('item').first();
    expect(movedSequence?.primaryLessonId).toBeNull();
    expect(movedCard?.primaryLessonId).toBeNull();
    expect(movedCard?.deckId).not.toBe(lessonDeckId);
    expect(await db.schedulingUnits.get(lessonDeckId)).toBeUndefined();
  });

  it('keeps an occlusion editable after its lesson is deleted', async () => {
    const course = await createCourse('Diagram deletion');
    const lesson = await createLesson(course.id, 'Cell structure');
    const region = {
      id: 'label-1',
      role: 'label' as const,
      shape: 'rectangle' as const,
      x: 0.1,
      y: 0.1,
      w: 0.2,
      h: 0.2,
    };
    const diagram = await createOcclusion(course.id, lesson.id, 'Cell', 'diagram-hash', [region]);
    await deleteLesson(lesson.id);
    const moved = (await db.occlusions.get(diagram.id))!;
    await updateOcclusion({ ...moved, regions: [...moved.regions, { ...region, id: 'label-2' }] });
    expect((await db.occlusions.get(diagram.id))?.primaryLessonId).toBeNull();
    const cards = await cardsForOcclusion((await db.occlusions.get(diagram.id))!);
    expect(cards).toHaveLength(2);
    expect(
      cards.every((card) => card.primaryLessonId === null && card.schedulingUnitId === course.id),
    ).toBe(true);
  });

  it('restores every row deleted or rewritten by a lesson deletion', async () => {
    const course = await createCourse('Lesson undo test');
    const lesson = await createLesson(course.id, 'L1');
    const note = await createNote(lesson.id, 'Note', 'Body');
    const diagram = await createOcclusion(course.id, lesson.id, 'Cell', 'diagram-hash', []);
    const card = await createLessonCard(course.id, lesson.id, 'front_back', 'q', 'a');
    const sequence = await createSequence(course.id, lesson.id, 'Sequence', [
      { id: 'item', value: 'Item' },
    ]);
    const deckId = card.schedulingUnitId;
    await db.noteAnnotations.add({
      id: 'annotation-1',
      noteId: note.id,
      startOffset: 0,
      endOffset: 4,
      selectedText: 'Body',
      createdAt: 1,
      updatedAt: 1,
    });
    await db.lessonCompletions.put({ lessonId: lesson.id, completedAt: 2, updatedAt: 2 });

    const snapshot = await snapshotLesson(lesson.id);
    expect(snapshot).not.toBeNull();
    await deleteLesson(lesson.id);
    await restoreLesson(snapshot!);

    expect(await db.lessons.get(lesson.id)).toEqual(lesson);
    expect(await db.notes.get(note.id)).toEqual(note);
    expect(await db.noteAnnotations.get('annotation-1')).toBeDefined();
    expect(await db.lessonCompletions.get(lesson.id)).toEqual({
      lessonId: lesson.id,
      completedAt: 2,
      updatedAt: 2,
    });
    expect((await db.cards.get(card.id))?.primaryLessonId).toBe(lesson.id);
    expect((await db.sequences.get(sequence.id))?.primaryLessonId).toBe(lesson.id);
    expect(await db.occlusions.get(diagram.id)).toEqual(diagram);
    expect(await db.schedulingUnits.get(deckId)).toBeDefined();
    expect(await db.schedulingPerformance.get(deckId)).toBeDefined();
  });

  it('replaces canonical history when a lesson snapshot omits later events', async () => {
    const course = await createCourse('Lesson snapshot history boundary');
    const lesson = await createLesson(course.id, 'Lesson 1');
    const card = await createLessonCard(course.id, lesson.id, 'front_back', 'q', 'a');
    await recordReview({
      card,
      eventId: 'event-lesson-snapshot-history-boundary',
      sessionId: 'session-lesson-snapshot-history-boundary',
      sessionKind: 'lesson',
      deck: course,
      kind: 'course',
      grade: 3,
      responseTimeSec: 1,
      distracted: false,
      correct: true,
    });

    const snapshot = await snapshotLesson(lesson.id);
    const laterReview = {
      ...snapshot!.reviewHistory[0],
      id: reviewHistoryEntryIdForEvent('event-after-lesson-snapshot'),
      eventId: 'event-after-lesson-snapshot',
      timestamp: snapshot!.reviewHistory[0].timestamp + 1,
    };
    snapshot!.reviewHistory = [];
    await deleteLesson(lesson.id);
    await db.reviewHistory.add(laterReview);
    await restoreLesson(snapshot!);

    const restored = (await db.cards.get(card.id))!;
    expect(restored.history).toEqual([]);
    expect(await db.reviewHistory.where('cardId').equals(card.id).count()).toBe(0);
    expect((await hydrateCardsWithHistory([restored]))[0].history).toEqual([]);
  });

  it('retargets assessment placement to the preceding lesson and restores it on undo', async () => {
    const course = await createCourse('Assessment lesson undo');
    const first = await createLesson(course.id, 'First');
    const middle = await createLesson(course.id, 'Middle');
    const last = await createLesson(course.id, 'Last');
    const checkpoint = await createCourseAssessment(course.id, 'Checkpoint', Date.now() + 1, {
      afterLessonId: middle.id,
      coverageMode: 'custom',
      lessonIds: [first.id, middle.id],
    });
    const snapshot = await snapshotLesson(middle.id);

    await deleteLesson(middle.id);

    expect(await db.courseAssessments.get(checkpoint.id)).toMatchObject({
      afterLessonId: first.id,
      coverageMode: 'custom',
      lessonIds: [first.id],
      needsAuthorConfirmation: true,
    });
    expect((await db.courseAssessments.get(checkpoint.id))?.afterLessonId).not.toBe(last.id);

    await restoreLesson(snapshot!);
    expect(await db.courseAssessments.get(checkpoint.id)).toEqual(checkpoint);
  });

  it('retargets a deleted first-lesson anchor to before the course, not its end', async () => {
    const course = await createCourse('Assessment first lesson delete');
    const first = await createLesson(course.id, 'First');
    const last = await createLesson(course.id, 'Last');
    const checkpoint = await createCourseAssessment(course.id, 'Checkpoint', Date.now() + 1, {
      afterLessonId: first.id,
    });

    await deleteLesson(first.id);

    expect(await db.courseAssessments.get(checkpoint.id)).toMatchObject({
      afterLessonId: null,
      needsAuthorConfirmation: true,
    });
    expect((await db.courseAssessments.get(checkpoint.id))?.afterLessonId).not.toBe(last.id);
  });

  it('removes the last deleted custom reference and leaves explicit invalid state', async () => {
    const course = await createCourse('Assessment custom delete');
    const lesson = await createLesson(course.id, 'Only covered lesson');
    const checkpoint = await createCourseAssessment(course.id, 'Checkpoint', Date.now() + 1, {
      afterLessonId: lesson.id,
      coverageMode: 'custom',
      lessonIds: [lesson.id],
    });

    await deleteLesson(lesson.id);

    expect(await db.courseAssessments.get(checkpoint.id)).toMatchObject({
      afterLessonId: null,
      coverageMode: 'custom',
      lessonIds: [],
      needsAuthorConfirmation: true,
    });
  });

  it('resolves a final assessment retargeted to null coverage after its anchor lesson is deleted', async () => {
    const course = await createCourse('Final lesson delete test');
    const first = await createLesson(course.id, 'First');
    const second = await createLesson(course.id, 'Second');
    const [finalAssessment] = await db.courseAssessments
      .where('courseId')
      .equals(course.id)
      .toArray();
    await updateCourseAssessment(finalAssessment.id, { afterLessonId: first.id });

    await deleteLesson(first.id);

    const retargeted = await db.courseAssessments.get(finalAssessment.id);
    expect(retargeted?.afterLessonId).toBeNull();

    const lessons = await listLessons(course.id);
    const resolved = resolveAssessmentCoverage(retargeted!, lessons, [], []);

    expect(resolved.coveredLessons.map((lesson) => lesson.id)).toEqual([second.id]);
  });
});

describe('deleteLessons', () => {
  beforeEach(reset);

  it('leaves persisted state untouched for empty or missing lesson ids', async () => {
    const course = await createCourse('Batch empty');
    const lesson = await createLesson(course.id, 'Keep');
    const before = await Promise.all(db.tables.map((table) => table.toArray()));

    expect(await snapshotLessons([])).toBeNull();
    expect(await snapshotLessons(['missing-1', 'missing-2'])).toBeNull();
    await deleteLessons([]);
    await deleteLessons(['missing-1', 'missing-2']);

    expect(await Promise.all(db.tables.map((table) => table.toArray()))).toEqual(before);
    expect(await db.lessons.get(lesson.id)).toEqual(lesson);
  });

  it('deletes multiple lessons atomically, unassigns cards, removes notes and restores on undo', async () => {
    const course = await createCourse('Batch biology');
    const l1 = await createLesson(course.id, 'Cells');
    const l2 = await createLesson(course.id, 'Tissues');
    const l3 = await createLesson(course.id, 'Organs');
    await createNote(l1.id, 'Cell note');
    await createNote(l2.id, 'Tissue note');
    await createNote(l3.id, 'Organ note');
    const c1 = await createLessonCard(course.id, l1.id, 'front_back', 'Q1', 'A1');
    const c2 = await createLessonCard(course.id, l2.id, 'front_back', 'Q2', 'A2');
    const c3 = await createLessonCard(course.id, l3.id, 'front_back', 'Q3', 'A3');
    await linkCardToLesson(l1.id, c3.id);

    const snapshot = (await snapshotLessons([l1.id, l2.id, l1.id]))!;
    expect(snapshot.lessons.map((l) => l.id)).toHaveLength(2);

    await deleteLessons([l1.id, l2.id]);

    expect((await listLessons(course.id)).map((l) => l.id)).toEqual([l3.id]);
    expect(await db.notes.where('lessonId').anyOf([l1.id, l2.id]).count()).toBe(0);
    expect(await db.notes.where('lessonId').equals(l3.id).count()).toBe(1);
    expect(await db.cards.get(c1.id)).toMatchObject({ primaryLessonId: null });
    expect(await db.cards.get(c2.id)).toMatchObject({ primaryLessonId: null });
    expect(await db.cards.get(c3.id)).toMatchObject({ primaryLessonId: l3.id });
    expect(await db.lessonCards.where('lessonId').equals(l1.id).count()).toBe(0);
    expect(await db.tombstones.get(['lessons', l1.id])).toBeDefined();
    expect(await db.tombstones.get(['lessons', l2.id])).toBeDefined();

    await restoreLessons(snapshot);

    expect((await listLessons(course.id)).map((l) => l.id)).toEqual([l1.id, l2.id, l3.id]);
    expect(await db.notes.where('lessonId').anyOf([l1.id, l2.id]).count()).toBe(2);
    expect(await db.cards.get(c1.id)).toMatchObject({ primaryLessonId: l1.id });
    expect(await db.cards.get(c2.id)).toMatchObject({ primaryLessonId: l2.id });
    expect(await db.lessonCards.where('lessonId').equals(l1.id).count()).toBe(1);
    expect(await db.tombstones.get(['lessons', l1.id])).toBeUndefined();
    expect(await db.tombstones.get(['lessons', l2.id])).toBeUndefined();
  });

  it('retargets assessment placement past consecutive deleted lessons to the nearest surviving predecessor', async () => {
    const course = await createCourse('Consecutive delete');
    const l1 = await createLesson(course.id, 'One');
    const l2 = await createLesson(course.id, 'Two');
    const l3 = await createLesson(course.id, 'Three');
    const l4 = await createLesson(course.id, 'Four');
    const midCheckpoint = await createCourseAssessment(course.id, 'Mid', Date.now() + 1000, {
      afterLessonId: l3.id,
      coverageMode: 'custom',
      lessonIds: [l1.id, l2.id, l3.id],
    });
    const earlyCheckpoint = await createCourseAssessment(course.id, 'Early', Date.now() + 2000, {
      afterLessonId: l2.id,
    });

    const snapshot = (await snapshotLessons([l2.id, l3.id]))!;
    await deleteLessons([l2.id, l3.id]);

    expect(await db.courseAssessments.get(midCheckpoint.id)).toMatchObject({
      afterLessonId: l1.id,
      lessonIds: [l1.id],
      needsAuthorConfirmation: true,
    });
    expect(await db.courseAssessments.get(earlyCheckpoint.id)).toMatchObject({
      afterLessonId: l1.id,
      needsAuthorConfirmation: true,
    });
    expect((await listLessons(course.id)).map((l) => l.id)).toEqual([l1.id, l4.id]);

    await restoreLessons(snapshot);

    const restoredMid = await db.courseAssessments.get(midCheckpoint.id);
    expect(restoredMid).toMatchObject({
      afterLessonId: midCheckpoint.afterLessonId,
      lessonIds: midCheckpoint.lessonIds,
    });
    expect(restoredMid?.needsAuthorConfirmation).toBeUndefined();
    const restoredEarly = await db.courseAssessments.get(earlyCheckpoint.id);
    expect(restoredEarly).toMatchObject({
      afterLessonId: earlyCheckpoint.afterLessonId,
    });
    expect(restoredEarly?.needsAuthorConfirmation).toBeUndefined();
  });

  it('uses canonical lessonOrder for predecessor retargeting when orderIndex ties', async () => {
    const course = await createCourse('Tied order');
    const a = await createLesson(course.id, 'First created');
    const b = await createLesson(course.id, 'Second created');
    const c = await createLesson(course.id, 'Third');
    // Force equal orderIndex with A created earlier, even if B has a smaller id.
    await db.lessons.put({ ...a, id: 'lesson-z', orderIndex: 0, createdAt: 100 });
    await db.lessons.put({ ...b, id: 'lesson-a', orderIndex: 0, createdAt: 200 });
    await db.lessons.delete(a.id);
    await db.lessons.delete(b.id);
    const checkpoint = await createCourseAssessment(course.id, 'Check', Date.now() + 1000, {
      afterLessonId: 'lesson-a',
    });

    await deleteLessonsWithSnapshot(['lesson-a', c.id]);

    expect((await db.courseAssessments.get(checkpoint.id))?.afterLessonId).toBe('lesson-z');
  });

  it('advances write stamps past tombstones on restoreLessons and does not overwrite untouched assessments', async () => {
    const course = await createCourse('Out of order undo');
    const a = await createLesson(course.id, 'A');
    const b = await createLesson(course.id, 'B');
    const c = await createLesson(course.id, 'C');
    const d = await createLesson(course.id, 'D');
    const noteB = await createNote(b.id, 'Note B');
    await db.lessons.update(b.id, { updatedAt: 10 });
    await db.notes.update(noteB.id, { updatedAt: 10 });
    const dCheckpoint = await createCourseAssessment(course.id, 'After D', Date.now() + 1000, {
      afterLessonId: d.id,
    });

    const firstSnapshot = (await deleteLessonsWithSnapshot([b.id, c.id]))!;
    const tombstoneB = (await db.tombstones.get(['lessons', b.id]))!;
    const tombstoneNoteB = (await db.tombstones.get(['notes', noteB.id]))!;

    // Delete D afterwards, which retargets dCheckpoint to A.
    await deleteLesson(d.id);
    expect((await db.courseAssessments.get(dCheckpoint.id))?.afterLessonId).toBe(a.id);

    // Undoing the first deletion must not restore a dangling anchor to D, and must advance timestamps.
    await restoreLessons(firstSnapshot);
    expect((await db.courseAssessments.get(dCheckpoint.id))?.afterLessonId).toBe(a.id);
    expect((await db.lessons.get(b.id))!.updatedAt).toBeGreaterThan(tombstoneB.deletedAt);
    expect((await db.notes.get(noteB.id))!.updatedAt).toBeGreaterThan(tombstoneNoteB.deletedAt);
  });

  it('deletes and restores lessons with chained prerequisites without failing validation', async () => {
    const course = await createCourse('Prerequisite chain');
    const l1 = await createLesson(course.id, 'Foundations');
    const l2 = await createLesson(course.id, 'Intermediate');
    const l3 = await createLesson(course.id, 'Advanced');
    await updateLesson(l2.id, { prerequisiteLessonIds: [l1.id] });
    await updateLesson(l3.id, { prerequisiteLessonIds: [l1.id, l2.id] });

    const snapshot = (await snapshotLessons([l1.id, l2.id]))!;
    await deleteLessons([l1.id, l2.id]);

    expect((await db.lessons.get(l3.id))?.prerequisiteLessonIds).toEqual([]);

    await restoreLessons(snapshot);

    expect((await db.lessons.get(l2.id))?.prerequisiteLessonIds).toEqual([l1.id]);
    expect((await db.lessons.get(l3.id))?.prerequisiteLessonIds).toEqual([l1.id, l2.id]);
  });

  it('deletes and restores practice question activities alone or alongside lessons', async () => {
    const course = await createCourse('Practice bulk delete');
    const l1 = await createLesson(course.id, 'Cells');
    const l2 = await createLesson(course.id, 'Tissues');
    const qs1 = await createQuestionSet({
      id: 'qs-1',
      courseId: course.id,
      title: 'Cells mini paper',
      lessonIds: [],
      assessmentIds: [],
      questions: [
        {
          id: 'q1',
          prompt: 'Describe a cell.',
          parts: [],
          answer: {
            maxMarks: 1,
            response: { kind: 'written' },
            prerequisiteConceptIds: [],
            allocations: [
              {
                id: 'a1',
                criterion: 'Describes a cell.',
                maxMarks: 1,
                dimension: 'knowledge',
                targetConceptIds: [],
              },
            ],
          },
        },
      ],
    });
    const qs2 = await createQuestionSet({
      id: 'qs-2',
      courseId: course.id,
      title: 'Tissues mini paper',
      lessonIds: [],
      assessmentIds: [],
      questions: [
        {
          id: 'q2',
          prompt: 'Describe a tissue.',
          parts: [],
          answer: {
            maxMarks: 1,
            response: { kind: 'written' },
            prerequisiteConceptIds: [],
            allocations: [
              {
                id: 'a2',
                criterion: 'Describes a tissue.',
                maxMarks: 1,
                dimension: 'knowledge',
                targetConceptIds: [],
              },
            ],
          },
        },
      ],
    });
    const p1 = await createQuestionSetPracticeNode(course.id, qs1.id, l1.id);
    const p2 = await createQuestionSetPracticeNode(course.id, qs2.id, l2.id);

    // Delete only practice question activities while keeping their lessons and question sets.
    const practiceOnlySnapshot = (await deleteLessonsWithSnapshot([], {
      practiceNodeIds: [p1.id, p2.id],
    }))!;
    expect(await db.practiceNodes.get(p1.id)).toBeUndefined();
    expect(await db.practiceNodes.get(p2.id)).toBeUndefined();
    expect(await db.lessons.get(l1.id)).toBeDefined();
    expect(await db.lessons.get(l2.id)).toBeDefined();
    expect(await db.questionSets.get(qs1.id)).toBeDefined();
    expect(await db.tombstones.get(['practiceNodes', p1.id])).toBeDefined();

    await restoreLessons(practiceOnlySnapshot);
    expect(await db.practiceNodes.get(p1.id)).toBeDefined();
    expect(await db.practiceNodes.get(p2.id)).toBeDefined();
    expect(await db.tombstones.get(['practiceNodes', p1.id])).toBeUndefined();

    // Delete a mix of a lesson and an unrelated practice question activity, then undo atomically.
    const mixedSnapshot = (await deleteLessonsWithSnapshot([l1.id], {
      practiceNodeIds: [p1.id, p2.id],
    }))!;
    expect(await db.lessons.get(l1.id)).toBeUndefined();
    expect(await db.lessons.get(l2.id)).toBeDefined();
    expect(await db.practiceNodes.get(p1.id)).toBeUndefined();
    expect(await db.practiceNodes.get(p2.id)).toBeUndefined();

    await restoreLessons(mixedSnapshot);
    expect(await db.lessons.get(l1.id)).toBeDefined();
    expect(await db.practiceNodes.get(p1.id)).toBeDefined();
    expect(await db.practiceNodes.get(p2.id)).toBeDefined();
  });
});
