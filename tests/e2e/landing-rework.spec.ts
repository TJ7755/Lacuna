import { expect, test } from '@playwright/test';

test('a card can be studied from the keyboard', async ({ page }) => {
  await page.goto('/');
  const study = page.getByRole('group', { name: 'Try some cards' });
  await expect(study.getByRole('heading')).toHaveText('What is osmosis?');
  // The page is readable before it answers, so try until it does.
  await expect(async () => {
    await study.focus();
    await page.keyboard.press('Space');
    await expect(study.getByText(/^The net movement of water/)).toBeVisible({ timeout: 500 });
  }).toPass();
  await page.keyboard.press('3');
  await expect(study.getByRole('heading')).toHaveText('What do ribosomes do?');
  await expect(page.locator('.landing-flight')).toHaveCount(0);
});

test('an answer is marked, and works when browser storage is blocked', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('Storage denied', 'SecurityError');
      },
    });
  });
  await page.goto('/');
  const demo = page.getByRole('group', { name: 'Try an exam question' });
  await expect(async () => {
    await demo.getByRole('button', { name: 'Submit' }).click({ timeout: 500 });
    await expect(demo.getByRole('list')).toBeVisible({ timeout: 500 });
  }).toPass();
  await expect(demo.getByRole('status')).toHaveText('3 of 3 marks');
  await demo.getByRole('button', { name: 'The enzyme denatures, awarded' }).click();
  await expect(demo.getByRole('status')).toHaveText('2 of 3 marks');
  await demo.getByRole('button', { name: 'Continue' }).click();
  await expect(demo.getByRole('heading')).toHaveText(/lungs/);
});

test('enlarged text fits the phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/landing');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.addStyleTag({
    content: '.landing-page :is(h2, h3, p) { font-size: 200% !important; }',
  });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test('the header leads to the download page', async ({ page }) => {
  await page.goto('/#/landing');
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('link', { name: 'Download' })
    .click();
  await expect(page).toHaveURL(/#\/download$/);
});
