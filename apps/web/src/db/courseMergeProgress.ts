import type { Transaction } from 'dexie';
import { jsonValuesEqual } from '@lacuna/core/db/lineageDiff';
import {
  reviewHistoryEntryIdForEvent,
  type ReviewHistoryEntry,
} from '@lacuna/core/db/reviewHistory';
import type {
  Card,
  CourseRecord,
  FsrsParameters,
  Grade,
  LessonCardExposure,
  LessonCardLink,
  LessonCompletion,
  ScheduleEdit,
  SchedulingUnitRecord,
} from '@lacuna/core/db/types';
import { applyReview, makeEngine } from '@lacuna/core/fsrs/fsrs';
import { defaultFsrsParameters } from '@lacuna/core/fsrs/params';
import { hasCompleteMemoryHistory, replayCards } from '../sync/snapshotReviews';
import { clearTombstones, lessonCardExposureId, stampUpdatedAt } from './mutationStamp';
import { applyScheduleEdit, mergeScheduleEdits } from './scheduleEdits';
import { db } from './schema';

const MEMORY_FIELDS = [
  'stability',
  'stabilityFast',
  'difficulty',
  'lastReviewed',
  'reps',
  'lapses',
  'state',
  'due',
  'scheduledDays',
  'learningSteps',
] as const;

const MERGE_EVENT_PREFIX = /^merge:[^:]+:/;

type CardMemoryPatch = Pick<Card, (typeof MEMORY_FIELDS)[number]> &
  Pick<Card, 'scheduleEdits' | 'suspended' | 'flagged' | 'buriedUntil'>;

export interface MergeProgressContext {
  cardsById: Map<string, Card>;
  reviewsByCard: Map<string, ReviewHistoryEntry[]>;
  exposuresByKey: Map<string, LessonCardExposure>;
  exposuresByCard: Map<string, LessonCardExposure[]>;
  linkedLessonIdsByCard: Map<string, Set<string>>;
  completionsByLesson: Map<string, LessonCompletion>;
  courses: CourseRecord[];
  schedulingUnits: SchedulingUnitRecord[];
}

export interface MergedCardProgress {
  changed: boolean;
  cardPatch?: Partial<CardMemoryPatch>;
  addedReviews: ReviewHistoryEntry[];
  addedExposures: LessonCardExposure[];
}

function hasCardMemoryState(card: Card): boolean {
  return (
    card.state !== 0 ||
    card.reps > 0 ||
    card.lapses > 0 ||
    card.lastReviewed !== null ||
    card.due !== null ||
    card.stability !== null ||
    card.stabilityFast !== null ||
    card.difficulty !== null ||
    card.scheduledDays > 0 ||
    card.learningSteps > 0 ||
    Boolean(card.scheduleEdits?.length)
  );
}

/** Strip any prior `merge:<cardId>:` wrapper so cyclic merges (A -> B -> A) recognise the same review. */
function originReviewKey(entry: ReviewHistoryEntry): string {
  let key = entry.eventId ?? entry.id;
  while (MERGE_EVENT_PREFIX.test(key)) {
    key = key.replace(MERGE_EVENT_PREFIX, '');
  }
  return key;
}

/** Deterministic per-destination event id so re-merging the same source is idempotent
 *  without colliding with the source card's own reviewHistory rows. */
function mergedReviewEventId(destCardId: string, sourceEntry: ReviewHistoryEntry): string {
  return `merge:${destCardId}:${originReviewKey(sourceEntry)}`;
}

export async function loadMergeProgressContext(
  destination: CourseRecord,
  destinationCards: readonly Card[],
  sourceCards: readonly Card[],
  lessonIds: readonly string[],
): Promise<MergeProgressContext> {
  const cardsById = new Map<string, Card>();
  for (const card of destinationCards) cardsById.set(card.id, card);
  for (const card of sourceCards) cardsById.set(card.id, card);

  const allCardIds = [...cardsById.keys()];
  const uniqueLessonIds = [...new Set(lessonIds)];
  const [reviews, exposures, lessonLinks, completions, schedulingUnits] = await Promise.all([
    allCardIds.length > 0
      ? db.reviewHistory.where('cardId').anyOf(allCardIds).toArray()
      : ([] as ReviewHistoryEntry[]),
    uniqueLessonIds.length > 0
      ? db.lessonCardExposures.where('lessonId').anyOf(uniqueLessonIds).toArray()
      : ([] as LessonCardExposure[]),
    allCardIds.length > 0
      ? db.lessonCards.where('cardId').anyOf(allCardIds).toArray()
      : ([] as LessonCardLink[]),
    uniqueLessonIds.length > 0
      ? db.lessonCompletions.where('lessonId').anyOf(uniqueLessonIds).toArray()
      : ([] as LessonCompletion[]),
    db.schedulingUnits.where('courseId').equals(destination.id).toArray(),
  ]);

  const reviewsByCard = new Map<string, ReviewHistoryEntry[]>();
  for (const entry of reviews) {
    const bucket = reviewsByCard.get(entry.cardId);
    if (bucket) bucket.push(entry);
    else reviewsByCard.set(entry.cardId, [entry]);
  }
  const exposuresByKey = new Map<string, LessonCardExposure>();
  const exposuresByCard = new Map<string, LessonCardExposure[]>();
  for (const exposure of exposures) {
    exposuresByKey.set(lessonCardExposureId(exposure.lessonId, exposure.cardId), exposure);
    const bucket = exposuresByCard.get(exposure.cardId);
    if (bucket) bucket.push(exposure);
    else exposuresByCard.set(exposure.cardId, [exposure]);
  }
  const linkedLessonIdsByCard = new Map<string, Set<string>>();
  for (const link of lessonLinks) {
    let set = linkedLessonIdsByCard.get(link.cardId);
    if (!set) {
      set = new Set();
      linkedLessonIdsByCard.set(link.cardId, set);
    }
    set.add(link.lessonId);
  }
  const completionsByLesson = new Map<string, LessonCompletion>(
    completions.map((completion) => [completion.lessonId, completion]),
  );

  return {
    cardsById,
    reviewsByCard,
    exposuresByKey,
    exposuresByCard,
    linkedLessonIdsByCard,
    completionsByLesson,
    courses: [destination],
    schedulingUnits,
  };
}

function copyMemoryFields(source: Card): Pick<Card, (typeof MEMORY_FIELDS)[number]> {
  return {
    stability: source.stability,
    stabilityFast: source.stabilityFast,
    difficulty: source.difficulty,
    lastReviewed: source.lastReviewed,
    reps: source.reps,
    lapses: source.lapses,
    state: source.state,
    due: source.due,
    scheduledDays: source.scheduledDays,
    learningSteps: source.learningSteps,
  };
}

function compareOpaqueProgress(left: Card, right: Card): number {
  const lastDiff = (left.lastReviewed ?? -1) - (right.lastReviewed ?? -1);
  if (lastDiff !== 0) return lastDiff;
  const repsDiff = left.reps - right.reps;
  if (repsDiff !== 0) return repsDiff;
  return left.state - right.state;
}

function isGrade(value: unknown): value is Grade {
  return value === 1 || value === 2 || value === 3 || value === 4;
}

function parametersForCard(
  card: Card,
  units: readonly SchedulingUnitRecord[],
  courses: readonly CourseRecord[],
): FsrsParameters {
  const unit = units.find((entry) => entry.id === card.schedulingUnitId);
  if (unit) return unit.fsrsParameters;
  if (card.courseId) {
    const course = courses.find((entry) => entry.id === card.courseId);
    if (course) return course.fsrsParameters;
  }
  return defaultFsrsParameters();
}

/** Chronologically interleave schedule edits and review events after an opaque baseline. */
function replayOpaqueBaseline(
  baseline: Card,
  events: readonly ReviewHistoryEntry[],
  edits: readonly ScheduleEdit[],
  context: MergeProgressContext,
): Card {
  const cutoff = baseline.lastReviewed ?? -Infinity;
  const pendingEvents = events
    .filter((entry) => isGrade(entry.grade) && entry.timestamp > cutoff)
    .sort((a, b) => a.timestamp - b.timestamp || a.id.localeCompare(b.id));
  const pendingEdits = edits
    .filter((edit) => edit.at >= cutoff)
    .sort((a, b) => a.at - b.at || (a.kind === 'reset' ? -1 : 1));
  if (pendingEvents.length === 0 && pendingEdits.length === 0) {
    return { ...baseline, stabilityFast: baseline.stabilityFast ?? null };
  }
  const engine = makeEngine(parametersForCard(baseline, context.schedulingUnits, context.courses));
  let current: Card = { ...baseline, stabilityFast: baseline.stabilityFast ?? null };
  let editIndex = 0;
  for (const event of pendingEvents) {
    while (editIndex < pendingEdits.length && pendingEdits[editIndex].at < event.timestamp) {
      current = applyScheduleEdit(current, pendingEdits[editIndex++]);
    }
    const { memory } = applyReview(engine, current, event.grade, event.timestamp);
    current = { ...current, ...memory };
  }
  while (editIndex < pendingEdits.length) {
    current = applyScheduleEdit(current, pendingEdits[editIndex++]);
  }
  return current;
}

function isOpaqueStudiedCard(card: Card, reviews: readonly ReviewHistoryEntry[]): boolean {
  return hasCardMemoryState(card) && !hasCompleteMemoryHistory(card, reviews);
}

export function computeMergedCardProgress(
  destCard: Card,
  sourceCardIds: readonly string[],
  context: MergeProgressContext,
  now: number,
  isNewDestCard: boolean,
  destLessonBySourceLesson?: ReadonlyMap<string, string>,
): MergedCardProgress {
  const sources = [...new Set(sourceCardIds)]
    .map((id) => context.cardsById.get(id))
    .filter((card): card is Card => card !== undefined && card.id !== destCard.id);
  if (sources.length === 0) return { changed: false, addedReviews: [], addedExposures: [] };

  const destReviews = context.reviewsByCard.get(destCard.id) ?? [];
  const seenIds = new Set(destReviews.map((entry) => entry.id));
  const seenOriginKeys = new Set(destReviews.map(originReviewKey));
  const addedReviews: ReviewHistoryEntry[] = [];
  for (const source of sources) {
    for (const entry of context.reviewsByCard.get(source.id) ?? []) {
      const originKey = originReviewKey(entry);
      const eventId = mergedReviewEventId(destCard.id, entry);
      const id = reviewHistoryEntryIdForEvent(eventId);
      if (seenIds.has(id) || seenOriginKeys.has(originKey)) continue;
      seenIds.add(id);
      seenOriginKeys.add(originKey);
      addedReviews.push({
        ...entry,
        id,
        eventId,
        cardId: destCard.id,
        deckId: destCard.deckId,
        courseId: destCard.courseId,
        primaryLessonId: destCard.primaryLessonId,
        schedulingUnitId: destCard.schedulingUnitId,
      });
    }
  }

  const mergedEdits = mergeScheduleEdits(
    destCard.scheduleEdits,
    ...sources.map((source) => source.scheduleEdits),
  );
  const editsChanged = !jsonValuesEqual(destCard.scheduleEdits ?? [], mergedEdits ?? []);

  const destHasMemory = !isNewDestCard && (hasCardMemoryState(destCard) || destReviews.length > 0);
  const studiedSources = sources.filter(
    (source) =>
      hasCardMemoryState(source) || (context.reviewsByCard.get(source.id)?.length ?? 0) > 0,
  );
  const opaqueSources = studiedSources.filter((source) =>
    isOpaqueStudiedCard(source, context.reviewsByCard.get(source.id) ?? []),
  );
  const bestOpaqueSource =
    opaqueSources.length > 0
      ? opaqueSources.reduce((winner, current) =>
          compareOpaqueProgress(current, winner) > 0 ? current : winner,
        )
      : undefined;

  let nextMemory: Partial<CardMemoryPatch> | undefined;
  if (!destHasMemory && studiedSources.length === 1) {
    nextMemory = {
      ...copyMemoryFields(studiedSources[0]),
      ...(mergedEdits ? { scheduleEdits: mergedEdits } : {}),
    };
  } else if (addedReviews.length > 0 || editsChanged || (!destHasMemory && bestOpaqueSource)) {
    const allReviews = [...destReviews, ...addedReviews];
    const destIsOpaque = destHasMemory && isOpaqueStudiedCard(destCard, destReviews);
    let baseline: Card | undefined;
    if (destIsOpaque && bestOpaqueSource) {
      baseline =
        compareOpaqueProgress(bestOpaqueSource, destCard) > 0
          ? { ...destCard, ...copyMemoryFields(bestOpaqueSource) }
          : destCard;
    } else if (destIsOpaque) {
      baseline = destCard;
    } else if (!destHasMemory && bestOpaqueSource) {
      baseline = { ...destCard, ...copyMemoryFields(bestOpaqueSource) };
    }

    if (baseline) {
      const replayed = replayOpaqueBaseline(baseline, allReviews, mergedEdits ?? [], context);
      nextMemory = {
        ...copyMemoryFields(replayed),
        ...(mergedEdits ? { scheduleEdits: mergedEdits } : {}),
      };
    } else {
      const candidate: Card = {
        ...destCard,
        ...(mergedEdits ? { scheduleEdits: mergedEdits } : { scheduleEdits: undefined }),
      };
      const [replayed] = replayCards(
        [candidate],
        allReviews,
        context.schedulingUnits,
        context.courses,
        { preserveSchedule: false },
      );
      nextMemory = {
        ...copyMemoryFields(replayed),
        ...(mergedEdits ? { scheduleEdits: mergedEdits } : {}),
      };
    }
  } else if (!destHasMemory && studiedSources.length > 1) {
    const best = studiedSources.reduce((winner, current) =>
      compareOpaqueProgress(current, winner) > 0 ? current : winner,
    );
    nextMemory = {
      ...copyMemoryFields(best),
      ...(mergedEdits ? { scheduleEdits: mergedEdits } : {}),
    };
  }

  const patch: Partial<CardMemoryPatch> = {};
  if (nextMemory) {
    for (const field of MEMORY_FIELDS) {
      if (nextMemory[field] !== destCard[field]) {
        (patch as Record<string, unknown>)[field] = nextMemory[field];
      }
    }
    if (editsChanged) patch.scheduleEdits = mergedEdits;
  }

  if (!destHasMemory) {
    const suspended =
      Boolean(destCard.suspended) || sources.some((source) => Boolean(source.suspended));
    if (suspended && !destCard.suspended) patch.suspended = true;
    const flagged = Boolean(destCard.flagged) || sources.some((source) => Boolean(source.flagged));
    if (flagged && !destCard.flagged) patch.flagged = true;
    const buriedValues = [
      destCard.buriedUntil,
      ...sources.map((source) => source.buriedUntil),
    ].filter((value): value is number => typeof value === 'number');
    if (buriedValues.length > 0) {
      const buriedUntil = Math.max(...buriedValues);
      if (buriedUntil !== destCard.buriedUntil) patch.buriedUntil = buriedUntil;
    }
  }

  // Collect missing exposures for both the destination card's primary lesson and any linked lessons.
  const taughtAtByDestLesson = new Map<string, number>();
  const destLinkedLessons = context.linkedLessonIdsByCard.get(destCard.id);
  for (const source of sources) {
    const sourceExposures = context.exposuresByCard.get(source.id) ?? [];
    for (const exposure of sourceExposures) {
      let targetLessonId: string | undefined;
      if (source.primaryLessonId && exposure.lessonId === source.primaryLessonId) {
        targetLessonId = destCard.primaryLessonId ?? undefined;
      } else if (destLessonBySourceLesson) {
        const mapped = destLessonBySourceLesson.get(exposure.lessonId);
        if (mapped && (mapped === destCard.primaryLessonId || destLinkedLessons?.has(mapped))) {
          targetLessonId = mapped;
        }
      }
      if (!targetLessonId) continue;
      if (context.exposuresByKey.has(lessonCardExposureId(targetLessonId, destCard.id))) continue;
      const previous = taughtAtByDestLesson.get(targetLessonId);
      if (previous === undefined || exposure.taughtAt < previous) {
        taughtAtByDestLesson.set(targetLessonId, exposure.taughtAt);
      }
    }
  }
  const addedExposures: LessonCardExposure[] = [...taughtAtByDestLesson.entries()].map(
    ([lessonId, taughtAt]) => stampUpdatedAt({ lessonId, cardId: destCard.id, taughtAt }, now),
  );

  const cardPatch = Object.keys(patch).length > 0 ? patch : undefined;
  return {
    changed: Boolean(cardPatch || addedReviews.length > 0 || addedExposures.length > 0),
    cardPatch,
    addedReviews,
    addedExposures,
  };
}

export function computeMissingLessonCompletion(
  destLessonId: string,
  sourceLessonIds: readonly string[],
  context: MergeProgressContext,
  now: number,
): LessonCompletion | undefined {
  if (context.completionsByLesson.has(destLessonId)) return undefined;
  const completedAts = [...new Set(sourceLessonIds)].flatMap((sourceLessonId) => {
    const completion = context.completionsByLesson.get(sourceLessonId);
    return completion ? [completion.completedAt] : [];
  });
  if (completedAts.length === 0) return undefined;
  return stampUpdatedAt({ lessonId: destLessonId, completedAt: Math.min(...completedAts) }, now);
}

/** Ensure cloned review rows never overwrite an unrelated card's existing reviewHistory primary key. */
async function resolveCrossCardReviewCollisions(
  entries: ReviewHistoryEntry[],
): Promise<ReviewHistoryEntry[]> {
  if (entries.length === 0) return entries;
  const existing = await db.reviewHistory.bulkGet(entries.map((entry) => entry.id));
  const claimedIds = new Set<string>();
  const resolved: ReviewHistoryEntry[] = [];
  for (let i = 0; i < entries.length; i++) {
    let entry = entries[i];
    const current = existing[i];
    if ((current && current.cardId !== entry.cardId) || claimedIds.has(entry.id)) {
      let suffix = 1;
      let candidateEventId = `${entry.eventId}:c${suffix}`;
      let candidateId = reviewHistoryEntryIdForEvent(candidateEventId);
      while (
        claimedIds.has(candidateId) ||
        (await db.reviewHistory.get(candidateId))?.cardId !== undefined
      ) {
        suffix++;
        candidateEventId = `${entry.eventId}:c${suffix}`;
        candidateId = reviewHistoryEntryIdForEvent(candidateEventId);
      }
      entry = { ...entry, id: candidateId, eventId: candidateEventId };
    }
    claimedIds.add(entry.id);
    resolved.push(entry);
  }
  return resolved;
}

export async function applyMergedCardProgress(
  tx: Transaction,
  targets: readonly { destCard: Card; sourceCardIds: readonly string[]; isNew: boolean }[],
  context: MergeProgressContext,
  now: number,
  destLessonBySourceLesson?: ReadonlyMap<string, string>,
): Promise<void> {
  if (targets.length === 0) return;

  // Coalesce multiple source mappings targeting the same destination card.
  const grouped = new Map<string, { destCard: Card; sourceCardIds: string[]; isNew: boolean }>();
  for (const target of targets) {
    if (target.sourceCardIds.length === 0) continue;
    const entry = grouped.get(target.destCard.id);
    if (entry) {
      entry.sourceCardIds.push(...target.sourceCardIds);
      entry.isNew = entry.isNew && target.isNew;
    } else {
      grouped.set(target.destCard.id, {
        destCard: target.destCard,
        sourceCardIds: [...target.sourceCardIds],
        isNew: target.isNew,
      });
    }
  }

  const reviewsToWrite: ReviewHistoryEntry[] = [];
  const exposuresToWrite: LessonCardExposure[] = [];

  for (const { destCard, sourceCardIds, isNew } of grouped.values()) {
    const merged = computeMergedCardProgress(
      destCard,
      sourceCardIds,
      context,
      now,
      isNew,
      destLessonBySourceLesson,
    );
    if (!merged.changed) continue;
    if (merged.cardPatch) {
      await db.cards.update(destCard.id, stampUpdatedAt(merged.cardPatch, now));
      context.cardsById.set(destCard.id, { ...destCard, ...merged.cardPatch, updatedAt: now });
    }
    if (merged.addedReviews.length > 0) {
      reviewsToWrite.push(...merged.addedReviews);
      const existing = context.reviewsByCard.get(destCard.id) ?? [];
      context.reviewsByCard.set(destCard.id, [...existing, ...merged.addedReviews]);
    }
    for (const exposure of merged.addedExposures) {
      exposuresToWrite.push(exposure);
      context.exposuresByKey.set(
        lessonCardExposureId(exposure.lessonId, exposure.cardId),
        exposure,
      );
      const bucket = context.exposuresByCard.get(exposure.cardId) ?? [];
      context.exposuresByCard.set(exposure.cardId, [...bucket, exposure]);
    }
  }

  if (reviewsToWrite.length > 0) {
    await db.reviewHistory.bulkPut(await resolveCrossCardReviewCollisions(reviewsToWrite));
  }
  if (exposuresToWrite.length > 0) {
    await db.lessonCardExposures.bulkPut(exposuresToWrite);
    await clearTombstones(
      tx,
      'lessonCardExposures',
      exposuresToWrite.map((exposure) => lessonCardExposureId(exposure.lessonId, exposure.cardId)),
    );
  }
}

export async function applyMergedLessonCompletions(
  tx: Transaction,
  lessonMappings: readonly { destLessonId: string; sourceLessonIds: readonly string[] }[],
  context: MergeProgressContext,
  now: number,
): Promise<void> {
  const completionsToWrite: LessonCompletion[] = [];
  for (const { destLessonId, sourceLessonIds } of lessonMappings) {
    if (sourceLessonIds.length === 0) continue;
    const completion = computeMissingLessonCompletion(destLessonId, sourceLessonIds, context, now);
    if (!completion) continue;
    completionsToWrite.push(completion);
    context.completionsByLesson.set(destLessonId, completion);
  }
  if (completionsToWrite.length > 0) {
    await db.lessonCompletions.bulkPut(completionsToWrite);
    await clearTombstones(
      tx,
      'lessonCompletions',
      completionsToWrite.map((completion) => completion.lessonId),
    );
  }
}
