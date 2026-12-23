import { expect, test } from '@playwright/test';
import { enterWithWelcomeCourse } from './fixtures/lacunaApp';

test('the course list shows only what the learner asks for', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await enterWithWelcomeCourse(page);
  await page.goto('/#/settings');
  const course = page.getByRole('navigation', { name: 'Courses' }).getByRole('listitem').first();
  const bars = page.getByRole('switch', { name: 'Show bars', exact: true });
  await expect(bars).toBeChecked();
  const tall = (await course.boundingBox())!.height;
  await bars.click();
  await expect.poll(async () => (await course.boundingBox())!.height).toBeLessThanOrEqual(tall);
  await expect(course.locator('.card-strip')).toHaveCount(0);
  const due = page.getByRole('switch', { name: 'Show due cards', exact: true });
  const shown = await due.isChecked();
  await due.click();
  await expect(due).toBeChecked({ checked: !shown });
  await page.getByRole('link', { name: 'Studying', exact: true }).click();
  const hide = page.getByRole('switch', { name: 'Hide course list', exact: true });
  await hide.click();
  await page.reload();
  await expect(hide).toBeChecked();
  await page.getByRole('link', { name: 'Look', exact: true }).click();
  await expect(due).toBeChecked({ checked: !shown });
});
