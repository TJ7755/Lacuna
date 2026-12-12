import { expect, test } from '@playwright/test';

test('FAQ supports keyboard disclosure and retained download navigation works', async ({
  page,
}) => {
  await page.goto('/#/landing');
  const summary = page.locator('.landing-faq summary').first();
  await summary.focus();
  await summary.press('Enter');
  await expect(
    page.getByText('Yes. Lacuna is free and open source, with no subscription.'),
  ).toBeVisible();
  await summary.press('Space');
  await expect(
    page.getByText('Yes. Lacuna is free and open source, with no subscription.'),
  ).toBeHidden();
  await page.getByRole('contentinfo').getByRole('link', { name: 'Download for desktop' }).click();
  await expect(page).toHaveURL(/#\/download$/);
});

test('enlarged text fits the phone without clipping the new sections', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/landing');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.addStyleTag({
    content:
      '.landing-feature h2, .landing-feature p, .landing-faq h2, .landing-faq summary, .landing-ending h2 { font-size: 200% !important; }',
  });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  for (const section of await page.locator('.landing-feature').all()) {
    const bounds = (await section.boundingBox())!;
    const copyBounds = (await section.locator('.landing-feature-copy').boundingBox())!;
    expect(copyBounds.x + copyBounds.width).toBeLessThanOrEqual(bounds.x + bounds.width);
    expect(copyBounds.y + copyBounds.height).toBeLessThanOrEqual(bounds.y + bounds.height);
  }
});

test('native practice examples keep their dimensions when answers are shown', async ({
  page,
}, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const practice = page.locator('.landing-practice');
  await practice.scrollIntoViewIfNeeded();
  const card = practice.locator('.study-card-surface.relative');
  const paper = practice.locator('.qs-paper');
  const size = (locator: typeof practice) =>
    locator.evaluate((element) => [element.clientWidth, element.clientHeight]);
  const front = card.locator('[data-study-face="front"]');
  const back = card.locator('[data-study-face="back"]');
  await expect(front).toHaveText('What is osmosis?');
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const practiceSize = await size(practice);
  const cardSize = await size(card);

  await card.getByText('What is osmosis?').click();
  await expect(back).toBeVisible();
  expect(await size(card)).toEqual(cardSize);
  const no = practice.getByRole('button', { name: 'No', exact: true });
  await no.hover();
  const hoverFill = await no.evaluate((button) => getComputedStyle(button).backgroundColor);
  expect(hoverFill).not.toMatch(/transparent|rgba|\/\s*0\./);
  await testInfo.attach('Flashcard answer with No hovered', {
    body: await practice.screenshot(),
    contentType: 'image/png',
  });
  expect(await size(practice)).toEqual(practiceSize);
  await practice.getByRole('button', { name: 'Hide answer' }).press('Enter');
  await expect(front).toBeVisible();
  expect(await size(card)).toEqual(cardSize);

  const exam = practice.getByRole('radio', { name: 'Exam question' });
  await expect.poll(() => exam.evaluate((button) => button.style.transitionDuration)).toBe('0ms');
  await exam.click();
  await expect(paper.getByText('Describe osmosis.')).toBeVisible();
  await expect(paper.getByText('3 marks', { exact: true })).toBeVisible();
  const answer = paper.getByRole('textbox', { name: 'Your answer' });
  await answer.fill('Water molecules move through a partially permeable membrane.');
  const paperSize = await size(paper);
  expect(await size(practice)).toEqual(practiceSize);

  const scheme = paper.getByText('Through a partially permeable membrane', { exact: true });
  await expect(scheme).toBeHidden();
  await paper.getByRole('button', { name: 'Show mark scheme' }).press('Enter');
  await expect(scheme).toBeVisible();
  await testInfo.attach('Exam question mark scheme', {
    body: await practice.screenshot(),
    contentType: 'image/png',
  });
  expect(await size(paper)).toEqual(paperSize);
  expect(await size(practice)).toEqual(practiceSize);
  await paper.getByRole('button', { name: 'Hide mark scheme' }).press('Space');
  await expect(scheme).toBeHidden();
  expect(await size(paper)).toEqual(paperSize);
  await expect(answer).toHaveValue('Water molecules move through a partially permeable membrane.');
});

test('practice works when browser storage is blocked', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('Storage denied', 'SecurityError');
      },
    });
  });
  await page.goto('/');
  const practice = page.locator('.landing-practice');
  await practice.scrollIntoViewIfNeeded();
  await practice.getByRole('radio', { name: 'Flashcard' }).press('ArrowRight');
  await expect(practice.getByRole('textbox', { name: 'Your answer' })).toBeVisible();
});

test('keyboard focus transfers from the deferred practice entry to its first mode', async ({
  page,
}) => {
  let release: () => void;
  const ready = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(/\/LandingPractice-.*\.js$/, async (route) => {
    await ready;
    await route.continue();
  });
  await page.goto('/');
  try {
    const entry = page.getByRole('button', { name: 'Try practice' });
    const loading = page.waitForRequest(/\/LandingPractice-.*\.js$/);
    await entry.focus();
    await loading;
    await expect(entry).toBeFocused();
  } finally {
    release!();
  }
  await expect(page.getByRole('radio', { name: 'Flashcard' })).toBeFocused();
});
