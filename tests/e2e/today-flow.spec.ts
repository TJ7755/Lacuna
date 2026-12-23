import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { importWelcomeCourse, openEmptyDashboard, openImport } from './fixtures/lacunaApp';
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

test('a forecast that failed to load recovers on Retry', async ({ page }) => {
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let failedUrl = '';
  await page.route('**/assets/ForecastChart-*.js', async (route) => {
    failedUrl = route.request().url();
    await gate;
    await route.abort();
  });
  try {
    await openEmptyDashboard(page);
    await importWelcomeCourse(page);
    await page.goto('/#/analytics');
    const loading = page.getByRole('status').filter({ hasText: 'Loading forecast' });
    await expect(loading).toHaveCSS('opacity', '0');
    await expect.poll(() => failedUrl).not.toBe('');
    release();
    await expect(
      page.getByRole('alert').filter({ hasText: 'Could not load forecast.' }),
    ).toBeVisible();
    const fetched: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('ForecastChart')) fetched.push(request.url());
    });
    await page.getByRole('button', { name: 'Retry', exact: true }).click();
    await expect(page.getByRole('img', { name: 'Exam-day forecast', exact: true })).toBeVisible();
    expect(fetched.some((url) => url !== failedUrl && url.includes('ForecastChart'))).toBe(true);
  } finally {
    release();
  }
});

test('mixed forecast horizons and legend selection have native keyboard parity', async ({
  page,
}) => {
  await openEmptyDashboard(page);
  await importWelcomeCourse(page, { restart: true });
  const file = JSON.parse(
    readFileSync(new URL('./fixtures/welcome-course.lacuna', import.meta.url), 'utf8'),
  );
  file.payload.course.n = 'Steady course';
  await openImport(page);
  await page.getByLabel('Import file', { exact: true }).setInputFiles({
    name: 'Steady course.lacuna',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(file)),
  });
  const add = page.getByRole('button', { name: 'Add to my courses' });
  await add.click();
  await expect(add).toBeHidden();
  await page.goto('/#/analytics');
  await expect(page.getByRole('img', { name: 'Recall forecast', exact: true })).toBeVisible();
  const legend = page.getByRole('list', { name: 'Courses' });
  const course = legend.getByRole('button', { name: /Steady course/ });
  await course.focus();
  await page.keyboard.press('Enter');
  await expect(course).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Tab');
  await page.mouse.move(0, 0);
  await expect(course).toHaveAttribute('aria-pressed', 'true');
  if (evidence) await page.screenshot({ path: `${evidence}/multi-course-selected.png` });
  await course.focus();
  await page.keyboard.press('Space');
  await expect(course).toHaveAttribute('aria-pressed', 'false');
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
