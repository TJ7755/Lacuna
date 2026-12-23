import { expect, test, type Page } from '@playwright/test';
import type { Card, CourseRecord } from '@lacuna/core/db/types';
import {
  paperSpecification,
  paperSpecificationReference,
} from '../../apps/web/src/specifications/paperFixture.testFixtures';
import { acceptSharedCourse, enterFreshLacuna, openImport } from './fixtures/lacunaApp';
import { learnEveryCard } from './fixtures/learntCards';
import { readAll } from './fixtures/syncConvergence';

async function importScience(page: Page) {
  await enterFreshLacuna(page);
  await openImport(page);
  const now = Date.now();
  const specification = {
    ...paperSpecification,
    points: [
      { id: 'science', ref: 'S', title: 'Science', parentId: null, kind: 'content' },
      ...paperSpecification.points.map((point) => ({ ...point, parentId: 'science' })),
    ],
  };
  await page.getByLabel('Import file', { exact: true }).setInputFiles({
    name: 'Science.lacuna',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        format: 'lacuna-course',
        version: 1,
        assets: [],
        payload: {
          v: 6,
          at: now,
          course: {
            n: 'Supplied science',
            o: 0,
            c: now,
            e: now + 90 * 86400000,
            um: 'open',
            lf: 0,
            specificationRef: paperSpecificationReference,
            specificationData: specification,
          },
          lessons: [
            {
              i: 'science',
              n: 'Mixed science',
              notes: [],
              cards: [
                { id: 'cell', co: 'cells', k: 0, f: 'What is a cell?', b: 'A unit of life.' },
                { id: 'enzyme', co: 'enzymes', k: 0, f: 'What is an enzyme?', b: 'A catalyst.' },
              ],
            },
          ],
          concepts: [
            { id: 'cells', n: 'Cells', specificationPointIds: ['example-science:cells'] },
            {
              id: 'enzymes',
              n: 'Enzymes',
              specificationPointIds: ['example-science:enzymes', 'example-science:unknown'],
            },
          ],
          exams: [
            {
              id: 'final',
              k: 'f',
              n: 'Second paper',
              e: now + 90 * 86400000,
              m: 's',
              specificationPaperId: 'paper-2',
            },
          ],
          questions: [],
          questionSets: [],
          questionSetPracticeNodes: [],
        },
      }),
    ),
  });
  await acceptSharedCourse(page, { exam: true });
  const course = (await readAll<CourseRecord>(page, 'courses')).find(
    (row) => row.name === 'Supplied science',
  )!;
  await page.goto(`/#/course/${course.id}/analytics`);
  return course;
}

for (const width of [1440, 390]) {
  test(`supplied point coverage filters and starts bounded practice at ${width}px`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const course = await importScience(page);
    // Due now, or whether there is anything to practise depends on the order of the ids.
    await learnEveryCard(page, { due: Date.now() - 1000 });
    await page.reload();
    const records = await readAll<Card>(page, 'cards');
    await page.getByRole('radio', { name: 'Topics' }).click();
    const say = page.locator('#progress-say');
    await page.getByRole('group', { name: 'Cards', exact: true }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(say).toContainText('Cells');
    await page.keyboard.press('ArrowRight');
    await expect(say).toContainText('Enzymes');
    await page.screenshot({ path: testInfo.outputPath(`topics-${width}.png`) });
    expect(await readAll<Card>(page, 'cards')).toEqual(records);
    expect(
      (await readAll<CourseRecord>(page, 'courses')).find((row) => row.id === course.id)
        ?.specificationRef,
    ).toEqual(paperSpecificationReference);
    // Nothing lies beneath this topic, so opening it studies it.
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/specificationPoint=example-science%3Aenzymes/);
    await expect(page.locator('[data-study-card-id]')).toBeVisible();
    await expect(page.locator('[data-study-card-id]')).toHaveAttribute(
      'data-study-card-id',
      records.find((row) => row.front === 'What is an enzyme?')!.id,
    );
    await expect(page.getByText('What is a cell?', { exact: true })).toHaveCount(0);
    await page.keyboard.press('Space');
    await page.keyboard.press('Y');
    await expect.poll(async () => (await readAll(page, 'reviewHistory')).length).toBe(1);
    // Only the requested Concept receives review evidence; navigation and filters preserve identities.
    const history = await readAll<{ cardId: string }>(page, 'reviewHistory');
    expect(history.map((row) => row.cardId)).toEqual([
      records.find((row) => row.front === 'What is an enzyme?')!.id,
    ]);
    await expect(page.getByRole('heading', { name: 'Scoped practice complete' })).toBeVisible();
    await page.getByRole('button', { name: 'Done', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`#/course/${course.id}/analytics`));
  });
}
