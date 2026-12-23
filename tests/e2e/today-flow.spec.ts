import { expect, test } from '@playwright/test';
import { importWelcomeCourse, openEmptyDashboard } from './fixtures/lacunaApp';
import { FLOW_EVIDENCE as evidence } from './fixtures/flowEvidence';

test.use({
  serviceWorkers: 'block',
  viewport: { width: 1470, height: 956 },
  video: evidence ? 'on' : 'off',
  locale: 'en-GB',
  timezoneId: 'Europe/London',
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

test('cold reload shows the next lesson before optional motion features arrive', async ({
  page,
}) => {
  await openEmptyDashboard(page);
  await importWelcomeCourse(page);
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let held = false;
  await page.route('**/assets/motionFeatures-*.js', async (route) => {
    held = true;
    await gate;
    await route.continue();
  });
  try {
    await page.reload();
    const study = page.getByRole('button', { name: 'Start lesson', exact: true });
    await expect(study).toBeVisible();
    await expect.poll(() => held).toBe(true);
    await expect
      .poll(() =>
        study.evaluate((element) => {
          let opacity = 1;
          for (let node: Element | null = element; node; node = node.parentElement)
            opacity *= Number(getComputedStyle(node).opacity);
          return opacity;
        }),
      )
      .toBe(1);
    const course = page
      .getByRole('navigation', { name: 'Courses', exact: true })
      .getByRole('link', { name: 'Welcome to Lacuna', exact: true });
    await expect
      .poll(() =>
        course.evaluate((element) => {
          let opacity = 1;
          for (let node: Element | null = element; node; node = node.parentElement)
            opacity *= Number(getComputedStyle(node).opacity);
          return opacity;
        }),
      )
      .toBe(1);
    if (evidence) await page.screenshot({ path: `${evidence}/cold-reload-motion-pending.png` });
  } finally {
    release();
  }
});
