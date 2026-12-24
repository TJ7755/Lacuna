import { expect, test } from '@playwright/test';
import { createCourse, enterFreshLacuna } from './fixtures/lacunaApp';

for (const reducedMotion of ['reduce', 'no-preference'] as const) {
  test(`card entry keeps invalid Tab traversal and the repeat loop (${reducedMotion})`, async ({
    page,
  }, testInfo) => {
    await page.emulateMedia({ reducedMotion });
    await enterFreshLacuna(page);
    await createCourse(page, 'Keyboard contract');
    await page.getByRole('button', { name: 'New card', exact: true }).first().click();
    const front = page.getByRole('textbox', { name: 'Front', exact: true });
    const back = page.getByRole('textbox', { name: 'Back', exact: true });
    await expect(front).toBeFocused();
    await front.fill('First question');
    await page.keyboard.press('Tab');
    await expect(back).toBeFocused();
    await expect(page.getByRole('button', { name: 'Save & add another' })).toBeDisabled();
    await page.keyboard.press('Tab');
    await expect(back).not.toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(back).toBeFocused();
    await back.fill('First answer');
    await page.keyboard.press('Shift+Tab');
    await expect(front).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(back).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Save & add another' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(front).toHaveValue('');
    await expect(front).toBeFocused();
    await front.fill('Second question');
    await page.keyboard.press('Tab');
    await back.fill('Second answer');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await expect(front).toHaveValue('');
    await expect(front).toBeFocused();
    await expect(page.getByText('2 added', { exact: true })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('repeat-entry.png') });
  });
}

test('course composition confirmation does not submit and ordinary Enter still creates', async ({
  page,
}) => {
  await enterFreshLacuna(page);
  const name = page.getByRole('combobox', { name: 'What are you learning?' });
  await name.fill('Composition course');
  await expect(page.getByRole('option', { name: 'Create “Composition course”' })).toBeVisible();
  await name.dispatchEvent('keydown', { key: 'Enter', isComposing: true, keyCode: 229 });
  await expect(name).toBeFocused();
  await name.dispatchEvent('keydown', { key: 'Enter', keyCode: 229 });
  await expect(name).toHaveValue('Composition course');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#\/course\/[^/]+/);
});

test('Create a course is offered before anything is typed and asks for a name', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await enterFreshLacuna(page);
  await page.getByRole('option', { name: 'Create a course' }).click();
  const name = page.getByRole('combobox', { name: 'What are you learning?' });
  await expect(name).toBeFocused();
  await expect(name).toHaveAttribute('placeholder', 'Name your course');
  // Also the name of ready-made courses: Enter must still create this one.
  await name.fill('Biology');
  const create = page.getByRole('option', { name: 'Create “Biology”' });
  await expect(create).toBeInViewport({ ratio: 1 });
  await expect(create).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#\/course\/[^/]+/);
});
