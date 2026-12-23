import Dexie from 'dexie';
import { useEffect, useRef, useState } from 'react';
import type { ReviewHistoryEntry } from '@lacuna/core/db/reviewHistory';
import { replacementLifecycle } from '../db/replacementLifecycle';
import { db } from '../db/schema';

const NONE: ReviewHistoryEntry[] = [];

type Result = { key: string; entries: ReviewHistoryEntry[] } | { key: string; error: unknown };

/**
 * Read review history again whenever any of it changes. A live query would track every
 * event read, which costs more than the read itself once there are tens of thousands.
 * An undefined key reads nothing.
 */
export function useReviewHistoryRead(
  key: string | undefined,
  read: () => Promise<ReviewHistoryEntry[]>,
): ReviewHistoryEntry[] | undefined {
  const readRef = useRef(read);
  readRef.current = read;
  const [result, setResult] = useState<Result>();

  useEffect(() => {
    if (key === undefined) return;
    let version = 0;
    const load = () => {
      const current = ++version;
      readRef.current().then(
        (entries) => current === version && setResult({ key, entries }),
        (error: unknown) => current === version && setResult({ key, error }),
      );
    };
    const prefix = `idb://${db.name}/reviewHistory/`;
    const onMutated = (changedParts: Record<string, unknown>) => {
      if (Object.keys(changedParts).some((part) => part.startsWith(prefix))) load();
    };
    load();
    Dexie.on('storagemutated', onMutated);
    const unregister = replacementLifecycle.register({
      invalidate: load,
      quiesce() {},
      clear: load,
    });
    return () => {
      version = -1;
      Dexie.on('storagemutated').unsubscribe(onMutated);
      unregister();
    };
  }, [key]);

  if (key === undefined) return NONE;
  if (result?.key !== key) return undefined;
  // Reach the page's error boundary, as a failed live query does.
  if ('error' in result) throw result.error;
  return result.entries;
}
