import type { Card, ReviewLog } from '@lacuna/core/db/types';

/** A review event in the canonical append-only history store. */
export interface ReviewHistoryEntry extends ReviewLog {
  /** Stable store primary key. Event-backed rows use the event id directly. */
  id: string;
  cardId: string;
  /** Legacy import provenance only. */
  deckId?: string;
  courseId?: string | null;
  primaryLessonId?: string | null;
  schedulingUnitId?: string;
}

/**
 * The durable Card projection deliberately excludes review evidence. Runtime
 * readers hydrate `history` through the canonical review-event store, while
 * keeping an empty array here preserves the long-standing Card interface for
 * callers that only need scheduling or authoring fields.
 */
export function projectCardForStorage(card: Card): Card {
  return Array.isArray(card.history) && card.history.length === 0 ? card : { ...card, history: [] };
}

export function projectCardsForStorage(cards: readonly Card[]): Card[] {
  return cards.map(projectCardForStorage);
}

/** Stable key for a review written after event ids became mandatory. */
export function reviewHistoryEntryIdForEvent(eventId: string): string {
  return `review:event:${encodeURIComponent(eventId)}`;
}

/**
 * Build a deterministic id for one legacy card-history row.
 *
 * Legacy rows have no event identity. Their complete serialised value is therefore
 * part of the key, while an occurrence suffix preserves genuinely identical duplicate
 * rows without making reordering distinct rows create new ids.
 */
export function reviewHistoryEntryId(cardId: string, review: ReviewLog, occurrence = 0): string {
  if (review.eventId) return reviewHistoryEntryIdForEvent(review.eventId);
  const identity = encodeURIComponent(JSON.stringify(review));
  return `review:legacy:${encodeURIComponent(cardId)}:${identity}${occurrence > 0 ? `:${occurrence}` : ''}`;
}

/** Convert one Card.history array into canonical event rows without mutating the Card. */
export function reviewHistoryEntriesForCard(card: Card): ReviewHistoryEntry[] {
  // A few pre-v2/imported records were observed without a history property. Treat
  // those as cards with no events rather than aborting a whole schema upgrade.
  const history = Array.isArray(card.history) ? card.history : [];
  if (history.length === 0) return [];
  const occurrences = new Map<string, number>();
  return history.map((review) => {
    const baseId = review.eventId
      ? reviewHistoryEntryIdForEvent(review.eventId)
      : reviewHistoryEntryId(card.id, review);
    const occurrence = occurrences.get(baseId) ?? 0;
    occurrences.set(baseId, occurrence + 1);
    return {
      ...review,
      id: occurrence === 0 ? baseId : `${baseId}:${occurrence}`,
      cardId: card.id,
      deckId: card.deckId,
      courseId: card.courseId,
      primaryLessonId: card.primaryLessonId,
      schedulingUnitId: card.schedulingUnitId,
    };
  });
}

/** Convert one runtime review into its canonical event row. */
export function reviewHistoryEntryForCard(card: Card, review: ReviewLog): ReviewHistoryEntry {
  return {
    ...review,
    id: reviewHistoryEntryId(card.id, review),
    cardId: card.id,
    deckId: card.deckId,
    courseId: card.courseId,
    primaryLessonId: card.primaryLessonId,
    schedulingUnitId: card.schedulingUnitId,
  };
}

/**
 * Rebuild card projections from an explicit canonical result. An explicit empty
 * result clears every projection rather than falling back to stale Card.history.
 */
export function cardsWithReviewHistory(cards: Card[], entries: ReviewHistoryEntry[]): Card[] {
  const byCard = new Map<string, ReviewHistoryEntry[]>();
  for (const entry of entries) {
    const history = byCard.get(entry.cardId);
    if (history) history.push(entry);
    else byCard.set(entry.cardId, [entry]);
  }

  return cards.map((card) => {
    const raw = byCard.get(card.id);
    if (!raw || raw.length === 0) {
      return Array.isArray(card.history) && card.history.length === 0
        ? card
        : { ...card, history: [] };
    }
    let sorted = true;
    for (let i = 1; i < raw.length; i += 1) {
      const prev = raw[i - 1]!;
      const curr = raw[i]!;
      if (
        prev.timestamp > curr.timestamp ||
        (prev.timestamp === curr.timestamp && prev.id.localeCompare(curr.id) > 0)
      ) {
        sorted = false;
        break;
      }
    }
    if (!sorted) {
      raw.sort((a, b) => a.timestamp - b.timestamp || a.id.localeCompare(b.id));
    }
    const history = raw.map((entry): ReviewLog => {
      const {
        id: _id,
        cardId: _cardId,
        deckId: _deckId,
        courseId: _courseId,
        primaryLessonId: _primaryLessonId,
        schedulingUnitId: _schedulingUnitId,
        ...review
      } = entry;
      return review;
    });
    return { ...card, history };
  });
}

/**
 * Union canonical rows with rows reconstructed from cards. Earlier entries win so
 * an existing canonical row is not overwritten by a stale card projection; event ids
 * also deduplicate rows whose legacy primary-key scheme differed across backups.
 */
export interface ReviewHistoryCollisionState {
  usedIds: Set<string>;
  eventOwners: Map<string, string>;
  /**
   * Optional identity tracking. Import/merge paths use it to make replayed rows
   * idempotent. Keep references to immutable inputs and only serialise actual
   * collisions. The streaming migration omits this map to release old batches.
   */
  entriesById?: Map<string, ReviewHistoryEntry>;
}

const IGNORED_IDENTITY_KEYS = new Set([
  'id',
  'cardId',
  'deckId',
  'courseId',
  'primaryLessonId',
  'schedulingUnitId',
]);

function sameJsonValue(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;
  if (left === null || right === null || typeof left !== 'object' || typeof right !== 'object') {
    return false;
  }
  if (Array.isArray(left) || Array.isArray(right)) {
    if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length) return false;
    for (let i = 0; i < left.length; i += 1) {
      if (!sameJsonValue(left[i], right[i])) return false;
    }
    return true;
  }
  const a = left as Record<string, unknown>;
  const b = right as Record<string, unknown>;
  let aCount = 0;
  for (const key in a) {
    if (!Object.hasOwn(a, key) || a[key] === undefined) continue;
    aCount += 1;
    if (!Object.hasOwn(b, key) || b[key] === undefined) return false;
    if (!sameJsonValue(a[key], b[key])) return false;
  }
  let bCount = 0;
  for (const key in b) {
    if (Object.hasOwn(b, key) && b[key] !== undefined) bCount += 1;
  }
  return aCount === bCount;
}

function sameReviewHistoryIdentity(left: ReviewHistoryEntry, right: ReviewHistoryEntry): boolean {
  if (left === right) return true;
  const a = left as unknown as Record<string, unknown>;
  const b = right as unknown as Record<string, unknown>;
  let aCount = 0;
  for (const key in a) {
    if (IGNORED_IDENTITY_KEYS.has(key) || !Object.hasOwn(a, key) || a[key] === undefined) continue;
    aCount += 1;
    if (!Object.hasOwn(b, key) || b[key] === undefined) return false;
    if (!sameJsonValue(a[key], b[key])) return false;
  }
  let bCount = 0;
  for (const key in b) {
    if (!IGNORED_IDENTITY_KEYS.has(key) && Object.hasOwn(b, key) && b[key] !== undefined) {
      bCount += 1;
    }
  }
  return aCount === bCount;
}

export function resolveReviewHistoryCollisions(
  entries: ReviewHistoryEntry[],
  state: ReviewHistoryCollisionState = {
    usedIds: new Set(),
    eventOwners: new Map(),
    entriesById: new Map(),
  },
): ReviewHistoryEntry[] {
  function isReplay(id: string, entry: ReviewHistoryEntry): boolean {
    const previous = state.entriesById?.get(id);
    return previous !== undefined && sameReviewHistoryIdentity(previous, entry);
  }

  const resolved: ReviewHistoryEntry[] = [];
  for (const entry of entries) {
    if (state.usedIds.has(entry.id) && isReplay(entry.id, entry)) {
      continue;
    }
    const owner = entry.eventId ? state.eventOwners.get(entry.eventId) : undefined;
    if (owner && owner !== entry.cardId) {
      let collision = `${entry.id}:card:${encodeURIComponent(entry.cardId)}`;
      if (state.usedIds.has(collision)) {
        if (isReplay(collision, entry)) continue;
        let suffix = 1;
        while (state.usedIds.has(collision)) collision = `${entry.id}:collision:${suffix++}`;
      }
      const resolvedEntry = { ...entry, id: collision };
      state.usedIds.add(collision);
      state.entriesById?.set(collision, resolvedEntry);
      resolved.push(resolvedEntry);
      continue;
    }
    if (state.usedIds.has(entry.id)) {
      let collision = `${entry.id}:duplicate`;
      let suffix = 1;
      while (state.usedIds.has(collision)) collision = `${entry.id}:duplicate:${suffix++}`;
      const resolvedEntry = { ...entry, id: collision };
      state.usedIds.add(collision);
      state.entriesById?.set(collision, resolvedEntry);
      resolved.push(resolvedEntry);
      continue;
    }
    state.usedIds.add(entry.id);
    state.entriesById?.set(entry.id, entry);
    resolved.push(entry);
    if (entry.eventId) state.eventOwners.set(entry.eventId, entry.cardId);
  }
  return resolved;
}

export function mergeReviewHistoryEntries(
  canonical: ReviewHistoryEntry[],
  cards: Card[],
): ReviewHistoryEntry[] {
  let hasCardHistory = false;
  for (const card of cards) {
    if (Array.isArray(card.history) && card.history.length > 0) {
      hasCardHistory = true;
      break;
    }
  }
  if (!hasCardHistory) return resolveReviewHistoryCollisions(canonical);
  return resolveReviewHistoryCollisions([
    ...canonical,
    ...cards.flatMap(reviewHistoryEntriesForCard),
  ]);
}
