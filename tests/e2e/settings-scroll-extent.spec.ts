import { expect, test, type Page } from '@playwright/test';
import { createCourse, enterFreshLacuna } from './fixtures/lacunaApp';

const VIEWPORTS = [
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
];

/** Room under the last row, clear of a phone's section bar. */
const MOST_BELOW = 160;

/** The page ends just past its last visible content. */
async function expectNaturalScrollExtent(page: Page) {
  await expect
    .poll(() =>
      page.locator('main').evaluate((main) => {
        // AppShell scrolls main, rather than document.scrollingElement.
        const top = main.getBoundingClientRect().top - main.scrollTop;
        const bottoms = [...main.querySelectorAll('*')]
          .filter((element) => !element.childElementCount && element.getClientRects().length > 0)
          .map((element) => element.getBoundingClientRect().bottom - top);
        return main.scrollHeight - Math.max(main.clientHeight, ...bottoms);
      }),
    )
    .toBeLessThanOrEqual(MOST_BELOW);
  expect(await page.evaluate(() => document.scrollingElement!.scrollHeight)).toBeLessThanOrEqual(
    page.viewportSize()!.height,
  );
}

for (const viewport of VIEWPORTS) {
  for (const reducedMotion of ['no-preference', 'reduce'] as const) {
    test(`Settings only scrolls to its content at ${viewport.width}x${viewport.height} with ${reducedMotion} motion`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      await page.emulateMedia({ reducedMotion });
      await enterFreshLacuna(page);
      await page.goto('/#/settings');
      async function choose(label: string) {
        await page
          .getByRole('navigation', { name: 'Settings sections' })
          .getByRole('link', { name: label })
          .press('Enter');
      }
      await expect(page.locator('#settings-appearance')).toBeVisible();
      await expectNaturalScrollExtent(page);
      await choose('Data');
      await expect(page.locator('#settings-backups')).toBeVisible();
      await expect(page.locator('#settings-appearance')).toBeHidden();
      await expectNaturalScrollExtent(page);
      await choose('Connections');
      await expect(page.getByRole('switch', { name: 'AI marking' })).toBeVisible();
      await choose('Look');
      await expect(page.locator('#settings-appearance')).toBeVisible();
      await expectNaturalScrollExtent(page);
      await page
        .locator('main')
        .evaluate((element) =>
          element.scrollTo({ top: element.scrollHeight, behavior: 'instant' }),
        );
      await page.screenshot({ path: test.info().outputPath('settings-bottom.png') });
    });
  }

  test(`Help and course Settings only scroll to their content at ${viewport.width}x${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await enterFreshLacuna(page);
    const courseUrl = await createCourse(page, 'Scroll extent');
    await page.setViewportSize(viewport);
    await page.goto('/#/help');
    await expect(page.getByRole('heading', { level: 1, name: 'Help' })).toBeVisible();
    await expectNaturalScrollExtent(page);

    await page.goto(`${courseUrl}/settings`);
    await expect(page.getByRole('heading', { name: 'Course settings', exact: true })).toBeVisible();
    await expectNaturalScrollExtent(page);
  });
}
