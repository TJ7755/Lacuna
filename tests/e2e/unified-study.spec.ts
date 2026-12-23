import { expect, test, type Page, type TestInfo } from '@playwright/test';
import type { CourseAssessment, Lesson } from '@lacuna/core/db/types';
import type { Concept } from '@lacuna/core/questions/types';
import type { QuestionSet } from '@lacuna/core/questions/questionSets';
import type { QuestionSetAttemptRecord } from '@lacuna/core/questions/questionSetAttempts';
import {
  chooseScheduledStudy,
  completeRevealedIntroduction,
  createCourse,
  enterFreshLacuna,
  openOtherWays,
} from './fixtures/lacunaApp';
import { addLessonCard, readAll } from './fixtures/syncConvergence';

const MEMBRANE_ANSWER =
  'Damage to the membrane reduces its control over which substances enter and leave the cell.';

async function seedQuestion(
  page: Page,
  courseId: string,
  techniqueOnly = false,
  secondQuestion = false,
) {
  const now = Date.now();
  const concept: Concept = {
    id: 'membrane-concept',
    scope: 'course',
    scopeKey: `course:${courseId}`,
    courseId,
    name: 'Cell membranes',
    provisional: false,
    createdAt: now,
    updatedAt: now,
  };
  const content: QuestionSet = {
    id: 'membrane-set',
    courseId,
    title: 'Membrane application',
    lessonIds: [],
    assessmentIds: [],
    questions: [
      {
        id: 'membrane',
        prompt: 'Explain how damage to the cell membrane affects movement into and out of a cell.',
        parts: [],
        answer: {
          maxMarks: 1,
          response: { kind: 'written' },
          prerequisiteConceptIds: [],
          allocations: [
            {
              id: 'permeability',
              criterion:
                'Links membrane damage to loss of control over movement into and out of the cell.',
              maxMarks: 1,
              dimension: 'application',
              targetConceptIds: techniqueOnly ? [] : [concept.id],
              techniqueTags: {
                taxonomyId: 'science-techniques',
                taxonomyVersion: 1,
                techniqueIds: ['causal-link'],
                provenance: { source: 'author' },
              },
            },
          ],
        },
      },
    ],
  };
  if (secondQuestion) {
    const second = structuredClone(content.questions[0]);
    second.id = 'membrane-second';
    second.prompt =
      'Explain how a different damaged membrane affects movement into and out of a cell.';
    second.answer!.allocations[0].id = 'permeability-second';
    content.questions.push(second);
  }
  // Only authored content is seeded. The Study UI owns all attempt and marking writes.
  await page.evaluate(
    ({ concept, set, techniqueOnly }) =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open('lacuna');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const database = request.result;
          const transaction = database.transaction(['concepts', 'questionSets'], 'readwrite');
          if (!techniqueOnly) transaction.objectStore('concepts').add(concept);
          transaction.objectStore('questionSets').add(set);
          transaction.oncomplete = () => {
            database.close();
            resolve();
          };
          transaction.onerror = () => {
            database.close();
            reject(transaction.error);
          };
        };
      }),
    {
      concept,
      techniqueOnly,
      set: {
        ...content,
        contentVersion: 1,
        contentRevisionId: 'membrane-revision',
        createdAt: now,
        updatedAt: now,
      },
    },
  );
}

async function capture(page: Page, testInfo: TestInfo, name: string) {
  await page.mouse.move(0, 0);
  const path = testInfo.outputPath(`${name}.png`);
  await page.screenshot({ path, animations: 'disabled' });
  await testInfo.attach(name, { path, contentType: 'image/png' });
}

for (const reducedMotion of ['reduce', 'no-preference'] as const) {
  test(`one Study entry resumes and completes manual question practice at 1440px with ${reducedMotion} motion`, async ({
    page,
  }) => {
    const hasExam = reducedMotion === 'no-preference';
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.emulateMedia({ reducedMotion });
    await page.addInitScript(() => localStorage.setItem('lacuna.jevAnswered', '2'));
    await enterFreshLacuna(page);
    const courseUrl = await createCourse(page, 'Unified biology study', false);
    const courseId = new URL(courseUrl).hash.split('/')[2];
    await seedQuestion(page, courseId);
    await page.reload();

    const assessments = page.getByRole('region', { name: 'Exams', exact: true });
    await page.getByRole('button', { name: 'Add test', exact: true }).click();
    const addTest = page.getByRole('dialog', { name: 'Add test', exact: true });
    await addTest.getByRole('textbox', { name: 'Name', exact: true }).fill('Weekly biology test');
    await addTest.getByRole('button', { name: 'Done', exact: true }).click();
    await expect(addTest.getByRole('alert')).toContainText('at least one lesson');
    await addTest.getByRole('checkbox', { name: 'Lesson 1', exact: true }).check();
    await addTest.getByRole('button', { name: 'Done', exact: true }).click();
    await expect(addTest).toBeHidden();
    const [lesson] = await readAll<Lesson>(page, 'lessons');
    await expect
      .poll(async () =>
        (await readAll<CourseAssessment>(page, 'courseAssessments')).find(
          (assessment) => assessment.name === 'Weekly biology test',
        ),
      )
      .toMatchObject({ coverageMode: 'custom', lessonIds: [lesson.id] });

    await assessments
      .locator('button[data-path-row]')
      .filter({ hasText: 'Weekly biology test' })
      .click();
    const editTest = page.getByRole('dialog', { name: 'Edit checkpoint', exact: true });
    await expect(editTest.getByRole('textbox', { name: 'Name', exact: true })).toHaveValue(
      'Weekly biology test',
    );
    await editTest.getByRole('textbox', { name: 'Name', exact: true }).fill('Friday biology test');
    await editTest.getByRole('button', { name: 'Done', exact: true }).click();
    await expect(editTest).toBeHidden();
    await expect(
      assessments.locator('button[data-path-row]').filter({ hasText: 'Friday biology test' }),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: /^Revise for / })).toHaveCount(0);
    await expect(page).toHaveURL(courseUrl);

    if (!hasExam) {
      await assessments
        .locator('button[data-path-row]')
        .filter({ hasText: 'Friday biology test' })
        .click();
      await editTest.getByRole('button', { name: 'Delete', exact: true }).click();
      await page
        .getByRole('dialog', { name: 'Delete', exact: true })
        .getByRole('button', { name: 'Delete', exact: true })
        .click();
      await expect(editTest).toBeHidden();
      await expect
        .poll(
          async () =>
            (await readAll<CourseAssessment>(page, 'courseAssessments')).filter(
              (assessment) => assessment.examDate !== undefined,
            ).length,
        )
        .toBe(0);
    }

    const study = page.getByRole('link', { name: 'Study', exact: true });
    await expect(study).toHaveCount(1);
    await study.click();
    const handoff = page.getByRole('region', { name: 'Study', exact: true });
    await chooseScheduledStudy(page);
    await expect(page.getByRole('heading', { name: 'Lesson 1', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await expect(handoff.getByRole('heading', { name: 'Lesson 1 done' })).toBeVisible();
    await expect(
      handoff.getByRole('button', { name: 'Practise: Cell membranes', exact: true }),
    ).toBeFocused();
    await page.goto(courseUrl);
    await study.click();
    const otherWays = await openOtherWays(page);
    await otherWays.getByRole('button', { name: /^Choose exam questions/ }).click();
    await expect(page).toHaveURL(new RegExp(`#/course/${courseId}/questions$`));
    await expect(otherWays).toBeHidden();
    const search = page.getByRole('searchbox', { name: 'Search sets', exact: true });
    await search.click();
    await expect(search).toBeFocused();
    await expect(
      page.getByRole('heading', { name: 'Membrane application', exact: true }),
    ).toBeVisible();

    await page.goto(courseUrl);
    await study.click();
    await chooseScheduledStudy(page);
    const answer = page.getByRole('textbox', { name: 'Your answer', exact: true });
    await expect(answer).toBeVisible();
    await answer.click();
    await expect(answer).toBeFocused();
    await expect(page).toHaveURL(new RegExp(`#/course/${courseId}/study$`));
    await expect(
      page.getByRole('heading', { name: 'Time available today', exact: true }),
    ).toHaveCount(0);
    await answer.fill(MEMBRANE_ANSWER);
    await page.getByRole('button', { name: 'Exit', exact: true }).click();
    await expect(
      handoff.getByRole('heading', { name: 'Resume: Cell membranes', exact: true }),
    ).toBeVisible();
    await chooseScheduledStudy(page);
    await expect(answer).toHaveValue(MEMBRANE_ANSWER);
    await answer.click();
    await expect(answer).toBeFocused();
    expect(await readAll(page, 'questionSetAttempts')).toHaveLength(1);
    await page.getByRole('button', { name: 'Submit question', exact: true }).click();
    const finish = page.getByRole('button', { name: 'Finish', exact: true });
    await expect(finish).toBeDisabled();
    const fullMark = page.getByRole('button', { name: '1 / 1', exact: true });
    await fullMark.focus();
    await fullMark.press('Space');
    await expect(finish).toBeEnabled();
    await finish.click();
    await expect
      .poll(
        async () =>
          (await readAll<QuestionSetAttemptRecord>(page, 'questionSetAttempts'))[0]?.status,
      )
      .toBe('complete');

    await expect(handoff.getByRole('heading', { name: 'Question complete' })).toBeVisible();
    await expect(handoff.getByText('1 of 1 marks')).toBeVisible();
    await page.goto(courseUrl);
    await page.reload();
    const [complete] = await readAll<QuestionSetAttemptRecord>(page, 'questionSetAttempts');
    expect(complete).toMatchObject({
      status: 'complete',
      decisions: [{ allocationId: 'permeability', status: 'awarded', marks: 1 }],
      firstMarking: [
        {
          questionId: 'membrane',
          decisions: [{ allocationId: 'permeability', status: 'awarded', marks: 1 }],
        },
      ],
    });
    expect(complete.jevAssessmentReceipts ?? []).toHaveLength(0);
    expect(await readAll(page, 'cards')).toHaveLength(0);
    expect(await readAll(page, 'reviewHistory')).toHaveLength(0);
    expect(await readAll(page, 'sessionHistory')).toHaveLength(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  });
}

for (const techniqueOnly of [false, true]) {
  test(`desktop Study clears cards before ${techniqueOnly ? 'technique-only' : 'concept'} questions and prevents a sitting repeat`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width: 1280, height: 1000 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.clock.install();
    await page.addInitScript(() => localStorage.setItem('lacuna.jevAnswered', '2'));
    await enterFreshLacuna(page);
    const courseUrl = await createCourse(page, 'Spaced question study', false);
    const courseId = new URL(courseUrl).hash.split('/')[2];
    await addLessonCard(page, courseId, 'Recall the membrane function');
    await page.goto(courseUrl);
    await page.getByRole('link', { name: 'Study', exact: true }).click();
    await chooseScheduledStudy(page);
    await expect(page.getByRole('heading', { name: 'Lesson 1', exact: true })).toBeVisible();
    await completeRevealedIntroduction(page, 'Recall the membrane function answer');
    const handoff = page.getByRole('region', { name: 'Study', exact: true });
    await expect(handoff).toBeVisible();
    const [introduced] = await readAll<{ due: number }>(page, 'cards');
    await page.clock.setSystemTime(new Date(introduced.due + 1));
    await seedQuestion(page, courseId, techniqueOnly, true);
    await page.goto(courseUrl);
    await page.reload();
    await page.getByRole('link', { name: 'Study', exact: true }).click();
    await expect(
      page
        .getByRole('region', { name: 'Study card', exact: true })
        .getByText('Recall the membrane function', { exact: true })
        .last(),
    ).toBeVisible();
    await page
      .getByRole('button', { name: /Show answer/i })
      .last()
      .click();
    await page.getByRole('button', { name: 'Yes', exact: true }).click();
    await expect(handoff).toBeVisible();
    await expect(
      handoff.getByRole('button', {
        name: techniqueOnly ? 'Practise: Link cause and effect' : 'Practise: Cell membranes',
        exact: true,
      }),
    ).toBeFocused();
    await capture(page, info, 'cards-cleared-questions-remain');
    await page.keyboard.press('Enter');
    await page
      .getByRole('textbox', { name: 'Your answer', exact: true })
      .fill('I cannot yet explain the mechanism.');
    await capture(page, info, 'embedded-spaced-question');
    await page.getByRole('button', { name: 'Submit question', exact: true }).click();
    const noMarks = page.getByRole('button', { name: '0 / 1', exact: true });
    await noMarks.focus();
    await noMarks.press('Space');
    await page.getByRole('button', { name: 'Finish', exact: true }).click();
    await expect(handoff).toBeVisible();
    await expect(handoff.getByRole('button', { name: 'View progress', exact: true })).toBeVisible();
    await capture(page, info, 'sitting-complete-with-unseen-question-remaining');
    const attempts = await readAll<QuestionSetAttemptRecord>(page, 'questionSetAttempts');
    expect(attempts).toHaveLength(1);
    expect(attempts[0]).toMatchObject({
      status: 'complete',
      decisions: [{ status: 'awarded', marks: 0 }],
    });
    expect(attempts[0].receipt.questions).toHaveLength(1);
    expect((await readAll<QuestionSet>(page, 'questionSets'))[0].questions).toHaveLength(2);
    if (techniqueOnly) expect(attempts[0].conceptPractice).toBeUndefined();
    await expect(page.getByRole('textbox', { name: 'Your answer', exact: true })).toHaveCount(0);
  });
}
