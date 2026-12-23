// Reactive data hooks backed by Dexie's live queries. Components re-render
// automatically when the underlying IndexedDB records change.

import Dexie from 'dexie';
import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/schema';
import { replacementLifecycle } from '../db/replacementLifecycle';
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
export function useAllCards(): Card[] | undefined {
  return useLiveQuery(() => db.cards.toArray(), []);
}

/** All review events through the canonical event-store adapter. */
export function useAllReviewHistory(enabled = true): ReviewHistoryEntry[] | undefined {
  const [entries, setEntries] = useState<ReviewHistoryEntry[] | undefined>(() =>
    enabled ? undefined : [],
  );

  useEffect(() => {
    if (!enabled) {
      setEntries([]);
      return;
    }
    let active = true;
    let version = 0;
    const load = () => {
      const current = ++version;
      void listAllReviewHistory().then((rows) => {
        if (active && current === version) setEntries(rows);
      });
    };
    load();
    const prefix = `idb://${db.name}/reviewHistory/`;
    const onMutated = (changedParts: Record<string, unknown>) => {
      if (Object.keys(changedParts).some((key) => key.startsWith(prefix))) load();
    };
    Dexie.on('storagemutated', onMutated);
    const unregister = replacementLifecycle.register({
      invalidate: load,
      quiesce() {},
      clear: load,
    });
    return () => {
      active = false;
      Dexie.on('storagemutated').unsubscribe(onMutated);
      unregister();
    };
  }, [enabled]);

  return enabled ? entries : [];
}

/** Automatic-backup restore points, newest first. */
export function useBackups(): BackupSnapshot[] | undefined {
  return useLiveQuery(() => db.backups.orderBy('createdAt').reverse().toArray(), []);
}
