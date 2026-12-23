import { expect, test } from '@playwright/test';
import { expectHome } from './fixtures/lacunaApp';

for (const width of [1280, 390]) {
  test(`a new learner answers five cards about Lacuna, then adds a course at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await page.getByRole('link', { name: 'Start revising', exact: true }).first().click();
    await expect(page).toHaveURL(/#\/start$/);
    await expect(page.getByRole('heading', { name: 'How Lacuna works' })).toBeInViewport();
    const card = page.getByRole('region', { name: 'Study card', exact: true });
    const reveal = card.getByRole('button', { name: 'Show answer', exact: true }).last();
    await expect(reveal).toBeInViewport({ ratio: 1 });
    const done = page.locator('.study-chart [data-state="done"]');
    // An honest No brings the first card back at the end.
    for (const answer of ['No', 'Yes', 'Yes', 'Yes']) {
      await reveal.click();
      await card.getByRole('button', { name: answer, exact: true }).click();
    }
    await expect(done).toHaveCount(3);
    const typing = card.getByRole('textbox', { name: 'Your answer' });
    await typing.fill('flashcard');
    await typing.press('Enter');
    await expect(done).toHaveCount(4);
    await reveal.click();
    await card.getByRole('button', { name: 'Yes', exact: true }).click();
    await page.getByRole('button', { name: 'Add a course', exact: true }).click();
    await expect(page.getByRole('combobox', { name: 'What are you learning?' })).toBeVisible();

    const counts = await page.evaluate(
      () =>
        new Promise<number[]>((resolve, reject) => {
          const request = indexedDB.open('lacuna');
          request.onerror = () => reject(request.error);
          request.onsuccess = () => {
            const stores = ['courses', 'cards', 'reviewHistory', 'sessionHistory'];
            const transaction = request.result.transaction(stores);
            const counts = stores.map((store) => transaction.objectStore(store).count());
            transaction.oncomplete = () => {
              request.result.close();
              resolve(counts.map((count) => count.result));
            };
          };
        }),
    );
    expect(counts, 'The five cards are not the learner’s own').toEqual([0, 0, 0, 0]);

    // It runs once: coming back goes straight Home.
    await page.goto('/');
    await expectHome(page);
  });
}

test('Home never shows while the first cards are loading', async ({ page }) => {
  await page.addInitScript(() => {
    if (!location.hash) return;
    new MutationObserver(() => {
      if (document.querySelector('[role="combobox"], .study-page:not(:has(h1))'))
        sessionStorage.setItem('home-shown', '1');
    }).observe(document, { childList: true, subtree: true });
  });
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/assets/Introduction-*.js', async (route) => {
    await held;
    await route.continue();
  });
  try {
    await page.goto('/#/start', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(500);
  } finally {
    release();
  }
  await expect(page.getByRole('heading', { name: 'How Lacuna works' })).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem('home-shown'))).toBeNull();
});
