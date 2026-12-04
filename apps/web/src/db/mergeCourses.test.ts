import 'fake-indexeddb/auto';
import { beforeEach, expect, it } from 'vitest';
import { db } from './schema';
import { createCourse } from './courseRepository';
import { createLesson } from './lessonRepository';
import {
  createCourseCard,
  createLessonBasicReversedPair,
  createLessonCard,
} from './cardRepository';
import { createNote } from './noteRepository';
import { mergeCourses, previewCourseMerge } from './mergeCourses';
import { buildCourseFile, decodeCourseFile } from './courseFile';
import { assetUrl, storeImageBlob } from './assets';
import { createOcclusion } from './occlusionRepository';

beforeEach(async () => {
  await db.delete();
  await db.open();
});

it('merges two courses into an existing destination without resetting progress or adding duplicates twice', async () => {
  const destination = await createCourse('Biology');
  const revision = await createCourse('Revision');
  const practicals = await createCourse('Practicals');
  const localLesson = await createLesson(destination.id, 'Cells');
  const revisionLesson = await createLesson(revision.id, 'Cells');
  const practicalLesson = await createLesson(practicals.id, 'Diffusion');
  const local = await createLessonCard(
    destination.id,
    localLesson.id,
    'front_back',
    'Osmosis',
    'My answer',
  );
  await db.cards.update(local.id, { reps: 11 });
  await createLessonCard(
    revision.id,
    revisionLesson.id,
    'front_back',
    'Osmosis',
    'Incoming answer',
  );
  await createNote(practicalLesson.id, 'Method', 'Measure the mass.');
  const input = { courseIds: [revision.id, practicals.id], files: [] };
  const preview = await previewCourseMerge(destination.id, input);
  expect(preview.cardItems[0].existing?.id).toBe(local.id);
  await mergeCourses(destination.id, input, preview.fingerprint, {
    cards: { [preview.cardItems[0].key]: { primary: -1, copies: [0] } },
    notes: {},
  });
  expect(await db.cards.get(local.id)).toMatchObject({ back: 'My answer', reps: 11 });
  expect(await db.courses.count()).toBe(3);
  expect(await db.lessons.where('courseId').equals(destination.id).count()).toBe(2);
  const repeat = await previewCourseMerge(destination.id, input);
  expect(repeat).toMatchObject({ newLessons: [], cardItems: [], noteItems: [], duplicates: 2 });
});

it('merges a course file and refuses to apply a stale preview', async () => {
  const destination = await createCourse('Biology');
  const source = await createCourse('Revision');
  const lesson = await createLesson(source.id, 'Cells');
  await createNote(lesson.id, 'Summary', 'Cell structure');
  const input = {
    courseIds: [],
    files: [await decodeCourseFile(await buildCourseFile(source.id))],
  };
  const preview = await previewCourseMerge(destination.id, input);
  await createLesson(destination.id, 'Cells');
  await expect(
    mergeCourses(destination.id, input, preview.fingerprint, { cards: {}, notes: {} }),
  ).rejects.toThrow('changed during review');
  const current = await previewCourseMerge(destination.id, input);
  await mergeCourses(destination.id, input, current.fingerprint, { cards: {}, notes: {} });
  expect(await db.notes.count()).toBe(2);
  expect(await db.courses.count()).toBe(2);
});

it('keeps images and mask pairings from a course file and skips the same occlusion on retry', async () => {
  const source = await createCourse('Revision');
  const lesson = await createLesson(source.id, 'Cells');
  const image = await storeImageBlob(
    new Blob(['diagram'], { type: 'image/png' }),
    'image/png',
    600,
    400,
  );
  await createLessonCard(
    source.id,
    lesson.id,
    'front_back',
    'Describe this cell',
    `![Cell](${assetUrl(image.hash)})`,
  );
  await createOcclusion(source.id, lesson.id, 'Animal cell', image.hash, [
    {
      id: 'label',
      role: 'label',
      shape: 'rectangle',
      x: 0.1,
      y: 0.2,
      w: 0.2,
      h: 0.1,
      answerText: 'Nucleus',
    },
    {
      id: 'feature',
      role: 'feature',
      shape: 'rectangle',
      x: 0.3,
      y: 0.2,
      w: 0.2,
      h: 0.1,
      pairedRegionId: 'label',
    },
  ]);
  const file = await decodeCourseFile(await buildCourseFile(source.id));
  await db.delete();
  await db.open();
  const destination = await createCourse('Biology');
  const input = { courseIds: [], files: [file] };
  const preview = await previewCourseMerge(destination.id, input);
  await mergeCourses(destination.id, input, preview.fingerprint, {
    cards: {},
    notes: {},
    images: {},
  });
  const [copied] = await db.occlusions.where('courseId').equals(destination.id).toArray();
  expect(copied.assetHash).toBe(image.hash);
  expect(copied.regions[0].id).not.toBe('label');
  expect(copied.regions[1].pairedRegionId).toBe(copied.regions[0].id);
  expect(await db.assets.get(image.hash)).toBeDefined();
  expect(await db.cards.where('courseId').equals(destination.id).count()).toBe(3);
  await expect(previewCourseMerge(destination.id, input)).resolves.toMatchObject({
    imageItems: [],
    cardItems: [],
    duplicates: 2,
  });
});

it('applies a learner-edited result to the destination card without replacing its identity or progress', async () => {
  const destination = await createCourse('Biology');
  const source = await createCourse('Revision');
  const cells = await createLesson(destination.id, 'Cells');
  const sourceCells = await createLesson(source.id, 'Cells');
  const local = await createLessonCard(
    destination.id,
    cells.id,
    'front_back',
    'Osmosis',
    'My answer',
  );
  await db.cards.update(local.id, { reps: 24 });
  const incoming = await createLessonCard(
    source.id,
    sourceCells.id,
    'front_back',
    'Osmosis',
    'Incoming answer',
  );
  const input = { courseIds: [source.id], files: [] };
  const preview = await previewCourseMerge(destination.id, input);
  await mergeCourses(destination.id, input, preview.fingerprint, {
    cards: {
      [preview.cardItems[0].key]: {
        primary: -1,
        edited: { title: 'Osmosis', body: 'Edited answer' },
      },
    },
    notes: {},
  });
  expect(await db.cards.get(local.id)).toMatchObject({ back: 'Edited answer', reps: 24 });
  expect(await db.cards.get(incoming.id)).toMatchObject({ back: 'Incoming answer' });
});

it('keeps distinct same-name lessons and includes unassigned cards and image masks from local courses', async () => {
  const destination = await createCourse('Biology');
  const source = await createCourse('Revision');
  const first = await createLesson(source.id, 'Topic');
  const second = await createLesson(source.id, 'Topic');
  await createNote(first.id, 'First note', 'First lesson');
  await createNote(second.id, 'Second note', 'Second lesson');
  await createCourseCard(source.id, 'front_back', 'Bank prompt', 'Bank answer');
  const image = await storeImageBlob(
    new Blob(['diagram'], { type: 'image/png' }),
    'image/png',
    600,
    400,
  );
  await createOcclusion(source.id, null, 'Diagram', image.hash, [
    {
      id: 'region',
      role: 'label',
      shape: 'rectangle',
      x: 0.1,
      y: 0.2,
      w: 0.2,
      h: 0.1,
      answerText: 'Label',
    },
  ]);
  const input = { courseIds: [source.id], files: [] };
  const preview = await previewCourseMerge(destination.id, input);
  expect(preview.newLessons).toHaveLength(2);
  expect(preview.cardItems).toHaveLength(1);
  expect(preview.imageItems).toHaveLength(1);
  await mergeCourses(destination.id, input, preview.fingerprint, { cards: {}, notes: {} });
  const lessons = await db.lessons.where('courseId').equals(destination.id).sortBy('orderIndex');
  expect(await db.notes.where('lessonId').equals(lessons[0].id).first()).toMatchObject({
    name: 'First note',
  });
  expect(await db.notes.where('lessonId').equals(lessons[1].id).first()).toMatchObject({
    name: 'Second note',
  });
  await expect(previewCourseMerge(destination.id, input)).resolves.toMatchObject({
    newLessons: [],
    noteItems: [],
    cardItems: [],
    imageItems: [],
    duplicates: 4,
  });
});

it('rejects a blank edited answer and keeps both IDs and histories when applying a paired card change', async () => {
  const destination = await createCourse('French');
  const source = await createCourse('Vocabulary');
  const words = await createLesson(destination.id, 'Animals');
  const sourceWords = await createLesson(source.id, 'Animals');
  const { card, reverse } = await createLessonBasicReversedPair(
    destination.id,
    words.id,
    'chat',
    'cat',
  );
  await db.cards.update(card.id, { reps: 12 });
  await db.cards.update(reverse.id, { reps: 9 });
  await createLessonBasicReversedPair(source.id, sourceWords.id, 'chat', 'cat (noun)');
  const input = { courseIds: [source.id], files: [] };
  const preview = await previewCourseMerge(destination.id, input);
  const key = preview.cardItems.find((item) => item.existing?.id === card.id)!.key;
  const reverseKey = preview.cardItems.find(
    (item) => item.incoming[0].content.front === 'cat (noun)',
  )!.key;
  await expect(
    mergeCourses(destination.id, input, preview.fingerprint, {
      cards: { [key]: { primary: -1, edited: { title: 'chat', body: ' ' } } },
      notes: {},
    }),
  ).rejects.toThrow('Enter an answer.');
  await db.cards.update(reverse.id, { tags: ['edited after preview'] });
  const explicit = { cards: { [key]: { primary: 0 }, [reverseKey]: { primary: 0 } }, notes: {} };
  await expect(mergeCourses(destination.id, input, preview.fingerprint, explicit)).rejects.toThrow(
    'changed during review',
  );
  const refreshed = await previewCourseMerge(destination.id, input);
  await mergeCourses(destination.id, input, refreshed.fingerprint, {
    cards: explicit.cards,
    notes: {},
  });
  expect(await db.cards.get(card.id)).toMatchObject({
    back: 'cat (noun)',
    reps: 12,
    reverseCardId: reverse.id,
  });
  expect(await db.cards.get(reverse.id)).toMatchObject({
    front: 'cat (noun)',
    reps: 9,
    reverseCardId: card.id,
  });
  expect(await db.cards.where('courseId').equals(destination.id).count()).toBe(2);
});

it.each(['live', 'legacy file'] as const)(
  'preserves the reverse-card relationship from a %s source',
  async (sourceType) => {
    const destination = await createCourse('French');
    const source = await createCourse('Vocabulary');
    const localWords = await createLesson(destination.id, 'Animals');
    const sourceWords = await createLesson(source.id, 'Animals');
    await db.lessons.update(sourceWords.id, { answerMode: 'type', requireCorrectSpelling: true });
    const input = {
      courseIds: sourceType === 'live' ? [source.id] : [],
      files: [] as Awaited<ReturnType<typeof decodeCourseFile>>[],
    };
    if (sourceType === 'live') {
      await createLessonBasicReversedPair(source.id, sourceWords.id, 'chat', 'cat');
    } else {
      const file = await decodeCourseFile(await buildCourseFile(source.id));
      file.payload.lessons[0].cards.push({ k: 2, f: 'chat', b: 'cat' });
      input.files.push(file);
    }

    const preview = await previewCourseMerge(destination.id, input);
    await mergeCourses(destination.id, input, preview.fingerprint, { cards: {}, notes: {} });
    const cards = await db.cards.where('courseId').equals(destination.id).toArray();
    const card = cards.find(({ front }) => front === 'chat')!;
    const reverse = cards.find(({ front }) => front === 'cat')!;
    expect(cards).toHaveLength(2);
    expect(card).toMatchObject({
      primaryLessonId: localWords.id,
      answerMode: 'type',
      requireCorrectSpelling: true,
    });
    expect(reverse).toMatchObject({
      answerMode: 'type',
      requireCorrectSpelling: true,
    });
    if (sourceType === 'live') {
      expect(card).toMatchObject({ type: 'basic_reversed', reverseCardId: reverse.id });
      expect(reverse).toMatchObject({ reverseCardId: card.id, conceptId: card.conceptId });
    } else {
      expect(card.type).toBe('front_back');
      expect(card.reverseCardId).toBeFalsy();
      expect(reverse.reverseCardId).toBeFalsy();
    }
  },
);

it('does not store media used only by a skipped merge item', async () => {
  const source = await createCourse('Revision');
  const lesson = await createLesson(source.id, 'Cells');
  const image = await storeImageBlob(
    new Blob(['diagram'], { type: 'image/png' }),
    'image/png',
    10,
    10,
  );
  await createNote(lesson.id, 'Diagram', `![Cell](${assetUrl(image.hash)})`);
  const file = await decodeCourseFile(await buildCourseFile(source.id));
  await db.delete();
  await db.open();
  const destination = await createCourse('Biology');
  const input = { courseIds: [], files: [file] };
  const preview = await previewCourseMerge(destination.id, input);
  await mergeCourses(destination.id, input, preview.fingerprint, {
    cards: {},
    notes: { [preview.noteItems[0].key]: { primary: -1 } },
  });
  expect(await db.assets.get(image.hash)).toBeUndefined();
});

it('treats identical text with different inherited answer settings as a choice', async () => {
  const destination = await createCourse('French');
  const source = await createCourse('Vocabulary');
  const localWords = await createLesson(destination.id, 'Animals');
  const sourceWords = await createLesson(source.id, 'Animals');
  await db.lessons.update(sourceWords.id, { answerMode: 'type', requireCorrectSpelling: true });
  const local = await createLessonCard(destination.id, localWords.id, 'front_back', 'chat', 'cat');
  await createLessonCard(source.id, sourceWords.id, 'front_back', 'chat', 'cat');
  const input = { courseIds: [source.id], files: [] };

  const preview = await previewCourseMerge(destination.id, input);
  expect(preview.cardItems).toHaveLength(1);
  expect(preview.cardItems[0].existing?.id).toBe(local.id);
  await mergeCourses(destination.id, input, preview.fingerprint, {
    cards: { [preview.cardItems[0].key]: { primary: 0 } },
    notes: {},
  });
  expect(await db.cards.get(local.id)).toMatchObject({
    answerMode: 'type',
    requireCorrectSpelling: true,
  });
});

it('saves both an edited new result and its explicitly selected original copy', async () => {
  const destination = await createCourse('Biology');
  const source = await createCourse('Revision');
  const topic = await createLesson(source.id, 'Cells');
  await createNote(topic.id, 'Published summary', 'Published text');
  const input = { courseIds: [source.id], files: [] };
  const preview = await previewCourseMerge(destination.id, input);
  await mergeCourses(destination.id, input, preview.fingerprint, {
    cards: {},
    notes: {
      [preview.noteItems[0].key]: {
        primary: 0,
        copies: [0],
        edited: { title: 'My summary', body: 'Published text' },
      },
    },
  });
  const lesson = await db.lessons.where('courseId').equals(destination.id).first();
  expect(await db.notes.where('lessonId').equals(lesson!.id).keys()).toHaveLength(2);
  const notes = await db.notes.where('lessonId').equals(lesson!.id).toArray();
  expect(notes.map(({ name }) => name).sort()).toEqual(['My summary', 'Published summary']);
});

it('persists a numeric edit as the graded answer while retaining the explanation', async () => {
  const destination = await createCourse('Maths');
  const source = await createCourse('Revision');
  const topic = await createLesson(source.id, 'Algebra');
  const prompt = 'Find x.';
  await createLessonCard(source.id, topic.id, 'front_back', prompt, 'Show your working.', [], {
    v: 1,
    kind: 'numeric',
    answer: { kind: 'exact', value: '4' },
  });
  const input = { courseIds: [source.id], files: [] };
  const preview = await previewCourseMerge(destination.id, input);
  const key = preview.cardItems[0].key;
  await mergeCourses(destination.id, input, preview.fingerprint, {
    notes: {},
    cards: {
      [key]: {
        primary: 0,
        edited: {
          title: prompt,
          body: 'Show your working.',
          numericAnswer: { kind: 'within', value: '5', tolerance: 0.1 },
        },
      },
    },
  });
  expect(await db.cards.where('courseId').equals(destination.id).first()).toMatchObject({
    back: 'Show your working.',
    payload: { kind: 'numeric', answer: { kind: 'within', value: '5', tolerance: 0.1 } },
  });
});
