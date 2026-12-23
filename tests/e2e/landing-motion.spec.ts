import { expect, test, type Page } from '@playwright/test';

const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
/** Whether anything has been drawn inside a section's own box. */
const drawn = (page: Page, slot: string) =>
  page.evaluate((slot) => {
    const canvas = document.querySelector<HTMLCanvasElement>('.landing-bars')!;
    const box = document.querySelector(`[data-slot="${slot}"]`)!.getBoundingClientRect();
    const on = canvas.getBoundingClientRect();
    const scale = canvas.width / on.width;
    const { data } = canvas
      .getContext('2d')!
      .getImageData(
        (box.left - on.left) * scale,
        (box.top - on.top) * scale,
        box.width * scale,
        box.height * scale,
      );
    return data.some((value) => value > 0);
  }, slot);

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test(`the bars follow the reader down the page (${reducedMotion})`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.emulateMedia({ reducedMotion });
    await page.goto('/#/landing');
    for (const slot of ['hero', 'study', 'plan', 'paper', 'shelf', 'group']) {
      await page
        .locator(`[data-slot="${slot}"]`)
        .evaluate((node) => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await expect.poll(() => drawn(page, slot), { message: slot }).toBe(true);
    }
    expect(await overflow(page)).toBe(0);
    expect(errors).toEqual([]);
  });
}

test('the phone page fits, and its first button opens the app', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/landing');
  const start = page
    .getByRole('region', { name: 'Revision around your exam' })
    .getByRole('link', { name: 'Start revising' });
  await expect(start).toBeInViewport();
  expect(await overflow(page)).toBe(0);
  await start.click();
  await expect(page).toHaveURL(/#\/start$/);
  await expect(page.locator('[data-landing-transition]')).toHaveCount(0);
});
