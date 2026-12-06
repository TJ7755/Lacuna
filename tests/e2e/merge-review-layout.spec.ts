import { expect, test } from '@playwright/test';
import type { Lesson, LineageIdMapping } from '@lacuna/core/db/types';
import { createCourse, enterFreshLacuna } from './fixtures/lacunaApp';

for (const fontScale of [1, 1.35]) {
  test(`linked-course comparisons remain usable at text scale ${fontScale}`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await enterFreshLacuna(page);
    await createCourse(page, 'Merge layout');
    const courseId = /#\/course\/([^/]+)/.exec(page.url())![1];
    await page.evaluate(
      async ({ courseId, fontScale }) => {
        localStorage.setItem('lacuna-theme', 'light');
        localStorage.setItem('lacuna-font-scale', String(fontScale));
        localStorage.setItem('lacuna-font-scale-user-set', '1');
        window.dispatchEvent(new CustomEvent('lacuna:font-scale', { detail: fontScale }));
        await new Promise<void>((resolve, reject) => {
          const open = indexedDB.open('lacuna');
          open.onerror = () => reject(open.error);
          open.onsuccess = () => {
            const db = open.result;
            const tx = db.transaction(
              ['courses', 'lessons', 'lineageIdMappings', 'pendingMergeReviews'],
              'readwrite',
            );
            tx.oncomplete = () => {
              db.close();
              resolve();
            };
            tx.onerror = () => {
              db.close();
              reject(tx.error);
            };
            const course = tx.objectStore('courses').get(courseId);
            const lessons = tx.objectStore('lessons').getAll();
            lessons.onsuccess = () => {
              const lesson = lessons.result.find((row: Lesson) => row.courseId === courseId) as
                Lesson | undefined;
              if (!course.result || !lesson) {
                tx.abort();
                reject(new Error('Merge layout Course or Lesson was not saved.'));
                return;
              }
              tx.objectStore('courses').put({
                ...course.result,
                distributedCopy: {
                  lineageId: 'merge-layout',
                  revision: 2,
                  locked: true,
                  autoAcceptUpdates: false,
                },
              });
              const followUpId = `${lesson.id}-follow-up`;
              const mapping: LineageIdMapping = {
                id: 'merge-layout',
                courseId,
                lessonIds: [lesson.id, followUpId],
                noteIds: [],
                cardIds: [],
                sequenceIds: [],
                lessonSnapshots: {
                  [lesson.id]: {
                    name: lesson.name,
                    description: lesson.description,
                    prerequisiteLessonIds: lesson.prerequisiteLessonIds,
                    isExtension: lesson.isExtension,
                    releaseDate: lesson.releaseDate,
                    examDate: lesson.examDate,
                    timeZone: lesson.timeZone,
                    sessionFilter:
                      lesson.sessionFilter === 'new' ? undefined : lesson.sessionFilter,
                    answerMode: lesson.answerMode,
                    orderIndex: lesson.orderIndex,
                  },
                },
                noteSnapshots: {},
                cardSnapshots: {},
              };
              tx.objectStore('lineageIdMappings').put(mapping);
              tx.objectStore('pendingMergeReviews').put({
                id: 'merge-layout-review',
                courseId,
                lineageId: 'merge-layout',
                revision: 2,
                createdAt: Date.now(),
                diff: {
                  creates: { lessons: [], notes: [], cards: [] },
                  updates: { lessons: [], notes: [], cards: [] },
                  removals: { lessonIds: [], noteIds: [], cardIds: [] },
                  conflicts: [
                    {
                      kind: 'lesson',
                      entityId: lesson.id,
                      incoming: {
                        i: lesson.id,
                        n: lesson.name,
                        d:
                          '![Diagram](/icons/icon-192.png)\n\n' +
                          'A long updated description. '.repeat(80),
                        notes: [],
                        cards: [],
                      },
                    },
                    {
                      kind: 'lesson',
                      entityId: followUpId,
                      incoming: {
                        i: followUpId,
                        n: 'Follow-up',
                        d: 'Publisher follow-up description.',
                        notes: [],
                        cards: [],
                      },
                    },
                  ],
                },
              });
              tx.objectStore('lessons').put({ ...lesson, description: 'My lesson notes.' });
              tx.objectStore('lessons').put({
                ...lesson,
                id: followUpId,
                name: 'Follow-up',
                orderIndex: lesson.orderIndex + 1,
                description: 'My follow-up notes.',
              });
            };
          };
        });
      },
      { courseId, fontScale },
    );
    await page.goto(`/#/course/${courseId}/updates`);
    // Dexie's live queries do not see raw IndexedDB writes, so load the seeded review afresh.
    await page.reload();
    const search = page.getByRole('searchbox', { name: 'Find a change' });
    await expect(search).toBeVisible();
    const incoming = page.getByRole('heading', { name: 'Incoming' });
    await expect(incoming).toBeVisible();
    expect((await incoming.boundingBox())!.x).toBeGreaterThan(
      (await page.getByRole('heading', { name: 'Current' }).boundingBox())!.x,
    );
    await expect(page.getByRole('img', { name: 'Diagram' })).toBeVisible();
    expect(
      await page.locator('main').evaluate((main) => main.scrollWidth <= main.clientWidth),
    ).toBe(true);
    const screenshot = info.outputPath('linked-course-review.png');
    await page.screenshot({ path: screenshot });
    await info.attach('Linked course conflict review', {
      path: screenshot,
      contentType: 'image/png',
    });
    const accept = page.getByRole('button', { name: 'Use incoming', exact: true });
    const selected = page.locator('[data-merge-row][aria-current="true"]');
    const other = page.getByRole('button', { name: 'Follow-up, lesson, Conflict' });
    const firstBox = (await selected.boundingBox())!;
    const otherBox = (await other.boundingBox())!;
    expect(firstBox.y + firstBox.height).toBeLessThanOrEqual(otherBox.y);
    await selected.focus();
    await selected.press('ArrowDown');
    await expect(other).toBeFocused();
    await expect(page.getByText('Publisher follow-up description.', { exact: true })).toBeVisible();
    await expect(page.locator('[inert] [data-merge-incoming]')).toHaveCount(0);
    await selected.press('ArrowUp');
    await expect(page.getByRole('img', { name: 'Diagram' })).toBeVisible();
    await expect(page.locator('[inert] [data-merge-incoming]')).toHaveCount(0);
    await selected.press('Enter');
    await expect(accept).toBeFocused();
    await accept.press('Enter');
    await expect(page.getByRole('status').filter({ hasText: 'Accepted' })).toHaveText(
      'Accepted. 1 change remaining.',
    );
    await expect(other).toBeFocused();
    await page.getByRole('button', { name: 'Keep mine' }).click();
    await expect(page.getByRole('link', { name: 'Back to course' })).toBeFocused();
    await expect(page.getByRole('status').filter({ hasText: 'All changes reviewed' })).toHaveText(
      'Kept your version. All changes reviewed.',
    );
    await expect
      .poll(() =>
        page.evaluate(
          async (courseId) =>
            new Promise<string>((resolve, reject) => {
              const open = indexedDB.open('lacuna');
              open.onerror = () => reject(open.error);
              open.onsuccess = () => {
                const db = open.result;
                const request = db.transaction('lessons').objectStore('lessons').getAll();
                request.onsuccess = () => {
                  db.close();
                  resolve(
                    request.result.find(
                      (row: Lesson) => row.courseId === courseId && row.name === 'Lesson 1',
                    )?.description ?? '',
                  );
                };
                request.onerror = () => {
                  db.close();
                  reject(request.error);
                };
              };
            }),
          courseId,
        ),
      )
      .toBe('![Diagram](/icons/icon-192.png)\n\n' + 'A long updated description. '.repeat(80));
  });
}
