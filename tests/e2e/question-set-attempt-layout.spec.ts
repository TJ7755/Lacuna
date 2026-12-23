import { expect, test, type Page } from '@playwright/test';
import type { QuestionSet } from '@lacuna/core/questions/questionSets';
import { createCourse, enterFreshLacuna } from './fixtures/lacunaApp';

async function startTranslation(page: Page) {
  await enterFreshLacuna(page);
  await createCourse(page, 'Translation');
  const courseId = new URL(page.url()).hash.split('/')[2];
  const answer = (id: string) => ({
    maxMarks: 3,
    response: { kind: 'written' as const },
    prerequisiteConceptIds: [],
    allocations: [
      {
        id,
        criterion: 'An accurate translation.',
        maxMarks: 3,
        dimension: 'application' as const,
        targetConceptIds: [],
      },
    ],
  });
  const content: QuestionSet = {
    id: 'translation-set',
    courseId,
    title: 'Translation',
    lessonIds: [],
    assessmentIds: [],
    questions: [
      {
        id: 'q1',
        prompt: 'Translate: The cat sat on the mat',
        parts: [
          { id: 'part-a', prompt: 'The cat', subparts: [], answer: answer('a1') },
          { id: 'part-b', prompt: 'sat on the mat', subparts: [], answer: answer('a2') },
        ],
      },
    ],
  };
  await page.evaluate(
    (record) =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open('lacuna');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const database = request.result;
          const transaction = database.transaction('questionSets', 'readwrite');
          transaction.objectStore('questionSets').add(record);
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
      ...content,
      contentVersion: 1,
      contentRevisionId: 'translation-revision',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    },
  );
  await page.goto(`/#/course/${courseId}/question-sets/${content.id}`);
  await page.evaluate(() => localStorage.setItem('lacuna.jevAnswered', '2'));
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Your answer', exact: true })).toBeFocused();
  return new URL(page.url()).hash.split('/').at(-1)!;
}

function storedDraftText(page: Page, attemptId: string, nodeId: string) {
  return page.evaluate(
    ({ attemptId, nodeId }) =>
      new Promise<string | null>((resolve, reject) => {
        const request = indexedDB.open('lacuna');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const database = request.result;
          const transaction = database.transaction('questionSetAttempts', 'readonly');
          const get = transaction.objectStore('questionSetAttempts').get(attemptId);
          get.onerror = () => reject(get.error);
          get.onsuccess = () => {
            const attempt = get.result as
              | {
                  responses?: Array<{
                    nodeId: string;
                    draft?: { kind: string; text?: string };
                  }>;
                }
              | undefined;
            const draft = attempt?.responses?.find((row) => row.nodeId === nodeId)?.draft;
            resolve(draft?.kind === 'written' ? (draft.text ?? '') : null);
          };
          transaction.oncomplete = () => database.close();
        };
      }),
    { attemptId, nodeId },
  );
}

for (const theme of ['light', 'dark'] as const) {
  test(`the focused answer looks the same while typing, ${theme}`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.addInitScript((value) => localStorage.setItem('lacuna-theme', value), theme);
    await page.emulateMedia({ colorScheme: theme });
    const attemptId = await startTranslation(page);
    const answer = page.getByRole('textbox', { name: 'Your answer', exact: true });
    const resting = await answer.evaluate((field) => {
      const style = getComputedStyle(field);
      return { outline: style.outline, shadow: style.boxShadow, focused: true };
    });
    const sampling = answer.evaluate(
      (field) =>
        new Promise<string[]>((resolve) => {
          const samples = new Set<string>();
          const end = performance.now() + 1800;
          const sample = () => {
            const style = getComputedStyle(field);
            samples.add(
              JSON.stringify({
                outline: style.outline,
                shadow: style.boxShadow,
                focused: document.activeElement === field,
              }),
            );
            if (performance.now() < end) requestAnimationFrame(sample);
            else resolve([...samples]);
          };
          sample();
        }),
    );
    await answer.pressSequentially('Le chat ici', { delay: 80 });
    const samples = await sampling;
    await expect.poll(() => storedDraftText(page, attemptId, 'part-a')).toBe('Le chat ici');
    await testInfo.attach(`steady-answer-ring-${theme}`, {
      body: await page.screenshot(),
      contentType: 'image/png',
    });
    expect(samples).toEqual([JSON.stringify(resting)]);
  });
}

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test(`a long answer stays readable and is kept between parts, ${reducedMotion}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.emulateMedia({ reducedMotion });
    const attemptId = await startTranslation(page);
    const answer = page.getByRole('textbox', { name: 'Your answer', exact: true });
    const next = page.getByRole('button', { name: 'Next part', exact: true });
    const draft = 'A line of working.\n'.repeat(30);
    await answer.fill(draft);
    await expect.poll(() => storedDraftText(page, attemptId, 'part-a')).toBe(draft);
    await expect(next).toBeInViewport({ ratio: 1 });
    await next.click();
    await expect(page.getByRole('heading', { name: 'Q1 (b)', exact: true })).toBeVisible();
    await expect(answer).toBeFocused();
    await expect(answer).toHaveValue('');
    await page.getByRole('button', { name: 'Q1 (a), 3 marks', exact: true }).click();
    await expect(answer).toHaveValue(draft);
  });
}

for (const theme of ['light', 'dark'] as const) {
  test(`attempt layout at 1280×800, ${theme}`, async ({ page }) => {
    await page.addInitScript((value) => localStorage.setItem('lacuna-theme', value), theme);
    await page.emulateMedia({ colorScheme: theme });
    const attemptId = await startTranslation(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    const part = page.locator('[data-attempt-part]');
    const answer = page.getByRole('textbox', { name: 'Your answer', exact: true });
    const primary = page.locator('[data-attempt-primary]');
    const exit = page.getByRole('button', { name: 'Exit', exact: true });
    const strip = page.getByRole('group', { name: 'Parts', exact: true });
    const assertFits = async () => {
      const sizes = await page.evaluate(() =>
        [document.documentElement, document.body, ...document.querySelectorAll('main')].map(
          (element) => ({
            height: element.clientHeight,
            scrollHeight: element.scrollHeight,
            width: element.clientWidth,
            scrollWidth: element.scrollWidth,
          }),
        ),
      );
      for (const row of sizes) {
        expect(row.scrollHeight).toBeLessThanOrEqual(row.height);
        expect(row.scrollWidth).toBeLessThanOrEqual(row.width);
      }
      await expect(primary).toBeInViewport({ ratio: 1 });
    };
    const frame = async () => [await exit.boundingBox(), await strip.boundingBox()];
    await assertFits();
    const initial = await frame();
    for (const text of ['Le chat', 'Le chat!', 'Le chat']) {
      await answer.fill(text);
      await expect.poll(() => storedDraftText(page, attemptId, 'part-a')).toBe(text);
      // Typing never moves what is around the answer.
      expect(await frame()).toEqual(initial);
    }
    await answer.press('Control+Enter');
    await expect(page.getByRole('heading', { name: 'Q1 (b)', exact: true })).toBeVisible();
    await expect(answer).toBeFocused();
    await expect(page.getByRole('button', { name: 'Submit question', exact: true })).toBeVisible();
    await assertFits();
    await answer.fill('s’est assis sur le tapis');
    await answer.press('Control+Enter');

    await expect(part).toBeFocused();
    await expect(page.getByRole('heading', { name: 'Q1 (a)', exact: true })).toBeVisible();
    await expect(primary).toBeDisabled();
    await page.getByRole('button', { name: '3 / 3', exact: true }).press('Space');
    await expect(primary).toBeEnabled();
    await assertFits();
    const won = strip.locator('[data-state="done"]');
    await page.keyboard.press('Control+Enter');
    await expect(page.getByRole('heading', { name: 'Q1 (b)', exact: true })).toBeVisible();
    await expect(won).toHaveCount(3);
    await expect(part).toBeFocused();
    await page.keyboard.press('3');
    const finish = page.getByRole('button', { name: 'Finish', exact: true });
    await expect(finish).toBeEnabled();
    await finish.click();
    await expect(won).toHaveCount(6);
    await expect(page.getByRole('link', { name: 'Back to set', exact: true })).toBeFocused();

    await page.getByRole('button', { name: 'Reflection', exact: true }).click();
    const reflection = page.getByRole('dialog', { name: 'Reflection', exact: true });
    await expect(reflection).toBeVisible();
    const reason = reflection.getByRole('checkbox', {
      name: 'Misread the question',
      exact: true,
    });
    await reason.focus();
    await reason.press('Space');
    await expect(reason).toBeChecked();
    await reflection
      .getByRole('textbox', { name: 'Reflection', exact: true })
      .fill('Read the tense.');
    await reflection.getByRole('button', { name: 'Save reflection', exact: true }).click();
    await expect(
      reflection.getByRole('button', { name: 'Save reflection', exact: true }),
    ).toBeDisabled();
    await expect(reflection).toHaveCSS('opacity', '1');
    await reflection.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(reflection).toBeHidden();
    await page.reload();
    await page.getByRole('button', { name: 'Reflection', exact: true }).click();
    await expect(reflection.getByRole('textbox', { name: 'Reflection', exact: true })).toHaveValue(
      'Read the tense.',
    );
    await expect(
      reflection.getByRole('checkbox', { name: 'Misread the question', exact: true }),
    ).toBeChecked();
  });
}
