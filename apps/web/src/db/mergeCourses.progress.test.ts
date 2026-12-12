import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Card, CourseRecord, Grade } from '@lacuna/core/db/types';
import { db } from './schema';
import { createCourse } from './courseRepository';
import {
  createLesson,
  linkCardToLesson,
  markLessonComplete,
  upsertLessonCardExposure,
} from './lessonRepository';
import { reviewHistoryEntryIdForEvent } from '@lacuna/core/db/reviewHistory';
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

  it('does not duplicate reviews when merging A into B and then B back into A', async () => {
    const courseA = await createCourse('Course A');
    const courseB = await createCourse('Course B');
    const lessonA = await createLesson(courseA.id, 'Cells');
    const cardA = await createLessonCard(
      courseA.id,
      lessonA.id,
      'front_back',
      'Osmosis',
      'Movement of water',
    );
    const t1 = 1_700_000_000_000;
    await reviewCard(courseA, cardA, { eventId: 'orig-1', grade: 3, now: t1 });

    // Merge A -> B
    const abInput = { courseIds: [courseA.id], files: [] };
    const abPreview = await previewCourseMerge(courseB.id, abInput);
    await mergeCourses(courseB.id, abInput, abPreview.fingerprint, { cards: {}, notes: {} });

    // Merge B -> A: A already has the original review, so nothing should be duplicated.
    const baInput = { courseIds: [courseB.id], files: [] };
    const baPreview = await previewCourseMerge(courseA.id, baInput);
    expect(baPreview).toMatchObject({ cardItems: [], newLessons: [], progressUpdates: 0 });
    await mergeCourses(courseA.id, baInput, baPreview.fingerprint, { cards: {}, notes: {} });

    expect(await db.reviewHistory.where('cardId').equals(cardA.id).count()).toBe(1);
    expect((await db.reviewActivity.get(cardA.id))?.timestamps).toEqual([t1]);
  });

  it('does not overwrite an unrelated card review row when a generated merge eventId collides', async () => {
    const destination = await createCourse('Destination');
    const source = await createCourse('Source');
    const other = await createCourse('Other');
    const destCard = await createCourseCard(destination.id, 'front_back', 'Q', 'A');
    const srcCard = await createCourseCard(source.id, 'front_back', 'Q', 'A');
    const unrelatedCard = await createCourseCard(other.id, 'front_back', 'Other Q', 'Other A');

    const t1 = 1_700_000_000_000;
    const collidingEventId = `merge:${destCard.id}:plain`;
    await reviewCard(other, unrelatedCard, { eventId: collidingEventId, grade: 3, now: t1 });
    await reviewCard(source, srcCard, { eventId: 'plain', grade: 4, now: t1 + DAY_MS });

    const input = { courseIds: [source.id], files: [] };
    const preview = await previewCourseMerge(destination.id, input);
    await mergeCourses(destination.id, input, preview.fingerprint, { cards: {}, notes: {} });

    expect(await db.reviewHistory.where('cardId').equals(unrelatedCard.id).count()).toBe(1);
    expect(
      (await db.reviewHistory.get(reviewHistoryEntryIdForEvent(collidingEventId)))?.cardId,
    ).toBe(unrelatedCard.id);
    expect(await db.reviewHistory.where('cardId').equals(destCard.id).count()).toBe(1);
  });

  it('retains newer opaque memory when merging both a logged duplicate and an opaque duplicate', async () => {
    const destination = await createCourse('Destination');
    const loggedSource = await createCourse('Logged');
    const opaqueSource = await createCourse('Opaque');
    const loggedCard = await createCourseCard(loggedSource.id, 'front_back', 'Q', 'A');
    const opaqueCard = await createCourseCard(opaqueSource.id, 'front_back', 'Q', 'A');

    const t1 = 1_700_000_000_000;
    const t2 = t1 + 5 * DAY_MS;
    await reviewCard(loggedSource, loggedCard, { eventId: 'logged-1', grade: 3, now: t1 });
    await db.cards.update(opaqueCard.id, {
      reps: 8,
      lapses: 1,
      state: 2,
      stability: 25,
      stabilityFast: 25,
      difficulty: 5,
      lastReviewed: t2,
      due: t2 + 25 * DAY_MS,
      scheduledDays: 25,
    });

    const input = { courseIds: [loggedSource.id, opaqueSource.id], files: [] };
    const preview = await previewCourseMerge(destination.id, input);
    await mergeCourses(destination.id, input, preview.fingerprint, { cards: {}, notes: {} });

    const [destCard] = await db.cards.where('courseId').equals(destination.id).toArray();
    expect(destCard).toMatchObject({
      reps: 8,
      stability: 25,
      lastReviewed: t2,
      due: t2 + 25 * DAY_MS,
    });
  });

  it('interleaves a source reset before its later review when merging into an opaque destination card', async () => {
    const destination = await createCourse('Destination');
    const source = await createCourse('Source');
    const destCard = await createCourseCard(destination.id, 'front_back', 'Q', 'A');
    const srcCard = await createCourseCard(source.id, 'front_back', 'Q', 'A');

    const t0 = 1_700_000_000_000;
    const tReset = t0 + DAY_MS;
    const tReview = tReset + DAY_MS;
    await db.cards.update(destCard.id, {
      reps: 8,
      state: 2,
      stability: 12,
      stabilityFast: 12,
      difficulty: 5,
      lastReviewed: t0,
      due: t0 + 12 * DAY_MS,
      scheduledDays: 12,
    });
    await db.cards.update(srcCard.id, {
      scheduleEdits: [{ at: tReset, kind: 'reset' }],
    });
    await reviewCard(source, (await db.cards.get(srcCard.id))!, {
      eventId: 'post-reset',
      grade: 3,
      now: tReview,
    });

    const input = { courseIds: [source.id], files: [] };
    const preview = await previewCourseMerge(destination.id, input);
    await mergeCourses(destination.id, input, preview.fingerprint, { cards: {}, notes: {} });

    const updated = (await db.cards.get(destCard.id))!;
    expect(updated.lastReviewed).toBe(tReview);
    expect(updated.state).not.toBe(0);
    expect(updated.due).not.toBeNull();
    expect(await db.reviewHistory.where('cardId').equals(destCard.id).count()).toBe(1);
  });

  it('keeps distinct progress for two source occlusions that reuse the same region id', async () => {
    const destination = await createCourse('Destination');
    const source1 = await createCourse('Source 1');
    const source2 = await createCourse('Source 2');
    const image = await storeImageBlob(
      new Blob(['diagram'], { type: 'image/png' }),
      'image/png',
      400,
      300,
    );
    const occ1 = await createOcclusion(source1.id, null, 'Diagram A', image.hash, [
      {
        id: 'r1',
        role: 'label',
        shape: 'rectangle',
        x: 0.1,
        y: 0.1,
        w: 0.2,
        h: 0.1,
        answerText: 'Nucleus',
      },
    ]);
    const occ2 = await createOcclusion(source2.id, null, 'Diagram B', image.hash, [
      {
        id: 'r1',
        role: 'label',
        shape: 'rectangle',
        x: 0.5,
        y: 0.5,
        w: 0.2,
        h: 0.1,
        answerText: 'Ribosome',
      },
    ]);
    const [card1] = await cardsForOcclusion(occ1);
    const [card2] = await cardsForOcclusion(occ2);
    const t1 = 1_700_000_000_000;
    const t2 = t1 + 4 * DAY_MS;
    await reviewCard(source1, card1, { eventId: 'occ-a', grade: 3, now: t1 });
    await reviewCard(source2, card2, { eventId: 'occ-b', grade: 4, now: t2 });

    const input = { courseIds: [source1.id, source2.id], files: [] };
    const preview = await previewCourseMerge(destination.id, input);
    await mergeCourses(destination.id, input, preview.fingerprint, {
      cards: {},
      notes: {},
      images: {},
    });

    const destOcclusions = await db.occlusions.where('courseId').equals(destination.id).toArray();
    const destA = destOcclusions.find((entry) => entry.name === 'Diagram A')!;
    const destB = destOcclusions.find((entry) => entry.name === 'Diagram B')!;
    const [destCardA] = await cardsForOcclusion(destA);
    const [destCardB] = await cardsForOcclusion(destB);
    expect(destCardA.lastReviewed).toBe(t1);
    expect(destCardB.lastReviewed).toBe(t2);
  });

  it('copies linked-lesson exposures for bank cards linked to matching lessons', async () => {
    const destination = await createCourse('Destination');
    const source = await createCourse('Source');
    const destLesson = await createLesson(destination.id, 'Cells');
    const sourceLesson = await createLesson(source.id, 'Cells');
    const destCard = await createCourseCard(destination.id, 'front_back', 'Osmosis', 'Water');
    const srcCard = await createCourseCard(source.id, 'front_back', 'Osmosis', 'Water');
    await linkCardToLesson(destLesson.id, destCard.id);
    await linkCardToLesson(sourceLesson.id, srcCard.id);
    const t1 = 1_700_000_000_000;
    await upsertLessonCardExposure(sourceLesson.id, srcCard.id, t1);

    const input = { courseIds: [source.id], files: [] };
    const preview = await previewCourseMerge(destination.id, input);
    expect(preview.progressUpdates).toBe(1);
    await mergeCourses(destination.id, input, preview.fingerprint, { cards: {}, notes: {} });

    expect(await db.lessonCardExposures.get([destLesson.id, destCard.id])).toMatchObject({
      taughtAt: t1,
    });
    expect((await previewCourseMerge(destination.id, input)).progressUpdates).toBe(0);
  });

  it('rejects a stale preview when a source lesson is completed during review', async () => {
    const destination = await createCourse('Destination');
    const source = await createCourse('Source');
    const sourceLesson = await createLesson(source.id, 'Summary');

    const input = { courseIds: [source.id], files: [] };
    const preview = await previewCourseMerge(destination.id, input);
    await markLessonComplete(sourceLesson.id, 1_700_000_000_000);

    await expect(
      mergeCourses(destination.id, input, preview.fingerprint, { cards: {}, notes: {} }),
    ).rejects.toThrow('changed during review');
  });
});
