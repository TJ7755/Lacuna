import { expect, test } from '@playwright/test';
import { createCourse, openEmptyDashboard, openImport } from './fixtures/lacunaApp';
import { currentSharePayload } from './fixtures/currentSharePayload';

const SOURCES = [
  { name: 'Course library', field: 'Search the course library' },
  { name: 'Lacuna course', field: 'Share link or code to import' },
  { name: 'Text or spreadsheet', field: 'Paste your cards' },
  { name: 'Join a class', field: 'Class code' },
];

for (const width of [1280, 390]) {
  test(`every import source opens ready to use and goes back to its place at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await openEmptyDashboard(page);
    await openImport(page);
    await expect(page).toHaveURL(/#\/\?import=1$/);
    const panel = page.locator('.import-panel');
    for (const { name, field } of SOURCES) {
      const source = panel.getByRole('button', { name: new RegExp(`^${name}`) });
      await source.click();
      await expect(page.getByRole('heading', { level: 1, name, exact: true })).toBeVisible();
      await expect(panel.getByLabel(field, { exact: true })).toBeFocused();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      );
      // Nothing has been entered, so Escape is the way back too.
      if (name === 'Course library') await page.keyboard.press('Escape');
      else await panel.getByRole('button', { name: 'Back to import sources' }).click();
      await expect(source).toBeFocused();
    }
    await expect(panel.getByRole('button', { name: 'Choose a file' })).toBeInViewport();

    // Bookmarks and links from the landing page still reach the same page.
    await page.goto('/#/import');
    await expect(panel).toBeVisible();
    await expect(page).toHaveURL(/#\/\?import=1$/);
  });
}

test('reads pasted cards as they arrive and keeps them on the way back', async ({ page }) => {
  await openEmptyDashboard(page);
  await openImport(page);
  await page.getByRole('button', { name: /^Text or spreadsheet/ }).click();
  const importer = page.getByRole('region', { name: 'Import cards' });
  const text = importer.getByLabel('Paste your cards');
  await text.fill('bonjour\thello\nmerci\tthanks');
  await expect(
    importer.getByRole('list', { name: 'Cards to import' }).getByRole('listitem'),
  ).toHaveCount(2);
  await expect(importer.getByRole('button', { name: 'Import 2 cards' })).toBeDisabled();

  await page.getByRole('button', { name: 'Back to import sources' }).click();
  await page.getByRole('button', { name: /^Text or spreadsheet/ }).click();
  await expect(text).toHaveValue('bonjour\thello\nmerci\tthanks');
});

test('says what is wrong with a course code, then opens a course file', async ({ page }) => {
  await openEmptyDashboard(page);
  await openImport(page);
  await page.getByRole('button', { name: /^Lacuna course/ }).click();
  const panel = page.locator('.import-panel');
  const input = panel.getByRole('textbox', { name: 'Share link or code to import' });
  await input.fill('not a valid course');
  await input.press('ControlOrMeta+Enter');
  await expect(panel.getByRole('alert')).toBeVisible();
  await expect(input).toHaveValue('not a valid course');
  await input.fill('');
  await expect(panel.getByRole('alert')).toHaveCount(0);

  await panel.getByLabel('Course file to import').setInputFiles({
    name: 'French.lacuna',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        format: 'lacuna-course',
        version: 1,
        assets: [],
        payload: currentSharePayload({
          at: Date.now(),
          course: { n: 'French', o: 0, c: 0, e: 0, um: 'open' },
          lessons: [{ n: 'Greetings', notes: [], cards: [{ k: 0, f: 'bonjour', b: 'hello' }] }],
        }),
      }),
    ),
  });
  await panel.getByRole('button', { name: 'Add to my courses' }).click();
  await expect(panel).toBeHidden();
  await expect(page.getByRole('heading', { level: 1, name: 'French' })).toBeVisible();
});

test('keeps import dropdown chevrons inset and controls within bounds', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 844 });
  await openEmptyDashboard(page);
  const courseName = 'French vocabulary with a deliberately long destination name';
  await createCourse(page, courseName);
  await openImport(page);
  await page.getByRole('button', { name: /^Text or spreadsheet/ }).click();
  const importer = page.getByRole('region', { name: 'Import cards' });
  await importer.getByLabel('Paste your cards').fill('Hello\tBonjour');
  const destination = importer.getByRole('combobox', { name: 'Import into', exact: true });
  await destination.selectOption({ label: courseName });
  const lesson = importer.getByRole('combobox', { name: 'Lesson', exact: true });
  await lesson.selectOption({ label: 'Lesson 1' });
  await expect(lesson.locator('option:checked')).toHaveText('Lesson 1');
  for (const dark of [false, true]) {
    await page.evaluate((on) => document.documentElement.classList.toggle('dark', on), dark);
    for (const select of [destination, lesson]) {
      await expect(select).toHaveCSS('appearance', 'none');
      await expect(select).not.toHaveCSS('background-image', 'none');
      const metrics = await select.evaluate((element) => {
        const bounds = element.getBoundingClientRect();
        return {
          padding: parseFloat(getComputedStyle(element).paddingRight),
          left: bounds.left,
          right: bounds.right,
        };
      });
      expect(metrics.padding).toBeGreaterThanOrEqual(30);
      expect(metrics.left).toBeGreaterThanOrEqual(0);
      expect(metrics.right).toBeLessThanOrEqual(1280);
    }
  }
});
