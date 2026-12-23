import { expect, test } from '@playwright/test';
import { chooseRecallPractice, createCourse, enterFreshLacuna } from './fixtures/lacunaApp';

test('shows a clear completed Simple Learn report on desktop and mobile', async ({
  page,
}, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await enterFreshLacuna(page);
  await createCourse(page, 'Session report');
  await page.getByRole('button', { name: 'New card', exact: true }).first().click();
  await page.getByRole('textbox', { name: 'Front' }).fill('What is active recall?');
  await page.getByRole('textbox', { name: 'Back' }).fill('Retrieving information from memory.');
  await page.getByRole('button', { name: 'Add card', exact: true }).click();
  await expect(page).not.toHaveURL(/\/cards\/new$/);
  await page
    .getByRole('navigation', { name: 'Course sections' })
    .getByRole('link', { name: 'Lessons', exact: true })
    .click();
  await page.getByRole('link', { name: 'Study', exact: true }).click();
  await chooseRecallPractice(page);
  await page
    .getByRole('button', { name: /Show answer/i })
    .last()
    .click();
  await page.getByRole('button', { name: 'Yes', exact: true }).click();
  const report = page.getByRole('region', { name: 'Study', exact: true });
  await expect(report.getByRole('heading', { name: 'Practice complete' })).toBeVisible();
  await expect(report.getByText('1 of 1 right')).toBeVisible();
  await expect(page.getByText('Card added.', { exact: true })).toBeHidden();
  const done = report.getByRole('button', { name: 'Done', exact: true });
  await expect(done).toBeFocused();
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(done).toBeInViewport({ ratio: 1 });
    await expect(report.getByRole('button', { name: 'Practise again' })).toBeInViewport({
      ratio: 1,
    });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.screenshot({
      path: testInfo.outputPath(`session-report-${width}.png`),
      fullPage: true,
    });
  }
  await done.click();
  await expect(report.getByRole('heading', { name: 'Practice complete' })).toBeHidden();
});
