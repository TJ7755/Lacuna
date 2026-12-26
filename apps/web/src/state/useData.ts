// Reactive data hooks backed by Dexie's live queries. Components re-render
// automatically when the underlying IndexedDB records change.

import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/schema';
import { useReviewHistoryRead } from './useReviewHistoryRead';
import { hydrateCardsWithHistory, listAllReviewHistory } from '../db/reviewHistoryRead';
import type { ReviewHistoryEntry } from '@lacuna/core/db/reviewHistory';
import type { BackupSnapshot, Card } from '@lacuna/core/db/types';

export function useCard(cardId: string | undefined): Card | null | undefined {
  return useLiveQuery<Card | null>(
    () =>
      cardId
        ? db.cards
            .get(cardId)
            .then(async (card) => (card ? (await hydrateCardsWithHistory([card]))[0] : null))
        : null,
    [cardId],
  );
}

/** Every card across all decks, without hydrating full review history. */
export function useAllCards(enabled = true): Card[] | undefined {
  return useLiveQuery<Card[] | undefined>(
    () => (enabled ? db.cards.toArray() : undefined),
    [enabled],
  );
}

/** All review events through the canonical event-store adapter. */
export function useAllReviewHistory(enabled = true): ReviewHistoryEntry[] | undefined {
  return useReviewHistoryRead(enabled ? 'all' : undefined, listAllReviewHistory);
}

/** Automatic-backup restore points, newest first. */
export function useBackups(): BackupSnapshot[] | undefined {
  return useLiveQuery(() => db.backups.orderBy('createdAt').reverse().toArray(), []);
}
