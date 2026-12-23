import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import {
  acceptSharedCourse,
  createCourse,
  enterFreshLacuna,
  openCoursePage,
  openImport,
} from './fixtures/lacunaApp';

const wrappingName = 'BREAKER <script>alert(1)</script> / \\ NULL '.repeat(30).trim();
// A new course's name stops at 300 letters; importing and renaming do not.
const savedName = wrappingName.slice(0, 300).trim();
const tokenName = 'LongCourseTitle'.repeat(80);

async function expectContainedTitle(page: Page, name: string, lesson: string) {
  const heading = page.getByRole('heading', { level: 1, name, exact: true });
  await expect(heading).toBeVisible();
  await expect(heading).toContainText(name);
  const bounds = await heading.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return {
      height: rect.height,
      lineHeight: parseFloat(getComputedStyle(element).lineHeight),
      right: rect.right,
      viewportWidth: window.innerWidth,
    };
  });
  expect(bounds.height).toBeLessThanOrEqual(bounds.lineHeight * 3 + 1);
  expect(bounds.right).toBeLessThanOrEqual(bounds.viewportWidth);
  await expect(page.getByRole('button', { name: lesson, exact: true })).toBeInViewport();
  await expect(page.getByRole('link', { name: 'Study', exact: true })).toBeInViewport();
}

for (const width of [1280, 640]) {
  test(`long saved course titles keep lessons reachable at ${width}px`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await enterFreshLacuna(page);
    await createCourse(page, savedName, false);
    await page.setViewportSize({ width, height: 800 });
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: savedName })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('saved-wrapping-title.png') });
    await expectContainedTitle(page, savedName, 'Lesson 1');

    const rename = page.getByRole('heading', { level: 1 }).getByRole('button');
    await rename.focus();
    await rename.press('Enter');
    const input = page.getByRole('textbox', { name: 'Course name', exact: true });
    await expect(input).toBeFocused();
    await expect(input).toHaveValue(savedName);
    await input.press('Escape');
    await expect(rename).toBeFocused();
    await rename.press('Enter');
    await input.fill(tokenName);
    await input.press('Enter');
    await expect(rename).toBeFocused();
    await page.reload();
    await expectContainedTitle(page, tokenName, 'Lesson 1');
    await page.screenshot({ path: testInfo.outputPath('renamed-long-token.png') });
    await page.getByRole('heading', { level: 1 }).getByRole('button').press('Enter');
    await expect(input).toHaveValue(tokenName);
    await input.press('Escape');
    await page.getByRole('button', { name: 'Lesson 1', exact: true }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Lesson 1', exact: true }),
    ).toBeVisible();
  });
}

test('an imported long course title retains its full accessible name', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await enterFreshLacuna(page);
  const file = JSON.parse(
    readFileSync(new URL('./fixtures/welcome-course.lacuna', import.meta.url), 'utf8'),
  );
  file.payload.course.n = wrappingName;
  // The fixture's exam date is fixed; once it passes, a "Final exam passed" dialog opens over
  // the imported course. Keep the exam ahead of the run, as importWelcomeCourse does.
  file.payload.course.e = Date.now() + 60 * 86_400_000;
  for (const exam of file.payload.exams) exam.e = file.payload.course.e;
  await openImport(page);
  await page.getByLabel('Import file', { exact: true }).setInputFiles({
    name: 'long-course.lacuna',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(file)),
  });
  await acceptSharedCourse(page, { exam: true });
  await openCoursePage(page, wrappingName);
  await page.reload();
  await expectContainedTitle(page, wrappingName, 'Core concepts & rendering');
  await page.screenshot({ path: testInfo.outputPath('imported-long-title.png') });
});
