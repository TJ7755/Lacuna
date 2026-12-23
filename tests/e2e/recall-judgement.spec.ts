import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { createCourse, enterFreshLacuna } from './fixtures/lacunaApp';

const question = 'Did you remember the answer?';

async function checkRecallContext(page: Page, testInfo: TestInfo, stage: string) {
  const reveal = page.getByRole('button', { name: 'Show answer', exact: true }).last();
  await expect(page.getByText(question, { exact: true })).toBeHidden();
  await reveal.click();
  const yes = page.getByRole('button', { name: 'Yes', exact: true });
  await expect(yes).toBeVisible();
  // Wait for the answer's ancestors too: a mounted back face can still be transparent.
  await expect
    .poll(async () =>
      page.locator('[data-study-face="back"]').evaluate((face) => {
        let opacity = 1;
        for (let node: Element | null = face; node; node = node.parentElement) {
          opacity *= Number(getComputedStyle(node).opacity);
        }
        return opacity;
      }),
    )
    .toBeGreaterThan(0.99);
  await expect(page.getByText('Card added.', { exact: true })).toBeHidden();
  await page.screenshot({ path: testInfo.outputPath(`${stage}.png`), animations: 'disabled' });
  await testInfo.attach(stage, {
    path: testInfo.outputPath(`${stage}.png`),
    contentType: 'image/png',
  });
  await expect(page.getByText(question, { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'No', exact: true })).toBeVisible();
}

for (const { inputMode, viewport } of [
  { inputMode: 'keyboard', viewport: { width: 1280, height: 800 } },
  { inputMode: 'touch', viewport: { width: 390, height: 844 } },
]) {
  test(`studying a card asks no extra question with ${inputMode}`, async ({ page }, testInfo) => {
    await page.setViewportSize(viewport);
    await page.addInitScript((inputMode) => {
      localStorage.setItem('lacuna.inputMode', inputMode);
      localStorage.setItem('lacuna-theme', 'light');
    }, inputMode);
    await enterFreshLacuna(page);

    // Author at desktop width, then exercise the real card at the target width.
    await page.setViewportSize({ width: 1280, height: 800 });
    await createCourse(page, 'Recall judgement');
    const lessonId = /\/lesson\/([^/]+)$/.exec(page.url())![1];
    await page.getByRole('button', { name: 'New card', exact: true }).first().click();
    await page
      .getByRole('textbox', { name: 'Front' })
      .fill('Carbon dioxide leaves a person in exhaled air. Excretion or egestion?');
    await page.getByRole('textbox', { name: 'Back' }).fill('Excretion.');
    await page.getByRole('button', { name: 'Add card', exact: true }).click();
    await expect(page).not.toHaveURL(/\/cards\/new$/);
    await page.setViewportSize(viewport);
    await page.goto(`/#/lesson/${lessonId}/learn?mode=simple`);
    await expect(page.locator('[data-study-face="front"]')).toContainText('Excretion or egestion?');
    await checkRecallContext(page, testInfo, 'real-card-answer');
    await expect(page.locator('[data-study-face="back"]')).toContainText('Excretion.');
    await page.getByRole('button', { name: 'Yes', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Yes', exact: true })).toBeHidden();
  });
}
