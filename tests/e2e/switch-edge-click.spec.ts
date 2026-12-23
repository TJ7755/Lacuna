import { expect, test } from '@playwright/test';
import { enterFreshLacuna } from './fixtures/lacunaApp';
import { FLOW_EVIDENCE as evidence, settle } from './fixtures/flowEvidence';

test.use({
  serviceWorkers: 'block',
  viewport: { width: 1470, height: 956 },
  colorScheme: 'light',
  locale: 'en-GB',
  timezoneId: 'Europe/London',
  video: evidence ? { mode: 'on', size: { width: 1470, height: 956 } } : 'off',
});
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-10-26T12:00:00Z'));
  await page.addInitScript(() => localStorage.setItem('lacuna-theme', 'light'));
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' && !url.pathname.startsWith('/films/')
      ? route.continue()
      : route.fulfill({ status: 204, body: '' });
  });
});

test('normal switch edge click retains its target through hover and selection', async ({
  page,
}) => {
  await enterFreshLacuna(page);
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await page.getByRole('link', { name: 'Studying', exact: true }).click();
  const toggle = page.getByRole('switch', { name: 'Start breaks automatically' });
  await toggle.scrollIntoViewIfNeeded();
  await settle(toggle);
  const point = await toggle.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return { x: rect.x + rect.width / 2, y: rect.y - 5 };
  });
  const hit = () =>
    toggle.evaluate(
      (element, point) => document.elementFromPoint(point.x, point.y) === element,
      point,
    );
  expect(await hit()).toBe(true);
  const before = await toggle.getAttribute('aria-checked');
  await toggle.hover();
  await page.waitForTimeout(350);
  expect(await hit()).toBe(true);
  await page.mouse.click(point.x, point.y);
  await expect(toggle).toHaveAttribute('aria-checked', before === 'true' ? 'false' : 'true');
  await settle(toggle);
  expect(await hit()).toBe(true);
  if (evidence) await page.screenshot({ path: `${evidence}/switch-after-edge-click.png` });
});
