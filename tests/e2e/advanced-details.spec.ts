import { expect, test } from '@playwright/test';
import { enterWithWelcomeCourse, openCoursePage } from './fixtures/lacunaApp';

test('advanced details persist and update an open course', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await enterWithWelcomeCourse(page);
  await openCoursePage(page, 'Welcome to Lacuna');
  await expect(page).toHaveURL(/#\/course\/[^/]+$/);
  const courseUrl = page.url();
  await page.goto(`${courseUrl}/settings`);
  const advancedSection = page.getByRole('button', { name: /^Advanced scheduling(?: |$)/ });
  const target = page.getByRole('slider', { name: 'Target recall' });
  await expect(page.getByRole('heading', { name: 'Daily workload' })).toBeVisible();
  await expect(advancedSection).toHaveCount(0);
  await expect(target).toHaveCount(0);
  await page.getByRole('button', { name: /^Auto-practice(?: |$)/ }).click();
  const timing = page.getByRole('button', { name: /^Advanced practice timing/ });
  await expect(page.getByRole('switch', { name: 'Auto-practice', exact: true })).toBeVisible();
  await expect(timing).toHaveCount(0);

  // Change the preference in Settings while the course stays mounted in the first tab.
  const settings = await page.context().newPage();
  await settings.goto('/#/settings#settings-study');
  const toggle = settings.getByRole('switch', { name: 'Show more details' });
  await expect(toggle).not.toBeChecked();
  await toggle.focus();
  await toggle.press('Space');
  await expect(toggle).toBeChecked();
  await expect(advancedSection).toBeVisible();
  await expect(target).toBeVisible();
  await expect(timing).toBeVisible();
  const retention = await target.inputValue();

  await toggle.press('Space');
  await expect(advancedSection).toHaveCount(0);
  await expect(target).toHaveCount(0);
  await expect(timing).toHaveCount(0);
  await toggle.press('Space');
  await expect(target).toHaveValue(retention);
  await settings.close();
  await page.reload();
  await expect(advancedSection).toBeVisible();
});
