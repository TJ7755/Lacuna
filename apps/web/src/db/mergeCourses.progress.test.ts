import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Card, CourseRecord, Grade } from '@lacuna/core/db/types';
import { db } from './schema';
import { createCourse } from './courseRepository';
import { createLesson, markLessonComplete, upsertLessonCardExposure } from './lessonRepository';
import {
  createCourseCard,
  createLessonBasicReversedPair,
  createLessonCard,
} from './cardRepository';
import { recordReview } from './reviewRepository';
import { createOcclusion, cardsForOcclusion } from './occlusionRepository';
import { storeImageBlob } from './assets';
import { mergeCourses, previewCourseMerge } from './mergeCourses';
import { buildPath } from '../course/pathConstruction';

const DAY_MS = 24 * 60 * 60 * 1000;

async function reviewCard(
  course: CourseRecord,
  card: Card,
  opts: { eventId: string; grade?: Grade; now: number },
): Promise<Card> {
  const result = await recordReview({
    card,
    deck: course,
    kind: 'course',
    sessionId: `session-${opts.eventId}`,
    eventId: opts.eventId,
    sessionKind: 'lesson',
    grade: opts.grade ?? 3,
    correct: (opts.grade ?? 3) >= 2,
    responseTimeSec: 2,
    distracted: false,
    now: opts.now,
  });
  return result.card;
}

beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe('mergeCourses progress preservation', () => {
  it('preserves FSRS memory, review history, activity, exposures, flags and lesson completions for new lessons and cards', async () => {
    const destination = await createCourse('Combined Biology');
    const source = await createCourse('Cells Module');
    const cellsLesson = await createLesson(source.id, 'Cells');
    const summaryLesson = await createLesson(source.id, 'Summary');

    const sourceCard = await createLessonCard(
      source.id,
      cellsLesson.id,
      'front_back',
      'What does a mitochondrion do?',
      'Produces ATP through respiration.',
    );
    const t1 = 1_700_000_000_000;
    const t2 = t1 + DAY_MS;
    let reviewed = await reviewCard(source, sourceCard, { eventId: 'src-1', grade: 3, now: t1 });
    reviewed = await reviewCard(source, reviewed, { eventId: 'src-2', grade: 4, now: t2 });
    await db.cards.update(sourceCard.id, { flagged: true, suspended: true });
    await upsertLessonCardExposure(cellsLesson.id, sourceCard.id, t1);
    await markLessonComplete(summaryLesson.id, t2);

    const bankCard = await createCourseCard(
      source.id,
      'front_back',
      'Define diffusion',
      'Net movement down a concentration gradient.',
    );
    const reviewedBank = await reviewCard(source, bankCard, {
      eventId: 'bank-1',
      grade: 3,
      now: t1,
    });

    const input = { courseIds: [source.id], files: [] };
    const preview = await previewCourseMerge(destination.id, input);
    await mergeCourses(destination.id, input, preview.fingerprint, { cards: {}, notes: {} });

    const destLessons = await db.lessons
      .where('courseId')
      .equals(destination.id)
      .sortBy('orderIndex');
    expect(destLessons.map((lesson) => lesson.name)).toEqual(['Cells', 'Summary']);
    const [destCells, destSummary] = destLessons;

    const destCards = await db.cards.where('courseId').equals(destination.id).toArray();
    const destLessonCard = destCards.find((card) => card.primaryLessonId === destCells.id)!;
    const destBankCard = destCards.find((card) => card.primaryLessonId === null)!;

    expect(destLessonCard).toMatchObject({
      reps: reviewed.reps,
      lapses: reviewed.lapses,
      state: reviewed.state,
      stability: reviewed.stability,
      stabilityFast: reviewed.stabilityFast,
      difficulty: reviewed.difficulty,
      lastReviewed: reviewed.lastReviewed,
      due: reviewed.due,
      scheduledDays: reviewed.scheduledDays,
      learningSteps: reviewed.learningSteps,
      flagged: true,
      suspended: true,
    });
    expect(destBankCard).toMatchObject({
      reps: reviewedBank.reps,
      state: reviewedBank.state,
      stability: reviewedBank.stability,
      due: reviewedBank.due,
    });

    const destHistory = await db.reviewHistory
      .where('cardId')
      .equals(destLessonCard.id)
      .sortBy('timestamp');
    expect(destHistory).toHaveLength(2);
    expect(destHistory.map((entry) => entry.courseId)).toEqual([destination.id, destination.id]);
    expect(destHistory.map((entry) => entry.primaryLessonId)).toEqual([destCells.id, destCells.id]);
    expect(destHistory.map((entry) => entry.timestamp)).toEqual([t1, t2]);

    // Source review history remains intact and distinct.
    const sourceHistory = await db.reviewHistory
      .where('cardId')
      .equals(sourceCard.id)
      .sortBy('timestamp');
    expect(sourceHistory.map((entry) => entry.eventId)).toEqual(['src-1', 'src-2']);
    expect(destHistory[0].id).not.toBe(sourceHistory[0].id);
    expect(destHistory[0].eventId).not.toBe(sourceHistory[0].eventId);

    // Review activity projection is populated for the destination card.
    const activity = await db.reviewActivity.get(destLessonCard.id);
    expect(activity?.timestamps).toEqual([t1, t2]);

    // Lesson exposure and cardless lesson completion are preserved so the course path shows completion.
    const exposure = await db.lessonCardExposures.get([destCells.id, destLessonCard.id]);
    expect(exposure?.taughtAt).toBe(t1);
    const completion = await db.lessonCompletions.get(destSummary.id);
    expect(completion?.completedAt).toBe(t2);

    const path = buildPath(
      destination,
      destLessons,
      [],
      new Map([
        [destCells.id, [destLessonCard]],
        [destSummary.id, []],
      ]),
      [],
      0,
      0,
      t2,
      {
        exposures: exposure ? [exposure] : [],
        lessonCompletions: completion ? [completion] : [],
        practiceMilestones: [],
      },
    );
    expect(path.filter((node) => node.nodeType === 'lesson').map((node) => node.status)).toEqual([
      'completed',
      'completed',
    ]);

    // Re-previewing after merge is completely idempotent.
    const repeat = await previewCourseMerge(destination.id, input);
    expect(repeat).toMatchObject({
      newLessons: [],
      noteItems: [],
      cardItems: [],
      imageItems: [],
      progressUpdates: 0,
    });
  });

  it('merges progress onto identical duplicate cards and replays combined review histories', async () => {
    const destination = await createCourse('Biology');
    const source = await createCourse('Biology Copy');
    const destLesson = await createLesson(destination.id, 'Cells');
    const sourceLesson = await createLesson(source.id, 'Cells');

    const destUnstudied = await createLessonCard(
      destination.id,
      destLesson.id,
      'front_back',
      'Osmosis',
      'Water movement across a partially permeable membrane.',
    );
    const sourceStudied = await createLessonCard(
      source.id,
      sourceLesson.id,
      'front_back',
      'Osmosis',
      'Water movement across a partially permeable membrane.',
    );

    const destBoth = await createLessonCard(
      destination.id,
      destLesson.id,
      'front_back',
      'Active transport',
      'Movement against a concentration gradient using ATP.',
    );
    const sourceBoth = await createLessonCard(
      source.id,
      sourceLesson.id,
      'front_back',
      'Active transport',
      'Movement against a concentration gradient using ATP.',
    );

    const t1 = 1_700_000_000_000;
    const t2 = t1 + 2 * DAY_MS;
    const reviewedSourceOnly = await reviewCard(source, sourceStudied, {
      eventId: 'osmosis-src',
      grade: 3,
      now: t1,
    });
    await upsertLessonCardExposure(sourceLesson.id, sourceStudied.id, t1);

    await reviewCard(destination, destBoth, { eventId: 'active-dest', grade: 3, now: t1 });
    await reviewCard(source, sourceBoth, { eventId: 'active-src', grade: 4, now: t2 });

    const input = { courseIds: [source.id], files: [] };
    const preview = await previewCourseMerge(destination.id, input);
    expect(preview).toMatchObject({
      newLessons: [],
      cardItems: [],
      noteItems: [],
      imageItems: [],
      duplicates: 2,
      progressUpdates: 2,
    });

    await mergeCourses(destination.id, input, preview.fingerprint, { cards: {}, notes: {} });

    const updatedUnstudied = (await db.cards.get(destUnstudied.id))!;
    expect(updatedUnstudied).toMatchObject({
      reps: reviewedSourceOnly.reps,
      state: reviewedSourceOnly.state,
      stability: reviewedSourceOnly.stability,
      due: reviewedSourceOnly.due,
    });
    expect(await db.lessonCardExposures.get([destLesson.id, destUnstudied.id])).toMatchObject({
      taughtAt: t1,
    });

    const updatedBoth = (await db.cards.get(destBoth.id))!;
    expect(updatedBoth.reps).toBe(2);
    expect(updatedBoth.lastReviewed).toBe(t2);
    expect(await db.reviewHistory.where('cardId').equals(destBoth.id).count()).toBe(2);

    // Repeating preview shows no remaining progress updates.
    const repeat = await previewCourseMerge(destination.id, input);
    expect(repeat.progressUpdates).toBe(0);
  });

  it('preserves independent progress on both sides of a merged basic_reversed pair', async () => {
    const destination = await createCourse('French');
    const source = await createCourse('Vocabulary');
    await createLesson(destination.id, 'Animals');
    const sourceLesson = await createLesson(source.id, 'Animals');
    const { card, reverse } = await createLessonBasicReversedPair(
      source.id,
      sourceLesson.id,
      'chat',
      'cat',
    );
    const t1 = 1_700_000_000_000;
    const t2 = t1 + DAY_MS;
    const reviewedFront = await reviewCard(source, card, {
      eventId: 'fr-front',
      grade: 3,
      now: t1,
    });
    const reviewedBack = await reviewCard(source, reverse, {
      eventId: 'fr-back',
      grade: 4,
      now: t2,
    });

    const input = { courseIds: [source.id], files: [] };
    const preview = await previewCourseMerge(destination.id, input);
    await mergeCourses(destination.id, input, preview.fingerprint, { cards: {}, notes: {} });

    const destCards = await db.cards.where('courseId').equals(destination.id).toArray();
    const destFront = destCards.find((entry) => entry.front === 'chat')!;
    const destBack = destCards.find((entry) => entry.front === 'cat')!;
    expect(destFront).toMatchObject({
      type: 'basic_reversed',
      reverseCardId: destBack.id,
      reps: reviewedFront.reps,
      stability: reviewedFront.stability,
      due: reviewedFront.due,
    });
    expect(destBack).toMatchObject({
      type: 'front_back',
      reverseCardId: destFront.id,
      reps: reviewedBack.reps,
      stability: reviewedBack.stability,
      due: reviewedBack.due,
    });
    expect(await db.reviewHistory.where('cardId').equals(destFront.id).count()).toBe(1);
    expect(await db.reviewHistory.where('cardId').equals(destBack.id).count()).toBe(1);
  });

  it('preserves progress on image occlusion cards when newly added and when duplicated', async () => {
    const destination = await createCourse('Anatomy');
    const source = await createCourse('Diagrams');
    const destLesson = await createLesson(destination.id, 'Cells');
    const sourceLesson = await createLesson(source.id, 'Cells');
    const image = await storeImageBlob(
      new Blob(['diagram'], { type: 'image/png' }),
      'image/png',
      400,
      300,
    );
    const regions = [
      {
        id: 'r1',
        role: 'label' as const,
        shape: 'rectangle' as const,
        x: 0.1,
        y: 0.1,
        w: 0.2,
        h: 0.1,
        answerText: 'Nucleus',
      },
    ];
    const sourceOcclusion = await createOcclusion(
      source.id,
      sourceLesson.id,
      'Cell diagram',
      image.hash,
      regions,
    );
    const [sourceOccCard] = await cardsForOcclusion(sourceOcclusion);
    const t1 = 1_700_000_000_000;
    const reviewed = await reviewCard(source, sourceOccCard, {
      eventId: 'occ-1',
      grade: 3,
      now: t1,
    });
    await upsertLessonCardExposure(sourceLesson.id, sourceOccCard.id, t1);

    const input = { courseIds: [source.id], files: [] };
    const preview = await previewCourseMerge(destination.id, input);
    await mergeCourses(destination.id, input, preview.fingerprint, {
      cards: {},
      notes: {},
      images: {},
    });

    const [destOcclusion] = await db.occlusions.where('courseId').equals(destination.id).toArray();
    const [destOccCard] = await cardsForOcclusion(destOcclusion);
    expect(destOccCard).toMatchObject({
      reps: reviewed.reps,
      stability: reviewed.stability,
      due: reviewed.due,
    });
    expect(await db.reviewHistory.where('cardId').equals(destOccCard.id).count()).toBe(1);
    expect(await db.lessonCardExposures.get([destLesson.id, destOccCard.id])).toMatchObject({
      taughtAt: t1,
    });

    // Now review the source occlusion card a second time and re-merge: duplicate occlusion gets updated.
    const t2 = t1 + 3 * DAY_MS;
    await reviewCard(source, reviewed, { eventId: 'occ-2', grade: 4, now: t2 });
    const secondPreview = await previewCourseMerge(destination.id, input);
    expect(secondPreview.imageItems).toHaveLength(0);
    expect(secondPreview.progressUpdates).toBe(1);
    await mergeCourses(destination.id, input, secondPreview.fingerprint, {
      cards: {},
      notes: {},
      images: {},
    });
    expect((await db.cards.get(destOccCard.id))!.reps).toBe(2);
    expect(await db.reviewHistory.where('cardId').equals(destOccCard.id).count()).toBe(2);
  });

  it('carries incoming progress when replacing an unstudied conflict card or keeping it as a copy', async () => {
    const destination = await createCourse('Chemistry');
    const source = await createCourse('Revision');
    const destLesson = await createLesson(destination.id, 'Bonding');
    const sourceLesson = await createLesson(source.id, 'Bonding');

    const destReplace = await createLessonCard(
      destination.id,
      destLesson.id,
      'front_back',
      'Ionic bond',
      'Old definition',
    );
    const srcReplace = await createLessonCard(
      source.id,
      sourceLesson.id,
      'front_back',
      'Ionic bond',
      'Electrostatic attraction between oppositely charged ions.',
    );

    const destKeep = await createLessonCard(
      destination.id,
      destLesson.id,
      'front_back',
      'Covalent bond',
      'My definition',
    );
    const srcCopy = await createLessonCard(
      source.id,
      sourceLesson.id,
      'front_back',
      'Covalent bond',
      'Shared pair of electrons.',
    );

    const t1 = 1_700_000_000_000;
    const reviewedReplace = await reviewCard(source, srcReplace, {
      eventId: 'rep-1',
      grade: 3,
      now: t1,
    });
    const reviewedCopy = await reviewCard(source, srcCopy, {
      eventId: 'copy-1',
      grade: 4,
      now: t1,
    });

    const input = { courseIds: [source.id], files: [] };
    const preview = await previewCourseMerge(destination.id, input);
    const replaceItem = preview.cardItems.find((item) => item.existing?.id === destReplace.id)!;
    const copyItem = preview.cardItems.find((item) => item.existing?.id === destKeep.id)!;

    await mergeCourses(destination.id, input, preview.fingerprint, {
      cards: {
        [replaceItem.key]: { primary: 0 },
        [copyItem.key]: { primary: -1, copies: [0] },
      },
      notes: {},
    });

    expect(await db.cards.get(destReplace.id)).toMatchObject({
      back: 'Electrostatic attraction between oppositely charged ions.',
      reps: reviewedReplace.reps,
      stability: reviewedReplace.stability,
    });
    expect(await db.cards.get(destKeep.id)).toMatchObject({
      back: 'My definition',
      reps: 0,
    });
    const copiedCard = (await db.cards.where('courseId').equals(destination.id).toArray()).find(
      (card) => card.back === 'Shared pair of electrons.',
    )!;
    expect(copiedCard).toMatchObject({
      reps: reviewedCopy.reps,
      stability: reviewedCopy.stability,
    });
  });
});
