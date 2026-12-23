import { expect, test, type Page } from '@playwright/test';
import type { Lesson } from '@lacuna/core/db/types';
import { enterWithWelcomeCourse, openCoursePage } from './fixtures/lacunaApp';
import { learnEveryCard } from './fixtures/learntCards';
import { readAll } from './fixtures/syncConvergence';

const DAY_MS = 86_400_000;

async function openCourseProgress(page: Page) {
  await enterWithWelcomeCourse(page);
  await openCoursePage(page, 'Welcome to Lacuna');
  await expect(page).toHaveURL(/#\/course\/[^/]+$/);
  const courseId = new URL(page.url()).hash.split('/')[2];
  const [first] = (await readAll<Lesson>(page, 'lessons'))
    .filter((lesson) => lesson.courseId === courseId && !lesson.isExtension)
    .sort((a, b) => a.orderIndex - b.orderIndex);
  const now = Date.now();
  // A pupil-owned topic test over the first lesson, nearer than the course's final exam.
  await page.evaluate(
    async (row) =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open('lacuna');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const database = request.result;
          const transaction = database.transaction('courseAssessments', 'readwrite');
          transaction.objectStore('courseAssessments').put(row);
          transaction.oncomplete = () => {
            database.close();
            resolve();
          };
          transaction.onerror = () => reject(transaction.error);
        };
      }),
    {
      id: 'topic-test',
      courseId,
      name: 'Topic test',
      kind: 'checkpoint',
      examDate: now + 5 * DAY_MS,
      coverageMode: 'custom',
      lessonIds: [first.id],
      afterLessonId: null,
      excludedCardIds: [],
      createdAt: now,
      updatedAt: now,
    },
  );
  await learnEveryCard(page);
  await page.goto(`/#/course/${courseId}/analytics`);
  await page.reload();
  return courseId;
}

for (const viewport of [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'phone', width: 390, height: 844 },
]) {
  test(`choosing an exam scopes Progress and its study button on ${viewport.name}`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const courseId = await openCourseProgress(page);

    await page.getByRole('radio', { name: 'Exams' }).click();
    await page.screenshot({ path: testInfo.outputPath('exams.png') });
    // The first exam is the nearest one.
    await page.getByRole('group', { name: 'Cards', exact: true }).focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/assessment=topic-test/);
    await expect(page.getByRole('button', { name: 'Topic test', exact: true })).toBeVisible();
    // One exam has nothing to compare it with.
    await expect(page.getByRole('radio', { name: 'Exams' })).toHaveCount(0);

    // The exam survives a reload because it lives in the URL.
    await page.reload();
    await expect(page.getByRole('button', { name: 'Topic test', exact: true })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('exam.png') });
    await page.getByRole('button', { name: 'Study for this exam', exact: true }).click();
    await expect(page).toHaveURL(
      new RegExp(`#/course/${courseId}/study\\?assessmentId=topic-test`),
    );
  });
}
