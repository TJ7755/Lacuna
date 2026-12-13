import { expect, test } from '@playwright/test';

test('a missing nested page offers a way home without JavaScript', async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL, javaScriptEnabled: false });
  // Vite falls back to the app. Serve the static error document at the original URL as Vercel does.
  await page.route('**/missing/page', async (route) => {
    const response = await page.request.get('/404.html');
    await route.fulfill({ response, status: 404 });
  });
  await page.goto('/missing/page');
  await expect(page.getByRole('heading', { name: '404 Page not found' })).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Back to Lacuna' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/');
  await page.close();
});
