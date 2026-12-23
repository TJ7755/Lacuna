import { expect, test } from '@playwright/test';
import {
  createCourse,
  enterWithWelcomeCourse,
  openCoursePage,
  openEmptyDashboard,
} from './fixtures/lacunaApp';

test.use({ serviceWorkers: 'block' });

for (const single of [true, false]) {
  test(`a ${single ? 'single' : 'multi'}-lesson ladder opens its real workspace and returns to the path`, async ({
    page,
  }) => {
    if (single) {
      await openEmptyDashboard(page);
      await createCourse(page, 'Biology', false);
    } else {
      await enterWithWelcomeCourse(page);
      await openCoursePage(page, 'Welcome to Lacuna');
    }
    await expect(page.getByRole('list', { name: 'Course path' })).toBeVisible();
    const courseUrl = page.url();
    await page.reload();
    await expect(page.getByRole('list', { name: 'Course path' })).toBeVisible();
    await page.keyboard.press('s');
    await expect(page).toHaveURL(/\/study$/);
    await expect(page.getByRole('region', { name: 'Study', exact: true })).toBeVisible();
    await page.goBack();
    await expect(page.getByRole('list', { name: 'Course path' })).toBeVisible();
    const lessonName = single ? 'Lesson 1' : 'Scheduling philosophy';
    const lesson = page.getByRole('button', { name: lessonName, exact: true });
    if (single) await lesson.click();
    else {
      await lesson.focus();
      await lesson.press('Enter');
    }
    await expect(page).toHaveURL(/\/lesson\//);
    await expect(page.getByRole('heading', { name: lessonName, exact: true })).toBeVisible();
    await expect(page.locator('[data-lesson-workspace-mode]')).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(courseUrl);
    await expect(page.getByRole('list', { name: 'Course path' })).toBeVisible();
    await page.goForward();
    await expect(page.locator('[data-lesson-workspace-mode]')).toBeVisible();
    await page.getByRole('link', { name: 'Lessons', exact: true }).click();
    const edit = page.getByRole('button', { name: 'Edit', exact: true });
    if (await edit.isVisible()) await edit.click();
    await page.getByRole('button', { name: 'New lesson', exact: true }).click();
    await page.getByRole('textbox', { name: 'Lesson name' }).fill('Course overview regression');
    await page.getByRole('button', { name: 'Create lesson' }).click();
    await expect(page).toHaveURL(/\/lesson\//);
    await expect(
      page.getByRole('heading', { name: 'Course overview regression', exact: true }),
    ).toBeVisible();
    await page.getByRole('link', { name: 'Lessons', exact: true }).click();
    await expect(page).toHaveURL(courseUrl);
    await expect(
      page.getByRole('button', { name: 'Course overview regression', exact: true }),
    ).toBeVisible();
  });
}

test('practice editing keeps an unobstructed 44px touch target with a long name', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await enterWithWelcomeCourse(page);
  await openCoursePage(page, 'Welcome to Lacuna');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Card practice' }).click();
  const name = 'Practice with a long name covering several lines';
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill(name);
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  const actions = page.getByRole('button', { name: `Practice actions: ${name}`, exact: true });
  await expect(actions).toBeVisible();
  await actions.scrollIntoViewIfNeeded();
  const bounds = await actions.boundingBox();
  expect(bounds!.width).toBeGreaterThanOrEqual(44);
  expect(bounds!.height).toBeGreaterThanOrEqual(44);
  const row = actions.locator('xpath=ancestor::li[1]');
  const previous = await row.locator('xpath=preceding-sibling::li[1]').boundingBox();
  expect(bounds!.y).toBeGreaterThanOrEqual(previous!.y + previous!.height);
  await actions.click();
  await page.getByRole('menuitem', { name: 'Edit', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Name', exact: true })).toHaveValue(name);
});

test.describe('ready-first course navigation', () => {
  test.use({ serviceWorkers: 'block' });
  test('keeps the page usable during a cold import, then shows the course', async ({ page }) => {
    let release!: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route('**/assets/CoursePath-*.js', async (route) => {
      await held;
      await route.continue();
    });
    await enterWithWelcomeCourse(page);
    const study = page.getByRole('region', { name: 'Study', exact: true });
    try {
      await page
        .getByRole('navigation', { name: 'Course sections' })
        .getByRole('link', { name: 'Lessons', exact: true })
        .click();
      await page.waitForTimeout(400);
      await expect(study.getByRole('button', { name: /^Start/ })).toBeVisible();
      await expect(page.getByRole('status', { name: 'Loading page' })).toHaveCount(0);
      await expect(page.getByRole('list', { name: 'Course path' })).toHaveCount(0);
    } finally {
      release();
    }
    await expect(page.getByRole('list', { name: 'Course path' })).toBeVisible();
    await page.getByRole('button', { name: 'Scheduling philosophy', exact: true }).click();
    await expect(
      page.getByRole('heading', { name: 'Scheduling philosophy', exact: true }),
    ).toBeVisible();
  });
});
