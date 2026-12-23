import { expect, test } from '@playwright/test';
import { enterWithWelcomeCourse, openCoursePage } from './fixtures/lacunaApp';
import { learnEveryCard } from './fixtures/learntCards';

for (const { name, width, height, scale } of [
  { name: 'desktop', width: 1440, height: 900, scale: '1' },
  { name: 'a narrow phone with larger text', width: 320, height: 800, scale: '1.3' },
]) {
  for (const scope of ['one course', 'every course']) {
    test(`each question about ${scope} fits ${name}`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await enterWithWelcomeCourse(page);
      await openCoursePage(page, 'Welcome to Lacuna');
      await expect(page).toHaveURL(/#\/course\/[^/]+$/);
      const course = page.url();
      await learnEveryCard(page);
      await page.evaluate((value) => {
        localStorage.setItem('lacuna-font-scale', value);
        localStorage.setItem('lacuna-font-scale-user-set', '1');
      }, scale);
      await page.setViewportSize({ width, height });
      await page.goto(scope === 'one course' ? `${course}/analytics` : '/#/analytics');
      await page.reload();

      const say = page.locator('#progress-say');
      await expect(page.getByRole('group', { name: 'Cards', exact: true })).toBeVisible();
      const views = await page.getByRole('radio').allTextContents();
      expect(views).toEqual([
        scope === 'one course' ? 'Lessons' : 'Courses',
        'Exams',
        'Weakest',
        'Coming up',
        'Past month',
      ]);
      for (const view of views) {
        await page.getByRole('radio', { name: view }).click();
        await expect(page.getByRole('radio', { name: view })).toBeChecked();
        await expect(say).not.toBeEmpty();
        await page.screenshot({ path: testInfo.outputPath(`${view}.png`) });
        if (width === 320 && scope === 'every course' && view === 'Exams') {
          const date = page
            .locator('.progress-field > span')
            .filter({ hasText: /^\d{1,2} [A-Za-z]+$/ });
          await expect(date).toHaveCount(1);
          expect(await date.evaluate((label) => label.scrollWidth <= label.clientWidth)).toBe(true);
        }
        // Everything is on one screen: nothing to scroll to, and nothing cut off sideways.
        const over = await page.locator('main').evaluate((main) => ({
          across: main.scrollWidth - main.clientWidth,
          down: main.scrollHeight - main.clientHeight,
        }));
        expect(over.across, view).toBeLessThanOrEqual(1);
        if (width > 640) expect(over.down, view).toBeLessThanOrEqual(1);
      }
    });
  }
}
