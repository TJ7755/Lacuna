import { expect, test, type Locator } from '@playwright/test';
import { enterWithWelcomeCourse, openCoursePage } from './fixtures/lacunaApp';

async function assertPanelContained(trigger: Locator, menu: Locator) {
  // Menu visibility can precede Motion's size update, even at zero duration.
  await expect(async () => {
    const panel = (await menu.boundingBox())!;
    const surface = (await trigger.locator('..').boundingBox())!;
    expect(panel.x).toBeGreaterThanOrEqual(surface.x - 1);
    expect(panel.y).toBeGreaterThanOrEqual(surface.y - 1);
    expect(panel.x + panel.width).toBeLessThanOrEqual(surface.x + surface.width + 1);
    expect(panel.y + panel.height).toBeLessThanOrEqual(surface.y + surface.height + 1);
  }).toPass();
}

for (const width of [390, 1440]) {
  test(`Add retains its accessible expanding surface at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await enterWithWelcomeCourse(page);
    await openCoursePage(page, 'Welcome to Lacuna');
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    const trigger = page.getByRole('button', { name: 'Add', exact: true });
    await expect(trigger).toBeVisible();
    const closedFont = await trigger.evaluate((element) => getComputedStyle(element).fontSize);
    const closed = (await trigger.locator('..').boundingBox())!;
    await trigger.focus();
    await page.keyboard.press('ArrowDown');
    const menu = page.getByRole('menu', { name: 'Add', exact: true });
    const enabled = menu.locator('[role="menuitem"]:not(:disabled)');
    await expect(menu).toBeVisible();
    await expect(enabled.first()).toBeFocused();
    await assertPanelContained(trigger, menu);
    const opened = (await trigger.locator('..').boundingBox())!;
    expect(await trigger.evaluate((element) => getComputedStyle(element).fontSize)).toBe(
      closedFont,
    );
    expect(opened.height).toBeGreaterThan(closed.height);
    expect(opened.x).toBeGreaterThanOrEqual(0);
    expect(opened.x + opened.width).toBeLessThanOrEqual(width);
    await page.keyboard.press('End');
    await expect(enabled.last()).toBeFocused();
    await page.keyboard.press('Home');
    await expect(enabled.first()).toBeFocused();
    await page.screenshot({
      animations: 'disabled',
      path: test.info().outputPath(`Add-${width}.png`),
    });
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(trigger).toBeFocused();
    await trigger.click();
    await expect(menu).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(trigger).toBeFocused();
  });
}
