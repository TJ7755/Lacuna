import { assertLessonPrerequisites } from '@lacuna/core/db/lessonPrerequisites';
import { resolveAssessmentCoverage } from '@lacuna/core/course/assessmentCoverage';
import { lessonOrder } from '@lacuna/core/course/lessonOrder';
import type { QuestionSetRecord } from '@lacuna/core/questions/questionSetCodec';
import { canEditLessons } from '../course/lessonViewMode';
import { scheduleAssetGc } from './assets';
import {
  ensureCourseBankBackingDeck,
  removeLessonSchedulingUnit,
  syncCourseSchedulingUnits,
} from './backingDecks';
import { replaceReviewHistoryForCards } from './cardReviewHistory';
import { friendlyDbError } from './dbErrors';
import {
  clearTombstones,
  lessonCardExposureId,
  recordTombstone,
  recordTombstones,
  stampUpdatedAt,
} from './mutationStamp';
import {
  projectCardsForStorage,
  reviewHistoryEntriesForCard,
  type ReviewHistoryEntry,
} from '@lacuna/core/db/reviewHistory';
import { db } from './schema';
import type {
  Card,
  CourseAssessment,
  Lesson,
  LessonCardExposure,
  LessonCardLink,
  LessonCompletion,
  Note,
  NoteAnnotation,
  Occlusion,
  PracticeMilestone,
  QuestionSetPracticeNode,
  SchedulingPerformance,
  SchedulingUnitRecord,
  Sequence,
  SessionHistoryEntry,
} from '@lacuna/core/db/types';

/** Everything {@link deleteLesson} removes or rewrites, captured for undo. */
export interface LessonSnapshot {
  lesson: Lesson;
  dependentLessons?: Lesson[];
  notes: Note[];
  noteAnnotations: NoteAnnotation[];
  lessonCards: LessonCardLink[];
  lessonCardExposures: LessonCardExposure[];
  lessonCompletion?: LessonCompletion;
  cards: Card[];
  sequences: Sequence[];
  occlusions?: Occlusion[];
  sessionHistory: SessionHistoryEntry[];
  courseAssessments: CourseAssessment[];
  reviewHistory: ReviewHistoryEntry[];
  schedulingUnit?: SchedulingUnitRecord;
  schedulingPerformance?: SchedulingPerformance;
  questionSets: QuestionSetRecord[];
  questionSetPracticeNodes: QuestionSetPracticeNode[];
  practiceMilestones?: PracticeMilestone[];
}

/** Everything {@link deleteLessons} removes or rewrites, captured for atomic undo. */
export interface LessonsSnapshot {
  lessons: Lesson[];
  dependentLessons: Lesson[];
  notes: Note[];
  noteAnnotations: NoteAnnotation[];
  lessonCards: LessonCardLink[];
  lessonCardExposures: LessonCardExposure[];
  lessonCompletions: LessonCompletion[];
  cards: Card[];
  sequences: Sequence[];
  occlusions: Occlusion[];
  sessionHistory: SessionHistoryEntry[];
  courseAssessments: CourseAssessment[];
  reviewHistory: ReviewHistoryEntry[];
  schedulingUnits: SchedulingUnitRecord[];
  schedulingPerformance: SchedulingPerformance[];
  questionSets: QuestionSetRecord[];
  questionSetPracticeNodes: QuestionSetPracticeNode[];
  practiceMilestones?: PracticeMilestone[];
}

function uniqueBy<T, K>(items: readonly T[], key: (item: T) => K): T[] {
  const seen = new Set<K>();
  const result: T[] = [];
  for (const item of items) {
    const k = key(item);
    if (seen.has(k)) continue;
    seen.add(k);
    result.push(item);
  }
  return result;
}

/** Capture multiple lessons and every row {@link deleteLessons} changes before deleting them. */
export async function snapshotLessons(ids: readonly string[]): Promise<LessonsSnapshot | null> {
  const uniqueIds = [...new Set(ids)];
  if (uniqueIds.length === 0) return null;
  const lessons = (await db.lessons.bulkGet(uniqueIds)).filter(
    (lesson): lesson is Lesson => lesson !== undefined,
  );
  if (lessons.length === 0) return null;

  const existingIds = lessons.map((lesson) => lesson.id);
  const existingIdSet = new Set(existingIds);
  const courseIds = [...new Set(lessons.map((lesson) => lesson.courseId))];

  const [
    notes,
    lessonCards,
    lessonCardExposures,
    lessonCompletions,
    cards,
    sequences,
    occlusions,
    courseAssessments,
    schedulingUnits,
    schedulingPerformance,
    questionSetsRaw,
    practiceNodes,
    courseLessons,
  ] = await Promise.all([
    db.notes.where('lessonId').anyOf(existingIds).toArray(),
    db.lessonCards.where('lessonId').anyOf(existingIds).toArray(),
    db.lessonCardExposures.where('lessonId').anyOf(existingIds).toArray(),
    db.lessonCompletions
      .bulkGet(existingIds)
      .then((rows) => rows.filter((row): row is LessonCompletion => row !== undefined)),
    db.cards.where('primaryLessonId').anyOf(existingIds).toArray(),
    db.sequences.where('primaryLessonId').anyOf(existingIds).toArray(),
    db.occlusions.where('primaryLessonId').anyOf(existingIds).toArray(),
    db.courseAssessments.where('courseId').anyOf(courseIds).toArray(),
    db.schedulingUnits
      .bulkGet(existingIds)
      .then((rows) => rows.filter((row): row is SchedulingUnitRecord => row !== undefined)),
    db.schedulingPerformance
      .bulkGet(existingIds)
      .then((rows) => rows.filter((row): row is SchedulingPerformance => row !== undefined)),
    db.questionSets.where('lessonIds').anyOf(existingIds).toArray(),
    db.practiceNodes.where('courseId').anyOf(courseIds).toArray(),
    db.lessons.where('courseId').anyOf(courseIds).toArray(),
  ]);

  const noteIds = notes.map((note) => note.id);
  const [noteAnnotations, courseSessionHistory, unitSessionHistory, reviewHistory] =
    await Promise.all([
      noteIds.length > 0 ? db.noteAnnotations.where('noteId').anyOf(noteIds).toArray() : [],
      db.sessionHistory.where('courseId').anyOf(courseIds).toArray(),
      db.sessionHistory.where('schedulingUnitId').anyOf(existingIds).toArray(),
      cards.length > 0
        ? db.reviewHistory
            .where('cardId')
            .anyOf(cards.map((card) => card.id))
            .toArray()
        : [],
    ]);

  return {
    lessons,
    dependentLessons: courseLessons.filter(
      (candidate) =>
        !existingIdSet.has(candidate.id) &&
        candidate.prerequisiteLessonIds?.some((prereqId) => existingIdSet.has(prereqId)),
    ),
    notes,
    noteAnnotations,
    lessonCards,
    lessonCardExposures,
    lessonCompletions,
    cards,
    sequences,
    occlusions,
    sessionHistory: uniqueBy(
      [...courseSessionHistory, ...unitSessionHistory],
      (entry) => entry.eventId,
    ),
    courseAssessments,
    reviewHistory,
    schedulingUnits,
    schedulingPerformance,
    questionSets: uniqueBy(questionSetsRaw, (set) => set.id),
    questionSetPracticeNodes: practiceNodes.filter(
      (node): node is QuestionSetPracticeNode =>
        node.type === 'question-set' &&
        typeof node.afterLessonId === 'string' &&
        existingIdSet.has(node.afterLessonId),
    ),
  };
}

/** Capture a lesson and every row {@link deleteLesson} changes before deleting it. */
export async function snapshotLesson(id: string): Promise<LessonSnapshot | null> {
  const batch = await snapshotLessons([id]);
  if (!batch || batch.lessons.length === 0) return null;
  return {
    lesson: batch.lessons[0],
    dependentLessons: batch.dependentLessons,
    notes: batch.notes,
    noteAnnotations: batch.noteAnnotations,
    lessonCards: batch.lessonCards,
    lessonCardExposures: batch.lessonCardExposures,
    ...(batch.lessonCompletions[0] ? { lessonCompletion: batch.lessonCompletions[0] } : {}),
    cards: batch.cards,
    sequences: batch.sequences,
    occlusions: batch.occlusions,
    sessionHistory: batch.sessionHistory,
    courseAssessments: batch.courseAssessments,
    reviewHistory: batch.reviewHistory,
    ...(batch.schedulingUnits[0] ? { schedulingUnit: batch.schedulingUnits[0] } : {}),
    ...(batch.schedulingPerformance[0]
      ? { schedulingPerformance: batch.schedulingPerformance[0] }
      : {}),
    questionSets: batch.questionSets,
    questionSetPracticeNodes: batch.questionSetPracticeNodes,
  };
}

function bumpUpdatedAt<T extends { updatedAt?: number }>(row: T, stamp: number): T {
  const next = Math.max(stamp, (row.updatedAt ?? 0) + 1);
  return stampUpdatedAt(row, next);
}

/** Restore a batch lesson snapshot captured immediately before {@link deleteLessons}. */
export async function restoreLessons(
  snapshot: LessonsSnapshot,
  options?: { advanceWriteStamps?: boolean },
): Promise<void> {
  if (snapshot.lessons.length === 0 && (snapshot.questionSetPracticeNodes?.length ?? 0) === 0) {
    return;
  }
  const advanceWriteStamps = options?.advanceWriteStamps ?? true;
  try {
    const cardsToRestore = projectCardsForStorage(snapshot.cards);
    const reviewHistoryToRestore =
      snapshot.reviewHistory ?? snapshot.cards.flatMap((card) => reviewHistoryEntriesForCard(card));
    const { restoreQuestionSetLessonReferences } =
      await import('../questions/questionSetRepository');
    const restoredIdsByCourse = new Map<string, Set<string>>();
    for (const lesson of snapshot.lessons) {
      let set = restoredIdsByCourse.get(lesson.courseId);
      if (!set) {
        set = new Set();
        restoredIdsByCourse.set(lesson.courseId, set);
      }
      set.add(lesson.id);
    }

    await db.transaction(
      'rw',
      [
        db.lessons,
        db.notes,
        db.noteAnnotations,
        db.lessonCards,
        db.lessonCardExposures,
        db.lessonCompletions,
        db.cards,
        db.sequences,
        db.occlusions,
        db.sessionHistory,
        db.courseAssessments,
        db.reviewHistory,
        db.schedulingUnits,
        db.schedulingPerformance,
        db.questionSets,
        db.practiceNodes,
        db.practiceMilestones,
        db.tombstones,
      ],
      async (tx) => {
        let writeStamp = Date.now();
        if (advanceWriteStamps) {
          const tombstoneKeys: [string, string][] = [
            ...snapshot.lessons.map((lesson): [string, string] => ['lessons', lesson.id]),
            ...snapshot.notes.map((note): [string, string] => ['notes', note.id]),
            ...snapshot.lessonCards.map((link): [string, string] => ['lessonCards', link.id]),
            ...snapshot.lessonCardExposures.map((exposure): [string, string] => [
              'lessonCardExposures',
              lessonCardExposureId(exposure.lessonId, exposure.cardId),
            ]),
            ...snapshot.lessonCompletions.map((c): [string, string] => [
              'lessonCompletions',
              c.lessonId,
            ]),
            ...(snapshot.questionSetPracticeNodes ?? []).map((node): [string, string] => [
              'practiceNodes',
              node.id,
            ]),
            ...(snapshot.practiceMilestones ?? []).map((milestone): [string, string] => [
              'practiceMilestones',
              milestone.nodeKey,
            ]),
            ...snapshot.schedulingUnits.map((unit): [string, string] => [
              'schedulingUnits',
              unit.id,
            ]),
            ...snapshot.schedulingPerformance.map((perf): [string, string] => [
              'schedulingPerformance',
              perf.schedulingUnitId,
            ]),
          ];
          const tombstones = await db.tombstones.bulkGet(tombstoneKeys);
          for (const tombstone of tombstones) {
            if (tombstone && tombstone.deletedAt >= writeStamp) {
              writeStamp = tombstone.deletedAt + 1;
            }
          }
        }
        const stamp = <T extends { updatedAt?: number }>(row: T): T =>
          advanceWriteStamps ? bumpUpdatedAt(row, writeStamp) : row;

        if (cardsToRestore.length > 0) {
          await replaceReviewHistoryForCards(
            cardsToRestore.map((card) => card.id),
            reviewHistoryToRestore,
          );
        }
        for (const lesson of snapshot.lessons) {
          const matchingSets = (snapshot.questionSets ?? []).filter((qs) =>
            qs.lessonIds.includes(lesson.id),
          );
          if (matchingSets.length > 0) {
            await restoreQuestionSetLessonReferences(matchingSets, lesson.id, writeStamp);
          }
        }
        await Promise.all([
          db.lessons.bulkPut(snapshot.lessons.map(stamp)),
          db.notes.bulkPut(snapshot.notes.map(stamp)),
          db.noteAnnotations.bulkPut(snapshot.noteAnnotations),
          db.lessonCards.bulkPut(snapshot.lessonCards.map(stamp)),
          db.lessonCardExposures.bulkPut(snapshot.lessonCardExposures.map(stamp)),
          db.lessonCompletions.bulkPut(snapshot.lessonCompletions.map(stamp)),
          db.cards.bulkPut(cardsToRestore.map(stamp)),
          db.sequences.bulkPut(snapshot.sequences.map(stamp)),
          db.occlusions.bulkPut((snapshot.occlusions ?? []).map(stamp)),
          db.sessionHistory.bulkPut(snapshot.sessionHistory),
          db.practiceNodes.bulkPut((snapshot.questionSetPracticeNodes ?? []).map(stamp)),
          db.practiceMilestones.bulkPut((snapshot.practiceMilestones ?? []).map(stamp)),
          db.schedulingUnits.bulkPut(snapshot.schedulingUnits.map(stamp)),
          db.schedulingPerformance.bulkPut(snapshot.schedulingPerformance.map(stamp)),
        ]);

        // Only restore assessments without introducing dangling afterLessonId anchors.
        const assessmentsToPut: CourseAssessment[] = [];
        for (const assessment of snapshot.courseAssessments) {
          let candidate = assessment;
          if (candidate.afterLessonId !== null) {
            const anchorExists = await db.lessons.get(candidate.afterLessonId);
            if (!anchorExists) {
              const current = await db.courseAssessments.get(candidate.id);
              candidate = {
                ...candidate,
                afterLessonId: current?.afterLessonId ?? null,
              } as CourseAssessment;
            }
          }
          assessmentsToPut.push(stamp(candidate));
        }
        if (assessmentsToPut.length > 0) {
          await db.courseAssessments.bulkPut(assessmentsToPut);
        }

        for (const dependent of snapshot.dependentLessons ?? []) {
          const current = await db.lessons.get(dependent.id);
          if (!current) continue;
          const courseRestoredIds = restoredIdsByCourse.get(current.courseId);
          if (!courseRestoredIds) continue;
          const missingPrereqs = (dependent.prerequisiteLessonIds ?? []).filter(
            (prereqId) =>
              courseRestoredIds.has(prereqId) && !current.prerequisiteLessonIds?.includes(prereqId),
          );
          if (missingPrereqs.length > 0) {
            await db.lessons.update(
              current.id,
              stampUpdatedAt(
                {
                  prerequisiteLessonIds: [
                    ...(current.prerequisiteLessonIds ?? []),
                    ...missingPrereqs,
                  ],
                },
                Math.max(writeStamp, current.updatedAt + 1),
              ),
            );
          }
        }
        for (const courseId of restoredIdsByCourse.keys()) {
          assertLessonPrerequisites(await db.lessons.where('courseId').equals(courseId).toArray());
        }
        await clearTombstones(
          tx,
          'lessons',
          snapshot.lessons.map((lesson) => lesson.id),
        );
        await clearTombstones(
          tx,
          'practiceNodes',
          (snapshot.questionSetPracticeNodes ?? []).map((node) => node.id),
        );
        await clearTombstones(
          tx,
          'practiceMilestones',
          (snapshot.practiceMilestones ?? []).map((milestone) => milestone.nodeKey),
        );
        await clearTombstones(
          tx,
          'notes',
          snapshot.notes.map((note) => note.id),
        );
        await clearTombstones(
          tx,
          'lessonCards',
          snapshot.lessonCards.map((link) => link.id),
        );
        await clearTombstones(
          tx,
          'lessonCardExposures',
          snapshot.lessonCardExposures.map((exposure) =>
            lessonCardExposureId(exposure.lessonId, exposure.cardId),
          ),
        );
        await clearTombstones(
          tx,
          'lessonCompletions',
          snapshot.lessonCompletions.map((completion) => completion.lessonId),
        );
        await clearTombstones(
          tx,
          'cards',
          cardsToRestore.map((card) => card.id),
        );
        await clearTombstones(
          tx,
          'sequences',
          snapshot.sequences.map((sequence) => sequence.id),
        );
        await clearTombstones(
          tx,
          'occlusions',
          (snapshot.occlusions ?? []).map((occlusion) => occlusion.id),
        );
        await clearTombstones(
          tx,
          'courseAssessments',
          assessmentsToPut.map((assessment) => assessment.id),
        );
        await clearTombstones(
          tx,
          'schedulingUnits',
          snapshot.schedulingUnits.map((unit) => unit.id),
        );
        await clearTombstones(
          tx,
          'schedulingPerformance',
          snapshot.schedulingPerformance.map((perf) => perf.schedulingUnitId),
        );
      },
    );
  } catch (err) {
    throw friendlyDbError(err);
  }
}

/** Restore a lesson snapshot captured immediately before {@link deleteLesson}. */
export async function restoreLesson(snapshot: LessonSnapshot): Promise<void> {
  return restoreLessons(
    {
      lessons: [snapshot.lesson],
      dependentLessons: snapshot.dependentLessons ?? [],
      notes: snapshot.notes,
      noteAnnotations: snapshot.noteAnnotations,
      lessonCards: snapshot.lessonCards,
      lessonCardExposures: snapshot.lessonCardExposures,
      lessonCompletions: snapshot.lessonCompletion ? [snapshot.lessonCompletion] : [],
      cards: snapshot.cards,
      sequences: snapshot.sequences,
      occlusions: snapshot.occlusions ?? [],
      sessionHistory: snapshot.sessionHistory,
      courseAssessments: snapshot.courseAssessments,
      reviewHistory: snapshot.reviewHistory,
      schedulingUnits: snapshot.schedulingUnit ? [snapshot.schedulingUnit] : [],
      schedulingPerformance: snapshot.schedulingPerformance ? [snapshot.schedulingPerformance] : [],
      questionSets: snapshot.questionSets ?? [],
      questionSetPracticeNodes: snapshot.questionSetPracticeNodes ?? [],
    },
    { advanceWriteStamps: false },
  );
}

/**
 * Atomically snapshot and delete multiple lessons in one transaction: remove their
 * notes and lessonCard links, unassign cards whose primaryLessonId pointed to any
 * deleted lesson rather than deleting them, and remap affected assessments to the
 * nearest surviving preceding lesson in canonical lesson order. Sibling lessons are
 * not renumbered.
 */
export async function deleteLessonsWithSnapshot(
  ids: readonly string[],
  options?: { practiceNodeIds?: readonly string[] },
): Promise<LessonsSnapshot | null> {
  const uniqueIds = [...new Set(ids)];
  const uniquePracticeNodeIds = [...new Set(options?.practiceNodeIds ?? [])];
  if (uniqueIds.length === 0 && uniquePracticeNodeIds.length === 0) return null;
  const [initialLessons, initialPracticeNodesRaw] = await Promise.all([
    uniqueIds.length > 0
      ? db.lessons
          .bulkGet(uniqueIds)
          .then((rows) => rows.filter((lesson): lesson is Lesson => lesson !== undefined))
      : [],
    uniquePracticeNodeIds.length > 0
      ? db.practiceNodes
          .bulkGet(uniquePracticeNodeIds)
          .then((rows) =>
            rows.filter(
              (node): node is QuestionSetPracticeNode =>
                node !== undefined && node.type === 'question-set',
            ),
          )
      : [],
  ]);
  if (initialLessons.length === 0 && initialPracticeNodesRaw.length === 0) return null;

  const initialCourseIds = [...new Set(initialLessons.map((lesson) => lesson.courseId))];
  const bankDeckIdByCourse = new Map<string, string | null>();
  for (const courseId of initialCourseIds) {
    const courseDeletedIds = initialLessons
      .filter((lesson) => lesson.courseId === courseId)
      .map((lesson) => lesson.id);
    const [cardCount, sequenceCount] = await Promise.all([
      db.cards.where('primaryLessonId').anyOf(courseDeletedIds).count(),
      db.sequences.where('primaryLessonId').anyOf(courseDeletedIds).count(),
    ]);
    bankDeckIdByCourse.set(
      courseId,
      cardCount > 0 || sequenceCount > 0 ? await ensureCourseBankBackingDeck(courseId) : null,
    );
  }

  const { removeQuestionSetLessonReference } = await import('../questions/questionSetRepository');

  const capturedSnapshot: LessonsSnapshot | null = await db.transaction(
    'rw',
    [
      db.courses,
      db.concepts,
      db.lessons,
      db.notes,
      db.noteAnnotations,
      db.lessonCards,
      db.lessonCardExposures,
      db.lessonCompletions,
      db.cards,
      db.questionSets,
      db.practiceNodes,
      db.practiceMilestones,
      db.sequences,
      db.occlusions,
      db.sessionHistory,
      db.courseAssessments,
      db.reviewHistory,
      db.schedulingUnits,
      db.coursePerformance,
      db.schedulingPerformance,
      db.tombstones,
    ],
    async (tx) => {
      const [lessons, explicitPracticeNodes] = await Promise.all([
        uniqueIds.length > 0
          ? db.lessons
              .bulkGet(uniqueIds)
              .then((rows) => rows.filter((lesson): lesson is Lesson => lesson !== undefined))
          : [],
        uniquePracticeNodeIds.length > 0
          ? db.practiceNodes
              .bulkGet(uniquePracticeNodeIds)
              .then((rows) =>
                rows.filter(
                  (node): node is QuestionSetPracticeNode =>
                    node !== undefined && node.type === 'question-set',
                ),
              )
          : [],
      ]);
      if (lessons.length === 0 && explicitPracticeNodes.length === 0) return null;

      const explicitPracticeCourseIds = [
        ...new Set(explicitPracticeNodes.map((node) => node.courseId)),
      ];
      for (const courseId of explicitPracticeCourseIds) {
        const course = await db.courses.get(courseId);
        if (!course || course.archived || !canEditLessons(course)) {
          throw new Error('This Course is read-only.');
        }
      }

      const existingIds = lessons.map((lesson) => lesson.id);
      const existingIdSet = new Set(existingIds);
      const courseIds = [...new Set(lessons.map((lesson) => lesson.courseId))];
      const now = Date.now();

      const [
        notes,
        lessonCards,
        exposures,
        completions,
        movedCards,
        sequences,
        occlusions,
        schedulingUnits,
        schedulingPerformances,
        questionSetsRaw,
        practiceNodes,
        allCourseLessons,
      ] =
        existingIds.length > 0
          ? await Promise.all([
              db.notes.where('lessonId').anyOf(existingIds).toArray(),
              db.lessonCards.where('lessonId').anyOf(existingIds).toArray(),
              db.lessonCardExposures.where('lessonId').anyOf(existingIds).toArray(),
              db.lessonCompletions
                .bulkGet(existingIds)
                .then((rows) => rows.filter((row): row is LessonCompletion => row !== undefined)),
              db.cards.where('primaryLessonId').anyOf(existingIds).toArray(),
              db.sequences.where('primaryLessonId').anyOf(existingIds).toArray(),
              db.occlusions.where('primaryLessonId').anyOf(existingIds).toArray(),
              db.schedulingUnits
                .bulkGet(existingIds)
                .then((rows) =>
                  rows.filter((row): row is SchedulingUnitRecord => row !== undefined),
                ),
              db.schedulingPerformance
                .bulkGet(existingIds)
                .then((rows) =>
                  rows.filter((row): row is SchedulingPerformance => row !== undefined),
                ),
              db.questionSets.where('lessonIds').anyOf(existingIds).toArray(),
              db.practiceNodes.where('courseId').anyOf(courseIds).toArray(),
              db.lessons.where('courseId').anyOf(courseIds).toArray(),
            ])
          : [[], [], [], [], [], [], [], [], [], [], [], []];

      const noteIds = notes.map((note) => note.id);
      const [noteAnnotations, courseSessionHistory, unitSessionHistory, reviewHistory] =
        existingIds.length > 0
          ? await Promise.all([
              noteIds.length > 0 ? db.noteAnnotations.where('noteId').anyOf(noteIds).toArray() : [],
              db.sessionHistory.where('courseId').anyOf(courseIds).toArray(),
              db.sessionHistory.where('schedulingUnitId').anyOf(existingIds).toArray(),
              movedCards.length > 0
                ? db.reviewHistory
                    .where('cardId')
                    .anyOf(movedCards.map((card) => card.id))
                    .toArray()
                : [],
            ])
          : [[], [], [], []];

      const dependentLessons = allCourseLessons.filter(
        (candidate) =>
          !existingIdSet.has(candidate.id) &&
          candidate.prerequisiteLessonIds?.some((prereqId) => existingIdSet.has(prereqId)),
      );
      const anchoredPracticeNodes = practiceNodes.filter(
        (node): node is QuestionSetPracticeNode =>
          node.type === 'question-set' &&
          typeof node.afterLessonId === 'string' &&
          existingIdSet.has(node.afterLessonId),
      );
      const removedPracticeNodes = uniqueBy(
        [...anchoredPracticeNodes, ...explicitPracticeNodes],
        (node) => node.id,
      );
      const removedPracticeIds = removedPracticeNodes.map((node) => node.id);
      const removedPracticeMilestones =
        removedPracticeIds.length > 0
          ? (await db.practiceMilestones.bulkGet(removedPracticeIds)).filter(
              (milestone): milestone is PracticeMilestone => milestone !== undefined,
            )
          : [];

      if (noteIds.length > 0) {
        await db.noteAnnotations.where('noteId').anyOf(noteIds).delete();
      }
      if (existingIds.length > 0) {
        await db.notes.where('lessonId').anyOf(existingIds).delete();
        await db.lessonCards.where('lessonId').anyOf(existingIds).delete();
        await db.lessonCardExposures.where('lessonId').anyOf(existingIds).delete();
        await db.lessonCompletions.bulkDelete(existingIds);
        await db.sessionHistory.where('schedulingUnitId').anyOf(existingIds).delete();
      }

      for (const courseId of courseIds) {
        const deletedIds = lessons
          .filter((lesson) => lesson.courseId === courseId)
          .map((lesson) => lesson.id);
        const deletedSet = new Set(deletedIds);
        const bankDeckId = bankDeckIdByCourse.get(courseId) ?? null;

        if (bankDeckId) {
          const courseMovedCards = movedCards.filter((card) => card.courseId === courseId);
          await db.cards
            .where('primaryLessonId')
            .anyOf(deletedIds)
            .modify(
              stampUpdatedAt(
                {
                  primaryLessonId: null,
                  deckId: bankDeckId,
                  schedulingUnitId: courseId,
                },
                now,
              ),
            );
          if (courseMovedCards.length > 0) {
            await db.reviewHistory
              .where('cardId')
              .anyOf(courseMovedCards.map((card) => card.id))
              .modify({
                primaryLessonId: null,
                deckId: bankDeckId,
                schedulingUnitId: courseId,
              });
          }
          await db.sequences
            .where('primaryLessonId')
            .anyOf(deletedIds)
            .modify(stampUpdatedAt({ primaryLessonId: null }, now));
        }
        await db.occlusions
          .where('primaryLessonId')
          .anyOf(deletedIds)
          .modify(stampUpdatedAt({ primaryLessonId: null }, now));

        for (const id of deletedIds) {
          await removeLessonSchedulingUnit(id);
          await removeQuestionSetLessonReference(courseId, id, now);
        }

        for (const dependent of dependentLessons) {
          if (dependent.courseId !== courseId || !dependent.prerequisiteLessonIds) continue;
          await db.lessons.update(
            dependent.id,
            stampUpdatedAt(
              {
                prerequisiteLessonIds: dependent.prerequisiteLessonIds.filter(
                  (target) => !deletedSet.has(target),
                ),
              },
              Math.max(now, dependent.updatedAt + 1),
            ),
          );
        }
      }

      for (const node of removedPracticeNodes) {
        await db.practiceNodes.delete(node.id);
        await recordTombstone(tx, 'practiceNodes', node.id, Math.max(now, node.updatedAt + 1));
      }
      if (removedPracticeMilestones.length > 0) {
        const milestoneKeys = removedPracticeMilestones.map((milestone) => milestone.nodeKey);
        await db.practiceMilestones.bulkDelete(milestoneKeys);
        await recordTombstones(tx, 'practiceMilestones', milestoneKeys);
      }

      if (existingIds.length > 0) {
        await db.lessons.bulkDelete(existingIds);
        await recordTombstones(tx, 'lessons', existingIds);
        await recordTombstones(tx, 'notes', noteIds);
        await recordTombstones(
          tx,
          'lessonCards',
          lessonCards.map((link) => link.id),
        );
        await recordTombstones(
          tx,
          'lessonCardExposures',
          exposures.map((exposure) => lessonCardExposureId(exposure.lessonId, exposure.cardId)),
        );
        await recordTombstones(
          tx,
          'lessonCompletions',
          completions.map((completion) => completion.lessonId),
        );
        await recordTombstones(
          tx,
          'schedulingUnits',
          schedulingUnits.map((unit) => unit.id),
        );
        await recordTombstones(
          tx,
          'schedulingPerformance',
          schedulingPerformances.map((perf) => perf.schedulingUnitId),
        );
      }

      const modifiedAssessmentsBefore: CourseAssessment[] = [];
      if (courseIds.length > 0) {
        const courseLinks = await db.lessonCards.toArray();
        for (const courseId of courseIds) {
          const deletedSet = new Set(
            lessons.filter((lesson) => lesson.courseId === courseId).map((lesson) => lesson.id),
          );
          const orderedLessons = allCourseLessons
            .filter((lesson) => lesson.courseId === courseId)
            .sort(lessonOrder);
          const precedingByDeletedId = new Map<string, string | null>();
          let lastSurvivingId: string | null = null;
          for (const candidate of orderedLessons) {
            if (deletedSet.has(candidate.id)) {
              precedingByDeletedId.set(candidate.id, lastSurvivingId);
            } else {
              lastSurvivingId = candidate.id;
            }
          }

          const [remainingLessons, courseCards, assessments, course, concepts] = await Promise.all([
            db.lessons.where('courseId').equals(courseId).toArray(),
            db.cards.where('courseId').equals(courseId).toArray(),
            db.courseAssessments.where('courseId').equals(courseId).toArray(),
            db.courses.get(courseId),
            db.concepts.where('courseId').equals(courseId).toArray(),
          ]);
          for (const assessment of assessments) {
            const lostPlacement =
              assessment.afterLessonId !== null && deletedSet.has(assessment.afterLessonId);
            const lostCustomLesson =
              assessment.coverageMode === 'custom' &&
              assessment.lessonIds.some((lessonId) => deletedSet.has(lessonId));
            let updated: CourseAssessment = {
              ...assessment,
              ...(lostPlacement
                ? { afterLessonId: precedingByDeletedId.get(assessment.afterLessonId!) ?? null }
                : {}),
              ...(lostCustomLesson
                ? {
                    lessonIds: assessment.lessonIds.filter((lessonId) => !deletedSet.has(lessonId)),
                  }
                : {}),
              ...(lostPlacement || lostCustomLesson ? { needsAuthorConfirmation: true } : {}),
            } as CourseAssessment;
            const withoutExclusions = { ...updated, excludedCardIds: [] } as CourseAssessment;
            const coveredCardIds = new Set(
              resolveAssessmentCoverage(
                withoutExclusions,
                remainingLessons,
                courseCards,
                courseLinks,
                undefined,
                { course, concepts },
              ).cards.map((card) => card.id),
            );
            const excludedCardIds = updated.excludedCardIds.filter((cardId) =>
              coveredCardIds.has(cardId),
            );
            const exclusionsChanged = excludedCardIds.length !== updated.excludedCardIds.length;
            if (exclusionsChanged) {
              updated = {
                ...updated,
                excludedCardIds,
                needsAuthorConfirmation: true,
              } as CourseAssessment;
            }
            if (lostPlacement || lostCustomLesson || exclusionsChanged) {
              modifiedAssessmentsBefore.push(assessment);
              await db.courseAssessments.put(stampUpdatedAt(updated, now));
            }
          }
          await syncCourseSchedulingUnits(courseId);
        }
      }

      return {
        lessons,
        dependentLessons,
        notes,
        noteAnnotations,
        lessonCards,
        lessonCardExposures: exposures,
        lessonCompletions: completions,
        cards: movedCards,
        sequences,
        occlusions,
        sessionHistory: uniqueBy(
          [...courseSessionHistory, ...unitSessionHistory],
          (entry) => entry.eventId,
        ),
        courseAssessments: modifiedAssessmentsBefore,
        reviewHistory,
        schedulingUnits,
        schedulingPerformance: schedulingPerformances,
        questionSets: uniqueBy(questionSetsRaw, (set) => set.id),
        questionSetPracticeNodes: removedPracticeNodes,
        practiceMilestones: removedPracticeMilestones,
      };
    },
  );
  if (capturedSnapshot && capturedSnapshot.lessons.length > 0) {
    scheduleAssetGc();
  }
  return capturedSnapshot;
}

/**
 * Delete multiple lessons atomically. See {@link deleteLessonsWithSnapshot}.
 */
export async function deleteLessons(ids: readonly string[]): Promise<void> {
  await deleteLessonsWithSnapshot(ids);
}

/**
 * Delete a lesson: remove its notes and lessonCard links in one transaction.
 * Cards whose primaryLessonId pointed here become unassigned (primaryLessonId set
 * to null) rather than deleted — they remain in the question bank. Sibling
 * lessons are not renumbered.
 */
export async function deleteLesson(id: string): Promise<void> {
  await deleteLessonsWithSnapshot([id]);
}
