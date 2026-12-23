import { expect, test } from '@playwright/test';

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test(`Music tools and question changes with motion set to ${reducedMotion}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await page.addInitScript(() => {
      localStorage.setItem('lacuna-onboarding', 'done');
      localStorage.setItem('lacuna-seeded', '1');
    });
    await page.goto('/#/music');
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    const stave = (clef: string) => page.getByRole('img', { name: `Note on ${clef} stave` });
    await page.getByRole('link', { name: 'Note reading', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Note reading', level: 1 })).toBeVisible();

    const settings = button('Course settings');
    await settings.click();
    await page.getByText('Backups', { exact: true }).click();
    await expect(page.getByText('Back up your progress')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(settings).toBeFocused();
    await expect(settings).toHaveAttribute('aria-expanded', 'false');
    await button('High scores').click();
    await expect(page.getByText('No sprints yet')).toBeVisible();
    await page.getByRole('heading', { name: 'Which note is this?' }).click();
    await expect(button('High scores')).toHaveAttribute('aria-expanded', 'false');

    // Pressing a topic keeps practice to it, and Escape lets go of it.
    const alto = button('Only Alto');
    await alto.click();
    await expect(alto).toHaveAttribute('aria-pressed', 'true');
    await expect(stave('Alto')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(alto).toHaveAttribute('aria-pressed', 'false');

    // Options for a round stay as they were left.
    await page.getByText('60 seconds', { exact: true }).click();
    await button('Change options').click();
    await page.getByRole('radio', { name: 'Bass' }).click();
    await expect(stave('Bass')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(button('Change options')).toHaveAttribute('aria-expanded', 'false');

    // The first answer starts the clock; Escape ends the round.
    await expect(page.getByRole('timer')).toHaveText('1:00');
    await page.locator('.music-answers .ivory').first().click();
    await expect(page.getByRole('timer')).not.toHaveText('1:00');
    await expect(button('Change options')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(button('Play again')).toBeVisible();
    await button('Play again').click();
    await expect(stave('Bass')).toBeVisible();

    await page.getByRole('link', { name: /^Music/ }).click();
    await expect(page.getByRole('heading', { name: 'Due today' })).toBeVisible();
  });
}

test('a round keeps the first wrong signature and counts each penalty', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lacuna-seeded', '1'));
  await page.goto('/#/music/key-signatures');
  await page.getByText('60 seconds', { exact: true }).click();
  // A signature with both sharps and flats is wrong in every key.
  const sharps = page.getByRole('group', { name: 'Sharps' });
  await sharps.getByText('C♯').click();
  await page.getByRole('group', { name: 'Flats' }).getByText('D♭').click();
  const check = page.getByRole('button', { name: 'Check', exact: true });
  await check.click();
  await sharps.getByText('F♯').click();
  await check.click();
  await expect(page.getByText('Your first answer')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: '−10 points' })).toBeVisible();
  await page.getByText('Mistakes (1)', { exact: true }).click();
  await page.locator('.music-mistakes details summary').click();
  await expect(
    page.getByRole('img', { name: 'Your first key signature' }).locator('path[d]'),
  ).toHaveCount(3);
  await expect(page.getByText('Unfinished when the round ended.')).toBeVisible();
  await page.getByRole('button', { name: 'High scores' }).click();
  await page.getByText(/Key signatures · Write · −10 points/).click();
  await expect(page.getByRole('cell', { name: '-10' })).toBeVisible();
});
