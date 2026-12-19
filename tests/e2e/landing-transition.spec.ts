import { expect, test } from '@playwright/test';

interface TraceEvent {
  name: string;
  ts: number;
  pid: number;
  args?: { tileData?: { layerId: number; sourceFrameNumber: number } };
}

test('app-entry expansion does not rerasterise a viewport mask every frame', async ({ page }) => {
  await page.goto('/#/welcome');
  const cta = page
    .getByRole('region', { name: 'Revision around your exam' })
    .getByRole('link', { name: 'Start revising' });
  await expect(cta).toBeVisible();
  // Hover first so any in-flight or receding arrow width transition would run
  // behind the launch overlay if not stopped on click.
  await cta.hover();
  await expect
    .poll(() =>
      cta.locator('.landing-cta-arrow').evaluate((el) => el.getBoundingClientRect().width),
    )
    .toBeGreaterThan(0);
  await page.evaluate(() => {
    window.addEventListener('lacuna:landing-transition', () => performance.mark('landing-begin'));
    window.addEventListener('lacuna:landing-covered', () => performance.mark('landing-covered'));
  });
  const session = await page.context().newCDPSession(page);
  const events: TraceEvent[] = [];
  session.on('Tracing.dataCollected', ({ value }) => {
    for (const raw of value) {
      const event = raw as unknown as TraceEvent;
      if (
        typeof event.name === 'string' &&
        typeof event.ts === 'number' &&
        typeof event.pid === 'number'
      ) {
        events.push(event);
      }
    }
  });
  await session.send('Tracing.start', {
    categories: 'devtools.timeline,disabled-by-default-devtools.timeline,blink.user_timing,cc',
    transferMode: 'ReportEvents',
  });
  try {
    await cta.click();
    // A fresh visitor enters through onboarding.
    await expect(page).toHaveURL(/#\/start$/);
    await expect(page.locator('[data-landing-transition]')).toHaveCount(0);
  } finally {
    const complete = new Promise<void>((resolve) =>
      session.once('Tracing.tracingComplete', () => resolve()),
    );
    await session.send('Tracing.end');
    await complete;
    await session.detach();
  }
  const begin = events.find((event) => event.name === 'landing-begin');
  const covered = events.find((event) => event.name === 'landing-covered');
  expect(begin).toBeDefined();
  expect(covered).toBeDefined();
  // Hardware-accelerated clip masks can rasterise without changing their source
  // frame number, so also reject the native paint-worklet path explicitly.
  const maskPaints = events.filter(
    (event) =>
      event.name === 'PaintWorkletPaintDispatcher::AsyncPaintDone' &&
      event.ts > begin!.ts &&
      event.ts < covered!.ts,
  );
  expect(maskPaints.length).toBeLessThanOrEqual(1);
  // Ignore setup and the initial corner rounding. Sustained raster work on one
  // layer catches both software clip painting and accelerated clip-mask painting.
  // Unlike FPS, the number of rasterised source frames is independent of CPU speed.
  const rasterFrames = new Map<string, Set<number>>();
  for (const event of events) {
    if (
      event.name !== 'RasterTask' ||
      event.ts < begin!.ts + 120_000 ||
      event.ts > covered!.ts - 30_000
    )
      continue;
    const tile = event.args?.tileData;
    if (!tile) continue;
    const key = `${event.pid}:${tile.layerId}`;
    const frames = rasterFrames.get(key) ?? new Set<number>();
    frames.add(tile.sourceFrameNumber);
    rasterFrames.set(key, frames);
  }
  expect(
    Math.max(0, ...[...rasterFrames.values()].map((frames) => frames.size)),
  ).toBeLessThanOrEqual(2);
});
