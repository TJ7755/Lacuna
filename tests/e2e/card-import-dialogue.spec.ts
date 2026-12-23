import { expect, test, type Page } from '@playwright/test';
import { openEmptyDashboard, openImport } from './fixtures/lacunaApp';

async function importedCards(page: Page) {
  return page.evaluate(async () => {
    const connection = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('lacuna');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      return await new Promise<
        Array<{ front: string; back: string; conceptId: string; primaryLessonId: string }>
      >((resolve, reject) => {
        const request = connection.transaction('cards').objectStore('cards').getAll();
        request.onsuccess = () =>
          resolve(
            request.result as Array<{
              front: string;
              back: string;
              conceptId: string;
              primaryLessonId: string;
            }>,
          );
        request.onerror = () => reject(request.error);
      });
    } finally {
      connection.close();
    }
  });
}

test('imports reversed cards, then more into the same lesson', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openEmptyDashboard(page);
  const before = (await importedCards(page)).length;
  await openImport(page);
  await page.getByRole('button', { name: /Text or spreadsheet/ }).click();
  const importer = page.getByRole('region', { name: 'Import cards' });
  await importer
    .getByLabel('Paste your cards')
    .fill('Import greeting\thello\n{{c1::Paris}} is in France');
  await expect(importer.getByRole('button', { name: 'Import 2 cards' })).toBeDisabled();
  await importer.getByRole('switch', { name: 'Ask both ways' }).click();
  await importer.getByLabel('Course title').fill('Import regression');
  expect((await importedCards(page)).length).toBe(before);
  await importer.getByRole('button', { name: 'Import 3 cards' }).click();
  await expect(importer).toBeHidden();
  await expect(page).toHaveURL(/\/lesson\//);
  await expect.poll(async () => (await importedCards(page)).length).toBe(before + 3);
  const added = await importedCards(page);
  const original = added.find((card) => card.front === 'Import greeting')!;
  expect(
    added.find((card) => card.front === 'hello' && card.back === 'Import greeting'),
  ).toMatchObject({ conceptId: original.conceptId, primaryLessonId: original.primaryLessonId });

  const dialog = page.getByRole('dialog', { name: 'Import cards', exact: true });

  // Import into this lesson as well, starting from New card.
  await page.getByRole('button', { name: 'New card', exact: true }).first().click();
  await page.getByRole('button', { name: 'Import cards', exact: true }).click();
  await dialog.getByLabel('Paste your cards').fill('Second import\tretained');
  await expect(dialog).toHaveCSS('transform', 'none');
  const close = dialog.getByRole('button', { name: 'Close import' });
  const add = dialog.getByRole('button', { name: 'Import 1 card' });
  // Tab goes straight from the cards to the button, and round again within the dialogue.
  await dialog.getByLabel('Paste your cards').press('Tab');
  await expect(add).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(close).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(add).toBeFocused();
  await add.click();
  await expect(dialog).toBeHidden();
  await expect.poll(async () => (await importedCards(page)).length).toBe(before + 4);
});

for (const submitFrom of ['title', 'button']) {
  test(`imports with Enter from the ${submitFrom}`, async ({ page }) => {
    await openEmptyDashboard(page);
    const before = (await importedCards(page)).length;
    await openImport(page);
    await page.getByRole('button', { name: /Text or spreadsheet/ }).click();
    const importer = page.getByRole('region', { name: 'Import cards' });
    const text = importer.getByLabel('Paste your cards');
    await text.fill('bonjour\thello');
    await text.press('End');
    await text.press('Enter');
    await expect(text).toHaveValue('bonjour\thello\n');
    const title = importer.getByLabel('Course title');
    const action = importer.getByRole('button', { name: 'Import 1 card' });
    await text.press('Tab');
    await expect(title).toBeFocused();
    await title.press('Enter');
    await expect(action).toBeDisabled();
    expect((await importedCards(page)).length).toBe(before);
    await title.fill('French vocabulary');
    if (submitFrom === 'button') {
      await title.press('Tab');
      await expect(action).toBeFocused();
    }
    await page.keyboard.press('Enter');
    await expect(importer).toBeHidden();
    await expect.poll(async () => (await importedCards(page)).length).toBe(before + 1);
  });
}
