import { expect, test, type Page } from '@playwright/test';
import type { SyncState } from '@lacuna/core/db/types';
import { enterWithWelcomeCourse } from './fixtures/lacunaApp';

async function setSyncState(page: Page, state: SyncState) {
  await page.evaluate(async (value) => {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open('lacuna');
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const transaction = db.transaction('appState', 'readwrite');
        transaction.objectStore('appState').put({ key: 'syncState', value });
        transaction.oncomplete = () => {
          db.close();
          resolve();
        };
        transaction.onabort = () => {
          db.close();
          reject(transaction.error);
        };
      };
    });
  }, state);
  await page.reload();
}

for (const theme of ['light', 'dark'] as const) {
  test(`a sync problem shows beside the courses in ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript((value) => localStorage.setItem('lacuna-theme', value), theme);
    await enterWithWelcomeCourse(page);
    const paired = { channelId: 'channel', lastSuccessfulSyncAt: Date.now() };

    const link = page.getByRole('link', { name: /Open sync$/ });
    // Working sync has nothing to say.
    await setSyncState(page, paired);
    await expect(page.getByRole('navigation', { name: 'Courses' })).toBeVisible();
    await expect(link).toHaveCount(0);

    for (const [state, name] of [
      [{ ...paired, lastError: 'Network unavailable' }, 'Sync failed. Open sync'],
      [{ channelId: 'channel' }, 'Not yet synced. Open sync'],
    ] as const) {
      await setSyncState(page, state);
      await expect(link).toHaveAccessibleName(name);
      expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(
        false,
      );
    }

    await link.focus();
    await expect(link).toBeFocused();
    await link.press('Enter');
    await expect(page).toHaveURL(/#\/settings/);
    await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible();
  });
}
