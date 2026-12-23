import { expect, test } from '@playwright/test';
import { enterFreshLacuna, importCards } from './fixtures/lacunaApp';

// Regression for #453: Progress explains leeches and routes to the affected cards.
test('Leech count links to the leech cards it counts', async ({ page }) => {
  await enterFreshLacuna(page);
  await importCards(page, 'Leech check', ['Stubborn fact\tanswer', 'Easy fact\tanswer']);
  await expect(page).toHaveURL(/\/lesson\//);

  // Reviewing a card into leech territory takes many sessions; set its lapses directly.
  await page.evaluate(async () => {
    const connection = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('lacuna');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      await new Promise<void>((resolve, reject) => {
        const store = connection.transaction('cards', 'readwrite').objectStore('cards');
        const request = store.getAll();
        request.onsuccess = () => {
          const card = (request.result as { front: string; lapses: number }[]).find(
            (row) => row.front === 'Stubborn fact',
          )!;
          store.put({ ...card, lapses: 8 });
          store.transaction.oncomplete = () => resolve();
        };
        request.onerror = () => reject(request.error);
      });
    } finally {
      connection.close();
    }
  });

  await page.goto('/#/analytics');
  await page.reload();
  const leeches = page.locator('section', {
    has: page.getByRole('heading', { name: 'Cards you often miss by course' }),
  });
  await expect(leeches.getByRole('button', { name: 'View data' })).toBeVisible();
  await leeches.getByRole('link', { name: 'Show cards you often miss' }).click();
  await expect(page).toHaveURL(/#\/search\?filter=leech$/);
  await expect(page.getByText('Stubborn fact').first()).toBeVisible();
  await expect(page.getByText('Easy fact')).toHaveCount(0);
});
