import { expect, test } from '@playwright/test';
import { enterWithWelcomeCourse } from './fixtures/lacunaApp';

test.describe('touch navigation', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  test('opens a course directly without showing a hover card', async ({ page }) => {
    await enterWithWelcomeCourse(page);
    await page.getByRole('button', { name: 'Open navigation', exact: true }).tap();
    await page
      .getByRole('dialog', { name: 'Navigation' })
      .getByRole('link', { name: 'Welcome to Lacuna', exact: true })
      .tap();
    await expect(page).toHaveURL(/#\/course\//);
    await expect(page.getByRole('tooltip')).toHaveCount(0);
  });
});

test('sidebar destinations have no browser hover URL and still open by keyboard', async ({
  page,
}) => {
  await enterWithWelcomeCourse(page);
  const sidebar = page.getByRole('navigation', { name: 'Courses' });
  await expect(sidebar.getByRole('link', { name: 'Welcome to Lacuna', exact: true })).toBeVisible();
  await expect(sidebar.locator('a[href]')).toHaveCount(0);

  const settings = sidebar.getByRole('link', { name: 'Settings', exact: true });
  await settings.hover();
  await expect(settings).not.toHaveAttribute('href');
  const home = page.url();
  const [newTab] = await Promise.all([
    page.waitForEvent('popup'),
    settings.press('ControlOrMeta+Enter'),
  ]);
  await expect(newTab).toHaveURL(/#\/settings$/);
  await newTab.close();
  await expect(page).toHaveURL(home);

  await settings.press('Enter');
  await expect(page).toHaveURL(/#\/settings$/);
  await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible();
  await expect(page.getByRole('main').locator('a[href]')).toHaveCount(0);
});
