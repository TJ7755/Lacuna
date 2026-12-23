// The order of a course's sections, shared by the tab bar, the sliding transition
// between sections and the swipe gesture. All three must agree on what "next
// section" means, so the order lives here rather than in any one of them.

export interface CourseSection {
  label: string;
  /** Shown below sm, where the full set of labels cannot fit on one line. */
  short: string;
  suffix: string;
}

export const COURSE_SECTIONS: CourseSection[] = [
  { label: 'Study', short: 'Study', suffix: '/study' },
  { label: 'Lessons', short: 'Lessons', suffix: '' },
  { label: 'Questions', short: 'Questions', suffix: '/questions' },
  { label: 'Cards', short: 'Cards', suffix: '/cards' },
  { label: 'Progress', short: 'Progress', suffix: '/analytics' },
  { label: 'Settings', short: 'Settings', suffix: '/settings' },
];

const COURSE_PATH = /^\/course\/([^/]+)(\/[^/]*)?$/;

/**
 * Identifies an exact course-section route. Deeper routes (a lesson, a card editor)
 * return null: they are destinations within a section rather than siblings of it, and
 * sliding or swiping between them and a sibling section would misrepresent the move.
 */
export function matchCourseSection(pathname: string): { courseId: string; index: number } | null {
  const match = COURSE_PATH.exec(pathname);
  if (!match) return null;
  const [, courseId, rest] = match;
  const suffix = rest ?? '';
  const index = COURSE_SECTIONS.findIndex((section) => section.suffix === suffix);
  return index === -1 ? null : { courseId, index };
}

const STUDY_ROUTE = /^\/course\/[^/]+\/study$/;

/** Studying draws its own title and tabs, and takes the whole height of the window. */
export function isStudyRoute(pathname: string): boolean {
  return STUDY_ROUTE.test(pathname);
}

const PRACTICE_ROUTE = /^\/(?:course|lesson)\/[^/]+\/learn$/;

const ATTEMPT_ROUTE = /^\/course\/[^/]+\/question-sets\/[^/]+\/attempts\/[^/]+$/;

/** Pages that centre a column of their own, using the whole height of the window. */
export function ownsPageFrame(pathname: string): boolean {
  return (
    pathname === '/' ||
    pathname === '/start' ||
    isStudyRoute(pathname) ||
    PRACTICE_ROUTE.test(pathname) ||
    ATTEMPT_ROUTE.test(pathname)
  );
}

const LESSON_ROUTE = /^\/course\/([^/]+)\/lesson\/[^/]+(?:\/cards)?$/;

const EDITOR_ROUTE =
  /^\/course\/[^/]+\/(?:merge|updates|(?:lesson\/[^/]+\/)?(?:cards|sequence|occlusion|questions|question-sets)\/(?:new|[^/]+\/edit)|question-sets\/[^/]+)$/;

/** Pages for making or changing one thing, with a heading of their own. */
function isEditorRoute(pathname: string): boolean {
  return EDITOR_ROUTE.test(pathname);
}

/**
 * The course whose name and sections head this page. The Study page draws its own, and the
 * editors have none.
 */
export function headedCourseId(pathname: string): string | null {
  if (isStudyRoute(pathname)) return null;
  return matchCourseSection(pathname)?.courseId ?? LESSON_ROUTE.exec(pathname)?.[1] ?? null;
}

/** Pages with a column and a heading of their own, whatever they are about. */
export function drawsOwnColumn(pathname: string): boolean {
  return (
    pathname === '/analytics' ||
    pathname === '/archived' ||
    pathname === '/help' ||
    pathname === '/search' ||
    pathname === '/settings' ||
    pathname === '/share' ||
    pathname.startsWith('/s/') ||
    pathname.startsWith('/gaps/') ||
    isEditorRoute(pathname) ||
    headedCourseId(pathname) !== null
  );
}

const COURSE_ROOT = /^\/course\/([^/]+)/;

/** The course a route belongs to, including its deeper pages. Null anywhere else. */
export function courseIdFromPath(pathname: string): string | null {
  return COURSE_ROOT.exec(pathname)?.[1] ?? null;
}

export function courseSectionPath(courseId: string, index: number): string | null {
  const section = COURSE_SECTIONS[index];
  if (!section) return null;
  return `/course/${courseId}${section.suffix}`;
}

/**
 * Whether a section is the current one on this route. Lessons must match exactly, or it would
 * stay current on every sibling section; a lesson's own pages keep
 * Lessons current. The tab bar and the phone section bar share this so they always agree.
 */
export function isCourseSectionCurrent(
  pathname: string,
  courseId: string,
  suffix: string,
): boolean {
  const to = `/course/${courseId}${suffix}`;
  return suffix === ''
    ? pathname === to || pathname.startsWith(`${to}/lesson/`)
    : pathname === to || pathname.startsWith(`${to}/`);
}
