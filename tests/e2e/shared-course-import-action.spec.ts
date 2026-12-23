import { expect, test } from '@playwright/test';
import { enterFreshLacuna, openImport } from './fixtures/lacunaApp';
import { currentSharePayload } from './fixtures/currentSharePayload';

test('keeps the button in reach beside a 164-lesson import', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await enterFreshLacuna(page);
  await openImport(page);
  const file = {
    format: 'lacuna-course',
    version: 1,
    assets: [],
    payload: currentSharePayload({
      v: 6,
      at: Date.now(),
      course: { n: 'Large biology', o: 0, c: 0, e: 0, um: 'open' },
      lessons: Array.from({ length: 164 }, (_, i) => ({
        n: `Biology lesson ${i + 1}`,
        notes: [],
        cards: [{ k: 0, f: `Question ${i + 1}`, b: 'Answer' }],
      })),
    }),
  };
  await page.getByLabel('Import file', { exact: true }).setInputFiles({
    name: 'Large biology.lacuna',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(file)),
  });
  const lessons = page.getByRole('list', { name: 'Lessons', exact: true });
  await expect(lessons.getByRole('listitem')).toHaveCount(164);
  // The button waits below the list wherever it is scrolled to.
  const add = page.getByRole('button', { name: 'Add to my courses' });
  await expect(add).toBeInViewport({ ratio: 1 });
  await page.getByText('Biology lesson 164', { exact: true }).scrollIntoViewIfNeeded();
  await expect(page.getByText('Biology lesson 164', { exact: true })).toBeInViewport();
  await expect(add).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('import-action-1280.png') });
  await add.press('Enter');
  await expect(add).toBeHidden();
  await expect(page.getByRole('heading', { level: 1, name: 'Large biology' })).toBeVisible();
});
