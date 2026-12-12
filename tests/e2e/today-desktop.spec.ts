import { expect, test } from '@playwright/test';
import type { Card, CourseAssessment, CourseRecord } from '@lacuna/core/db/types';
import type { ReviewHistoryEntry } from '@lacuna/core/db/reviewHistory';
import { enterWithWelcomeCourse } from './fixtures/lacunaApp';

test.use({
  serviceWorkers: 'block',
  viewport: { width: 1280, height: 800 },
  reducedMotion: 'reduce',
  colorScheme: 'dark',
  locale: 'en-GB',
  timezoneId: 'Europe/London',
});

for (const count of [1, 10]) {
  test(`Today keeps study and activity visible with ${count} courses`, async ({
    page,
  }, testInfo) => {
    await page.clock.setFixedTime(new Date('2026-10-31T12:00:00Z'));
    await page.addInitScript(() => localStorage.setItem('lacuna-theme', 'dark'));
    await page.route('**/*', (route) =>
      new URL(route.request().url()).hostname === '127.0.0.1'
        ? route.continue()
        : route.fulfill({ status: 204, body: '' }),
    );
    await enterWithWelcomeCourse(page);
    await page.evaluate(async (count) => {
      const day = 86_400_000;
      const now = Date.now();
      function result<T>(request: IDBRequest<T>) {
        return new Promise<T>((resolve, reject) => {
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
      }
      const database = await result(indexedDB.open('lacuna'));
      try {
        const transaction = database.transaction(
          ['courses', 'cards', 'courseAssessments', 'reviewHistory', 'reviewActivity'],
          'readwrite',
        );
        const courses = transaction.objectStore('courses');
        const cards = transaction.objectStore('cards');
        const assessments = transaction.objectStore('courseAssessments');
        const history = transaction.objectStore('reviewHistory');
        const activity = transaction.objectStore('reviewActivity');
        const [courseRows, cardRows, assessmentRows] = await Promise.all([
          result<CourseRecord[]>(courses.getAll()),
          result<Card[]>(cards.getAll()),
          result<CourseAssessment[]>(assessments.getAll()),
        ]);
        const source = courseRows[0];
        const final = assessmentRows.find((assessment) => assessment.kind === 'final')!;
        history.clear();
        const names = [
          'Biology',
          'Physics',
          'Chemistry',
          'Mathematics',
          'English Literature',
          'Geography',
          'History',
          'Economics',
          'French',
          'Computer Science',
        ];
        for (const [index, name] of names.slice(0, count).entries()) {
          const id = index === 0 ? source.id : `today-course-${index}`;
          const done = index >= 4;
          const stability = 4 + index * 5;
          courses.put({
            ...source,
            id,
            name,
            createdAt: source.createdAt + index,
          } satisfies CourseRecord);
          assessments.put({
            ...final,
            id: index === 0 ? final.id : `${id}-final`,
            courseId: id,
            schedulingMode: 'steady',
            examDate: undefined,
            afterLessonId: null,
            coverageMode: 'prefix',
            lessonIds: undefined,
            specificationPointIds: undefined,
            specificationPaperId: undefined,
            excludedCardIds: [],
          } satisfies CourseAssessment);
          for (const [cardIndex, original] of cardRows.entries()) {
            const cardId = index === 0 ? original.id : `${id}-card-${cardIndex}`;
            const lastReviewed = done ? now : now - day;
            const timestamps = [now - 14 * day, now - (6 + (index % 3)) * day, lastReviewed];
            activity.put({ cardId, timestamps });
            for (const timestamp of timestamps) {
              const eventId = `${cardId}-${timestamp}`;
              history.put({
                id: eventId,
                eventId,
                cardId,
                courseId: id,
                schedulingUnitId: id,
                timestamp,
                grade: 3,
                responseTimeSec: 20,
                distracted: false,
                stabilityBefore: stability / 2,
                stabilityAfter: stability,
                difficultyBefore: 5,
                difficultyAfter: 5,
                retrievabilityAtReview: 0.82,
              } satisfies ReviewHistoryEntry);
            }
            cards.put({
              ...original,
              id: cardId,
              conceptId: index === 0 ? original.conceptId : cardId,
              courseId: id,
              schedulingUnitId: id,
              primaryLessonId: index === 0 ? original.primaryLessonId : null,
              state: 2,
              stability,
              stabilityFast: 1,
              difficulty: 5,
              lastReviewed,
              reps: timestamps.length,
              due: done ? now + 2 * day : now - day,
              scheduledDays: 2,
              history: [],
            } satisfies Card);
          }
        }
        await new Promise<void>((resolve, reject) => {
          transaction.oncomplete = () => resolve();
          transaction.onabort = () => reject(transaction.error);
        });
      } finally {
        database.close();
      }
    }, count);
    await page.reload();

    const queue = page.getByRole('region', { name: 'Today, most urgent first' });
    const chart = page.getByRole('img', { name: /forecast/ });
    const forecast = page.getByRole('region', { name: 'Forecast and this week' });
    const week = page.getByRole('region', { name: 'This week', exact: true });
    const rows = queue.locator('.today-course-row');
    await expect(rows).toHaveCount(count);
    await expect(chart).toBeVisible();
    await expect(week).toBeVisible();
    const queueBounds = (await queue.boundingBox())!;
    const forecastBounds = (await chart.boundingBox())!;
    const weekBounds = (await week.boundingBox())!;
    expect(queueBounds.y + queueBounds.height).toBeLessThan(weekBounds.y);
    expect(forecastBounds.x + forecastBounds.width).toBeLessThan(weekBounds.x);
    expect(weekBounds.y + weekBounds.height).toBeLessThanOrEqual(800 - 32);
    expect(queueBounds.height).toBe(count === 1 ? 64 : 359);
    await expect(page.getByLabel(/^Today: \d+ reviews due/)).toHaveCount(count === 1 ? 0 : 1);
    const visibleSeries = forecast
      .locator('g[data-course-id]')
      .filter({ has: page.locator('text.font-display') });
    await expect(visibleSeries).toHaveCount(count === 1 ? 1 : 4);
    const legend = forecast.getByRole('list', { name: 'Courses' });
    const names = legend.locator('button[aria-pressed]');
    const label = (await names.first().boundingBox())!;
    const percentage = (await visibleSeries.first().locator('text.font-display').boundingBox())!;
    expect(label.x + label.width).toBeLessThan(percentage.x);
    expect(
      Math.abs(label.y + label.height / 2 - percentage.y - percentage.height / 2),
    ).toBeLessThan(3);
    const screenshot = `today-${count}-courses.png`;
    const path = testInfo.outputPath(screenshot);
    await page.screenshot({ path, animations: 'disabled' });
    await testInfo.attach(screenshot, { path, contentType: 'image/png' });
    if (count > 1) {
      await expect(queue.getByText('Done for today')).toHaveCount(6);
      await names.first().focus();
      await expect(visibleSeries).toHaveCount(1);
      await rows.first().hover();
      const firstMenu = rows.first().getByRole('button', { name: /^More for/ });
      await expect(visibleSeries).toHaveCount(1);
      await expect(visibleSeries).toHaveAttribute(
        'data-course-id',
        (await firstMenu.getAttribute('data-course-menu-trigger'))!,
      );
      const nextMenu = rows.nth(1).getByRole('button', { name: /^More for/ });
      await nextMenu.focus();
      await expect(visibleSeries).toHaveAttribute(
        'data-course-id',
        (await nextMenu.getAttribute('data-course-menu-trigger'))!,
      );
      await nextMenu.evaluate((element) => element.blur());
      await page.mouse.move(0, 0);
      await expect(visibleSeries).toHaveCount(4);
      const lastMenu = rows.last().getByRole('button', { name: /^More for/ });
      await lastMenu.focus();
      await expect(lastMenu).toBeInViewport();
      await expect(visibleSeries).toHaveCount(1);
      await lastMenu.press('Enter');
      await expect(page.getByRole('menuitem', { name: 'Archive' })).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(lastMenu).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(names.first()).toBeFocused();
    }
  });
}
