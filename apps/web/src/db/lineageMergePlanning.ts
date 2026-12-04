import { diffLineage, type LineageDiffInput } from '@lacuna/core/db/lineageDiff';
import type {
  Card,
  Lesson,
  LineageIdMapping,
  Note,
  PendingMergeReview,
} from '@lacuna/core/db/types';
import {
  detectStudentEdits,
  toExistingCard,
  toExistingLesson,
  toExistingNote,
  toShareCardInput,
  toShareLessonInput,
  type LineagePayload,
} from './lineageImportModel';

/** Plan the merge without writing or mutating the stored mapping and entities. */
export function planLineageMerge(
  payload: LineagePayload,
  mapping: LineageIdMapping,
  existingLessons: Lesson[],
  existingNotes: Note[],
  courseCards: Card[],
  preserveLocalDeletions = false,
) {
  const studentEdits = detectStudentEdits(mapping, existingLessons, existingNotes, courseCards);
  const localLessonIds = new Set(existingLessons.map((lesson) => lesson.id));
  const knownLessonIds = new Set(mapping.lessonIds);
  const suppressed = (id: string) =>
    preserveLocalDeletions && knownLessonIds.has(id) && !localLessonIds.has(id);
  const studiedCards = new Set(
    courseCards
      .filter((card) => card.reps || card.lastReviewed || card.history?.length)
      .map((card) => card.id),
  );

  const diffInput: LineageDiffInput = {
    incoming: {
      lessons: payload.lessons.map((lesson) => {
        const incoming = toShareLessonInput(lesson);
        return preserveLocalDeletions && incoming.pr
          ? { ...incoming, pr: incoming.pr.filter((id) => !suppressed(id)) }
          : incoming;
      }),
      bankCards: (payload.bankCards ?? []).map(toShareCardInput),
    },
    existing: {
      lessons: existingLessons.map(toExistingLesson),
      notes: existingNotes.map(toExistingNote),
      // Locally regenerated cards are never lineage-diffed either: they are owned by
      // their sequence or occlusion, not by the mapping (see isGeneratedShareCard).
      cards: courseCards
        .filter((card) => !card.sequenceItemId && !card.occlusionRegionId)
        .map(toExistingCard),
    },
    mapping: {
      id: mapping.id,
      courseId: mapping.courseId,
      lessonIds: mapping.lessonIds,
      noteIds: mapping.noteIds,
      cardIds: mapping.cardIds,
      sequenceIds: mapping.sequenceIds,
    },
    studentEdits,
  };
  const diff = diffLineage(diffInput);
  if (preserveLocalDeletions) {
    const knownNotes = new Set(mapping.noteIds);
    const knownCards = new Set(mapping.cardIds);
    diff.creates.lessons = diff.creates.lessons.filter((lesson) => !suppressed(lesson.id));
    const retainedLessons = new Set([
      ...existingLessons.map((lesson) => lesson.id),
      ...diff.creates.lessons.map((lesson) => lesson.id),
    ]);
    diff.creates.notes = diff.creates.notes.filter(
      (note) => !knownNotes.has(note.id) && retainedLessons.has(note.lessonId),
    );
    diff.creates.cards = diff.creates.cards.filter(
      (card) => !knownCards.has(card.id) && (!card.lessonId || retainedLessons.has(card.lessonId)),
    );
    // Moving content into a locally deleted lesson would orphan it on acceptance.
    const retainsDestination = (id: string | null | undefined) => !id || retainedLessons.has(id);
    diff.updates.notes = diff.updates.notes.filter((note) => retainsDestination(note.lessonId));
    diff.updates.cards = diff.updates.cards.filter((card) =>
      retainsDestination(card.primaryLessonId),
    );
    diff.conflicts = diff.conflicts.filter((conflict) => retainsDestination(conflict.lessonId));
  }

  // A removal the student has also edited is not a clean delete — queue it as a
  // conflict instead (§7.10's unresolved policy: student's copy retained until they
  // accept the removal, consistent with the student-wins default elsewhere).
  const removalLessonIds: string[] = [];
  const removalNoteIds: string[] = [];
  const removalCardIds: string[] = [];
  const conflicts: PendingMergeReview['diff']['conflicts'] = [...diff.conflicts];
  for (const id of diff.removals.lessonIds) {
    // Deleting a Lesson can cascade to local notes, practice and study records
    // outside the lineage. A reconnected course retains the containing Lesson.
    if (preserveLocalDeletions) continue;
    if (studentEdits.has(id)) conflicts.push({ entityId: id, kind: 'lesson', incoming: null });
    else removalLessonIds.push(id);
  }
  for (const id of diff.removals.noteIds) {
    if (studentEdits.has(id)) conflicts.push({ entityId: id, kind: 'note', incoming: null });
    else removalNoteIds.push(id);
  }
  for (const id of diff.removals.cardIds) {
    if (preserveLocalDeletions && studiedCards.has(id)) continue;
    if (studentEdits.has(id)) conflicts.push({ entityId: id, kind: 'card', incoming: null });
    else removalCardIds.push(id);
  }

  return { diff, removalLessonIds, removalNoteIds, removalCardIds, conflicts };
}
