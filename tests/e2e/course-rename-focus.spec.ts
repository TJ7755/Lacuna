import { expect, test } from '@playwright/test';
import { enterWithWelcomeCourse, openCoursePage } from './fixtures/lacunaApp';

test('opening the course rename field focuses and selects its title', async ({ page }) => {
  await enterWithWelcomeCourse(page);
  await openCoursePage(page, 'Welcome to Lacuna');
  await page.getByRole('heading', { level: 1 }).getByRole('button').click();
  const input = page.getByRole('textbox', { name: 'Course name', exact: true });
  await expect(input).toBeFocused();
  expect(
    await input.evaluate(
      (element: HTMLInputElement) =>
        element.selectionStart === 0 && element.selectionEnd === element.value.length,
    ),
  ).toBe(true);
  await input.press('Escape');
  await expect(input).toHaveCount(0);
});
