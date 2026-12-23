import { expect, test } from '@playwright/test';
import { libraryCourses } from '../../apps/web/src/library/catalogue';

const biologyCourse = libraryCourses.find((course) => course.id === 'biology4bi1')!;

for (const width of [1440, 390]) {
  test(`course pages render at ${width}px`, async ({ page, browser }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    for (const [name, path, heading] of [
      ['index', '/courses/', 'Revision courses'],
      ['biology', '/courses/biology4bi1/', 'Biology 4BI1'],
      ['physics-0972', '/courses/physics0972/', 'Physics 0972'],
      ['physics-0625', '/courses/physics0625/', 'Physics 0625'],
      ['history', '/courses/history0977/', 'History 0977 / 0470'],
    ]) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      );
      await page.screenshot({
        path: testInfo.outputPath(`${name}-${width}.png`),
        fullPage: true,
      });
    }
    await page.goto('/courses/biology4bi1/');
    await expect(page.getByRole('link', { name: 'Start revising', exact: true })).toHaveAttribute(
      'href',
      biologyCourse.shareUrl!,
    );
    await page.getByRole('link', { name: 'All courses', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Revision courses');
    await page.getByRole('link', { name: 'Chemistry 4CH1', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Chemistry 4CH1');
    expect(await page.evaluate(() => indexedDB.databases())).toEqual([]);
    expect(errors).toEqual([]);
    const context = await browser.newContext({ javaScriptEnabled: false });
    const crawler = await context.newPage();
    for (const course of libraryCourses) {
      await crawler.goto(`/courses/${course.id}/`);
      await expect(crawler.getByRole('heading', { level: 1 })).toHaveText(
        `${course.subject} ${[course.code, ...(course.alternativeCodes ?? [])].join(' / ')}`,
      );
      for (const code of [course.code, ...(course.alternativeCodes ?? [])]) {
        await expect(crawler).toHaveTitle(new RegExp(code));
        await expect(crawler.locator('meta[name="description"]')).toHaveAttribute(
          'content',
          new RegExp(code),
        );
      }
      await expect(crawler.locator('ol li')).toHaveText([...course.topics]);
      const provenance = crawler.getByRole('region', { name: 'Course provenance' });
      await expect(provenance.locator('dl')).toContainText(String(course.revision));
      const url = new URL(
        (await provenance.getByRole('link', { name: 'Report a mistake' }).getAttribute('href'))!,
      );
      expect(url.searchParams.get('title')).toContain(course.id);
      expect(url.searchParams.get('body')).toContain(`Revision: ${course.revision}`);
    }
    await context.close();
  });
}
