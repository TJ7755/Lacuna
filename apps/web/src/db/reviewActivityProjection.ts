import Dexie, {
  type DBCore,
  type DBCoreMutateRequest,
  type DBCoreMutateResponse,
  type DBCoreTransaction,
  type Middleware,
} from 'dexie';
import type { ReviewHistoryEntry } from '@lacuna/core/db/reviewHistory';

const REVIEW_ACTIVITY_TABLE = 'reviewActivity';

export interface ReviewActivityRow {
  cardId: string;
  timestamps: number[];
}

type RuntimeTransaction = DBCoreTransaction & { mode?: IDBTransactionMode };

function successfulIndexes(response: DBCoreMutateResponse, length: number): number[] {
  return Array.from({ length }, (_, index) => index).filter((index) => !response.failures[index]);
}

function primaryKeys(request: DBCoreMutateRequest): unknown[] {
  if (request.type === 'delete') return [...request.keys];
  if (request.type === 'deleteRange') return [];
  return request.keys
    ? [...request.keys]
    : request.values.map((value) => (value as ReviewHistoryEntry).id);
}

function applyDeltas(
  rows: (ReviewActivityRow | undefined)[],
  cardIds: string[],
  removed: Map<string, number[]>,
  added: Map<string, number[]>,
): ReviewActivityRow[] {
  return cardIds.flatMap((cardId, index) => {
    const timestamps = [...(rows[index]?.timestamps ?? [])];
    for (const timestamp of removed.get(cardId) ?? []) {
      const position = timestamps.indexOf(timestamp);
      if (position >= 0) timestamps.splice(position, 1);
    }
    for (const timestamp of added.get(cardId) ?? []) timestamps.push(timestamp);
    timestamps.sort((a, b) => a - b);
    return timestamps.length > 0 ? [{ cardId, timestamps }] : [];
  });
}

function addDelta(target: Map<string, number[]>, entry: ReviewHistoryEntry): void {
  const values = target.get(entry.cardId) ?? [];
  values.push(entry.timestamp);
  target.set(entry.cardId, values);
}

export const reviewActivityProjectionMiddleware: Middleware<DBCore> = {
  stack: 'dbcore',
  name: 'ReviewActivityProjection',
  level: 0.5,
  create(downCore) {
    const queues = new WeakMap<DBCoreTransaction, Promise<DBCoreMutateResponse>>();
    const writtenAfterClear = new WeakMap<DBCoreTransaction, Set<string>>();
    return {
      ...downCore,
      transaction(stores, mode, options) {
        const expanded =
          mode === 'readwrite' &&
          stores.includes('reviewHistory') &&
          !stores.includes(REVIEW_ACTIVITY_TABLE)
            ? [...stores, REVIEW_ACTIVITY_TABLE]
            : stores;
        return downCore.transaction(expanded, mode, options);
      },
      table(tableName) {
        const downTable = downCore.table(tableName);
        if (tableName !== 'reviewHistory') return downTable;
        return {
          ...downTable,
          mutate(request) {
            if ((request.trans as RuntimeTransaction).mode === 'versionchange') {
              return downTable.mutate(request);
            }

            const execute = async (): Promise<DBCoreMutateResponse> => {
              const activityTable = downCore.table(REVIEW_ACTIVITY_TABLE);
              if (request.type === 'deleteRange' && request.range.type === 3) {
                const response = await downTable.mutate(request);
                if (response.numFailures > 0) return response;
                const projectionResponse = await activityTable.mutate({
                  type: 'deleteRange',
                  trans: request.trans,
                  range: request.range,
                });
                if (projectionResponse.numFailures > 0)
                  throw new Error('Review activity clear failed.');
                writtenAfterClear.set(request.trans, new Set());
                return response;
              }

              const keys = request.type === 'add' ? [] : primaryKeys(request);
              const oldEntries: (ReviewHistoryEntry | undefined)[] =
                request.type === 'add'
                  ? []
                  : request.type === 'deleteRange'
                    ? ((
                        await downTable.query({
                          trans: request.trans,
                          values: true,
                          query: { index: downTable.schema.primaryKey, range: request.range },
                        })
                      ).result as ReviewHistoryEntry[])
                    : ((await downTable.getMany({ trans: request.trans, keys })) as (
                        ReviewHistoryEntry | undefined
                      )[]);
              const response = await downTable.mutate(request);
              const removed = new Map<string, number[]>();
              const added = new Map<string, number[]>();
              if (request.type === 'add' && response.numFailures === 0) {
                for (const value of request.values) {
                  addDelta(added, value as ReviewHistoryEntry);
                }
              } else {
                const itemCount =
                  request.type === 'deleteRange'
                    ? oldEntries.length
                    : request.type === 'delete'
                      ? request.keys.length
                      : request.values.length;
                const successful =
                  request.type === 'deleteRange'
                    ? response.numFailures === 0
                      ? Array.from({ length: itemCount }, (_, index) => index)
                      : []
                    : successfulIndexes(response, itemCount);
                if (request.type === 'deleteRange') {
                  for (const index of successful) addDelta(removed, oldEntries[index]!);
                } else {
                  const effectiveKeys = keys.length > 0 ? keys : primaryKeys(request);
                  // IndexedDB applies repeated primary keys in request order. Project
                  // only the final successful operation and remove the original once.
                  const finalIndexByKey = new Map<unknown, number>();
                  for (const index of successful) finalIndexByKey.set(effectiveKeys[index], index);
                  for (const index of finalIndexByKey.values()) {
                    const oldEntry = oldEntries[index];
                    if (oldEntry) addDelta(removed, oldEntry);
                    if (request.type === 'add' || request.type === 'put') {
                      addDelta(added, request.values[index] as ReviewHistoryEntry);
                    }
                  }
                }
              }
              const cardIds =
                removed.size === 0
                  ? [...added.keys()]
                  : added.size === 0
                    ? [...removed.keys()]
                    : [...new Set([...removed.keys(), ...added.keys()])];
              if (cardIds.length === 0) return response;
              const knownAfterClear = writtenAfterClear.get(request.trans);
              let rows: (ReviewActivityRow | undefined)[];
              if (knownAfterClear) {
                const keysToRead: string[] = [];
                const positions: number[] = [];
                for (let i = 0; i < cardIds.length; i += 1) {
                  if (knownAfterClear.has(cardIds[i]!)) {
                    keysToRead.push(cardIds[i]!);
                    positions.push(i);
                  }
                }
                rows = new Array<ReviewActivityRow | undefined>(cardIds.length);
                if (keysToRead.length > 0) {
                  const loaded = (await activityTable.getMany({
                    trans: request.trans,
                    keys: keysToRead,
                  })) as (ReviewActivityRow | undefined)[];
                  for (let i = 0; i < positions.length; i += 1) {
                    rows[positions[i]!] = loaded[i];
                  }
                }
              } else {
                rows = (await activityTable.getMany({
                  trans: request.trans,
                  keys: cardIds,
                })) as (ReviewActivityRow | undefined)[];
              }
              const nextRows = applyDeltas(rows, cardIds, removed, added);
              const retainedIds = new Set(nextRows.map((row) => row.cardId));
              const deletedIds = cardIds.filter((cardId) => !retainedIds.has(cardId));
              if (nextRows.length > 0) {
                const projectionResponse = await activityTable.mutate({
                  type: 'put',
                  trans: request.trans,
                  values: nextRows,
                });
                if (projectionResponse.numFailures > 0)
                  throw new Error('Review activity update failed.');
                if (knownAfterClear) {
                  for (const row of nextRows) knownAfterClear.add(row.cardId);
                }
              }
              if (deletedIds.length > 0) {
                const projectionResponse = await activityTable.mutate({
                  type: 'delete',
                  trans: request.trans,
                  keys: deletedIds,
                });
                if (projectionResponse.numFailures > 0)
                  throw new Error('Review activity delete failed.');
                if (knownAfterClear) {
                  for (const cardId of deletedIds) knownAfterClear.delete(cardId);
                }
              }
              return response;
            };

            const previous = queues.get(request.trans);
            // Collection operations reuse the transaction across batches. Dexie's
            // promise preserves its ambient context when a queued mutation starts.
            const pending = previous
              ? Dexie.Promise.resolve(previous).then(execute)
              : Dexie.Promise.resolve(execute());
            const guarded = pending.catch((error) => {
              try {
                request.trans.abort();
              } catch {
                // Preserve the projection error if IndexedDB has already aborted.
              }
              throw error;
            });
            queues.set(request.trans, guarded);
            return guarded;
          },
        };
      },
    };
  },
};
