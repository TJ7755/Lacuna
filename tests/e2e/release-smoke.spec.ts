import { expect, test } from '@playwright/test';
import {
  chooseScheduledStudy,
  createCourse,
  enterFreshLacuna,
  enterWithWelcomeCourse,
  openCoursePage,
  openEmptyDashboard,
} from './fixtures/lacunaApp';

test('first launch reaches an empty dashboard', async ({ page }) => {
  await enterFreshLacuna(page);
  await expect(page.getByRole('heading', { level: 1, name: 'Add course' })).toBeVisible();
  await expect(
    page
      .getByRole('navigation', { name: 'Courses' })
      .getByRole('button', { name: 'Search', exact: true }),
  ).toBeVisible();
  await page.keyboard.press('ControlOrMeta+k');
  await expect(page.getByRole('dialog', { name: 'Quick search' })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Search all content' })).toBeFocused();
});

test('creates a course with its first lesson', async ({ page }) => {
  await openEmptyDashboard(page);
  await createCourse(page, 'Browser smoke course', false);
  await expect(page.getByRole('button', { name: 'Lesson 1', exact: true })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Course sections' })).toBeVisible();
});

test('keeps the exam calendar visible and focused', async ({ page }) => {
  await enterWithWelcomeCourse(page);
  await openCoursePage(page, 'Welcome to Lacuna');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('button', { name: 'Add test', exact: true }).click();
  await page.getByRole('button', { name: 'Choose date and time' }).click();

  const calendar = page.getByRole('dialog', { name: 'Choose date and time' });
  await expect(calendar).toBeVisible();
  await expect(calendar).not.toHaveAttribute('aria-modal');
  await expect(calendar.locator('[aria-current="date"]')).toBeFocused();

  const containment = await calendar.evaluate((element) => {
    const bounds = element.getBoundingClientRect();
    const clippingAncestors: string[] = [];
    for (let parent = element.parentElement; parent; parent = parent.parentElement) {
      const style = getComputedStyle(parent);
      if (
        ['hidden', 'clip'].includes(style.overflow) ||
        ['hidden', 'clip'].includes(style.overflowX) ||
        ['hidden', 'clip'].includes(style.overflowY)
      ) {
        if (parent !== document.body) clippingAncestors.push(parent.tagName);
      }
    }
    return {
      clippingAncestors,
      insideViewport:
        bounds.top >= 0 &&
        bounds.left >= 0 &&
        bounds.right <= window.innerWidth &&
        bounds.bottom <= window.innerHeight,
    };
  });

  expect(containment).toEqual({ clippingAncestors: [], insideViewport: true });
});

test('opens a lesson with persistent course navigation', async ({ page }) => {
  await enterWithWelcomeCourse(page);
  await openCoursePage(page, 'Welcome to Lacuna');
  await page.getByRole('button', { name: 'Core concepts & rendering' }).click();
  const navigation = page.getByRole('navigation', { name: 'Course sections' });
  await expect(navigation.getByRole('link', { name: 'Lessons' })).toBeVisible();
  await expect(navigation.getByRole('link', { name: 'Cards' })).toBeVisible();
  await expect(navigation.getByRole('link', { name: 'Questions' })).toBeVisible();
  await expect(navigation.getByRole('link', { name: 'Progress' })).toBeVisible();
  await expect(navigation.getByRole('link', { name: 'Settings' })).toBeVisible();
});

test('starts a real lesson study interaction', async ({ page }) => {
  test.setTimeout(60_000);
  await enterFreshLacuna(page);
  const courseUrl = await createCourse(page, 'Study smoke');
  // Authored cards give the introduction a known answer and a second card to advance to.
  for (const [front, back] of [
    ['Capital of France?', 'Paris'],
    ['Capital of Italy?', 'Rome'],
  ]) {
    await page.getByRole('button', { name: 'New card', exact: true }).first().click();
    await page.getByRole('textbox', { name: 'Front' }).fill(front);
    await page.getByRole('textbox', { name: 'Back' }).fill(back);
    await page.getByRole('button', { name: 'Add card', exact: true }).click();
    await expect(page).not.toHaveURL(/\/cards\/new$/);
  }
  await page.goto(courseUrl);
  // Exact, because the dashboard also carries "Study Choose a course" and a per-course
  // "Study <name>" control. Without it, strict mode matches all three.
  await page.getByRole('link', { name: 'Study', exact: true }).click();
  await chooseScheduledStudy(page);
  const card = page.locator('[data-study-card-id]').first();
  const cardId = await card.getAttribute('data-study-card-id');
  expect(cardId).not.toBeNull();
  const initialCentre = await card.evaluate((surface) => {
    const bounds = surface.getBoundingClientRect();
    return bounds.left + bounds.width / 2;
  });
  await page.getByRole('radio', { name: 'Paris', exact: true }).press('Space');
  await page.getByRole('button', { name: 'Check answer', exact: true }).click();
  await expect(page.locator('[data-study-card-id]').first()).not.toHaveAttribute(
    'data-study-card-id',
    cardId ?? '',
  );
  await expect
    .poll(() =>
      card.evaluate((surface, centre) => {
        const bounds = surface.getBoundingClientRect();
        return Math.abs(bounds.left + bounds.width / 2 - centre);
      }, initialCentre),
    )
    .toBeLessThan(1);
  await expect(card).toHaveCSS('opacity', '1');
});

test('opens an archived course as read-only content', async ({ page }) => {
  await enterWithWelcomeCourse(page);
  await page
    .getByRole('navigation', { name: 'Courses' })
    .getByRole('link', { name: /^Welcome to Lacuna/ })
    .click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Archive' }).click();
  await page.getByRole('button', { name: 'Archive course' }).click();

  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.goto('/#/settings#settings-export');
  await page.getByRole('link', { name: /^Archived/ }).click();
  await expect(page.getByRole('heading', { name: 'Archived' })).toBeVisible();

  const archivedCourse = page.getByRole('link', { name: 'Open Welcome to Lacuna' });
  await archivedCourse.focus();
  await expect(archivedCourse).toBeFocused();
  await archivedCourse.click();

  await expect(page.getByRole('link', { name: 'Archived courses' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Course sections' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Study', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Edit', exact: true })).toHaveCount(0);

  const courseId = /#\/course\/([^/?]+)/.exec(page.url())?.[1];
  expect(courseId).toBeTruthy();
  const archivedLesson = page.getByRole('button', { name: 'Core concepts & rendering' });
  await archivedLesson.focus();
  await expect(archivedLesson).toBeFocused();
  await archivedLesson.press('Enter');
  await expect(page.getByRole('heading', { name: 'Core concepts & rendering' })).toBeVisible();
  await expect(page.locator('[data-lesson-workspace-mode="study"]')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Edit', exact: true })).toHaveCount(0);

  await page.goto(`/#/course/${courseId}/cards`);
  await expect(page).toHaveURL(new RegExp(`#/course/${courseId}/?$`));
  await expect(page.getByRole('heading', { level: 1, name: 'Welcome to Lacuna' })).toBeVisible();
});

test('downloads a full backup from recovery settings', async ({ page }) => {
  await enterWithWelcomeCourse(page);
  await page.goto('/#/settings#settings-export');
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download full backup', exact: true }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^lacuna-backup-.*\.json$/);
});
