import { expect, test } from '@playwright/test';
import { enterWithWelcomeCourse } from './fixtures/lacunaApp';

const COURSE = { name: 'Welcome to Lacuna', exact: true };

test('course actions work on first use after going offline', async ({ page, context }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await enterWithWelcomeCourse(page);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await expect
    .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
    .toBe(true);
  await context.setOffline(true);
  try {
    const course = page.getByRole('navigation', { name: 'Courses' }).getByRole('link', COURSE);
    await course.click({ button: 'right' });
    const archive = page.getByRole('menuitem', { name: 'Archive', exact: true });
    await archive.press('Enter');
    await expect(page.getByRole('dialog', { name: 'Archive Welcome to Lacuna?' })).toBeVisible();
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(course).toBeFocused();
  } finally {
    await context.setOffline(false);
  }
});

test('a course archives and returns from the sidebar by keyboard', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await enterWithWelcomeCourse(page);
  const course = page.getByRole('navigation', { name: 'Courses' }).getByRole('link', COURSE);
  await course.focus();
  await course.press('Shift+F10');
  await expect(page.getByRole('menu', { name: 'Actions for Welcome to Lacuna' })).toBeVisible();
  const archive = page.getByRole('menuitem', { name: 'Archive', exact: true });
  expect((await archive.boundingBox())!.height).toBeGreaterThanOrEqual(36);
  await page.keyboard.press('Escape');
  await expect(archive).toBeHidden();
  await expect(course).toBeFocused();
  await course.press('Shift+F10');
  await archive.press('Enter');
  await page
    .getByRole('dialog', { name: 'Archive Welcome to Lacuna?' })
    .getByRole('button', { name: 'Archive course', exact: true })
    .click();
  await expect(course).toBeHidden();
  const notifications = page.getByLabel('Notifications', { exact: true });
  const undo = notifications.getByRole('button', { name: 'Undo', exact: true });
  expect((await undo.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await undo.click();
  await expect(course).toBeVisible();
});
