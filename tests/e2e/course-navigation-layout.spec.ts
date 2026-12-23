import { expect, test, type Page } from '@playwright/test';
import { enterWithWelcomeCourse, openCoursePage } from './fixtures/lacunaApp';

test('editing carries on from one course section to the next', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openSeededCourse(page);
  const sections = page.getByRole('navigation', { name: 'Course sections' });
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(page.getByRole('button', { name: 'New lesson', exact: true })).toBeVisible();
  await sections.getByRole('link', { name: 'Settings', exact: true }).click();
  const editing = page.getByRole('switch', { name: 'Editing', exact: true });
  await expect(editing).toBeChecked();
  await editing.click();
  await expect(editing).not.toBeChecked();
  await sections.getByRole('link', { name: 'Lessons', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Edit', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'New lesson', exact: true })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Edit', exact: true })).toBeVisible();
});

async function openSeededCourse(page: Page): Promise<void> {
  await enterWithWelcomeCourse(page);
  await openCoursePage(page, 'Welcome to Lacuna');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Welcome to Lacuna', exact: true }),
  ).toBeVisible();
}

test.describe('touch course navigation', () => {
  test.use({ hasTouch: true, serviceWorkers: 'block' });

  test('the course selection follows the finger and settles directly into the released tab', async ({
    page,
  }) => {
    // Keep Cards loading through release so the route cannot hide a recoil.
    let finishLoadingCards!: () => void;
    const cardsReady = new Promise<void>((resolve) => {
      finishLoadingCards = resolve;
    });
    await page.route(/\/assets\/CardsPage-[^/?]+\.js(?:\?|$)/, async (route) => {
      await cardsReady;
      await route.continue();
    });
    await openSeededCourse(page);
    const navigation = page.locator('nav[aria-label="Course sections"]:visible');
    const path = navigation.getByRole('link', { name: 'Lessons', exact: true });
    const cards = navigation.getByRole('link', { name: 'Cards', exact: true });
    const indicator = navigation.locator('[data-course-tab-indicator]');
    const centre = (node: Element) => {
      const box = node.getBoundingClientRect();
      return box.x + box.width / 2;
    };
    const start = (await path.boundingBox())!;
    const startX = await path.evaluate(centre);
    const targetX = await cards.evaluate(centre);
    const releaseX = Math.round(startX + (targetX - startX) * 0.85);
    const y = Math.round(start.y + start.height / 2);
    const touch = await page.context().newCDPSession(page);
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: Math.round(startX), y }],
    });
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: releaseX, y }],
    });
    await expect
      .poll(async () => Math.abs((await indicator.evaluate(centre)) - releaseX))
      .toBeLessThan(2);
    await expect(path).toHaveAttribute('aria-current', 'page');

    const frames = await navigation.evaluateHandle((nav) => ({
      finished: new Promise<number[]>((resolve) => {
        window.addEventListener(
          'pointerup',
          () => {
            const started = performance.now();
            const positions: number[] = [];
            function sample() {
              const box = nav.querySelector('[data-course-tab-indicator]')?.getBoundingClientRect();
              positions.push(box ? box.x + box.width / 2 : NaN);
              if (performance.now() - started >= 250) resolve(positions);
              else requestAnimationFrame(sample);
            }
            requestAnimationFrame(sample);
          },
          { once: true, capture: true },
        );
      }),
    }));
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    const positions = await frames.evaluate((result) => result.finished);
    finishLoadingCards();
    await frames.dispose();
    await touch.detach();

    expect(positions.length).toBeGreaterThan(1);
    expect(Math.min(...positions), JSON.stringify(positions)).toBeGreaterThan(releaseX - 2);
    expect(Math.max(...positions), JSON.stringify(positions)).toBeGreaterThan(releaseX + 2);
    expect(Math.max(...positions), JSON.stringify(positions)).toBeLessThan(targetX + 2);
    await expect(page).toHaveURL(/\/cards$/);
    await expect(navigation).toHaveCount(1);
    await expect(cards).toHaveAttribute('aria-current', 'page');
    await expect
      .poll(async () => Math.abs((await indicator.evaluate(centre)) - targetX))
      .toBeLessThan(2);
    await cards.press('ArrowRight');
    await expect(page).toHaveURL(/\/analytics$/);
  });
});
test('animation speed supports arrow keys and accessible hit targets', async ({ page }) => {
  await openSeededCourse(page);
  await page.goto('/#/settings');
  const speeds = page.getByRole('radiogroup', { name: 'Motion' });
  await speeds.getByRole('radio', { name: 'Slow' }).click();
  await expect(speeds.getByRole('radio', { name: 'Slow' })).toBeChecked();
  await speeds.getByRole('radio', { name: 'Slow' }).press('ArrowRight');
  await expect(speeds.getByRole('radio', { name: 'Normal' })).toBeChecked();
  await speeds.screenshot({ path: test.info().outputPath('speed-control.png') });
  for (const radio of await speeds.getByRole('radio').all()) {
    expect((await radio.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
});
