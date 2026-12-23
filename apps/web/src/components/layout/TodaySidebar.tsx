import { lazy, Suspense, useId, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, m as motion } from 'motion/react';
import type { Course } from '@lacuna/core/db/types';
import { claimRouteImportFailure } from '../../pwa/routeImportFailures';
import { usePageShortcuts } from '../../hooks/usePageShortcuts';
import { canEditLessons } from '../../course/lessonViewMode';
import { speedMultiplier, useMotionSpeed } from '../../state/motionSpeed';
import { useCourseColours, useSidebarData } from '../../state/ShellCourseData';
import { loadBindings } from '../../state/shortcutBindings';
import { useSidebarSettings } from '../../state/sidebarSettings';
import { CardStrip } from '../course/CardStrip';
import { courseIdFromPath, isStudyRoute } from '../course/courseSections';
import {
  ArchiveCourseDialog,
  CourseContextMenu,
  type CourseMenuState,
} from '../dashboard/CourseActions';
import { useToday } from '../dashboard/useTodayRows';
import { AppLink } from '../ui/AppLink';
import { NameInput } from '../ui/EditableName';
import { contextMenuHandlers } from '../ui/contextMenu';
import { PlusIcon, SearchIcon, SettingsIcon } from '../ui/icons';
import { scaledSpring } from '../ui/motion';
import { useToast } from '../ui/Toast';
import './TodaySidebar.css';

const SyncStatus = lazy(() =>
  import('../dashboard/SyncStatus')
    .then(({ SyncStatus }) => ({ default: SyncStatus }))
    .catch((error) => {
      claimRouteImportFailure(error);
      return { default: () => null };
    }),
);

/** The day's courses, most urgent first. This list is Today. */
export function TodaySidebar({
  onSearch,
  drawer = false,
}: {
  onSearch: () => void;
  drawer?: boolean;
}) {
  const { pathname, search } = useLocation();
  const today = useToday();
  const courses = useSidebarData()?.courses;
  const colours = useCourseColours();
  const [settings] = useSidebarSettings();
  const [speed] = useMotionSpeed();
  const m = speedMultiplier(speed);
  const { notify } = useToast();
  const group = useId();
  const [menu, setMenu] = useState<CourseMenuState | null>(null);
  const [archiving, setArchiving] = useState<{ course: Course; trigger: HTMLElement } | null>(null);

  const focusRow = useRef<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const nav = useRef<HTMLElement>(null);
  const navigate = useNavigate();
  const openCourse = courseIdFromPath(pathname);
  const onProgress = /^\/course\/[^/]+\/analytics$/.test(pathname);
  const adding =
    pathname === '/' && (today?.rows.length === 0 || /[?&](add|import|join)\b/.test(search));
  const place = (
    <motion.span
      layoutId={`${group}-place`}
      className="today-place"
      style={{ borderRadius: 18 }}
      transition={scaledSpring(m, 380, 34)}
      aria-hidden="true"
    />
  );

  const rows = today?.rows ?? [];
  const at = rows.findIndex((row) => row.id === openCourse);
  const go = (to: string, key: string) => () => {
    // The list is out of reach while a session, drawer or search is open, and so are its keys.
    if (nav.current?.closest('[inert]')) return;
    // A key the learner has given to studying keeps that meaning on the Study page.
    if (isStudyRoute(pathname) && Object.values(loadBindings()).includes(key)) return;
    void navigate(to);
  };
  const section = (suffix: string, key: string) =>
    openCourse ? go(`/course/${openCourse}${suffix}`, key) : undefined;
  const course = (index: number, key: string) =>
    rows[index] && index !== at
      ? go(`/course/${rows[index].id}/${onProgress ? 'analytics' : 'study'}`, key)
      : undefined;
  usePageShortcuts(
    drawer
      ? {}
      : {
          j: course(Math.min(at + 1, rows.length - 1), 'j'),
          k: course(Math.max(at - 1, 0), 'k'),
          s: section('/study', 's'),
          l: section('', 'l'),
          q: section('/questions', 'q'),
          c: section('/cards', 'c'),
          p: section('/analytics', 'p'),
          a: go('/analytics', 'a'),
          ',': go('/settings', ','),
          '+': go('/?add=1', '+'),
        },
    { fallback: true },
  );

  function openMenu(id: string, trigger: HTMLElement, point?: { x: number; y: number }) {
    const course = courses?.find((entry) => entry.id === id);
    if (!course) return;
    const box = trigger.closest('li')!.getBoundingClientRect();
    setMenu({ course, trigger, position: point ?? { x: box.left + 12, y: box.bottom } });
  }

  return (
    <nav ref={nav} aria-label="Courses" className="today-sidebar" data-drawer={drawer || undefined}>
      <AppLink
        to="/analytics"
        className="today-row"
        data-current={pathname === '/analytics' || undefined}
        aria-current={pathname === '/analytics' ? 'page' : undefined}
        aria-label="All courses’ progress"
      >
        {pathname === '/analytics' && place}
        <h2>Today</h2>
        {today && today.rows.length > 0 && (
          <span>{today.minutes ? `${today.minutes} min` : today.studied ? 'Done' : ''}</span>
        )}
      </AppLink>
      <ul className="scroll-edge-fade">
        {today?.rows.map((row) => {
          const current = row.id === openCourse;
          const handlers = contextMenuHandlers(() => () => {
            const trigger = document.activeElement;
            if (trigger instanceof HTMLElement) openMenu(row.id, trigger);
          });
          return (
            <li
              key={row.id}
              className="today-course"
              data-current={current || undefined}
              onKeyDown={handlers.onKeyDown}
              onContextMenu={(event) => {
                if (window.getSelection()?.toString()) return;
                event.preventDefault();
                const link = event.currentTarget.querySelector('a');
                if (!link) return;
                // Keyboards report no point, so the menu opens under the row.
                openMenu(
                  row.id,
                  link,
                  event.clientX || event.clientY
                    ? { x: event.clientX, y: event.clientY }
                    : undefined,
                );
              }}
            >
              {current && place}
              {renaming === row.id ? (
                <NameInput
                  name={row.name}
                  label="Course name"
                  onSave={(name) =>
                    import('../../db/courseRepository').then(({ updateCourse }) =>
                      updateCourse(row.id, { name }),
                    )
                  }
                  onDone={(keyboard) => {
                    setRenaming(null);
                    if (keyboard) focusRow.current = row.id;
                  }}
                />
              ) : (
                <AppLink
                  ref={(link: HTMLAnchorElement | null) => {
                    if (!link || focusRow.current !== row.id) return;
                    focusRow.current = null;
                    link.focus();
                  }}
                  to={`/course/${row.id}/${onProgress ? 'analytics' : 'study'}`}
                  className="today-name"
                  aria-current={current ? 'page' : undefined}
                  aria-label={row.due ? `${row.name}, ${row.due} due` : row.name}
                  aria-haspopup="menu"
                >
                  <span>{row.name}</span>
                </AppLink>
              )}
              {renaming === row.id ? null : row.hasPendingUpdate ? (
                <AppLink
                  to={`/course/${row.id}/updates`}
                  className="today-update"
                  aria-label={`Update ${row.name}`}
                >
                  Update
                </AppLink>
              ) : (
                <span />
              )}
              <span aria-hidden="true" hidden={renaming === row.id}>
                {settings.showDueCounts && row.due > 0 ? row.due : null}
              </span>
              {!settings.compactMode && row.bars.length > 0 && (
                <CardStrip courseId={row.id} bars={row.bars} hue={colours.get(row.id)} />
              )}
            </li>
          );
        })}
      </ul>
      {today && (
        <AppLink
          to="/?add=1"
          className="today-add"
          data-current={adding || undefined}
          aria-current={adding ? 'page' : undefined}
        >
          {adding && place}
          <PlusIcon width={18} height={18} aria-hidden="true" />
          <span>Add course</span>
        </AppLink>
      )}
      <Suspense fallback={null}>
        <SyncStatus />
      </Suspense>
      <div className="today-foot">
        <button type="button" className="today-search" aria-haspopup="dialog" onClick={onSearch}>
          <SearchIcon width={18} height={18} aria-hidden="true" />
          Search
          <kbd aria-hidden="true">/</kbd>
        </button>
        <AppLink
          to="/settings"
          className="today-settings"
          data-current={pathname === '/settings' || undefined}
          aria-current={pathname === '/settings' ? 'page' : undefined}
          aria-label="Settings"
        >
          {pathname === '/settings' && place}
          <SettingsIcon width={20} height={20} aria-hidden="true" />
        </AppLink>
      </div>

      {menu && (
        <CourseContextMenu
          {...menu}
          onClose={(restoreFocus = true) => {
            setMenu(null);
            if (restoreFocus) menu.trigger.focus();
          }}
          onRename={
            canEditLessons(menu.course)
              ? () => {
                  setMenu(null);
                  setRenaming(menu.course.id);
                }
              : undefined
          }
          onSettings={() => {
            setMenu(null);
            void navigate(`/course/${menu.course.id}/settings`);
          }}
          onArchive={() => {
            setMenu(null);
            setArchiving({ course: menu.course, trigger: menu.trigger });
          }}
        />
      )}
      <AnimatePresence>
        {archiving && (
          <ArchiveCourseDialog
            key="archive"
            course={archiving.course}
            onClose={() => {
              setArchiving(null);
              archiving.trigger.focus();
            }}
            onArchived={() => {
              const { course } = archiving;
              setArchiving(null);
              // Its row is about to go, so focus rests at the top of the list.
              nav.current?.querySelector('a')?.focus();
              notify(`${course.name} archived`, 'positive', {
                actionLabel: 'Undo',
                onAction: () => {
                  void import('../../db/courseRepository')
                    .then(({ updateCourse }) => updateCourse(course.id, { archived: false }))
                    .then(() => notify(`${course.name} restored`, 'positive'))
                    .catch(() => notify(`Could not restore ${course.name}`, 'negative'));
                },
              });
            }}
          />
        )}
      </AnimatePresence>
    </nav>
  );
}
