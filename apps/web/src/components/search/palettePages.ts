import { useMemo } from 'react';
import { useEnrolledCourseIds } from '../../insights/useEnrolledCourseIds';
import type { SearchData } from '../../state/useSearchData';
import { formatBinding, loadBindings } from '../../state/shortcutBindings';
import { useTheme } from '../../state/ThemeContext';
import type { PalettePage } from './searchPresentation';

const NO_COURSES: SearchData['courses'] = [];

/** Everywhere in the app that isn't a course, plus the few things quick search can do itself. */
export function usePalettePages(
  courses: SearchData['courses'] = NO_COURSES,
  onShortcuts?: () => void,
): PalettePage[] {
  const { resolvedTheme, toggleTheme } = useTheme();
  const enrolled = useEnrolledCourseIds(courses);
  return useMemo(
    () => [
      { name: 'Progress', key: 'A', also: 'analytics statistics forecast today', to: '/analytics' },
      { name: 'Add course', key: '+', also: 'new create library subject', to: '/?add=1' },
      { name: 'Import', also: 'anki csv spreadsheet paste file', to: '/?import=1' },
      { name: 'Join a class', also: 'teacher code gaps', to: '/?import=1&join=1' },
      ...courses
        .filter((course) => enrolled.includes(course.id))
        .map((course) => ({
          name: `${course.name} class`,
          also: 'gaps teacher',
          to: `/gaps/${course.id}`,
        })),
      { name: 'Share', also: 'send link publish export', to: '/share' },
      { name: 'Music', also: 'listening', to: '/music' },
      { name: 'Search content', also: 'filter tags cards', to: '/search' },
      { name: 'Archived courses', also: 'restore hidden', to: '/archived' },
      { name: 'How Lacuna works', also: 'help tutorial introduction guide bars', to: '/start' },
      { name: 'Help', also: 'support how guide', to: '/help' },
      ...(onShortcuts
        ? [
            {
              name: 'Keyboard shortcuts',
              key: formatBinding(loadBindings().help),
              also: 'keys help',
              run: onShortcuts,
            },
          ]
        : []),
      {
        name: resolvedTheme === 'dark' ? 'Use light mode' : 'Use dark mode',
        also: 'theme appearance colour',
        run: toggleTheme,
      },
      { name: 'Settings', key: ',', also: 'preferences options', to: '/settings' },
    ],
    [courses, enrolled, onShortcuts, resolvedTheme, toggleTheme],
  );
}

/** Pages whose name starts with the query lead; their other words only help to find them. */
export function searchPages(query: string, pages: readonly PalettePage[]): PalettePage[] {
  const words = query.trim().toLowerCase();
  if (words.length < 2) return [];
  const rank = (page: PalettePage) =>
    page.name.toLowerCase().startsWith(words)
      ? 0
      : ` ${page.name} ${page.also}`.toLowerCase().includes(` ${words}`)
        ? 1
        : 2;
  return pages.filter((page) => rank(page) < 2).sort((a, b) => rank(a) - rank(b));
}
