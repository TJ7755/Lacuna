import type { Transaction } from 'dexie';
import { jsonValuesEqual } from '@lacuna/core/db/lineageDiff';
import {
  reviewHistoryEntryIdForEvent,
  type ReviewHistoryEntry,
} from '@lacuna/core/db/reviewHistory';
import type {
  Card,
  CourseRecord,
  LessonCardExposure,
  LessonCompletion,
  SchedulingUnitRecord,
} from '@lacuna/core/db/types';
import { replayCards } from '../sync/snapshotReviews';
import { clearTombstones, lessonCardExposureId, stampUpdatedAt } from './mutationStamp';
import { mergeScheduleEdits } from './scheduleEdits';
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

type CardMemoryPatch = Pick<Card, (typeof MEMORY_FIELDS)[number]> &
  Pick<Card, 'scheduleEdits' | 'suspended' | 'flagged' | 'buriedUntil'>;

export interface MergeProgressContext {
  cardsById: Map<string, Card>;
  reviewsByCard: Map<string, ReviewHistoryEntry[]>;
  exposuresByKey: Map<string, LessonCardExposure>;
  completionsByLesson: Map<string, LessonCompletion>;
  courses: CourseRecord[];
  schedulingUnits: SchedulingUnitRecord[];
}

export interface MergedCardProgress {
  changed: boolean;
  cardPatch?: Partial<CardMemoryPatch>;
  addedReviews: ReviewHistoryEntry[];
  addedExposure?: LessonCardExposure;
}

export function hasCardMemoryState(card: Card): boolean {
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

/** Deterministic per-destination event id so re-merging the same source is idempotent
 *  without colliding with the source card's own reviewHistory rows. */
export function mergedReviewEventId(destCardId: string, sourceEntry: ReviewHistoryEntry): string {
  const sourceKey = sourceEntry.eventId ?? sourceEntry.id;
  return `merge:${destCardId}:${sourceKey}`;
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
  const [reviews, exposures, completions, schedulingUnits] = await Promise.all([
    allCardIds.length > 0
      ? db.reviewHistory.where('cardId').anyOf(allCardIds).toArray()
      : ([] as ReviewHistoryEntry[]),
    uniqueLessonIds.length > 0
      ? db.lessonCardExposures.where('lessonId').anyOf(uniqueLessonIds).toArray()
      : ([] as LessonCardExposure[]),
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
  const exposuresByKey = new Map<string, LessonCardExposure>(
    exposures.map((exposure) => [
      lessonCardExposureId(exposure.lessonId, exposure.cardId),
      exposure,
    ]),
  );
  const completionsByLesson = new Map<string, LessonCompletion>(
    completions.map((completion) => [completion.lessonId, completion]),
  );

  return {
    cardsById,
    reviewsByCard,
    exposuresByKey,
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

export function computeMergedCardProgress(
  destCard: Card,
  sourceCardIds: readonly string[],
  context: MergeProgressContext,
  now: number,
  isNewDestCard: boolean,
): MergedCardProgress {
  const sources = [...new Set(sourceCardIds)]
    .map((id) => context.cardsById.get(id))
    .filter((card): card is Card => card !== undefined && card.id !== destCard.id);
  if (sources.length === 0) return { changed: false, addedReviews: [] };

  const destReviews = context.reviewsByCard.get(destCard.id) ?? [];
  const seenIds = new Set(destReviews.map((entry) => entry.id));
  const seenEventIds = new Set(
    destReviews.flatMap((entry) => (entry.eventId ? [entry.eventId] : [])),
  );
  const addedReviews: ReviewHistoryEntry[] = [];
  for (const source of sources) {
    for (const entry of context.reviewsByCard.get(source.id) ?? []) {
      const eventId = mergedReviewEventId(destCard.id, entry);
      const id = reviewHistoryEntryIdForEvent(eventId);
      if (seenIds.has(id) || seenEventIds.has(eventId)) continue;
      seenIds.add(id);
      seenEventIds.add(eventId);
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

  let nextMemory: Partial<CardMemoryPatch> | undefined;
  if (!destHasMemory && studiedSources.length === 1) {
    nextMemory = {
      ...copyMemoryFields(studiedSources[0]),
      ...(mergedEdits ? { scheduleEdits: mergedEdits } : {}),
    };
  } else if (addedReviews.length > 0 || editsChanged) {
    const candidate: Card = {
      ...destCard,
      ...(mergedEdits ? { scheduleEdits: mergedEdits } : { scheduleEdits: undefined }),
    };
    const [replayed] = replayCards(
      [candidate],
      [...destReviews, ...addedReviews],
      context.schedulingUnits,
      context.courses,
      { preserveSchedule: false },
    );
    nextMemory = {
      ...copyMemoryFields(replayed),
      ...(mergedEdits ? { scheduleEdits: mergedEdits } : {}),
    };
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

  let addedExposure: LessonCardExposure | undefined;
  if (destCard.primaryLessonId) {
    const destKey = lessonCardExposureId(destCard.primaryLessonId, destCard.id);
    if (!context.exposuresByKey.has(destKey)) {
      const taughtAts = sources.flatMap((source) => {
        if (!source.primaryLessonId) return [];
        const exposure = context.exposuresByKey.get(
          lessonCardExposureId(source.primaryLessonId, source.id),
        );
        return exposure ? [exposure.taughtAt] : [];
      });
      if (taughtAts.length > 0) {
        addedExposure = stampUpdatedAt(
          {
            lessonId: destCard.primaryLessonId,
            cardId: destCard.id,
            taughtAt: Math.min(...taughtAts),
          },
          now,
        );
      }
    }
  }

  const cardPatch = Object.keys(patch).length > 0 ? patch : undefined;
  return {
    changed: Boolean(cardPatch || addedReviews.length > 0 || addedExposure),
    cardPatch,
    addedReviews,
    addedExposure,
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

export async function applyMergedCardProgress(
  tx: Transaction,
  targets: readonly { destCard: Card; sourceCardIds: readonly string[]; isNew: boolean }[],
  context: MergeProgressContext,
  now: number,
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
    const merged = computeMergedCardProgress(destCard, sourceCardIds, context, now, isNew);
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
    if (merged.addedExposure) {
      exposuresToWrite.push(merged.addedExposure);
      context.exposuresByKey.set(
        lessonCardExposureId(merged.addedExposure.lessonId, merged.addedExposure.cardId),
        merged.addedExposure,
      );
    }
  }

  if (reviewsToWrite.length > 0) {
    await db.reviewHistory.bulkPut(reviewsToWrite);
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
