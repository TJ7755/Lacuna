import { assertLessonPrerequisites } from '@lacuna/core/db/lessonPrerequisites';
import { jsonValuesEqual } from '@lacuna/core/db/lineageDiff';
import type { Card, Lesson, Note, NumericAnswerSpec } from '@lacuna/core/db/types';
import { db, makeId } from './schema';
import { buildCourseSharePayload } from './shareCoursePayload';
import type { ShareCard, ShareLesson, SharePayloadV6 } from './sharePayload';
import { type CourseFile, prepareCourseFileAssets } from './courseFile';
import { createBasicReversedPair, createCards, saveCardEdit, updateCard } from './cardRepository';
import { referencedAssetHashesInValues } from './assets';
import { createNote, updateNote } from './noteRepository';
import {
  ensureCourseBankBackingDeck,
  ensureLessonBackingDeck,
  syncCourseSchedulingUnits,
} from './backingDecks';
import { stampUpdatedAt } from './mutationStamp';
import { shareCardKindToType } from './lineageImportModel';
import { validateCardText } from '../items/cardAuthoring';
import { numericAnswerSpecIsValid } from '../items/numericAnswerSpec';
import {
  copyMergeImage,
  mergeImageKey,
  unpackMergeImage,
  type MergeImage,
} from './courseMergeImages';

type CardContent = Pick<
  Card,
  'type' | 'front' | 'back' | 'tags' | 'answerMode' | 'payload' | 'requireCorrectSpelling'
>;
type NoteContent = Pick<Note, 'name' | 'content'>;
type Content = CardContent | NoteContent;
type Candidate<T> = {
  content: T;
  source: string;
  pair?: { key: string; primary: boolean };
};
type AnswerDefaults = Pick<Card, 'answerMode' | 'requireCorrectSpelling'>;
type MergeItem<T> = {
  key: string;
  lessonKey: string | null;
  existing?: { id: string; content: T };
  incoming: Candidate<T>[];
};
type LessonPlan = {
  key: string;
  evidence: string;
  existing?: Lesson;
  incoming?: ShareLesson;
  prerequisites: string[];
};
export type CourseMergeInput = { courseIds: string[]; files: CourseFile[] };
export type CourseMergeDecision = {
  primary: number;
  copies?: number[];
  edited?: { title: string; body: string; numericAnswer?: NumericAnswerSpec };
};

export function mergeCardTextType(card: Pick<Card, 'type' | 'payload'>) {
  return card.payload?.kind === 'numeric' || card.payload?.kind === 'working'
    ? card.payload.kind
    : card.type;
}

export function canReplaceMergePair(
  type: ReturnType<typeof mergeCardTextType> | undefined,
  front: string,
  back: string,
  payload: Card['payload'],
) {
  return !payload && type !== 'cloze' && Boolean(front.trim() && back.trim());
}

export function mergeEditError(
  type: ReturnType<typeof mergeCardTextType> | undefined,
  { title, body, numericAnswer }: NonNullable<CourseMergeDecision['edited']>,
): string | undefined {
  if (!title.trim()) return type ? 'Enter a prompt.' : 'Enter a note title.';
  if (!type) return;
  if (type === 'numeric' && numericAnswer && !numericAnswerSpecIsValid(numericAnswer)) {
    return 'Enter a valid graded answer.';
  }
  const validity = validateCardText(type, title, body);
  if (!validity.backValid) return 'Enter an answer.';
  if (!validity.clozeValid) return 'Add at least one cloze deletion.';
}

const titleKey = (title: string) => title.trim().toLowerCase();
const cardKey = (card: CardContent) =>
  JSON.stringify([card.type === 'basic_reversed' ? 'front_back' : card.type, card.front.trim()]);
const noteKey = (note: NoteContent) => titleKey(note.name);
const scopedKey = (scope: string | null, key: string) => JSON.stringify([scope, key]);

function lessonEvidence(description: string | undefined, notes: string[], prompts: string[]) {
  return JSON.stringify([description ?? '', notes.sort(), prompts.sort()]);
}

function cardContent(card: ShareCard): CardContent[] {
  const content: CardContent = {
    type: shareCardKindToType(card.k),
    front: card.f,
    back: card.k === 1 ? '' : (card.b ?? ''),
    tags: [...(card.g ?? [])].sort(),
    answerMode: card.am,
    payload: card.p as CardContent['payload'],
    requireCorrectSpelling: card.rs,
  };
  return card.k === 2
    ? [content, { ...content, front: content.back, back: content.front }]
    : [content];
}

function localCardContent(card: Card): CardContent {
  return {
    type: card.type === 'basic_reversed' ? 'front_back' : card.type,
    front: card.front,
    back: card.back,
    tags: [...(card.tags ?? [])].sort(),
    answerMode: card.answerMode,
    payload: card.payload,
    requireCorrectSpelling: card.requireCorrectSpelling,
  };
}

function lessonDefaults(lesson?: LessonPlan): AnswerDefaults {
  return (
    lesson?.existing ?? {
      answerMode: lesson?.incoming?.am,
      requireCorrectSpelling: lesson?.incoming?.rs,
    }
  );
}

function effectiveAnswers(content: AnswerDefaults, defaults: AnswerDefaults) {
  return {
    answerMode: content.answerMode ?? defaults.answerMode ?? 'reveal',
    requireCorrectSpelling:
      content.requireCorrectSpelling ?? defaults.requireCorrectSpelling ?? false,
  };
}

function sameCardContent(left: CardContent, right: CardContent, defaults: AnswerDefaults) {
  return jsonValuesEqual(
    { ...left, ...effectiveAnswers(left, defaults) },
    { ...right, ...effectiveAnswers(right, defaults) },
  );
}

function addCandidate<T extends Content>(
  groups: Map<string, MergeItem<T>>,
  existing: Map<string, { id: string; content: T }[]>,
  lessonKey: string | null,
  key: string,
  candidate: Candidate<T>,
  sameContent: (left: T, right: T) => boolean = jsonValuesEqual,
) {
  const scoped = scopedKey(lessonKey, key);
  const matches = existing.get(scoped) ?? [];
  if (matches.some((match) => sameContent(match.content, candidate.content))) return false;
  const group = groups.get(scoped) ?? {
    key: scoped,
    lessonKey,
    existing: matches.length === 1 ? matches[0] : undefined,
    incoming: [],
  };
  if (group.incoming.some((entry) => sameContent(entry.content, candidate.content))) return false;
  group.incoming.push(candidate);
  groups.set(scoped, group);
  return true;
}

function indexLocal<T>(
  records: { id: string; lessonKey: string | null; content: T }[],
  key: (content: T) => string,
) {
  const indexed = new Map<string, { id: string; content: T }[]>();
  for (const record of records) {
    const scoped = scopedKey(record.lessonKey, key(record.content));
    const entries = indexed.get(scoped) ?? [];
    entries.push(record);
    indexed.set(scoped, entries);
  }
  return indexed;
}

async function readPlan(courseId: string, input: CourseMergeInput) {
  const destination = await db.courses.get(courseId);
  if (!destination || destination.archived || destination.distributedCopy?.locked) {
    throw new Error('Choose an editable destination course.');
  }
  const sourceIds = [...new Set(input.courseIds)];
  if (sourceIds.includes(courseId) || (!sourceIds.length && !input.files.length)) {
    throw new Error('Choose at least one other course.');
  }
  const storedLessons = await db.lessons.where('courseId').equals(courseId).sortBy('orderIndex');
  const storedCards = await db.cards.where('courseId').equals(courseId).toArray();
  const sourceCards = new Map(
    (await db.cards.where('courseId').anyOf(sourceIds).toArray()).map((card) => [card.id, card]),
  );
  const storedNotes = await db.notes
    .where('lessonId')
    .anyOf(storedLessons.map((lesson) => lesson.id))
    .toArray();
  const existingCards = indexLocal(
    storedCards
      .filter((card) => !card.sequenceItemId && !card.occlusionRegionId)
      .map((card) => ({
        id: card.id,
        lessonKey: card.primaryLessonId ?? null,
        content: localCardContent(card),
      })),
    cardKey,
  );
  const existingNotes = indexLocal(
    storedNotes.map((note) => ({
      id: note.id,
      lessonKey: note.lessonId,
      content: { name: note.name, content: note.content },
    })),
    noteKey,
  );
  const lessons = new Map<string, LessonPlan>();
  const lessonsByTitle = new Map<string, LessonPlan[]>();
  for (const existing of storedLessons) {
    const lesson = {
      key: existing.id,
      existing,
      prerequisites: [],
      evidence: lessonEvidence(
        existing.description,
        storedNotes.filter((note) => note.lessonId === existing.id).map((note) => note.name),
        storedCards
          .filter(
            (card) =>
              card.primaryLessonId === existing.id &&
              !card.occlusionRegionId &&
              !card.sequenceItemId,
          )
          .map((card) => card.front),
      ),
    };
    lessons.set(lesson.key, lesson);
    const title = titleKey(existing.name);
    lessonsByTitle.set(title, [...(lessonsByTitle.get(title) ?? []), lesson]);
  }
  const notes = new Map<string, MergeItem<NoteContent>>();
  const cards = new Map<string, MergeItem<CardContent>>();
  const images = new Map<
    string,
    { key: string; lessonKey: string | null; content: MergeImage; source: string }
  >();
  const localImages = await db.occlusions.where('courseId').equals(courseId).toArray();
  const imageKeys = new Set(
    localImages.map((image) => scopedKey(image.primaryLessonId, mergeImageKey(image))),
  );
  let duplicates = 0;
  let excluded = 0;
  const payloads: SharePayloadV6[] = [
    ...(await Promise.all(
      sourceIds.map((id) =>
        buildCourseSharePayload(id, { includeMedia: true, includeUnassigned: true }),
      ),
    )),
    ...input.files.map((file) => file.payload),
  ];
  for (const [sourceIndex, payload] of payloads.entries()) {
    const source = payload.course.n;
    excluded +=
      payload.questions.length + (payload.sequences?.length ?? 0) + payload.questionSets.length;
    const sourceLessons = new Map<string, string>();
    const titleCounts = new Map<string, number>();
    for (const lesson of payload.lessons) {
      const title = titleKey(lesson.n);
      titleCounts.set(title, (titleCounts.get(title) ?? 0) + 1);
    }
    const usedTargets = new Set<string>();
    const targets = payload.lessons.map((incoming, lessonIndex) => {
      const title = titleKey(incoming.n);
      const evidence = lessonEvidence(
        incoming.d,
        incoming.notes.map((note) => note.n),
        incoming.cards
          .filter((card) => !card.si && !card.oc)
          .flatMap(cardContent)
          .map((card) => card.front),
      );
      const matches = (lessonsByTitle.get(title) ?? []).filter(
        (lesson) => !usedTargets.has(lesson.key),
      );
      const matched =
        matches.length === 1 && titleCounts.get(title) === 1
          ? matches[0]
          : matches.find((lesson) => lesson.evidence === evidence);
      const target = matched ?? {
        key: `incoming:${sourceIndex}:${lessonIndex}`,
        incoming,
        prerequisites: [],
        evidence,
      };
      usedTargets.add(target.key);
      lessons.set(target.key, target);
      if (incoming.i) sourceLessons.set(incoming.i, target.key);
      return target;
    });
    for (const [index, target] of targets.entries()) {
      if (target.incoming !== payload.lessons[index]) continue;
      const title = titleKey(payload.lessons[index].n);
      lessonsByTitle.set(title, [...(lessonsByTitle.get(title) ?? []), target]);
    }
    function addCards(incoming: ShareCard[], target?: LessonPlan, sourceLesson?: ShareLesson) {
      const lessonKey = target?.key ?? null;
      const defaults = lessonDefaults(target);
      const targetAnswers = effectiveAnswers({}, defaults);
      const same = (left: CardContent, right: CardContent) =>
        sameCardContent(left, right, defaults);
      for (const card of incoming) {
        if (card.si || card.oc) continue;
        const live = sourceIds[sourceIndex] && card.id ? sourceCards.get(card.id) : undefined;
        const partner = live?.reverseCardId ? sourceCards.get(live.reverseCardId) : undefined;
        const primary = live?.type === 'basic_reversed' ? live : partner;
        const livePair =
          live &&
          partner?.reverseCardId === live.id &&
          primary?.type === 'basic_reversed' &&
          partner.courseId === live.courseId &&
          partner.primaryLessonId === live.primaryLessonId
            ? { key: primary.id, primary: primary.id === live.id }
            : undefined;
        const sourceAnswers = effectiveAnswers(
          { answerMode: card.am, requireCorrectSpelling: card.rs },
          { answerMode: sourceLesson?.am, requireCorrectSpelling: sourceLesson?.rs },
        );
        for (const value of cardContent(card)) {
          const content = {
            ...value,
            answerMode:
              value.answerMode ??
              (sourceAnswers.answerMode !== targetAnswers.answerMode
                ? sourceAnswers.answerMode
                : undefined),
            requireCorrectSpelling:
              value.requireCorrectSpelling ??
              (sourceAnswers.requireCorrectSpelling !== targetAnswers.requireCorrectSpelling
                ? sourceAnswers.requireCorrectSpelling
                : undefined),
          };
          if (
            !addCandidate(
              cards,
              existingCards,
              lessonKey,
              cardKey(content),
              { content, source, pair: livePair },
              same,
            )
          )
            duplicates++;
        }
      }
    }
    for (const [index, lesson] of payload.lessons.entries()) {
      const target = targets[index];
      if (target.incoming === lesson) {
        target.prerequisites = (lesson.pr ?? []).flatMap((id) => {
          const key = sourceLessons.get(id);
          return key && key !== target.key ? [key] : [];
        });
      }
      for (const note of lesson.notes) {
        const content = { name: note.n, content: note.c };
        if (!addCandidate(notes, existingNotes, target.key, noteKey(content), { content, source }))
          duplicates++;
      }
      addCards(lesson.cards, target, lesson);
    }
    addCards(payload.bankCards ?? []);
    for (const image of payload.occlusions ?? []) {
      const lessonKey = image.pl === undefined ? null : (targets[image.pl]?.key ?? null);
      const content = unpackMergeImage(image);
      const key = scopedKey(lessonKey, mergeImageKey(content));
      if (imageKeys.has(key)) {
        duplicates++;
      } else {
        imageKeys.add(key);
        images.set(key, { key, lessonKey, content, source });
      }
    }
  }
  const newLessons = [...lessons.values()].filter((lesson) => lesson.incoming);
  const noteItems = [...notes.values()];
  const storedCardsById = new Map(storedCards.map((card) => [card.id, card]));
  const cardItems = [...cards.values()].map((item) => {
    const stored = item.existing && storedCardsById.get(item.existing.id);
    const partner = stored?.reverseCardId && storedCardsById.get(stored.reverseCardId);
    const reverse =
      partner &&
      stored &&
      partner.reverseCardId === stored.id &&
      (stored.type === 'basic_reversed' || partner.type === 'basic_reversed')
        ? { id: partner.id, lessonId: partner.primaryLessonId, content: localCardContent(partner) }
        : undefined;
    return { ...item, paired: Boolean(reverse), reverse };
  });
  const imageItems = [...images.values()];
  const fingerprint = JSON.stringify([
    destination.updatedAt,
    storedLessons.map(({ id, answerMode, requireCorrectSpelling }) => [
      id,
      answerMode,
      requireCorrectSpelling,
    ]),
    newLessons,
    noteItems,
    cardItems,
    imageItems,
    duplicates,
    excluded,
  ]);
  return {
    destination,
    storedLessons,
    newLessons,
    noteItems,
    cardItems,
    imageItems,
    duplicates,
    excluded,
    fingerprint,
  };
}

export async function previewCourseMerge(courseId: string, input: CourseMergeInput) {
  return db.transaction('r', db.tables, () => readPlan(courseId, input));
}

function choose<T extends Content>(item: MergeItem<T>, decision?: CourseMergeDecision) {
  const primary = decision?.primary ?? (item.existing ? -1 : 0);
  const selected = primary < 0 ? item.existing?.content : item.incoming[primary]?.content;
  const edited = decision?.edited;
  if (edited) {
    const error = mergeEditError(
      selected && 'front' in selected ? mergeCardTextType(selected) : undefined,
      edited,
    );
    if (error) throw new Error(error);
  }
  const result =
    selected && edited
      ? 'front' in selected
        ? {
            ...selected,
            front: edited.title,
            back: selected.type === 'cloze' ? '' : edited.body,
            payload:
              selected.payload?.kind === 'numeric' && edited.numericAnswer
                ? { ...selected.payload, answer: edited.numericAnswer }
                : selected.payload,
          }
        : { ...selected, name: edited.title, content: edited.body }
      : selected;
  return {
    replacement: item.existing && (primary >= 0 || edited) ? result : undefined,
    primaryAddition: item.existing ? undefined : result,
    pair: item.existing || edited ? undefined : item.incoming[primary]?.pair,
    copies: [...new Set(decision?.copies ?? [])].flatMap((index) =>
      (index !== primary || edited) && item.incoming[index] ? [item.incoming[index].content] : [],
    ),
  };
}

async function replaceMergeCard(
  id: string,
  replacement: CardContent,
  updatedPartners: Set<string>,
  defaults: AnswerDefaults,
) {
  const original = await db.cards.get(id);
  const partner = original?.reverseCardId ? await db.cards.get(original.reverseCardId) : undefined;
  if (
    !original ||
    !partner ||
    partner.reverseCardId !== id ||
    (original.type !== 'basic_reversed' && partner.type !== 'basic_reversed')
  ) {
    await updateCard(id, replacement);
    return;
  }
  if (
    !canReplaceMergePair(replacement.type, replacement.front, replacement.back, replacement.payload)
  ) {
    throw new Error('Keep the incoming card as a separate copy to preserve this reversed pair.');
  }
  const changes = { ...replacement, type: original.type };
  if (updatedPartners.has(id)) {
    if (
      !sameCardContent({ ...localCardContent(original), type: original.type }, changes, defaults)
    ) {
      throw new Error(
        'The two results for a reversed pair disagree. Edit one side or make both results match.',
      );
    }
    return;
  }
  await saveCardEdit(id, changes);
  updatedPartners.add(partner.id);
}

export async function mergeCourses(
  courseId: string,
  input: CourseMergeInput,
  fingerprint: string,
  decisions: {
    notes: Record<string, CourseMergeDecision>;
    cards: Record<string, CourseMergeDecision>;
    images?: Record<string, CourseMergeDecision>;
  },
) {
  const storeAssets = await prepareCourseFileAssets(input.files);
  return db.transaction('rw', db.tables, async () => {
    const plan = await readPlan(courseId, input);
    if (plan.fingerprint !== fingerprint)
      throw new Error('A course changed during review. Review the merge again.');
    const noteChoices = plan.noteItems.map((item) => ({
      item,
      ...choose(item, decisions.notes[item.key]),
    }));
    const cardChoices = plan.cardItems.map((item) => ({
      item,
      ...choose(item, decisions.cards[item.key]),
    }));
    const imageChoices = plan.imageItems.filter(
      (image) => decisions.images?.[image.key]?.primary !== -1,
    );
    const contentChoices = [...noteChoices, ...cardChoices].flatMap(
      ({ replacement, primaryAddition, copies }) => [replacement, primaryAddition, ...copies],
    );
    await storeAssets(
      new Set([
        ...referencedAssetHashesInValues(
          contentChoices,
          plan.newLessons.map(({ incoming }) => incoming?.d),
        ),
        ...imageChoices.map(({ content }) => content.assetHash),
      ]),
    );
    const now = Date.now();
    const lessonIds = new Map([
      ...plan.storedLessons.map((lesson) => [lesson.id, lesson.id] as const),
      ...plan.newLessons.map((lesson) => [lesson.key, makeId()] as const),
    ]);
    const lastOrder = plan.storedLessons.at(-1)?.orderIndex ?? -1;
    const newLessons = plan.newLessons.map(({ key, incoming, prerequisites }, index): Lesson => ({
      id: lessonIds.get(key)!,
      courseId,
      name: incoming!.n,
      description: incoming!.d,
      releaseDate: incoming!.rd,
      examDate: incoming!.ed,
      timeZone: incoming!.tz,
      sessionFilter: incoming!.sf,
      answerMode: incoming!.am,
      requireCorrectSpelling: incoming!.rs,
      isExtension: incoming!.x === 1,
      prerequisiteLessonIds: [...new Set(prerequisites.map((id) => lessonIds.get(id)!))],
      orderIndex: lastOrder + index + 1,
      createdAt: now,
      updatedAt: now,
    }));
    assertLessonPrerequisites([...plan.storedLessons, ...newLessons]);
    await db.lessons.bulkAdd(newLessons);
    await syncCourseSchedulingUnits(courseId);
    const lessonsByKey = new Map([
      ...plan.storedLessons.map((lesson) => [lesson.id, lesson] as const),
      ...plan.newLessons.map(({ key }, index) => [key, newLessons[index]] as const),
    ]);
    for (const { item, replacement, primaryAddition, copies } of noteChoices) {
      if (replacement && item.existing) await updateNote(item.existing.id, replacement);
      for (const entry of primaryAddition ? [primaryAddition, ...copies] : copies) {
        await createNote(lessonIds.get(item.lessonKey!)!, entry.name, entry.content);
      }
    }
    const updatedPartners = new Set<string>();
    for (const { item, replacement } of cardChoices) {
      if (replacement && item.existing)
        await replaceMergeCard(
          item.existing.id,
          replacement,
          updatedPartners,
          lessonsByKey.get(item.lessonKey ?? '') ?? {},
        );
    }
    const partners = await db.cards.bulkGet([...updatedPartners]);
    const partnerContent = indexLocal(
      partners.flatMap((partner) =>
        partner
          ? [
              {
                id: partner.id,
                lessonKey: partner.primaryLessonId ?? null,
                content: localCardContent(partner),
              },
            ]
          : [],
      ),
      cardKey,
    );
    const additionsByItem = cardChoices.map(({ item, primaryAddition, copies, pair }) => {
      const defaults = lessonsByKey.get(item.lessonKey ?? '') ?? {};
      // Suppress only the matching primary. An explicitly requested copy is still separate.
      const primary =
        primaryAddition &&
        !partnerContent
          .get(scopedKey(item.lessonKey, cardKey(primaryAddition)))
          ?.some((partner) => sameCardContent(partner.content, primaryAddition, defaults))
          ? primaryAddition
          : undefined;
      return { item, primary, copies, pair };
    });
    const pairSides = new Map<string, { front?: CardContent; back?: CardContent }>();
    for (const { pair, primary } of additionsByItem) {
      if (!pair || !primary) continue;
      const sides = pairSides.get(pair.key) ?? {};
      if (pair.primary) sides.front = primary;
      else sides.back = primary;
      pairSides.set(pair.key, sides);
    }
    for (const { item, primary, copies, pair } of additionsByItem) {
      const sides = primary && pair ? pairSides.get(pair.key) : undefined;
      const linked =
        sides?.front && sides.back ? { front: sides.front, back: sides.back } : undefined;
      const additions = primary && !linked ? [primary, ...copies] : copies;
      if (!additions.length && !(linked && pair?.primary)) continue;
      const lessonId = item.lessonKey ? lessonIds.get(item.lessonKey)! : null;
      const deckId = lessonId
        ? await ensureLessonBackingDeck(courseId, lessonId)
        : await ensureCourseBankBackingDeck(courseId);
      const scope = { courseId, primaryLessonId: lessonId };
      if (linked && pair?.primary) {
        const { front, back } = linked;
        const { reverse } = await createBasicReversedPair(
          deckId,
          front.front,
          front.back,
          front.tags,
          {
            ...scope,
            answerMode: front.answerMode,
            requireCorrectSpelling: front.requireCorrectSpelling,
          },
        );
        await updateCard(reverse.id, back);
      }
      if (!additions.length) continue;
      await createCards(deckId, additions, scope);
    }
    for (const image of imageChoices) {
      const lessonId = image.lessonKey ? lessonIds.get(image.lessonKey)! : null;
      await copyMergeImage(courseId, lessonId, image.content);
    }
    await db.courses.update(courseId, stampUpdatedAt({}));
  });
}
