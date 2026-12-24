import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, type Page, type Route } from '@playwright/test';
import type * as WelcomeCourseSeed from './welcomeCourseSeed';

/** The card being studied. */
function studyCard(page: Page) {
  return page.getByRole('region', { name: 'Study card', exact: true });
}

/** The words shown when a step of studying ends. */
function studyNote(page: Page) {
  return page.getByRole('region', { name: 'Study', exact: true });
}

/** Today's cards wait on the Study page; a new lesson waits for Start. */
export async function chooseScheduledStudy(page: Page) {
  await expect(studyCard(page).or(studyNote(page)).first()).toBeVisible();
  const start = studyNote(page).getByRole('button', { name: /^Start/ });
  if (await start.isVisible()) await start.click();
}

/** Pressing Study on the Study page opens its other ways to study. */
export async function openOtherWays(page: Page) {
  const study = page
    .getByRole('navigation', { name: 'Course sections' })
    .filter({ visible: true })
    .getByRole('link', { name: 'Study', exact: true });
  if (!/\/study(?:\?|$)/.test(page.url())) {
    await study.click();
    await expect(page).toHaveURL(/\/study$/);
    await expect(studyCard(page).or(studyNote(page)).first()).toBeVisible();
  }
  await study.click();
  const sheet = page.getByRole('region', { name: 'Other ways to study' });
  await expect(sheet).toBeVisible();
  return sheet;
}

export async function chooseRecallPractice(page: Page, lessonName?: string) {
  await expect(studyCard(page).or(studyNote(page)).first()).toBeVisible();
  const sheet = await openOtherWays(page);
  await sheet.getByText('Practise until all correct', { exact: true }).click();
  if (lessonName) await sheet.getByLabel('What to practise').selectOption({ label: lessonName });
  await sheet.getByRole('button', { name: 'Start practising', exact: true }).click();
  await expect(sheet).toBeHidden();
}

export async function completeRevealedIntroduction(page: Page, answer: string) {
  const study = studyCard(page);
  await expect(study).toBeVisible();
  if (await study.getByRole('radio').count()) {
    await study.getByRole('radio', { name: answer, exact: true }).press('Space');
    await study.getByRole('button', { name: 'Check answer', exact: true }).click();
    await study.getByRole('textbox', { name: 'Your answer' }).fill(answer);
    await study.getByRole('button', { name: 'Check answer', exact: true }).click();
  } else {
    await study.getByRole('button', { name: 'Show answer', exact: true }).last().click();
    await study.getByRole('button', { name: 'Yes', exact: true }).click();
  }
  await expect(studyNote(page)).toBeVisible();
}

/** The main action takes focus when a step ends, so Enter goes on. */
export async function continueStudyReportByKeyboard(page: Page) {
  await expect(studyNote(page).getByRole('button').first()).toBeFocused();
  await page.keyboard.press('Enter');
}

export async function enterFreshLacuna(page: Page) {
  await page.goto('/');
  await page.getByRole('link', { name: 'Start revising', exact: true }).first().click();
  await skipOnboarding(page);
}

/** Start with the preferences of a fresh learner who already exited onboarding. */
export async function openEmptyDashboard(page: Page) {
  // This fixture also loads in the Node-only installed Windows probe.
  await page.addInitScript(() => {
    if (window !== window.top || location.hash !== '#/' || localStorage.getItem('lacuna-seeded'))
      return;
    localStorage.setItem('lacuna-seeded', '1');
    localStorage.setItem('lacuna-seed-assets-v3', '1');
    localStorage.setItem('lacuna-onboarding', 'done');
    if (localStorage.getItem('lacuna.advancedDetails') === null)
      localStorage.setItem('lacuna.advancedDetails', 'false');
  });
  await page.goto('/#/');
  await expectHome(page);
}

/** Home opens the most urgent course, or asks what to learn when there is none. */
export async function expectHome(page: Page) {
  await expect(
    page
      .getByRole('combobox', { name: 'What are you learning?' })
      .or(page.locator('.study-page'))
      .first(),
  ).toBeVisible();
}

/** A fresh install starts with five cards about Lacuna; Skip leaves them for Home. */
export async function skipOnboarding(page: Page) {
  await expect(page).toHaveURL(/#\/start$/);
  await page.getByRole('button', { name: 'Skip', exact: true }).click();
  // AI marking is only asked about when this device has not already answered.
  const no = page.getByRole('button', { name: 'No thanks', exact: true });
  await expect(no.or(page.locator('html:not(:has(.study-session))')).first()).toBeAttached();
  if (await no.isVisible()) await no.click();
  await expect(page).toHaveURL(/#\/$/);
  await expectHome(page);
}

/** Opens the course library from Import. */
export async function openLibrary(page: Page) {
  await openImport(page);
  await page.getByRole('button', { name: /^Course library/ }).click();
  const search = page.getByRole('searchbox', { name: 'Search the course library' });
  await expect(search).toBeVisible();
  return search;
}

/** Opens Import from Add course. */
export async function openImport(page: Page) {
  await page.evaluate(() => {
    window.location.hash = '#/?add=1';
  });
  await page.getByRole('button', { name: 'Other ways to import' }).click();
  await expect(page.getByRole('heading', { name: 'Import', exact: true })).toBeVisible();
}

/** The course's row in the list beside every page. */
function courseLink(page: Page, name: string) {
  const start = new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:, \\d+ due)?$`);
  return page.getByRole('navigation', { name: 'Courses' }).getByRole('link', { name: start });
}

/** The same link where the list is closed, as it is on a phone. */
function anyCourseLink(page: Page, name: string) {
  return page.locator('.today-sidebar').getByText(name, { exact: true }).first();
}

/** From anywhere with the list of courses, opens a course's lessons. */
export async function openCoursePage(page: Page, name: string) {
  const menu = page.getByRole('button', { name: 'Open navigation' });
  if (await menu.isVisible()) await menu.click();
  await courseLink(page, name).click();
  await expect(page).toHaveURL(/#\/course\/[^/]+\/study$/);
  await page
    .getByRole('navigation', { name: 'Course sections' })
    .filter({ visible: true })
    .getByRole('link', { name: 'Lessons', exact: true })
    .click();
  await expect(page).toHaveURL(/#\/course\/[^/]+$/);
}

/** Adds the course on offer, with its exam date or without one. */
export async function acceptSharedCourse(page: Page, { exam = false } = {}) {
  const add = page.getByRole('button', { name: 'Add to my courses' });
  await expect(add).toBeVisible();
  if (exam) {
    await page.getByRole('button', { name: 'Set exam date', exact: true }).click();
    await expect(page.getByRole('button', { name: 'No exam date', exact: true })).toBeVisible();
  }
  await add.click();
  await expect(add).toBeHidden();
}

/** Pastes cards into Text or spreadsheet, and imports them as a new course. */
export async function importCards(page: Page, courseName: string, cards: string[]) {
  await openImport(page);
  await page.getByRole('button', { name: /^Text or spreadsheet/ }).click();
  const importer = page.getByRole('region', { name: 'Import cards' });
  await importer.getByLabel('Paste your cards').fill(cards.join('\n'));
  await importer.getByLabel('Course title').fill(courseName);
  await importer.getByRole('button', { name: `Import ${cards.length} cards` }).click();
  await expect(importer).toBeHidden();
}

const WELCOME_COURSE = readFileSync(new URL('./welcome-course.lacuna', import.meta.url), 'utf8');
const DAY_MS = 86_400_000;

function welcomeCourseFile() {
  const file = JSON.parse(WELCOME_COURSE);
  file.payload.at = Date.now();
  file.payload.course.c = Date.now();
  const examDate = Date.now() + 60 * DAY_MS;
  file.payload.course.e = examDate;
  for (const exam of file.payload.exams) exam.e = examDate;
  return { text: JSON.stringify(file), examDate };
}

/** Imports the retired Welcome to Lacuna course through the file picker. */
export async function importWelcomeCourse(page: Page, { restart = false } = {}) {
  const { text } = welcomeCourseFile();
  await openImport(page);
  await page.getByLabel('Import file', { exact: true }).setInputFiles({
    name: 'Welcome to Lacuna.lacuna',
    mimeType: 'application/json',
    buffer: Buffer.from(text),
  });
  await acceptSharedCourse(page, { exam: true });
  const added = page.getByText(/^Added 1 course and \d+ cards\.$/);
  await expect(added).toBeVisible();
  if (!restart) {
    // Hovering pauses the toast. Keep the same app session for specs that import mid-flow.
    await page.mouse.move(0, 0);
    await expect(added).toBeHidden({ timeout: 10_000 });
  }
  // Set the hash rather than navigating, so packaged Electron's app: origin works too.
  await page.evaluate(() => {
    window.location.hash = '#/';
  });
  if (restart) {
    // The success toast follows the database commit. Reload to clear transient UI state.
    await page.reload();
  }
  await expectHome(page);
  await expect(anyCourseLink(page, 'Welcome to Lacuna')).toBeAttached();
}

let welcomeCourseBundle: Promise<string> | undefined;

/** Open Today on a fresh browser holding the retired Welcome to Lacuna course. */
export async function enterWithWelcomeCourse(page: Page) {
  if (page.url() !== 'about:blank') throw new Error('Welcome course setup needs a fresh page.');
  welcomeCourseBundle ??= import('esbuild').then(async ({ build }) => {
    const bundle = await build({
      entryPoints: [fileURLToPath(new URL('./welcomeCourseSeed.ts', import.meta.url))],
      bundle: true,
      write: false,
      platform: 'browser',
      format: 'esm',
      define: { 'import.meta.env.DEV': 'false' },
    });
    return bundle.outputFiles[0].text;
  });
  const script = await welcomeCourseBundle;
  const bootstrapPath = '/__lacuna_welcome_fixture';
  const modulePath = `${bootstrapPath}.js`;
  const fixtureRequests = /\/__lacuna_welcome_fixture(?:\.js)?$/;
  const serveFixture = (route: Route) =>
    new URL(route.request().url()).pathname === modulePath
      ? route.fulfill({ contentType: 'text/javascript', body: script })
      : route.fulfill({
          contentType: 'text/html',
          body: '<!doctype html><title>Welcome fixture</title>',
        });

  // Seed on the app's origin before loading any of its real route chunks.
  await page.route(fixtureRequests, serveFixture);
  try {
    await page.goto(bootstrapPath);
    await page.evaluate(
      async ({ modulePath, text, examDate }) => {
        const fixture: typeof WelcomeCourseSeed = await import(modulePath);
        await fixture.seed(text, examDate);
      },
      { modulePath, ...welcomeCourseFile() },
    );
  } finally {
    await page.unroute(fixtureRequests, serveFixture);
  }
  await openEmptyDashboard(page);
  await expect(anyCourseLink(page, 'Welcome to Lacuna')).toBeAttached();
}

/** Creates a course, then selects its first lesson for authoring unless the caller needs the ladder. */
export async function createCourse(page: Page, courseName: string, openLesson = true) {
  await page.evaluate(() => {
    window.location.hash = '#/?add=1';
  });
  const ask = page.getByRole('combobox', { name: 'What are you learning?' });
  await ask.fill(courseName);
  await page.getByRole('option', { name: /^Create “/ }).click();

  await expect(page).toHaveURL(/#\/course\/[^/]+$/);
  await expect(courseLink(page, courseName)).toBeVisible();
  const courseUrl = page.url();
  await expect(page.getByRole('list', { name: 'Course path' })).toBeVisible();
  if (openLesson) {
    await page.getByRole('button', { name: 'Lesson 1', exact: true }).click();
    await expect(page).toHaveURL(/#\/course\/[^/]+\/lesson\/[^/]+$/);
    await expect(page.getByRole('heading', { name: 'Lesson 1' })).toBeVisible();
  }
  return courseUrl;
}

/** Gives the open lesson a note, so a new course has something to study. */
export async function addLessonNote(page: Page, title: string) {
  await page.getByRole('button', { name: 'Add note' }).click();
  const field = page.getByRole('textbox', { name: 'Title' });
  await field.fill(title);
  await field.press('Control+Enter');
  await expect(field).toBeHidden();
}
