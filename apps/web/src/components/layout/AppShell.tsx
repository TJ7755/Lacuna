import { WebLink } from '../ui/WebLink';
import { ModalBackdrop } from '../ui/ModalBackdrop';
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type ComponentType,
} from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate, useOutlet } from 'react-router-dom';
import { AnimatePresence, m as motion, useIsPresent } from 'motion/react';
import { ShellCourseDataProvider } from '../../state/ShellCourseData';
import {
  CourseNavigationDataProvider,
  useNavigationCourses,
} from '../../state/CourseNavigationData';
import { scheduleIdlePrefetch } from '../../routes/idlePrefetch';
import { useIdleRoutePrefetch } from '../../routes/useIdleRoutePrefetch';
import { TodaySidebar } from './TodaySidebar';
import { ImmersiveContext } from '../../state/immersive';
import { Titlebar } from './Titlebar';
import { useScrollMemory } from './scrollMemory';
import { RouteTransitions } from './RouteTransitions';
import { ErrorBoundary } from './ErrorBoundary';
import { OverlayLoadBoundary } from './OverlayLoadBoundary';
import { QuickSearchPending } from './QuickSearchPending';
import { StudySheetProvider, useStudySheetState } from '../learn/StudySheetContext';
import { CourseSectionBar } from '../course/CourseSectionBar';
import { courseIdFromPath, drawsOwnColumn, ownsPageFrame } from '../course/courseSections';
import { cn } from '../ui/cn';
import { useCourseSectionSwipe } from '../course/useCourseSectionSwipe';
import { LacunaIcon } from '../ui/icons';
import { expandingActionSpring, scaledSpring } from '../ui/motion';
import { useMotionSpeed, speedMultiplier } from '../../state/motionSpeed';
import { consumeLandingArrival } from './LandingTransition';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { useVisibleViewport } from './useVisibleViewport';
import { useMobileNavigationSwipe } from './useMobileNavigationSwipe';
import { FinalExamLifecycleController } from '../course/FinalExamLifecycleController';
import { listShareImports } from '../../shareLinks/linkStore';
import { keyMatches, loadBindings } from '../../state/shortcutBindings';

/**
 * A lazy overlay that can be warmed. Once warm, it resolves synchronously, so opening it
 * never shows the fallback.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- as React.lazy itself accepts
function warmable<T extends ComponentType<any>>(load: () => Promise<T>) {
  let warm: T | undefined;
  const warmUp = () => load().then((component) => (warm = component));
  const Overlay = lazy(() => {
    const component = warm;
    if (!component) return warmUp().then((loaded) => ({ default: loaded }));
    const ready = {
      then: (resolve: (module: { default: T }) => void) => resolve({ default: component }),
    };
    return ready as unknown as Promise<{ default: T }>;
  });
  return [Overlay, warmUp] as const;
}

const [CommandPalette, loadCommandPalette] = warmable(() =>
  import('../search/CommandPalette').then((module) => module.CommandPalette),
);
const [StudySheet, loadStudySheet] = warmable(() =>
  import('../learn/StudySheet').then((module) => module.StudySheet),
);
const KeyHints = lazy(() =>
  import('../ui/KeyHints').then(({ KeyHints }) => ({ default: KeyHints })),
);

const DESKTOP_QUERY = '(min-width: 1024px)';

export function AppShell() {
  const { pathname } = useLocation();
  const [motionSpeed] = useMotionSpeed();
  const m = speedMultiplier(motionSpeed);
  const [immersiveRequests, setImmersiveRequests] = useState(0);
  const immersive = immersiveRequests > 0;
  const askImmersive = useCallback(() => {
    setImmersiveRequests((count) => count + 1);
    return () => setImmersiveRequests((count) => count - 1);
  }, []);
  return (
    <CourseNavigationDataProvider paused={immersive}>
      <ShellCourseDataProvider
        includeDashboard={pathname === '/analytics'}
        paused={immersive}
        deferMs={immersive && m > 0 ? Math.round(380 * m) : 0}
      >
        <AppShellLayout immersive={immersive} askImmersive={askImmersive} />
      </ShellCourseDataProvider>
    </CourseNavigationDataProvider>
  );
}

function AppShellLayout({
  immersive,
  askImmersive,
}: {
  immersive: boolean;
  askImmersive: () => () => void;
}) {
  useVisibleViewport();
  const [floatingWindowControls] = useState(
    () => !!window.electronAPI?.isElectron && window.electronAPI.platform !== 'darwin',
  );
  const navigationCourses = useNavigationCourses();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [hintsOpen, setHintsOpen] = useState(false);
  const [hintsLoaded, setHintsLoaded] = useState(false);
  const location = useLocation();
  useIdleRoutePrefetch(
    location.pathname === '/'
      ? (navigationCourses ?? [])
          .filter((course) => !course.archived)
          .slice(0, 1)
          .map((course) => `/course/${course.id}/study`)
      : [],
  );
  // Warm search and the other ways to study so a first press opens them, not a loading label.
  useEffect(
    () =>
      scheduleIdlePrefetch(['search', 'study'], (overlay) => {
        void (overlay === 'search' ? loadCommandPalette() : loadStudySheet()).catch(() => {
          // Speculative failures leave the overlay's own load free to retry.
        });
      }),
    [],
  );
  const navigate = useNavigate();
  const outlet = useOutlet();
  const mainRef = useRef<HTMLElement>(null);
  const appContentRef = useRef<HTMLDivElement>(null);
  const titlebarRef = useRef<HTMLDivElement>(null);
  const bottomNavRef = useRef<HTMLDivElement>(null);
  const shellBodyRef = useRef<HTMLDivElement>(null);
  const mobileTriggerRef = useRef<HTMLButtonElement>(null);
  const mobileWasOpenRef = useRef(false);
  const paletteReturnFocusRef = useRef<HTMLElement | null>(null);
  const mobileDrawerRef = useFocusTrap(mobileOpen, {
    autoFocusSelector: '[data-mobile-close]',
    returnFocus: false,
  });
  const [motionSpeed] = useMotionSpeed();
  const m = speedMultiplier(motionSpeed);
  const motionEnabled = m > 0;
  const [arrivedFromLanding] = useState(() => consumeLandingArrival());
  const { onPointerDown, onPointerMove, onPointerUp, onPointerCancel, sectionDirection } =
    useCourseSectionSwipe();
  // Courses that follow a share link check it for updates; each link limits how often.
  const home = location.pathname === '/';
  useEffect(() => {
    if (listShareImports().length === 0 || navigator.onLine === false) return;
    void import('../../shareLinks/polling')
      .then(({ pollShareUpdates }) => pollShareUpdates())
      .catch(() => {
        // The next visit tries again.
      });
  }, [home]);
  // The section bar only exists inside a course, so only those pages need to clear it.
  const inCourse = courseIdFromPath(location.pathname) !== null;
  const framed = ownsPageFrame(location.pathname) || drawsOwnColumn(location.pathname);
  const studySheet = useStudySheetState();
  const mobileNavigationSwipe = useMobileNavigationSwipe({
    enabled: !mobileOpen && !paletteOpen && !hintsOpen && !studySheet.sheet,
    onOpen: () => setMobileOpen(true),
  });

  // The list is always on show from here up, so a drawer left open has no purpose.
  useEffect(() => {
    const query = window.matchMedia?.(DESKTOP_QUERY);
    if (!query) return;
    const onChange = () => {
      if (query.matches) setMobileOpen(false);
    };
    onChange();
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  // New pages start at the top; returning to a page puts it back where it was left.
  useScrollMemory(mainRef);

  useEffect(
    () =>
      window.electronAPI?.onMenuCommand?.((command) => {
        if (command === 'help') void navigate('/help');
        else if (command === 'settings') void navigate('/settings');
        else {
          setHintsLoaded(true);
          setHintsOpen(true);
        }
      }),
    [navigate],
  );

  // Close the mobile drawer whenever the route changes.
  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  // Keep the page behind either modal surface out of both keyboard navigation and
  // the accessibility tree until the overlay closes. The course section bar is a
  // sibling of the shell body, so it must be included explicitly rather than relying
  // on the body region's inert attribute.
  useEffect(() => {
    const background = [
      titlebarRef.current,
      bottomNavRef.current,
      ...(paletteOpen ? [shellBodyRef.current] : mobileOpen ? [appContentRef.current] : []),
    ].filter((element): element is HTMLDivElement => element !== null);
    if (!mobileOpen && !paletteOpen) return;
    background.forEach((element) => element.setAttribute('inert', ''));
    return () => background.forEach((element) => element.removeAttribute('inert'));
  }, [mobileOpen, paletteOpen]);

  // Restore focus after the inert attribute has been removed. Returning it from
  // the trap cleanup is too early: browsers correctly refuse to focus an inert
  // trigger.
  useEffect(() => {
    if (mobileWasOpenRef.current && !mobileOpen && !paletteOpen) {
      mobileTriggerRef.current?.focus();
    }
    mobileWasOpenRef.current = mobileOpen;
  }, [mobileOpen, paletteOpen]);

  const openPalette = useCallback(() => {
    paletteReturnFocusRef.current = mobileOpen
      ? mobileTriggerRef.current
      : document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    setMobileOpen(false);
    setPaletteOpen(true);
  }, [mobileOpen]);

  const showShortcuts = useCallback(() => {
    setHintsLoaded(true);
    setHintsOpen(true);
  }, []);

  // Global shortcuts: Ctrl/Cmd+K and / (quick search), configured help key.
  // Single-key shortcuts stay inert while typing so they never hijack a text field.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (!paletteOpen) openPalette();
        else {
          setPaletteOpen(false);
          requestAnimationFrame(() => paletteReturnFocusRef.current?.focus());
        }
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const el = e.target as HTMLElement | null;
      if (
        el &&
        (el.tagName === 'INPUT' ||
          el.tagName === 'TEXTAREA' ||
          el.tagName === 'SELECT' ||
          el.isContentEditable)
      )
        return;
      if (keyMatches(e, loadBindings().help)) {
        e.preventDefault();
        setHintsLoaded(true);
        setHintsOpen((v) => !v);
      } else if (e.key === '/') {
        e.preventDefault();
        openPalette();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openPalette, paletteOpen]);

  return (
    // Arriving from the landing page's Get Started transition, the shell
    // settles up from slightly under scale while the accent cover lifts.
    // Skip the scale entirely otherwise — a standing transform here would pin
    // every `position: fixed` descendant to this wrapper.
    <motion.div
      initial={arrivedFromLanding && motionEnabled ? { scale: 0.975 } : false}
      animate={arrivedFromLanding && motionEnabled ? { scale: 1 } : undefined}
      transition={{ type: 'spring', duration: 0.32 * m, bounce: 0 }}
      className="app-shell relative flex overflow-hidden flex-col"
    >
      {/* First stop for keyboard users: past the sidebar's courses to the page itself. */}
      <WebLink
        href="#main-content"
        className="skip-link"
        onClick={(event) => {
          // Hash routing owns the URL fragment, so move focus rather than navigate.
          event.preventDefault();
          const main = mainRef.current!;
          main.tabIndex = -1;
          main.focus();
        }}
      >
        Skip to content
      </WebLink>
      <div ref={titlebarRef} className="shrink-0">
        <Titlebar />
      </div>
      <div ref={shellBodyRef} className="relative flex flex-1 overflow-hidden">
        {/* The list of courses, put away while a session is under way. */}
        <motion.div
          className="absolute inset-y-0 left-0 z-10 hidden lg:block"
          initial={false}
          animate={{ x: immersive ? '-100%' : 0 }}
          transition={expandingActionSpring(m)}
          inert={immersive || mobileOpen}
          aria-hidden={immersive || mobileOpen || undefined}
        >
          <TodaySidebar onSearch={openPalette} />
        </motion.div>

        {/* Mobile drawer */}
        <AnimatePresence>
          {mobileOpen && (
            <MobileDrawerPresence className="fixed inset-0 z-40">
              <motion.div
                className="absolute inset-0"
                initial={motionEnabled ? { opacity: 0 } : false}
                animate={{ opacity: 1 }}
                exit={motionEnabled ? { opacity: 0 } : undefined}
                transition={{ duration: 0.18 * m, ease: [0.16, 1, 0.3, 1] }}
              >
                <ModalBackdrop onClick={() => setMobileOpen(false)} />
              </motion.div>
              <motion.div
                ref={mobileDrawerRef}
                className="absolute inset-y-0 left-0 w-full md:w-[264px]"
                initial={motionEnabled ? { x: '-100%' } : false}
                animate={{ x: 0 }}
                exit={motionEnabled ? { x: '-100%' } : undefined}
                transition={scaledSpring(m, 260, 30)}
                role="dialog"
                aria-modal="true"
                aria-label="Navigation"
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    setMobileOpen(false);
                  }
                }}
                // The page already open is a place to go back to as well.
                onClick={(event) => {
                  if ((event.target as Element).closest('a')) setMobileOpen(false);
                }}
              >
                <button
                  type="button"
                  data-mobile-close
                  onClick={() => setMobileOpen(false)}
                  aria-label="Close navigation"
                  title="Close navigation (Esc)"
                  className="absolute left-[calc(8px+env(safe-area-inset-left))] top-[calc(14px+env(safe-area-inset-top))] z-30 flex h-11 w-11 items-center justify-center rounded-full text-ink transition-colors hover:bg-ink/5 active:bg-ink/10"
                >
                  <ListBars />
                </button>
                <TodaySidebar onSearch={openPalette} drawer />
              </motion.div>
            </MobileDrawerPresence>
          )}
        </AnimatePresence>

        <div
          ref={appContentRef}
          aria-hidden={mobileOpen || undefined}
          // Clear the floating desktop controls without pushing the sidebar down.
          className={cn(
            'relative flex min-w-0 flex-1 flex-col',
            // A page with its own column stays put when the list goes.
            framed && 'pt-[env(safe-area-inset-top)]',
            !framed && 'lg:pl-[calc(264px+env(safe-area-inset-left))]',
            floatingWindowControls && 'pt-8',
          )}
          style={{ touchAction: 'pan-y pinch-zoom' }}
          {...mobileNavigationSwipe}
        >
          {/* Mobile top bar */}
          <div
            hidden={immersive}
            className={cn(
              'lg:hidden',
              framed
                ? 'mobile-menu-trigger absolute left-[calc(8px+env(safe-area-inset-left))] top-[calc(14px+env(safe-area-inset-top))] z-10'
                : 'flex items-center gap-2 bg-paper pb-1 pt-[max(0.5rem,env(safe-area-inset-top))] pl-[max(0.5rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]',
              immersive && 'hidden',
            )}
          >
            <button
              ref={mobileTriggerRef}
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
              className="flex h-11 w-11 items-center justify-center rounded-full text-ink transition-colors hover:bg-ink/5 active:bg-ink/10"
            >
              <ListBars />
            </button>
            {!framed && (
              <span className="flex items-center gap-2 font-brand text-lg font-medium leading-none tracking-tight">
                <LacunaIcon
                  data-testid="mobile-brand-mark"
                  aria-hidden="true"
                  className="h-[18px] w-[18px] shrink-0"
                />
                <span>Lacuna</span>
              </span>
            )}
          </div>

          <main
            ref={mainRef}
            id="main-content"
            // Bottom padding clears the mobile navigation bar, which is fixed and would
            // otherwise cover the last of the page's content.
            className={cn(
              'min-w-0 flex-1 overflow-y-auto overscroll-y-none outline-none',
              'pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] lg:pl-0',
              inCourse && !framed && 'pb-[calc(4.5rem+env(safe-area-inset-bottom))] sm:pb-0',
            )}
            style={{ touchAction: 'pan-y pinch-zoom' }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerCancel}
          >
            <ErrorBoundary label="this page">
              <StudySheetProvider value={studySheet.value}>
                <ImmersiveContext.Provider value={askImmersive}>
                  <RouteTransitions
                    pathname={location.pathname}
                    direction={sectionDirection}
                    multiplier={m}
                  >
                    {outlet}
                  </RouteTransitions>
                </ImmersiveContext.Provider>
              </StudySheetProvider>
            </ErrorBoundary>
          </main>
        </div>
      </div>
      <div ref={bottomNavRef}>
        {!framed && <CourseSectionBar />}
        <AnimatePresence>
          {studySheet.sheet && (
            <OverlayLoadBoundary label="Study options" onClose={studySheet.close}>
              <Suspense
                fallback={
                  <StudyPending anchor={studySheet.sheet.anchor} onClose={studySheet.close} />
                }
              >
                <StudySheet {...studySheet.sheet} onClose={studySheet.close} />
              </Suspense>
            </OverlayLoadBoundary>
          )}
        </AnimatePresence>
      </div>
      {paletteOpen && (
        <OverlayLoadBoundary label="Quick search" onClose={() => setPaletteOpen(false)}>
          <Suspense
            fallback={
              <QuickSearchPending
                onClose={() => setPaletteOpen(false)}
                returnFocusTarget={paletteReturnFocusRef}
              />
            }
          >
            <CommandPalette
              open={paletteOpen}
              onClose={() => setPaletteOpen(false)}
              onShortcuts={showShortcuts}
              returnFocusTarget={paletteReturnFocusRef}
            />
          </Suspense>
        </OverlayLoadBoundary>
      )}
      <FinalExamLifecycleController />
      {hintsLoaded && (
        <OverlayLoadBoundary
          label="Keyboard shortcuts"
          open={hintsOpen}
          onClose={() => setHintsOpen(false)}
        >
          <Suspense fallback={null}>
            <KeyHints open={hintsOpen} onClose={() => setHintsOpen(false)} />
          </Suspense>
        </OverlayLoadBoundary>
      )}
    </motion.div>
  );
}

function ListBars() {
  return (
    <span className="list-bars" aria-hidden="true">
      <i />
      <i />
      <i />
    </span>
  );
}

function MobileDrawerPresence(props: ComponentProps<typeof motion.div>) {
  const present = useIsPresent();
  return <motion.div {...props} inert={!present} aria-hidden={!present || undefined} />;
}

function StudyPending({ anchor, onClose }: { anchor: HTMLElement; onClose: () => void }) {
  useLayoutEffect(() => {
    const position = anchor.style.position;
    if (getComputedStyle(anchor).position === 'static') anchor.style.position = 'relative';
    anchor.setAttribute('aria-busy', 'true');
    anchor.dataset.studyTrigger = '';
    const outside = (event: PointerEvent) => {
      if (!anchor.contains(event.target as Node)) onClose();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      onClose();
      anchor.focus({ preventScroll: true });
    };
    document.addEventListener('pointerdown', outside);
    window.addEventListener('keydown', escape);
    return () => {
      anchor.removeAttribute('aria-busy');
      delete anchor.dataset.studyTrigger;
      anchor.style.position = position;
      document.removeEventListener('pointerdown', outside);
      window.removeEventListener('keydown', escape);
    };
  }, [anchor, onClose]);
  return createPortal(
    <span role="status" aria-label="Loading study options" className="sr-only">
      Loading…
    </span>,
    anchor,
  );
}
