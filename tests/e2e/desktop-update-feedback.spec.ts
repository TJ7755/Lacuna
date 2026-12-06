import { expect, test } from '@playwright/test';
import type { DesktopUpdateState } from '../../apps/web/src/electron/updateTypes';

test('desktop update check feedback keeps the Settings card in place', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    localStorage.setItem('lacuna-seeded', '1');
    localStorage.setItem('lacuna-seed-assets-v3', '1');
    localStorage.setItem('lacuna-onboarding', 'done');

    const initial = { phase: 'idle', mode: 'automatic', currentVersion: '0.2.3' } as const;
    const listeners = new Set<(state: DesktopUpdateState) => void>();
    const finish = (state: DesktopUpdateState) => {
      for (const listener of listeners) listener(state);
    };
    window.addEventListener('desktop-update-result', (event) =>
      finish((event as CustomEvent<DesktopUpdateState>).detail),
    );
    Object.defineProperty(window, 'electronAPI', {
      value: {
        isElectron: true,
        isMaximized: async () => false,
        onMaximizedChange: () => () => undefined,
        updater: {
          getState: async () => initial,
          checkForUpdates: async () => finish({ ...initial, phase: 'checking' }),
          onStateChange: (listener: (state: DesktopUpdateState) => void) => {
            listeners.add(listener);
            return () => listeners.delete(listener);
          },
        },
      },
    });
  });

  await page.goto('/#/settings#settings-install');
  const card = page.locator('#settings-install');
  const check = card.getByRole('button', { name: 'Check for updates' });
  await expect(check).toBeEnabled();
  await check.scrollIntoViewIfNeeded();
  await page.evaluate(() => document.fonts.ready);
  await check.press('Enter');
  await expect(check).toBeDisabled();
  const checking = await card.boundingBox();
  await card.screenshot({ path: test.info().outputPath('checking.png'), animations: 'disabled' });

  await page.evaluate(() => {
    window.dispatchEvent(
      new CustomEvent('desktop-update-result', {
        detail: { phase: 'up-to-date', mode: 'automatic', currentVersion: '0.2.3' },
      }),
    );
  });
  await expect(card.getByText('Lacuna is up to date.')).toBeVisible();
  await expect(check).toBeEnabled();
  await card.screenshot({ path: test.info().outputPath('up-to-date.png'), animations: 'disabled' });
  expect(await card.boundingBox()).toEqual(checking);
});
