import { expect, test } from '@playwright/test';
import { seedStudyCards } from './fixtures/studyCards';

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test(`Card actions expands and collapses with ${reducedMotion} motion`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.emulateMedia({ reducedMotion, colorScheme: 'dark' });
    const { lessonId } = await seedStudyCards(page, 'Study expansion', [['Question', 'Answer']]);
    await page.goto(`/#/lesson/${lessonId}/learn?mode=simple`);
    await expect(page.locator('[data-study-card-id]')).toBeVisible();
    const trigger = page.getByRole('button', { name: 'Card actions', exact: true });
    await expect(trigger).toBeVisible();
    const observed = await trigger.evaluate(async (button) => {
      if (!(button instanceof HTMLElement)) throw new Error('Expected a study button');
      const origin = button.getBoundingClientRect();
      const card = document.querySelector('[data-study-card-id]');
      const samples: { y: number; width: number }[] = [];
      button.focus();
      button.click();
      for (let frame = 0; frame < 45; frame++) {
        await new Promise(requestAnimationFrame);
        if (document.querySelector('[data-study-card-id]') !== card)
          throw new Error('Opening the menu replaced the stationary card');
        const rect = document
          .querySelector('[role="dialog"][aria-label="Card actions"]')
          ?.getBoundingClientRect();
        if (rect) samples.push({ y: rect.y, width: rect.width });
      }
      return { origin: { y: origin.y, width: origin.width }, samples };
    });
    const final = observed.samples.at(-1)!;
    expect(final.width).toBeGreaterThan(observed.origin.width + 50);
    const between = (width: number) => width > observed.origin.width + 2 && width < final.width - 2;
    if (reducedMotion === 'no-preference')
      expect(observed.samples.some(({ width }) => between(width))).toBe(true);
    expect(Math.abs(final.y - observed.origin.y)).toBeLessThan(1);
    const panel = page.getByRole('dialog', { name: 'Card actions' });
    await page.screenshot({ path: info.outputPath('card-actions.png') });
    // A content change must resize the same shell without scaling its text.
    const originalHeight = (await panel.boundingBox())!.height;
    const heights = await panel.evaluate(async (element) => {
      const first = element.querySelector('button')!;
      first.style.minHeight = `${first.offsetHeight + 80}px`;
      const heights: number[] = [];
      for (let frame = 0; frame < 45; frame++) {
        await new Promise(requestAnimationFrame);
        heights.push(element.getBoundingClientRect().height);
      }
      return heights;
    });
    expect(heights.at(-1)!).toBeGreaterThan(originalHeight + 75);
    if (reducedMotion === 'no-preference')
      expect(
        heights.some((height) => height > originalHeight + 2 && height < originalHeight + 78),
      ).toBe(true);
    // Arm the sampler before Escape hides the panel from accessible role lookup.
    const closing = await panel.evaluateHandle((element) => ({
      finished: new Promise<number[]>((resolve) => {
        window.addEventListener(
          'keydown',
          () => {
            const widths: number[] = [];
            let frame = 0;
            const sample = () => {
              if (element.isConnected) widths.push(element.getBoundingClientRect().width);
              if (++frame < 45 && element.isConnected) requestAnimationFrame(sample);
              else resolve(widths);
            };
            requestAnimationFrame(sample);
          },
          { capture: true, once: true },
        );
      }),
    }));
    await page.keyboard.press('Escape');
    const closingWidths = await closing.evaluate(({ finished }) => finished);
    await closing.dispose();
    if (reducedMotion === 'no-preference') expect(closingWidths.some(between)).toBe(true);
    await expect(trigger).toBeFocused();
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });
}
