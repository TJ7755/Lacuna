import { expect, test, type Page } from '@playwright/test';
import { enterFreshLacuna } from './fixtures/lacunaApp';

type OverflowSample = {
  t: number;
  main: number;
  inner: number;
  mainScrollbarWidth: string;
  innerScrollbarWidth: string;
};

async function sampleToggle(page: Page): Promise<OverflowSample[]> {
  return page.evaluate(
    () =>
      new Promise<OverflowSample[]>((resolve) => {
        const main = document.querySelector('main');
        const inner = document.querySelector('[data-flow-expansion-content] .overflow-y-auto');
        if (!(main instanceof HTMLElement) || !(inner instanceof HTMLElement)) {
          throw new Error('Expected the New course scrollers');
        }
        const samples: OverflowSample[] = [];
        const start = performance.now();
        const tick = () => {
          samples.push({
            t: Math.round(performance.now() - start),
            main: main.scrollHeight - main.clientHeight,
            inner: inner.scrollHeight - inner.clientHeight,
            mainScrollbarWidth: getComputedStyle(main).scrollbarWidth,
            innerScrollbarWidth: getComputedStyle(inner).scrollbarWidth,
          });
          if (performance.now() - start < 2500) requestAnimationFrame(tick);
          else resolve(samples);
        };
        requestAnimationFrame(tick);
      }),
  );
}

// The page and panel can scroll, but neither may show scrollbar chrome while
// the creation panel changes height.
test('switching study targets never flashes a scrollbar', async ({ page }) => {
  await page.setViewportSize({ width: 1470, height: 700 });
  await enterFreshLacuna(page);
  await page.locator('main').getByRole('button', { name: 'New course', exact: true }).click();
  const form = page.getByRole('form', { name: 'New course' });
  await expect(form).toBeVisible();

  for (const target of ['Exam date', 'Steady retention']) {
    const sampling = sampleToggle(page);
    await form.getByText(target, { exact: true }).click();
    await expect(form.getByRole('radio', { name: new RegExp(target) })).toBeChecked();
    for (const sample of await sampling) {
      if (sample.main > 1) {
        expect(
          sample.mainScrollbarWidth,
          `page scrollbar chrome at t=${sample.t}ms with ${sample.main}px overflow`,
        ).toBe('none');
      }
      if (sample.inner > 1) {
        expect(
          sample.innerScrollbarWidth,
          `panel scrollbar chrome at t=${sample.t}ms with ${sample.inner}px overflow`,
        ).toBe('none');
      }
    }
  }
});
