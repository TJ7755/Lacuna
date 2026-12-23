import { expect, test, type Locator, type Page } from '@playwright/test';
import { LIBRARY_ORIGIN } from '../../apps/web/src/config/origins';
import { libraryCourses } from '../../apps/web/src/library/catalogue';
import { enterFreshLacuna, openImport } from './fixtures/lacunaApp';

const librarySelector = `a[href="${LIBRARY_ORIGIN}"]`;

async function checkLibraryLink(link: Locator) {
  await expect(link).toBeVisible();
  await expect(link).toHaveAccessibleName(/\S/);
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(link).toHaveAttribute('rel', /\bnoopener\b/);
  await expect(link).toHaveAttribute('rel', /\bnoreferrer\b/);
}

async function capture(page: Page, name: string, width: number) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    width,
  );
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `artifacts/library-links/${name}-${width}-after.png` });
}

for (const width of [1280, 390]) {
  test(`homepage exposes the library before and after hydration at ${width}px`, async ({
    page,
    request,
  }) => {
    const response = await request.get('/');
    expect(await response.text()).toContain(`href="${LIBRARY_ORIGIN}"`);
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    const navigation = page.getByRole('navigation').locator(librarySelector);
    await expect(navigation).toHaveAccessibleName(/\S/);
    await expect(navigation).toBeInViewport();
    await capture(page, 'homepage', width);
  });

  test(`learner can discover courses from import at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await enterFreshLacuna(page);
    await openImport(page);
    const importing = page.locator('.import-panel').getByRole('button', { name: /Course library/ });
    await importing.focus();
    await importing.press('Enter');
    const search = page.getByRole('searchbox', { name: 'Search the course library' });
    await expect(search).toBeFocused();
    await search.fill('8461');
    await expect(page.getByRole('button', { name: /^Biology/ })).toHaveCount(1);
    await capture(page, 'import', width);
    await page.getByRole('button', { name: 'Back to import sources' }).click();
    await expect(importing).toBeFocused();
    await expect(page.locator('.import-panel')).toBeVisible();
    await page.goto('/#/import');
    await expect(importing).toBeVisible();
  });

  test(`public course index and detail expose the library without JavaScript at ${width}px`, async ({
    browser,
  }) => {
    const context = await browser.newContext({
      javaScriptEnabled: false,
      viewport: { width, height: 900 },
    });
    const page = await context.newPage();
    for (const [name, path] of [
      ['courses', '/courses/'],
      ['course', `/courses/${libraryCourses[0].id}/`],
    ]) {
      await page.goto(`${test.info().project.use.baseURL}${path}`);
      await checkLibraryLink(page.getByRole('main').locator(librarySelector));
      await capture(page, name, width);
    }
    await context.close();
  });
}
