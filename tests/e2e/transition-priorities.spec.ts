import { expect, test } from '@playwright/test';
import { build } from 'esbuild';
import {
  chooseScheduledStudy,
  completeRevealedIntroduction,
  continueStudyReportByKeyboard,
  enterFreshLacuna,
} from './fixtures/lacunaApp';
import type { seed } from './fixtures/transitionPriorities';

test('A completed lesson keeps its full name and leads to the next one on desktop', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await enterFreshLacuna(page);
  const bundle = await build({
    entryPoints: ['tests/e2e/fixtures/transitionPriorities.ts'],
    bundle: true,
    write: false,
    platform: 'browser',
    format: 'iife',
    globalName: 'TransitionFixture',
    define: { 'import.meta.env.DEV': 'false' },
  });
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const fixture = await page.evaluate(() =>
    (window as unknown as { TransitionFixture: { seed: typeof seed } }).TransitionFixture.seed(),
  );
  await page.goto(`/#/course/${fixture.courseId}`);
  await page.getByRole('link', { name: 'Study', exact: true }).click();
  await chooseScheduledStudy(page);
  const continueNotes = page.getByRole('button', { name: 'Continue', exact: true });
  const card = page.locator('[data-study-card-id]:not([inert])');
  await expect(continueNotes.or(card)).toBeVisible();
  if (await continueNotes.isVisible()) await continueNotes.click();
  await expect(card).toBeVisible();
  await completeRevealedIntroduction(page, 'Xylem');
  const transition = page.getByRole('region', { name: 'Study', exact: true });
  await expect(transition).toBeVisible();
  await continueStudyReportByKeyboard(page);
  const fullyWrapped = (element: HTMLElement | SVGElement) =>
    element.scrollWidth <= element.clientWidth &&
    element.getBoundingClientRect().height > parseFloat(getComputedStyle(element).lineHeight);
  const completed = transition.getByRole('heading', {
    name: `${fixture.completedName} done`,
    exact: true,
  });
  await expect(completed).toBeVisible();
  expect(await completed.evaluate(fullyWrapped)).toBe(true);
  const next = transition.getByRole('button', { name: 'Next lesson: Membrane transport' });
  await expect(next).toBeFocused();
  await expect(next).toBeInViewport();
  await page.mouse.move(0, 0);
  const screenshot = info.outputPath('transition-full-name.png');
  await page.screenshot({ path: screenshot, animations: 'disabled' });
  await info.attach('transition-full-name', { path: screenshot, contentType: 'image/png' });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await next.press('Enter');
  await expect(completed).toBeHidden();
});
