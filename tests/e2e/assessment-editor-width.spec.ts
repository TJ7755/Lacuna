import { expect, test } from '@playwright/test';
import { enterWithWelcomeCourse, openCoursePage } from './fixtures/lacunaApp';

test('assessment card exclusions fit the settings editor', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await enterWithWelcomeCourse(page);
  await openCoursePage(page, 'Welcome to Lacuna');
  await expect(page).toHaveURL(/#\/course\/[^/]+$/);
  await page.goto(`${page.url()}/settings`);
  await page.getByRole('button', { name: 'Edit Final exam', exact: true }).click();
  await page.getByRole('button', { name: 'Leave cards out', exact: true }).click();
  const search = page.getByRole('searchbox', { name: 'Search covered cards' });
  await expect(search).toBeVisible();
  const fieldset = page.getByRole('region', { name: 'Cards in this exam' });
  const editor = page.locator('#course-settings-goal');
  await expect
    .poll(async () => {
      const [field, parent] = await Promise.all([fieldset.boundingBox(), editor.boundingBox()]);
      // A row's hover colour reaches 12px past the words on each side.
      return field!.x + field!.width <= parent!.x + parent!.width + 13;
    })
    .toBe(true);
  await search.scrollIntoViewIfNeeded();
  await page.screenshot({
    path: test.info().outputPath('assessment-width.png'),
    animations: 'disabled',
  });
});
