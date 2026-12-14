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
    const noteReading = button('Note Reading');
    await noteReading.click();
    await expect(noteReading).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByRole('region', { name: 'Warm-up piano' })).toBeVisible();
    await expect(noteReading.locator('..').getByRole('button', { name: 'Start' })).toBeVisible();
    const settings = button('Course settings');
    await settings.click();
    await page.getByText('Backups', { exact: true }).click();
    await expect(page.getByText('Back up your progress')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(settings).toBeFocused();
    await expect(settings).toHaveAttribute('aria-expanded', 'false');
    await button('High scores').click();
    await expect(page.getByText('No sprints yet')).toBeVisible();
    await page.getByRole('heading', { name: 'Today’s practice' }).click();
    await expect(button('High scores')).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('.practice-stage')).toHaveCount(0);
    const bass = page.getByRole('radio', { name: 'Bass' });
    await bass.click();
    await button('Start').click();
    await expect(bass).toHaveCount(0);
    const key = page.locator('.answers .ivory').first();
    await key.click();
    await button('Pause').click();
    await settings.click();
    await page.keyboard.press('Escape');
    await expect(button('Resume')).toBeVisible();
    await button('Continue').click();
    await expect(button('Continue')).toHaveCount(0);
    await expect(page.locator('.practice-stage')).toHaveCount(1);
    await expect(key).toBeEnabled();
    await button('Change options').click();
    await expect(bass).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByRole('region', { name: 'Warm-up piano' })).toBeHidden();
    await page.getByRole('radio', { name: 'Alto' }).click();
    await expect(page.getByRole('img', { name: 'Note on Alto stave' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(button('Change options')).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByRole('img', { name: 'Note on Alto stave' })).toBeVisible();
    await button('All modules').click();
    await expect(noteReading).toBeFocused();
    await expect(page.locator('.module-return')).toHaveCount(0);
    await noteReading.click();
    await expect(button('Start')).toBeVisible();
    const nextRow = button('Key Signatures');
    if (reducedMotion === 'no-preference') {
      await expect(page.locator('.module-options')).toHaveAttribute('style', /height: auto/);
    }
    const before = await nextRow.boundingBox();
    const start = await button('Start').boundingBox();
    await page.getByText('Timed', { exact: true }).click();
    await expect(button('Start sprint')).toBeVisible();
    expect(await nextRow.boundingBox()).toEqual(before);
    expect(await button('Start sprint').boundingBox()).toEqual(start);
    await button('Start sprint').click();
    await button('End sprint').click();
    await expect(button('Try again')).toBeVisible();
    await noteReading.click();
    await expect(noteReading).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('.module-options')).toHaveCount(0);
    await expect(button('Note Reading')).toBeVisible();
  });
}
