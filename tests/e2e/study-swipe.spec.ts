import { expect, test } from '@playwright/test';
import { chooseRecallPractice } from './fixtures/lacunaApp';
import { seedStudyCards } from './fixtures/studyCards';

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  for (const input of ['swipe', 'keyboard', 'button'] as const) {
    const width = input === 'keyboard' && reducedMotion === 'no-preference' ? 1280 : 390;
    // Reduced motion uses the same immediate handoff in both directions.
    // Cover each input and both outcomes without repeating the full matrix.
    const directions = reducedMotion === 'reduce' ? [input === 'keyboard' ? 1 : -1] : [-1, 1];
    for (const direction of directions) {
      const label = direction < 0 ? 'No' : 'Yes';
      test(`${input} sends ${label} at ${width}px with motion ${reducedMotion}`, async ({
        page,
      }) => {
        await page.emulateMedia({ reducedMotion });
        await page.setViewportSize({ width: 1280, height: 900 });
        const questions = direction > 0 ? ['Swipe question', 'Next question'] : ['Swipe question'];
        const { courseId } = await seedStudyCards(
          page,
          'Swipe regression',
          questions.map((front) => [front, 'Swipe answer']),
        );
        await page.goto(`/#/course/${courseId}`);
        await page.getByRole('link', { name: 'Study', exact: true }).click();
        await chooseRecallPractice(page);
        await page.setViewportSize({ width, height: 900 });
        const card = page.locator('[data-study-card-id]:not([inert])');
        const back = card.locator('[data-study-face="back"]');
        await page.getByRole('button', { name: 'Show answer', exact: true }).click();
        await expect(back).toBeVisible();
        // Let the answer and the grade buttons finish arriving.
        await page.waitForTimeout(500);

        if (reducedMotion === 'no-preference' && input === 'swipe' && direction > 0) {
          const bounds = (await card.boundingBox())!;
          const x = bounds.x + bounds.width / 2;
          const y = bounds.y + bounds.height / 2;
          await page.mouse.move(x, y);
          await page.mouse.down();
          await page.mouse.move(x + 100, y, { steps: 5 });
          await expect(card.getByText('Yes', { exact: true })).toBeVisible();
          await page.screenshot({ path: test.info().outputPath('swipe-cue.png') });
          await back.dispatchEvent('pointercancel', { pointerId: 1 });
          await page.mouse.up();
          await expect
            .poll(async () => Math.abs((await card.boundingBox())!.x - bounds.x))
            .toBeLessThan(1);
        }

        // Follow the answered question itself: it has to travel into its bar, not fade in place.
        const result = await card.evaluate(
          async (element, { direction, input, label }) => {
            const body = element.querySelector('[data-study-question]')!;
            const cardId = element.getAttribute('data-study-card-id')!;
            const bounds = element.getBoundingClientRect();
            const x = bounds.left + bounds.width / 2;
            const y = bounds.top + bounds.height / 2;
            const send = (type: string, dx: number) =>
              body.dispatchEvent(
                new PointerEvent(type, {
                  bubbles: true,
                  pointerId: 1,
                  pointerType: 'touch',
                  clientX: x + dx,
                  clientY: y,
                }),
              );
            // Synthetic pointers do not have a native capture session.
            const surface = body.parentElement!;
            surface.setPointerCapture = () => {};
            surface.releasePointerCapture = () => {};
            if (input === 'swipe') {
              send('pointerdown', 0);
              send('pointermove', direction * 100);
              await new Promise(requestAnimationFrame);
              send('pointerup', direction * 100);
            } else if (input === 'button') {
              const button = Array.from(document.querySelectorAll('button')).find(
                (candidate) => candidate.textContent?.trim() === label,
              );
              if (!button) throw new Error(`Missing ${label} grading button`);
              button.click();
            } else {
              const key = direction < 0 ? 'ArrowLeft' : 'ArrowRight';
              window.dispatchEvent(new KeyboardEvent('keydown', { key, code: key, bubbles: true }));
            }
            const bar = document
              .querySelector(`.study-chart [data-cards~="${CSS.escape(cardId)}"]`)!
              .getBoundingClientRect();
            const started = performance.now();
            return new Promise<{
              flew: boolean;
              nearest: number;
              correct: boolean;
              overflow: boolean;
              buttonFillSeen: boolean;
              left: boolean;
            }>((resolve) => {
              const seen = {
                flew: false,
                nearest: Infinity,
                correct: false,
                overflow: false,
                buttonFillSeen: false,
                left: false,
              };
              function sample() {
                seen.overflow ||= document.documentElement.scrollWidth > innerWidth;
                const flight = document.querySelector('.study-flight');
                if (flight) {
                  seen.flew = true;
                  seen.correct ||= flight.hasAttribute('data-correct');
                  const range = document.createRange();
                  range.selectNodeContents(flight);
                  const words = range.getBoundingClientRect();
                  seen.nearest = Math.min(
                    seen.nearest,
                    Math.hypot(
                      words.x + words.width / 2 - (bar.x + bar.width / 2),
                      words.y + words.height / 2 - bar.bottom,
                    ),
                  );
                } else seen.left ||= seen.flew;
                seen.buttonFillSeen ||= Array.from(
                  document.querySelectorAll('[data-study-grade-fill]'),
                ).some((node) => Number(getComputedStyle(node).opacity) > 0.01);
                if (performance.now() - started > 1100) resolve(seen);
                else requestAnimationFrame(sample);
              }
              requestAnimationFrame(sample);
            });
          },
          { direction, input, label },
        );
        const moves = reducedMotion === 'no-preference';
        expect(result.flew, JSON.stringify(result)).toBe(moves);
        expect(result.overflow).toBe(false);
        if (moves) {
          expect(result.nearest, JSON.stringify(result)).toBeLessThan(60);
          expect(result.correct).toBe(direction > 0);
          expect(result.left).toBe(true);
        }
        if (input !== 'swipe') expect(result.buttonFillSeen, JSON.stringify(result)).toBe(moves);
        // The next question is waiting at rest, with its answer hidden.
        await expect(back).toHaveCount(0);
        await expect(card.locator('[data-study-face="front"]')).toBeVisible();
        await expect(card).toHaveCSS('transform', /^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);
      });
    }
  }
}
