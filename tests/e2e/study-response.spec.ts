import { expect, test } from '@playwright/test';
import { chooseScheduledStudy, createCourse, enterFreshLacuna } from './fixtures/lacunaApp';

test('shows the answer under its question straight away', async ({ page }) => {
  const frontText = 'Which value is the response marker?';
  const backText = 'The response marker is forty-two.';
  await enterFreshLacuna(page);
  await createCourse(page, 'Study response regression');
  await page.getByRole('button', { name: 'New card', exact: true }).first().click();
  await page.getByRole('textbox', { name: 'Front' }).fill(frontText);
  await page.getByRole('textbox', { name: 'Back' }).fill(backText);
  await page.getByRole('button', { name: 'Add card', exact: true }).click();
  await expect(page).not.toHaveURL(/\/cards\/new$/);
  await expect(
    page
      .getByRole('region', { name: 'Cards in this lesson' })
      .getByText(frontText, { exact: true }),
  ).toBeVisible();
  await page
    .getByRole('navigation', { name: 'Course sections' })
    .getByRole('link', { name: 'Lessons', exact: true })
    .click();
  await page.getByRole('link', { name: 'Study', exact: true }).click();
  await chooseScheduledStudy(page);
  const reveal = page.getByRole('button', { name: /Show answer/i }).last();
  await expect(reveal).toBeVisible();
  await expect(
    page.locator('[data-study-face="front"]').getByText(frontText, { exact: true }),
  ).toBeVisible();
  // Measure the reveal after the study entrance settles, not two overlapping transitions.
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      document
        .getAnimations()
        .filter(
          (animation) =>
            // The scroll-edge fade follows scrolling, so it never finishes by itself.
            animation.timeline instanceof DocumentTimeline &&
            animation.effect?.getComputedTiming().iterations !== Infinity,
        )
        .map((animation) => animation.finished.catch(() => {})),
    );
  });

  const reviewedId = await page
    .locator('[data-study-face="front"]')
    .first()
    .evaluate((face) => face.closest('[data-study-card-id]')?.getAttribute('data-study-card-id'));
  const elapsed = await reveal.evaluate((button) => {
    return new Promise<number>((resolve, reject) => {
      const started = performance.now();
      (button as HTMLButtonElement).click();
      function sample() {
        const content = document.querySelector('[data-study-face="back"] .prose-lacuna');
        let opacity = 1;
        for (let element = content; element; element = element.parentElement) {
          opacity *= Number(getComputedStyle(element).opacity);
        }
        if (content?.textContent && opacity >= 0.9) {
          resolve(performance.now() - started);
        } else if (performance.now() - started > 3_000) {
          reject(new Error('The answer did not become readable.'));
        } else requestAnimationFrame(sample);
      }
      requestAnimationFrame(sample);
    });
  });
  expect(elapsed).toBeLessThan(650);
  // The question stays where it was, so the two can be read together.
  await expect(page.locator('[data-study-face="front"]').getByText(frontText)).toBeVisible();
  const study = page.getByRole('region', { name: 'Study card', exact: true });
  await study.getByRole('button', { name: 'Yes', exact: true }).click();
  await expect(page.locator('[data-study-face="back"]')).toBeHidden();
  // The reveal fallback records one normal FSRS review.
  await expect
    .poll(() =>
      page.evaluate(
        (cardId) =>
          new Promise<number>((resolve, reject) => {
            const request = indexedDB.open('lacuna');
            request.onerror = () => reject(request.error);
            request.onsuccess = () => {
              const database = request.result;
              const count = database
                .transaction('reviewHistory')
                .objectStore('reviewHistory')
                .index('cardId')
                .count(cardId!);
              count.onsuccess = () => {
                database.close();
                resolve(count.result);
              };
              count.onerror = () => {
                database.close();
                reject(count.error);
              };
            };
          }),
        reviewedId,
      ),
    )
    .toBe(1);
});
