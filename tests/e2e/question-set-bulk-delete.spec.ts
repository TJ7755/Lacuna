import { expect, test } from '@playwright/test';
import { createCourse, openEmptyDashboard } from './fixtures/lacunaApp';

test('selecting multiple question sets deletes them together and can be undone', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openEmptyDashboard(page);
  await createCourse(page, 'Biology sets', false);
  const coursePath = new URL(page.url()).hash.slice(1);

  for (const [title, prompt, markScheme] of [
    ['Cells set', 'Describe cell structure.', 'Contains nucleus and membrane.'],
    ['Tissues set', 'Describe tissue organisation.', 'Similar cells working together.'],
    ['Organs set', 'Describe organ function.', 'Tissues working together.'],
  ]) {
    await page.goto(`/#${coursePath}/questions`);
    await page.getByRole('button', { name: 'New question set', exact: true }).click();
    await page.getByRole('textbox', { name: 'Name', exact: true }).fill(title);
    await page.keyboard.press('Enter');
    await page.getByRole('textbox', { name: 'Q1 question', exact: true }).fill(prompt);
    await page.getByRole('textbox', { name: 'Q1 mark scheme', exact: true }).fill(markScheme);
    await page.getByRole('textbox', { name: 'Q1 question', exact: true }).press('Control+Enter');
    await expect(page).toHaveURL(/question-sets\/[^/]+$/);
  }

  await page.goto(`/#${coursePath}/questions`);
  await expect(page.getByRole('heading', { name: 'Cells set', exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Select', exact: true }).click();
  const toolbar = page.getByRole('toolbar', { name: 'Selected question sets' });
  await expect(toolbar).toBeVisible();
  await expect(toolbar.getByRole('button', { name: 'Delete' })).toBeDisabled();

  await page.getByRole('button', { name: 'Select question set: Cells set' }).click();
  await page.getByRole('button', { name: 'Select question set: Tissues set' }).click();
  await expect(toolbar).toContainText('2 selected');

  await toolbar.getByRole('button', { name: 'Delete' }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete 2 question sets?' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Saved attempts will remain.');
  await dialog.getByRole('button', { name: 'Delete 2 question sets' }).click();

  await expect(toolbar).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Cells set', exact: true })).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Tissues set', exact: true })).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Organs set', exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('heading', { name: 'Cells set', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Tissues set', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Organs set', exact: true })).toBeVisible();
});
