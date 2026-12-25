import { db } from './schema';
import { addDays } from '@lacuna/core/fsrs/heatmap';
import { startOfDay } from '@lacuna/core/utils/datetime';
import {
  cardsWithReviewHistory,
  resolveReviewHistoryCollisions,
  reviewHistoryEntriesForCard,
  type ReviewHistoryEntry,
} from '@lacuna/core/db/reviewHistory';
import type { Card } from '@lacuna/core/db/types';

/** Count every persisted review attempt in the user's current local calendar day. */
export async function dailyReviewCounts(
  kind: 'course' | 'scheduling-unit',
  now: number = Date.now(),
): Promise<Map<string, number>> {
  const dayStart = startOfDay(now);
  const entries = await db.reviewHistory
    .where('timestamp')
    .between(dayStart, addDays(dayStart, 1), true, false)
    .toArray();
  const counts = new Map<string, number>();
  for (const entry of entries) {
    const unitId = kind === 'course' ? entry.courseId : entry.schedulingUnitId;
    if (unitId) counts.set(unitId, (counts.get(unitId) ?? 0) + 1);
  }
  return counts;
}

function sortReviewHistory(entries: ReviewHistoryEntry[]): ReviewHistoryEntry[] {
  return entries.sort((a, b) => a.timestamp - b.timestamp || a.id.localeCompare(b.id));
}

/**
 * Merge canonical rows with card projections for compatibility reads. A canonical
 * event row suppresses only the matching projection for the same card/event;
 * legacy-only projection rows remain visible until the compatibility window closes.
 */
function mergeReviewHistoryForRead(
  canonical: readonly ReviewHistoryEntry[],
  cards: Card[],
): ReviewHistoryEntry[] {
  const legacyCards = cards.filter(
    (card) => Array.isArray(card.history) && card.history.length > 0,
  );
  const canonicalEvents = legacyCards.length
    ? new Set(
        canonical
          .filter((entry) => entry.eventId)
          .map((entry) => `${entry.cardId}\u0000${entry.eventId}`),
      )
    : undefined;
  const projections = legacyCards.flatMap((card) =>
    reviewHistoryEntriesForCard({
      ...card,
      history: card.history.filter(
        (review) => !review.eventId || !canonicalEvents?.has(`${card.id}\u0000${review.eventId}`),
      ),
    }),
  );
  if (projections.length === 0) {
    // These rows came from IndexedDB, so primary keys are already unique. Only
    // cross-card event ownership can require collision repair on a canonical-only read.
    const owners = new Map<string, string>();
    let collision = false;
    for (const entry of canonical) {
      if (!entry.eventId) continue;
      const owner = owners.get(entry.eventId);
      if (owner && owner !== entry.cardId) {
        collision = true;
        break;
      }
      owners.set(entry.eventId, entry.cardId);
    }
    if (!collision) return [...canonical];
  }
  return resolveReviewHistoryCollisions([...canonical, ...projections]);
}

async function readAllCanonicalReviewHistory(): Promise<ReviewHistoryEntry[]> {
  // Terminating the forecast worker cannot cancel a getAll already running in
  // IndexedDB. Bound that work so Quick search can read the library promptly.
  const batchSize = 2_000;
  const rows: ReviewHistoryEntry[] = [];
  let batch = await db.reviewHistory.limit(batchSize).toArray();
  while (batch.length === batchSize) {
    rows.push(...batch);
    batch = await db.reviewHistory
      .where(':id')
      .above(batch[batchSize - 1].id)
      .limit(batchSize)
      .toArray();
  }
  rows.push(...batch);
  return rows;
}

/**
 * Read review events for a card set. When `reviewHistory` is omitted, the adapter
 * retains legacy-only projection rows for compatibility. When it is supplied,
 * including as an explicit empty array, that canonical result is authoritative.
 */
export async function listReviewHistoryForCards(
  cards: Card[],
  reviewHistory?: readonly ReviewHistoryEntry[],
): Promise<ReviewHistoryEntry[]> {
  if (cards.length === 0) return [];
  const cardIds = new Set(cards.map((card) => card.id));
  if (reviewHistory !== undefined) {
    return sortReviewHistory(
      resolveReviewHistoryCollisions(reviewHistory.filter((entry) => cardIds.has(entry.cardId))),
    );
  }
  const canonical = await db.transaction('r', db.reviewHistory, async () => {
    if (cardIds.size > 64) {
      const firstCourseId = cards[0]?.courseId;
      const singleCourseId =
        firstCourseId && cards.every((card) => card.courseId === firstCourseId)
          ? firstCourseId
          : undefined;
      if (singleCourseId) {
        const courseEntries = await db.reviewHistory
          .where('courseId')
          .equals(singleCourseId)
          .toArray();
        const matched: ReviewHistoryEntry[] = [];
        const countsByCard = new Map<string, number>();
        for (const entry of courseEntries) {
          if (!cardIds.has(entry.cardId)) continue;
          matched.push(entry);
          countsByCard.set(entry.cardId, (countsByCard.get(entry.cardId) ?? 0) + 1);
        }
        const missingCardIds: string[] = [];
        for (const card of cards) {
          const found = countsByCard.get(card.id) ?? 0;
          if (
            (card.reps > 0 && found < card.reps) ||
            (card.lapses > 0 && found < card.reps + card.lapses) ||
            (card.lastReviewed !== null && found === 0)
          ) {
            missingCardIds.push(card.id);
          }
        }
        if (missingCardIds.length === 0) return matched;
        const extra = await Promise.all(
          missingCardIds.sort().map((id) => db.reviewHistory.where('cardId').equals(id).toArray()),
        );
        const byId = new Map(matched.map((entry) => [entry.id, entry]));
        for (const list of extra) {
          for (const entry of list) byId.set(entry.id, entry);
        }
        return [...byId.values()];
      }
    }
    if (cardIds.size > 256) {
      const total = await db.reviewHistory.count();
      if (total === 0) return [];
      if (total <= cardIds.size * 8) {
        const all = await readAllCanonicalReviewHistory();
        return all.filter((entry) => cardIds.has(entry.cardId));
      }
    }
    // anyOf uses an IndexedDB cursor callback for every event. Exact-key getAll
    // reads share one transaction and preserve that cursor's index/key order.
    const histories = await Promise.all(
      [...cardIds].sort().map((id) => db.reviewHistory.where('cardId').equals(id).toArray()),
    );
    return histories.flat();
  });
  return sortReviewHistory(mergeReviewHistoryForRead(canonical, cards));
}

/** Read all review events through the canonical adapter, with legacy compatibility fallback. */
export async function listAllReviewHistory(loadedCards?: Card[]): Promise<ReviewHistoryEntry[]> {
  const canonical = await db.transaction('r', db.reviewHistory, readAllCanonicalReviewHistory);
  return sortReviewHistory(
    mergeReviewHistoryForRead(canonical, loadedCards ?? (await db.cards.toArray())),
  );
}

/** Read one course's events, optionally reusing its already-loaded cards for legacy projections. */
export async function listReviewHistoryForCourse(
  courseId: string,
  loadedCards?: Card[],
): Promise<ReviewHistoryEntry[]> {
  const [canonical, cards] = await Promise.all([
    db.reviewHistory.where('courseId').equals(courseId).toArray(),
    loadedCards ?? db.cards.where('courseId').equals(courseId).toArray(),
  ]);
  return sortReviewHistory(mergeReviewHistoryForRead(canonical, cards));
}

/** Hydrate cards from review history. An explicitly supplied empty canonical result clears history. */
export async function hydrateCardsWithHistory(
  cards: Card[],
  reviewHistory?: readonly ReviewHistoryEntry[],
): Promise<Card[]> {
  if (cards.length === 0) return [];
  const entries = await listReviewHistoryForCards(cards, reviewHistory);
  return cardsWithReviewHistory(cards, entries);
}

/**
 * Hydrate a single already-loaded card from its canonical `reviewHistory` rows,
 * retaining any legacy `card.history` projection entries not superseded by an
 * event id, without opening another IndexedDB read.
 */
export function hydrateCardFromCanonicalHistory(
  card: Card,
  canonical: readonly ReviewHistoryEntry[],
): Card {
  const entries = sortReviewHistory(mergeReviewHistoryForRead(canonical, [card]));
  return cardsWithReviewHistory([card], entries)[0];
}
