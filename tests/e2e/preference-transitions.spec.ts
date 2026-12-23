import { expect, test } from '@playwright/test';
import { enterWithWelcomeCourse, openCoursePage } from './fixtures/lacunaApp';

test('input mode round trips preserve text size and persist', async ({ page }) => {
  await enterWithWelcomeCourse(page);
  await page.goto('/#/settings#settings-input');
  const input = page.getByRole('radiogroup', { name: 'Controls for', exact: true });
  await expect(input).toBeVisible();
  const font = await page.evaluate(() => getComputedStyle(document.documentElement).fontSize);
  for (const name of ['Keyboard', 'Touch', 'Keyboard', 'Touch', 'Keyboard', 'Touch', 'Auto']) {
    await input.getByRole('radio', { name, exact: true }).click();
    await expect(input.getByRole('radio', { name, exact: true })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe(
      font,
    );
  }
  await page.reload();
  await expect(input.getByRole('radio', { name: 'Auto', exact: true })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe(font);
});

test('the card editor keeps its actions in view in every input mode', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 480 });
  await enterWithWelcomeCourse(page);
  await openCoursePage(page, 'Welcome to Lacuna');
  const editor = `/${new URL(page.url()).hash}/cards/new`;
  const actions = page.getByRole('region', { name: 'Card editor actions' });
  for (const name of ['Keyboard', 'Touch', 'Auto']) {
    await page.goto('/#/settings#settings-input');
    await page
      .getByRole('radiogroup', { name: 'Controls for', exact: true })
      .getByRole('radio', { name, exact: true })
      .click();
    await page.goto(editor);
    await expect(actions.getByRole('button', { name: 'Add card', exact: true })).toBeInViewport();
    await page.dispatchEvent('body', 'pointerup', { pointerType: 'touch' });
    await expect(actions.getByRole('button', { name: 'Add card', exact: true })).toBeInViewport();
  }
  expect(await page.evaluate(() => localStorage.getItem('lacuna.inputMode'))).toBe('auto');
});
