import type { Page } from '@playwright/test';

/** Marks every stored card as learnt yesterday, some more firmly than others. A front picks one. */
export async function learnEveryCard(
  page: Page,
  changes: Record<string, unknown> = {},
  front?: string,
) {
  await page.evaluate(
    async ({ more, only }) => {
      const day = 86_400_000;
      const connection = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('lacuna');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      try {
        await new Promise<void>((resolve, reject) => {
          const transaction = connection.transaction('cards', 'readwrite');
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error);
          const store = transaction.objectStore('cards');
          const request = store.getAll();
          request.onsuccess = () => {
            for (const [index, card] of request.result.entries()) {
              if (only && card.front !== only) continue;
              store.put({
                ...card,
                state: 2,
                reps: 12,
                stability: 8 + 30 * (index % 9),
                stabilityFast: 4 + 15 * (index % 9),
                difficulty: 9,
                lastReviewed: Date.now() - day,
                due: Date.now() + (index % 7) * day,
                ...more,
              });
            }
          };
        });
      } finally {
        connection.close();
      }
    },
    { more: changes, only: front },
  );
}
