import { expect, test } from '@playwright/test';
import { build } from 'esbuild';
import { chooseScheduledStudy, enterFreshLacuna } from './fixtures/lacunaApp';

for (const answer of ['manual', 'automatic-advance', 'automatic-undo'] as const) {
  test(`real course flow advances after ${answer}`, async ({ page }, testInfo) => {
    await page.route('**/api/ai/session', (route) =>
      route.fulfill({
        json: { token: 'browser-test-session', expiresAt: Date.now() + 600_000 },
      }),
    );
    await page.route('**/api/ai/jev', (route) =>
      route.fulfill({
        json: {
          model: 'jev-1.14.0',
          inputTokens: 100,
          value: 1,
          confidence: 0.99,
          feedback: { kind: 'same', parts: [] },
        },
      }),
    );
    await enterFreshLacuna(page);
    const bundle = await build({
      entryPoints: ['tests/e2e/fixtures/reportContinuation.ts'],
      bundle: true,
      write: false,
      platform: 'browser',
      format: 'iife',
      globalName: 'ReportFixture',
      define: { 'import.meta.env.DEV': 'false' },
    });
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    const courseId = await page.evaluate(
      (automatic) =>
        (
          window as unknown as { ReportFixture: { seed(automatic: boolean): Promise<string> } }
        ).ReportFixture.seed(automatic),
      answer !== 'manual',
    );
    await page.reload();
    await page.goto(`/#/course/${courseId}`);
    await page.getByRole('link', { name: 'Study', exact: true }).click();
    await chooseScheduledStudy(page);
    const transition = page.getByRole('region', { name: 'Study', exact: true });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    if (answer === 'manual') {
      await page.getByRole('button', { name: 'Show answer', exact: true }).last().click();
      await page.getByRole('button', { name: 'Yes', exact: true }).click();
    } else {
      await page.getByRole('textbox', { name: 'Your answer' }).fill('Crimson');
      await page.getByRole('button', { name: 'Check answer', exact: true }).click();
      const undo = page.getByRole('button', { name: 'Undo', exact: true });
      await expect(undo).toBeVisible();
      await page.screenshot({ path: testInfo.outputPath('provisional-card.png'), fullPage: true });
      if (answer === 'automatic-undo') {
        await undo.click();
        await page.getByRole('button', { name: 'Yes', exact: true }).click();
      }
    }
    await expect(transition).toBeVisible({ timeout: 10_000 });
    await page.screenshot({ path: testInfo.outputPath('course-handoff.png'), fullPage: true });
    await transition.getByRole('button').first().press('Enter');
    await expect(transition.getByRole('button', { name: /^Next lesson|^Practise/ })).toBeHidden();
  });
}
