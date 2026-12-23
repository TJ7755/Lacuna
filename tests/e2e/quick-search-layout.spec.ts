import { expect, test } from '@playwright/test';
import { enterWithWelcomeCourse } from './fixtures/lacunaApp';

test('quick search goes from its places to results at 1440px', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await enterWithWelcomeCourse(page);
  const shortcut = await page.evaluate(() =>
    navigator.platform.startsWith('Mac') ? 'Meta+K' : 'Control+K',
  );
  await page.keyboard.press(shortcut);
  const dialog = page.getByRole('dialog', { name: 'Quick search' });
  const input = dialog.getByRole('combobox', { name: 'Search all content' });
  const place = dialog.getByRole('option', { name: 'Add course', exact: true });
  await expect(input).toHaveAttribute('placeholder', 'Search…');
  await expect(place).toBeVisible();

  await input.press('Escape');
  await page.reload();
  await expect(page.getByRole('region', { name: 'Study', exact: true })).toBeVisible();
  await page.keyboard.press(shortcut);
  await expect(input).toBeFocused();
  await expect(place).toBeVisible();
  await input.fill('Welcome');
  await expect(dialog.getByRole('option').first()).toBeVisible();
  await expect(place).toHaveCount(0);
  await input.press('Enter');
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL(/#\/course\//);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
