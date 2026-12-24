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
    await page.getByRole('button', { name: 'No thanks', exact: true }).click();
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

test.describe('phone introduction', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 320, height: 568 } });

  test('Show answer stays above the browser bar as the visible area shrinks', async ({ page }) => {
    await page.goto('/#/start');
    const reveal = page.getByRole('button', { name: 'Show answer', exact: true }).last();
    await expect(reveal).toBeInViewport({ ratio: 1 });
    // Keep the layout viewport tall, as on a phone with browser controls over the page.
    await page.evaluate(() => {
      Object.defineProperty(window.visualViewport, 'height', { value: 452 });
      window.visualViewport!.dispatchEvent(new Event('resize'));
    });
    await expect
      .poll(() =>
        reveal.evaluate((button) => {
          const box = button.getBoundingClientRect();
          const visible = window.visualViewport!;
          return (
            box.top >= visible.offsetTop &&
            box.bottom <= visible.offsetTop + visible.height &&
            button.contains(
              document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2),
            )
          );
        }),
      )
      .toBe(true);
    await reveal.tap();
    await expect(page.getByRole('button', { name: 'Yes', exact: true })).toBeVisible();
  });

  test('typing a first answer keeps the field and check button above the keyboard', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/#/start');
    const card = page.getByRole('region', { name: 'Study card', exact: true });
    for (let index = 0; index < 4; index++) {
      await card.getByRole('button', { name: 'Show answer', exact: true }).last().tap();
      await card.getByRole('button', { name: 'Yes', exact: true }).tap();
    }
    const input = card.getByRole('textbox', { name: 'Your answer' });
    await input.tap();
    await page.evaluate(() => {
      Object.defineProperties(window.visualViewport, {
        height: { value: 240 },
        offsetTop: { value: 32 },
      });
      window.visualViewport!.dispatchEvent(new Event('resize'));
    });
    const original = await input.elementHandle();
    await input.pressSequentially('flashcard');
    expect(await original.evaluate((field) => field.isConnected)).toBe(true);
    await expect(input).toHaveValue('flashcard');
    await expect(input).toBeFocused();
    const check = card.getByRole('button', { name: 'Check answer', exact: true });
    for (const control of [input, check]) {
      const box = (await control.boundingBox())!;
      expect(box.y).toBeGreaterThanOrEqual(32);
      expect(box.y + box.height).toBeLessThanOrEqual(272);
    }
    await check.tap();
    const agree = page.getByRole('button', { name: /^Agree/ });
    await agree.scrollIntoViewIfNeeded();
    await expect(agree).toBeInViewport({ ratio: 1 });
  });
});
