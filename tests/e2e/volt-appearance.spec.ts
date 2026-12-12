import { expect, test } from '@playwright/test';
import { enterFreshLacuna } from './fixtures/lacunaApp';

for (const palette of ['volt', 'graphite', 'paper', 'tidal', 'heather']) {
  for (const theme of ['light', 'dark']) {
    test(`${palette} keeps text, actions and focus legible in ${theme} mode`, async ({ page }) => {
      await page.addInitScript(
        ({ theme, palette }) => {
          localStorage.setItem('lacuna-theme', theme);
          localStorage.setItem('lacuna-palette', palette);
        },
        { theme, palette },
      );
      await enterFreshLacuna(page);
      await expect(page.locator('html')).toHaveCSS('color-scheme', theme);
      const contrastSamples = await page.evaluate(() => {
        const probe = document.createElement('span');
        document.body.append(probe);
        function rgb(token: string) {
          probe.style.color = `hsl(var(--${token}))`;
          return getComputedStyle(probe)
            .color.match(/[\d.]+/g)!
            .map(Number)
            .slice(0, 3);
        }
        function luminance(colour: number[]) {
          return colour
            .map((value) => {
              const c = value / 255;
              return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
            })
            .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
        }
        function contrast(a: string, b: string) {
          const values = [luminance(rgb(a)), luminance(rgb(b))].sort((x, y) => y - x);
          return (values[0] + 0.05) / (values[1] + 0.05);
        }
        const text = ['paper', 'surface', 'surface-raised', 'chrome'].flatMap((background) =>
          [
            'ink',
            'ink-soft',
            'ink-faint',
            'accent-ink',
            'positive',
            'negative',
            'warning-fg',
            'series-1',
            'series-2',
            'series-3',
            'series-4',
            'series-5',
          ].map((foreground) => ({
            pair: `${foreground}/${background}`,
            ratio: contrast(foreground, background),
          })),
        );
        const action = contrast('accent-fg', 'accent');
        const focus = contrast('accent-ink', 'paper');
        probe.remove();
        return { text, action, focus };
      });
      for (const sample of contrastSamples.text)
        expect(sample.ratio, sample.pair).toBeGreaterThanOrEqual(4.5);
      expect(contrastSamples.action).toBeGreaterThanOrEqual(4.5);
      expect(contrastSamples.focus).toBeGreaterThanOrEqual(3);
      await page.goto('/#/settings');
      await expect(page.getByRole('heading', { name: 'Appearance', exact: true })).toBeVisible();
      const accentControl = page
        .getByRole('radiogroup', { name: 'Accent colour' })
        .getByRole('radio', { name: 'Volt', exact: true });
      await page.keyboard.press('Tab');
      await accentControl.focus();
      const ringColour = await accentControl.evaluate((button) => {
        const probe = document.createElement('span');
        probe.style.color = 'hsl(var(--accent-ink))';
        button.append(probe);
        const colour = getComputedStyle(probe).color;
        probe.remove();
        return colour;
      });
      await expect(accentControl).toHaveCSS('outline-style', 'solid');
      await expect(accentControl).toHaveCSS('outline-width', '2px');
      await expect(accentControl).toHaveCSS('outline-color', ringColour);
    });
  }
}

test('adopts the old amber default once and retains a later deliberate Amber choice', async ({
  page,
}) => {
  await page.goto('/');
  await page.evaluate(() => {
    localStorage.setItem('lacuna-accent', 'amber');
    localStorage.removeItem('lacuna-volt-accent-adopted');
    localStorage.setItem('lacuna-theme', 'light');
  });
  await page.goto('/#/settings');
  await page.reload();
  await expect(
    page
      .getByRole('radiogroup', { name: 'Accent colour' })
      .getByRole('radio', { name: 'Theme default', exact: true }),
  ).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('radio', { name: 'Light', exact: true })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await page.getByRole('radio', { name: 'Amber', exact: true }).click();
  await expect(page.getByRole('radio', { name: 'Amber', exact: true })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await page.reload();
  await expect(page.getByRole('radio', { name: 'Amber', exact: true })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await expect(page.getByRole('radio', { name: 'Light', exact: true })).toHaveAttribute(
    'aria-checked',
    'true',
  );
});

test('keyboard theme choices persist independently of mode and accent', async ({ page }) => {
  await enterFreshLacuna(page);
  await page.goto('/#/settings');
  await page.getByRole('link', { name: 'Themes', exact: true }).click();
  const themes = page.getByRole('radiogroup', { name: 'Themes', exact: true });
  const accents = page.getByRole('radiogroup', { name: 'Accent colour' });
  await themes.getByRole('radio', { name: 'Volt', exact: true }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(themes.getByRole('radio', { name: 'Graphite' })).toBeFocused();
  await expect(page.locator('html')).toHaveAttribute('data-palette', 'graphite');
  await page.getByRole('link', { name: 'Appearance', exact: true }).click();
  await accents.getByRole('radio', { name: 'Rose', exact: true }).click();
  await page.getByRole('link', { name: 'Themes', exact: true }).click();
  await themes.getByRole('radio', { name: 'Tidal' }).click();
  await page.getByRole('link', { name: 'Appearance', exact: true }).click();
  await page.getByRole('radio', { name: 'Light', exact: true }).click();
  await page.reload();
  await page.getByRole('link', { name: 'Themes', exact: true }).click();
  await expect(themes.getByRole('radio', { name: 'Tidal' })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await page.getByRole('link', { name: 'Appearance', exact: true }).click();
  await expect(accents.getByRole('radio', { name: 'Rose', exact: true })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await expect(page.locator('html')).toHaveAttribute('data-accent', 'rose');
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'light');
  await accents.getByRole('radio', { name: 'Theme default' }).click();
  await expect(page.locator('html')).not.toHaveAttribute('data-accent');
  await expect(page.locator('html')).toHaveCSS('--accent', '186 90% 36%');
  await page.getByRole('link', { name: 'Themes', exact: true }).click();
  await themes.getByRole('radio', { name: 'Tidal' }).focus();
  await page.keyboard.press('Home');
  await expect(page.locator('html')).toHaveAttribute('data-palette', 'volt');
  await expect(page.locator('html')).not.toHaveAttribute('data-accent');
  await expect(page.locator('html')).toHaveCSS('--accent', '73 100% 59%');
});
