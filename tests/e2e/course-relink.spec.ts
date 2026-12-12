import { expect, test } from '@playwright/test';
import { formatClassCode } from '../../apps/web/src/insights/classCode';
import { libraryCourses } from '../../apps/web/src/library/catalogue';
import { openEmptyDashboard } from './fixtures/lacunaApp';
import { currentSharePayload } from './fixtures/currentSharePayload';

test('reconnects the original publication and keeps the settings cards still during feedback', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const shareId = 'a'.repeat(32);
  const latestShareId = 'c'.repeat(32);
  const otherShareId = new URL(libraryCourses[0].shareUrl!).hash.split('/').pop();
  const courseName = 'French Celebrations Vocabulary';
  const payload = currentSharePayload({
    v: 6,
    at: 1000,
    li: 'french-publication',
    rv: 1,
    course: { n: courseName, o: 0, c: 1000, um: 'open', sm: 1 },
    lessons: [
      {
        i: 'french-lesson',
        n: 'Celebrations',
        notes: [],
        cards: [{ id: 'french-card', k: 0, f: 'une fête', b: 'a celebration' }],
      },
    ],
  });
  let releaseOtherSource!: () => void;
  const otherSource = new Promise<void>((resolve) => {
    releaseOtherSource = resolve;
  });
  await page.route('https://relay.getlacuna.app/shares/**', async (route) => {
    const [, , id, slot] = new URL(route.request().url()).pathname.split('/');
    if (id !== shareId && id !== latestShareId && id !== otherShareId)
      return route.fulfill({ status: 404 });
    const incoming = id === otherShareId ? { ...payload, li: 'biology-publication' } : payload;
    if (id === otherShareId) await otherSource;
    await route.fulfill({
      headers: {
        'access-control-allow-origin': '*',
        'access-control-expose-headers': 'ETag',
        ETag: '"1"',
      },
      json:
        slot === 'meta'
          ? {
              v: 1,
              lineageId: incoming.li,
              revision: incoming.rv,
              publishedAt: 1000,
              byteSize: 100,
              courseName,
            }
          : { format: 'lacuna-course', version: 1, payload: incoming, assets: [] },
    });
  });

  await openEmptyDashboard(page);
  await page.goto(`/#/s/${shareId}`);
  await page.getByRole('button', { name: 'Add to my courses' }).click();
  await expect(page).toHaveURL(/#\/course\/[^/]+$/);
  const courseUrl = page.url();
  await page.goto(`${courseUrl}/settings`);
  await page.getByRole('button', { name: /^Course source/ }).click();
  await page.getByRole('button', { name: 'Detach course' }).click();
  await page.getByRole('button', { name: 'Detach', exact: true }).click();
  const linkButton = page.getByRole('button', { name: 'Link course', exact: true });
  await expect(linkButton).toBeVisible();
  // A more recent local import can be present beside older detached metadata.
  await page.evaluate(
    ({ original, latest }) => {
      const key = 'lacuna.shareImports';
      const imports = JSON.parse(localStorage.getItem(key) ?? '{}');
      imports[latest] = imports[original];
      localStorage.setItem(key, JSON.stringify(imports));
    },
    { original: shareId, latest: latestShareId },
  );
  await page.reload();
  await page.getByRole('button', { name: /^Course source/ }).click();
  await linkButton.click();
  const input = page.getByRole('textbox', { name: 'Share link or class code' });
  await expect(input).toHaveValue(latestShareId);

  await page.getByRole('button', { name: 'Course library' }).click();
  await page.getByRole('searchbox', { name: 'Search the course library' }).fill('4BI1');
  const archiveHeading = page.getByRole('heading', { name: 'Archive course' });
  const archivePosition = () =>
    archiveHeading.evaluate((heading) => heading.getBoundingClientRect().top + window.scrollY);
  const baseline = await archivePosition();
  await page.getByRole('button', { name: /Biology .*\(4BI1\)/ }).click();
  try {
    await expect(page.getByText('Checking course source', { exact: true })).toBeAttached();
    expect(await archivePosition()).toBeCloseTo(baseline, 0);
    await page.screenshot({ path: info.outputPath('relink-checking.png') });
  } finally {
    releaseOtherSource();
  }
  await expect(page.getByText(`Use the original share link for ${courseName}.`)).toBeVisible();
  expect(await archivePosition()).toBeCloseTo(baseline, 0);
  await page.screenshot({ path: info.outputPath('relink-wrong-source.png') });

  await page.getByRole('button', { name: 'Back', exact: true }).click();
  const invitation = formatClassCode({ shareId: latestShareId, keyId: 'b'.repeat(64) });
  await input.fill(`#/s/${invitation}`);
  await input.press('Enter');
  await expect(page.getByRole('heading', { name: courseName, level: 3 })).toBeFocused();
  await page.getByRole('button', { name: 'Link course', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Detach course' })).toBeVisible();
  await expect(page).toHaveURL(`${courseUrl}/settings`);
});
