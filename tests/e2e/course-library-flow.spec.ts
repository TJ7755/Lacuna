import { expect, test } from '@playwright/test';
import { enterFreshLacuna, openLibrary } from './fixtures/lacunaApp';

test.use({
  viewport: { width: 1470, height: 956 },
  deviceScaleFactor: 2,
  serviceWorkers: 'block',
  video: 'on',
});

for (const { reducedMotion, height } of [
  { reducedMotion: 'no-preference', height: 956 },
  { reducedMotion: 'reduce', height: 956 },
  { reducedMotion: 'no-preference', height: 600 },
] as const) {
  test(`subject expansion keeps the library frame and row widths steady (${reducedMotion}, ${height}px)`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width: 1470, height });
    await page.emulateMedia({ reducedMotion });
    await page.addInitScript(() => localStorage.setItem('lacuna-theme', 'light'));
    await enterFreshLacuna(page);
    const search = await openLibrary(page);
    const subjects = page.getByRole('list', { name: 'Library subjects', exact: true });
    const biology = subjects.getByRole('button', { name: /^Biology \d+ courses$/ });
    await expect(biology).toBeVisible();
    // Finish entry before isolating the subject disclosure's motion.
    await page.waitForTimeout(800);
    await page.screenshot({ path: info.outputPath('library-subjects.png') });

    for (const expanded of [true, false]) {
      const frames = await biology.evaluate(async (button) => {
        const sample = () => {
          const { top, width } = button.getBoundingClientRect();
          return { top, rowWidth: width };
        };
        const frames = [sample()];
        (button as HTMLButtonElement).click();
        const started = performance.now();
        await new Promise<void>((resolve) => {
          const frame = () => {
            frames.push(sample());
            if (performance.now() - started < 800) requestAnimationFrame(frame);
            else resolve();
          };
          requestAnimationFrame(frame);
        });
        return frames;
      });
      await info.attach(`subject-${expanded ? 'expanded' : 'collapsed'}-frames`, {
        body: JSON.stringify(frames),
        contentType: 'application/json',
      });
      if (expanded) await page.screenshot({ path: info.outputPath('library-biology.png') });
      await expect(biology).toHaveAttribute('aria-expanded', String(expanded));
      const range = (key: 'top' | 'rowWidth') =>
        Math.max(...frames.map((frame) => frame[key])) -
        Math.min(...frames.map((frame) => frame[key]));
      expect(range('top'), 'the subject must stay where it was pressed').toBeLessThan(1);
      expect(range('rowWidth'), 'a scrollbar must not squeeze the rows').toBeLessThan(1);
    }

    await biology.click();
    await page.waitForTimeout(800);
    const courses = page.getByRole('list', { name: 'Biology courses', exact: true });
    const lastCourse = courses.getByRole('button').last();
    await biology.focus();
    for (let index = 0; index < (await courses.getByRole('button').count()); index++) {
      await page.keyboard.press('Tab');
    }
    await expect(lastCourse).toBeFocused();
    await expect(lastCourse).toBeInViewport({ ratio: 1 });

    await search.fill('no-such-course');
    const status = page.getByRole('status').filter({ hasText: 'No library course matches.' });
    await expect(status).toBeInViewport({ ratio: 1 });
    const field = (await search.boundingBox())!;
    const gap = (await status.boundingBox())!.y - (field.y + field.height);
    expect(gap, 'empty search feedback must not follow a blank results viewport').toBeLessThan(120);
  });
}

test('keeps the library coherent when going back', async ({ page }) => {
  await enterFreshLacuna(page);
  const search = await openLibrary(page);
  await expect(search).toBeFocused();
  await page.getByRole('button', { name: 'Back to import sources' }).press('Escape');
  const library = page.getByRole('button', { name: /^Course library/ });
  await expect(library).toBeFocused();
  await library.press('Enter');
  await expect(search).toBeFocused();
  await expect(page.getByRole('list', { name: 'Library subjects', exact: true })).toBeVisible();
  await search.fill('8461');
  await page.getByRole('button', { name: 'Biology AQA GCSE (8461)', exact: true }).click();
  await page.getByRole('button', { name: 'Back to the course library' }).press('Escape');
  await expect(search).toBeFocused();
  await expect(search).toHaveValue('8461');
});
