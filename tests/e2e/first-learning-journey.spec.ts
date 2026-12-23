import { expect, test } from '@playwright/test';
import { createCourse, enterFreshLacuna } from './fixtures/lacunaApp';

test.use({ deviceScaleFactor: 2 });

for (const { height, scale, reducedMotion, colorScheme } of [
  { height: 956, scale: 1, reducedMotion: 'no-preference', colorScheme: 'light' },
  { height: 956, scale: 1.3, reducedMotion: 'reduce', colorScheme: 'dark' },
  { height: 480, scale: 1, reducedMotion: 'reduce', colorScheme: 'light' },
] as const) {
  test(`keeps the desktop first course and card journey clear (${colorScheme}, ${height}px high)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1470, height });
    await page.emulateMedia({ reducedMotion, colorScheme });
    await page.addInitScript((textScale) => {
      localStorage.setItem('lacuna-font-scale', String(textScale));
      localStorage.setItem('lacuna.inputMode', 'keyboard');
    }, scale);
    await enterFreshLacuna(page);

    const courseUrl = await createCourse(page, 'Biology');
    await expect(page.getByRole('heading', { name: 'Lesson 1', exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'New card', exact: true }).first().click();
    const front = page.getByRole('textbox', { name: 'Front', exact: true });
    const back = page.getByRole('textbox', { name: 'Back', exact: true });
    await front.fill('What does the nucleus do?');
    await front.press('Tab');
    await expect(back).toBeFocused();
    await back.fill('Controls the cell.');
    await back.press('Tab');
    await expect(page.getByRole('button', { name: 'Save & add another' })).toBeFocused();
    await page.getByPlaceholder('Add tags', { exact: true }).fill('cells');
    await page.getByPlaceholder('Add tags', { exact: true }).press('Enter');
    await expect(page.getByRole('button', { name: 'Remove cells' })).toBeVisible();
    await page.getByRole('button', { name: 'Add card', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Lesson 1', exact: true })).toBeVisible();
    await page.goto(`${courseUrl}/study`);
    await page.getByRole('button', { name: 'Start lesson', exact: true }).click();
    await expect(
      page
        .locator('[data-study-face="front"]')
        .getByText('What does the nucleus do?', { exact: true }),
    ).toBeVisible();
  });
}
