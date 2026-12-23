import { expect, test } from '@playwright/test';
import { build } from 'esbuild';
import {
  chooseScheduledStudy,
  continueStudyReportByKeyboard,
  openEmptyDashboard,
} from './fixtures/lacunaApp';

for (const gradingMode of ['silent', 'manual'] as const) {
  test(`a keyboard-only learner moves from notes through a finished step (${gradingMode})`, async ({
    page,
  }) => {
    await openEmptyDashboard(page);
    await page.evaluate((mode) => localStorage.setItem('lacuna.gradingMode', mode), gradingMode);
    const bundle = await build({
      stdin: {
        contents: `
        import { createCourse, createLesson, createLessonCard, createNote } from './apps/web/src/db/repository';
        export async function seed() {
          const course = await createCourse('Keyboard study', { learnFirst: true, lessonViewMode: 'study' });
          const first = await createLesson(course.id, 'Plants');
          const next = await createLesson(course.id, 'Circulation');
          await createNote(first.id, 'Overview', 'Xylem carries water.');
          await createLessonCard(course.id, first.id, 'front_back', 'Which tissue carries water?', 'Xylem');
          await createLessonCard(course.id, next.id, 'front_back', 'What pumps blood?', 'The heart');
          return course.id;
        }
      `,
        resolveDir: process.cwd(),
      },
      bundle: true,
      write: false,
      platform: 'browser',
      format: 'iife',
      globalName: 'KeyboardStudyFixture',
      define: { 'import.meta.env.DEV': 'false' },
    });
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    const courseId = await page.evaluate(() =>
      (
        window as unknown as { KeyboardStudyFixture: { seed(): Promise<string> } }
      ).KeyboardStudyFixture.seed(),
    );
    await page.goto(`/#/course/${courseId}`);
    await page.getByRole('link', { name: 'Study', exact: true }).click();
    await chooseScheduledStudy(page);

    await expect(page.getByRole('button', { name: 'Continue', exact: true })).toBeFocused();
    await page.keyboard.press('Enter');

    const study = page.getByRole('region', { name: 'Study card', exact: true });
    await expect(study.getByRole('radio')).toHaveCount(2);
    await expect(study.getByRole('radio').first()).toBeFocused();
    await study.getByRole('radio', { name: 'Xylem', exact: true }).press('Space');
    await page.keyboard.press('Enter');
    await expect(study.getByRole('textbox', { name: 'Your answer' })).toBeFocused();
    await page.keyboard.insertText('Xylem');
    await page.keyboard.press('Enter');
    const grade = study.getByRole('button', {
      name: gradingMode === 'manual' ? 'Good' : 'Yes',
      exact: true,
    });
    await expect(grade).toBeVisible();
    await expect(grade).not.toBeFocused();
    await page.keyboard.press('Space');
    await expect(study.getByRole('textbox', { name: 'Your answer' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(grade).toBeVisible();
    await page.keyboard.press('Enter');

    await continueStudyReportByKeyboard(page);
    const finished = page.getByRole('region', { name: 'Study', exact: true });
    await expect(finished.getByRole('heading', { name: 'Plants done' })).toBeVisible();
    await expect(
      finished.getByRole('button', { name: 'Next lesson: Circulation', exact: true }),
    ).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(study).toContainText('What pumps blood?');
  });
}
