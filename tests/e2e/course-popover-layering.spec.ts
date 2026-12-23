import { expect, test } from '@playwright/test';
import { enterWithWelcomeCourse, openCoursePage, openOtherWays } from './fixtures/lacunaApp';

for (const width of [390, 1440]) {
  test(`Study keeps alternatives inside one usable surface at ${width}px`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await enterWithWelcomeCourse(page);
    await openCoursePage(page, 'Welcome to Lacuna');
    const preview = await openOtherWays(page);
    const chooseQuestions = preview.getByRole('button', {
      name: 'Choose exam questions',
      exact: true,
    });
    await chooseQuestions.scrollIntoViewIfNeeded();
    await expect(chooseQuestions).toBeInViewport();
    const bounds = (await preview.boundingBox())!;
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.screenshot({ path: testInfo.outputPath(`study-alternatives-${width}.png`) });
    await page.keyboard.press('Escape');
    await expect(preview).toBeHidden();
    await expect(
      page.getByRole('link', { name: 'Study', exact: true }).filter({ visible: true }),
    ).toBeFocused();
  });
}
