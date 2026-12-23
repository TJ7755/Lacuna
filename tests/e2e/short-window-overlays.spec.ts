import { expect, test } from '@playwright/test';
import { enterFreshLacuna, enterWithWelcomeCourse, openImport } from './fixtures/lacunaApp';
import { settle } from './fixtures/flowEvidence';

test.use({ serviceWorkers: 'block', viewport: { width: 1280, height: 600 } });
test.beforeEach(async ({ page }) => {
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' && !url.pathname.startsWith('/films/')
      ? route.continue()
      : route.fulfill({ status: 204, body: '' });
  });
});

test('Add course and Import show their initial choices without scrolling', async ({ page }) => {
  await enterFreshLacuna(page);
  await expect(page.getByRole('combobox', { name: 'What are you learning?' })).toBeInViewport({
    ratio: 1,
  });
  for (const name of ['Import a file', 'Other ways to import'])
    await expect(page.getByRole('button', { name, exact: true })).toBeInViewport({ ratio: 1 });
  await openImport(page);
  const lastSource = page.getByRole('button', { name: /Join a class/ });
  await settle(lastSource);
  await expect(lastSource).toBeInViewport({ ratio: 1 });
});

test('an open course menu stays usable after the desktop window narrows', async ({ page }) => {
  await page.setViewportSize({ width: 1470, height: 956 });
  await enterWithWelcomeCourse(page);
  await page
    .getByRole('navigation', { name: 'Courses' })
    .getByRole('link', { name: 'Welcome to Lacuna' })
    .click({ button: 'right' });
  const archive = page.getByRole('menuitem', { name: 'Archive', exact: true });
  await expect(archive).toBeVisible();
  await page.setViewportSize({ width: 1100, height: 720 });
  await expect(archive).toBeInViewport({ ratio: 1 });
  await archive.click();
  await expect(page.getByRole('dialog', { name: 'Archive Welcome to Lacuna?' })).toBeVisible();
});
