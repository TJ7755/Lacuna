import { expect, test, type Page } from '@playwright/test';
import { enterWithWelcomeCourse } from './fixtures/lacunaApp';

async function openWelcomeInEditMode(page: Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await enterWithWelcomeCourse(page);
  await page
    .getByRole('region', { name: 'Today, most urgent first' })
    .getByRole('button', { name: 'Welcome to Lacuna', exact: true })
    .click();
  await page.getByRole('button', { name: 'Edit mode', exact: true }).click();
}

async function pathLessonNames(page: Page) {
  await expect(page.locator('[data-path-lesson] > button').first()).toBeVisible();
  return page
    .getByRole('list', { name: 'Course path' })
    .locator('[data-path-lesson] > button')
    .evaluateAll((rows) => rows.map((row) => row.getAttribute('aria-label') ?? ''));
}

test('path rows open lesson actions from right-click and Shift+F10, and move lessons', async ({
  page,
}) => {
  await openWelcomeInEditMode(page);
  const before = await pathLessonNames(page);
  expect(before.length).toBeGreaterThan(1);
  const first = page.locator('[data-path-lesson] > button').first();

  await first.click({ button: 'right' });
  const menu = page.getByRole('menu', { name: `Lesson actions: ${before[0]}` });
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('menuitem', { name: 'Rename' })).toBeFocused();
  await expect(menu.getByRole('menuitem', { name: 'Move up' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();

  await first.focus();
  await page.keyboard.press('Shift+F10');
  await expect(menu).toBeVisible();
  await menu.getByRole('menuitem', { name: 'Move down' }).click();
  await expect
    .poll(() => pathLessonNames(page))
    .toEqual([before[1], before[0], ...before.slice(2)]);
});

test('deleting a lesson states its consequences, moves focus and can be undone', async ({
  page,
}) => {
  await openWelcomeInEditMode(page);
  const before = await pathLessonNames(page);
  const trigger = page.getByRole('button', { name: `Lesson actions: ${before[0]}` });
  await trigger.click();
  await page.getByRole('menuitem', { name: 'Delete lesson' }).click();
  const dialog = page.getByRole('dialog', { name: `Delete ${before[0]}?` });
  await expect(dialog).toContainText('stay in the course without a lesson');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();

  await trigger.click();
  await page.getByRole('menuitem', { name: 'Delete lesson' }).click();
  await dialog.getByRole('button', { name: 'Delete lesson' }).click();
  await expect.poll(() => pathLessonNames(page)).toEqual(before.slice(1));
  await expect(page.locator('[data-path-lesson] > button').first()).toBeFocused();

  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(() => pathLessonNames(page)).toEqual(before);
});

test('the lesson heading offers the same actions and deleting it returns to the path', async ({
  page,
}) => {
  await openWelcomeInEditMode(page);
  const before = await pathLessonNames(page);
  await page.locator('[data-path-lesson] > button').nth(1).click();
  const heading = page.getByRole('heading', { level: 1, name: before[1] });
  await expect(heading).toBeVisible();
  await heading.click({ button: 'right' });
  const menu = page.getByRole('menu', { name: `Lesson actions: ${before[1]}` });
  await expect(menu).toBeVisible();
  await menu.getByRole('menuitem', { name: 'Delete lesson' }).click();
  await page
    .getByRole('dialog', { name: `Delete ${before[1]}?` })
    .getByRole('button', { name: 'Delete lesson' })
    .click();
  await expect(page).toHaveURL(/#\/course\/[^/]+$/);
  await expect(page.locator('#course-path-heading')).toBeFocused();
  await expect.poll(() => pathLessonNames(page)).toEqual([before[0], ...before.slice(2)]);
});

test('selecting multiple lessons on the course path deletes them together and can be undone', async ({
  page,
}) => {
  await openWelcomeInEditMode(page);
  const before = await pathLessonNames(page);
  expect(before.length).toBeGreaterThanOrEqual(3);

  await page.getByRole('button', { name: 'Select', exact: true }).click();
  const toolbar = page.getByRole('toolbar', { name: 'Selected lessons' });
  await expect(toolbar).toBeVisible();
  await expect(toolbar.getByRole('button', { name: 'Delete' })).toBeDisabled();

  await page.getByRole('button', { name: `Select lesson: ${before[0]}` }).click();
  await page.getByRole('button', { name: `Select lesson: ${before[1]}` }).click();
  await expect(toolbar).toContainText('2 selected');

  await toolbar.getByRole('button', { name: 'Delete' }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete 2 lessons?' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('stay in the course without a lesson');
  await dialog.getByRole('button', { name: 'Delete 2 lessons' }).click();

  await expect(toolbar).toBeHidden();
  await expect.poll(() => pathLessonNames(page)).toEqual(before.slice(2));

  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(() => pathLessonNames(page)).toEqual(before);
});

test('selecting multiple lessons in course settings deletes them together and can be undone', async ({
  page,
}) => {
  await openWelcomeInEditMode(page);
  const before = await pathLessonNames(page);
  expect(before.length).toBeGreaterThanOrEqual(3);

  await page.goto(`${page.url()}/settings`);
  await expect(page.getByRole('heading', { name: 'Course settings', exact: true })).toBeVisible();
  await page
    .getByRole('heading', { name: /^Lessons/ })
    .getByRole('button')
    .click();

  await page.getByRole('button', { name: 'Select', exact: true }).click();
  const toolbar = page.getByRole('toolbar', { name: 'Selected lessons' });
  await expect(toolbar).toBeVisible();

  await page.getByRole('button', { name: `Select lesson: ${before[0]}` }).click();
  await page.getByRole('button', { name: `Select lesson: ${before[1]}` }).click();
  await expect(toolbar).toContainText('2 selected');

  await toolbar.getByRole('button', { name: 'Delete' }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete 2 lessons?' });
  await dialog.getByRole('button', { name: 'Delete 2 lessons' }).click();

  await expect(toolbar).toBeHidden();
  await expect(page.getByRole('button', { name: `Delete ${before[0]}`, exact: true })).toBeHidden();
  await expect(page.getByRole('button', { name: `Delete ${before[1]}`, exact: true })).toBeHidden();
  await expect(
    page.getByRole('button', { name: `Delete ${before[2]}`, exact: true }),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(
    page.getByRole('button', { name: `Delete ${before[0]}`, exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: `Delete ${before[1]}`, exact: true }),
  ).toBeVisible();
});
