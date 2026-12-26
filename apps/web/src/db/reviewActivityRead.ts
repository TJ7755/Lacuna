import type { Card } from '@lacuna/core/db/types';
import { db } from './schema';

const BULK_GET_THRESHOLD = 2_000;

/** Read the materialised timestamp-only projection for the supplied live cards. */
export async function readReviewActivity(
  cards: readonly Pick<Card, 'id'>[],
  options?: { subset?: boolean },
): Promise<Map<string, number[]>> {
  if (cards.length === 0) return new Map();

  const activity = new Map<string, number[]>();
  if (options?.subset && cards.length <= BULK_GET_THRESHOLD) {
    const ids = cards.map((card) => card.id);
    const rows = await db.reviewActivity.bulkGet(ids);
    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i];
      if (row) activity.set(row.cardId, row.timestamps);
    }
    return activity;
  }

  const liveCardIds = new Set(cards.map((card) => card.id));
  const rows = await db.reviewActivity.toArray();
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    if (liveCardIds.has(row.cardId)) activity.set(row.cardId, row.timestamps);
  }

  return activity;
}
