import { expect, test } from '@playwright/test';
import { enterFreshLacuna } from './fixtures/lacunaApp';

test('public beta requires consent, retains opt-out and offers a quota ID without an invitation', async ({
  page,
}) => {
  let hostedRequests = 0;
  await page.route('**/api/ai/**', async (route) => {
    hostedRequests++;
    await route.abort();
  });
  await enterFreshLacuna(page);
  await page.goto('/#/settings#settings-jev');
  const toggle = page.getByRole('switch', { name: 'AI marking' });
  await expect(toggle).not.toBeChecked();
  await expect(page.getByRole('button', { name: 'Copy quota ID' })).toHaveCount(0);
  await toggle.click();
  const warning = page.getByRole('group', { name: 'Turn on AI marking?' });
  await expect(warning).toContainText('leave out personal details');
  await expect(warning).toContainText('to TypeSafe AI in the United States');
  await expect(warning.getByRole('heading', { name: 'Turn on AI marking?' })).toBeInViewport();
  const enable = warning.getByRole('button', { name: 'Agree and turn on', exact: true });
  await warning.screenshot({ path: test.info().outputPath('jev-beta-warning.png') });
  await expect(warning).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(warning.getByRole('link', { name: 'Privacy policy' })).toBeFocused();
  await warning.getByRole('button', { name: 'Cancel' }).click();
  await expect(toggle).not.toBeChecked();
  expect(hostedRequests).toBe(0);
  await toggle.click();
  await enable.click();
  await expect(toggle).toBeChecked();
  await page.getByRole('button', { name: 'Copy quota ID' }).click();
  await expect(page.getByLabel('Quota ID', { exact: true })).toHaveText(/^[a-f0-9]{64}$/);
  await page
    .locator('#settings-group-connections')
    .screenshot({ path: test.info().outputPath('jev-beta-enabled.png') });
  expect(hostedRequests).toBe(0);
  await toggle.click();
  await expect(toggle).not.toBeChecked();
  await page.reload();
  await expect(toggle).not.toBeChecked();
  expect(hostedRequests).toBe(0);
});
