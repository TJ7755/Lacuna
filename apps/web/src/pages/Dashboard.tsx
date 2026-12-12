import { Button } from '../components/ui/Button';
import { PAGE_FRAME } from '../components/course/coursePageLayout';
import { usePageShortcuts } from '../hooks/usePageShortcuts';
import { PageLoading, PageLoadingBoundary } from '../components/ui/PageLoadingBoundary';
import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useNavigation } from 'react-router-dom';
import { AnimatePresence, m as motion } from 'motion/react';
import { useCourseDashboardData, usePendingUpdateCourseIds } from '../state/useCourseData';
import { claimRouteImportFailure } from '../pwa/routeImportFailures';
import { forecastStatus } from '../components/dashboard/forecastStatus';
import type { ForecastLine } from '../components/dashboard/ForecastChart';
import { useForecastChart } from '../components/dashboard/useForecastChart';
import { WeekPanel } from '../components/dashboard/WeekPanel';
import {
  leadStudyRow,
  queueState,
  TodayQueue,
  type QueueRow,
} from '../components/dashboard/TodayQueue';
import { useStudySheet } from '../components/learn/StudySheetContext';
import { StudyDrawing } from '../components/ui/StudyDrawing';
import { CardsIcon, ClockIcon } from '../components/ui/icons';
import { CountUp } from '../components/ui/Celebration';
import { MOTION_DURATION, MOTION_EASING } from '../components/ui/motion';
import { NewCourseControl } from '../components/course/NewCourseControl';
import { ImportControl } from '../components/import/ImportControl';
import { useMotionSpeed, speedMultiplier } from '../state/motionSpeed';
import { urgencyOrder } from '../state/dashboardForecasts';
import { forecastWindow, useForecastRange } from '../state/forecastRange';
import { useDashboardForecastHistories } from '../state/useData';
import { weekSummary } from '../state/weekSummary';
import { useToast } from '../components/ui/Toast';
import { finishOnboarding, onboardingPending } from '../onboarding/onboardingState';
import { listShareImports } from '../shareLinks/linkStore';
import {
  CourseContextMenu,
  ArchiveCourseDialog,
  type ArchiveTarget,
  type CourseMenuState,
} from '../components/dashboard/CourseActions';

const SyncStatus = lazy(() =>
  import('../components/dashboard/SyncStatus')
    .then(({ SyncStatus }) => ({ default: SyncStatus }))
    .catch((error) => {
      claimRouteImportFailure(error);
      return { default: () => null };
    }),
);

export function Dashboard() {
  const frame = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const archiveFocus = useRef<{ courseId: string; index: number } | null>(null);
  const data = useCourseDashboardData();
  const courses = data?.courses;
  const summaries = data?.summaries;
  const stats = data?.stats;
  const pendingUpdateIds = usePendingUpdateCourseIds();
  const navigate = useNavigate();
  const { openStudySheet } = useStudySheet();
  const location = useLocation();
  const navigation = useNavigation();
  const destination = navigation.location?.pathname ?? location.pathname;
  const importing = new URLSearchParams(location.search).has('import');
  const [creatingCourse, setCreatingCourse] = useState(false);
  useEffect(() => {
    if (location.state?.createCourse) {
      setCreatingCourse(true);
      void navigate('/', { replace: true, state: null });
    }
  }, [location.state, navigate]);
  // A retained source or exiting Today is not an arrival: first-run navigation may
  // still be opening onboarding, whose chosen target must survive that hand-off.
  useEffect(() => {
    if (location.pathname === '/' && destination === '/' && onboardingPending()) {
      finishOnboarding();
    }
  }, [location.pathname, destination]);
  const { notify } = useToast();
  const [hoveredCourse, setHoveredCourse] = useState<string | null>(null);
  const [focusedCourse, setFocusedCourse] = useState<string | null>(null);
  const [courseMenu, setCourseMenu] = useState<CourseMenuState | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<ArchiveTarget | null>(null);
  const [motionSpeed] = useMotionSpeed();
  const m = speedMultiplier(motionSpeed);

  // Only libraries with share-linked courses need the relay polling runtime.
  // Poll failures can retry on the next dashboard visit.
  useEffect(() => {
    if (listShareImports().length === 0 || navigator.onLine === false) return;
    let cancelled = false;
    void import('../shareLinks/polling')
      .then(({ pollShareUpdates }) => {
        if (!cancelled) void pollShareUpdates();
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Archived courses are hidden from the dashboard.
  const activeCourses = useMemo(() => courses?.filter((c) => !c.archived), [courses]);

  // Forecasts come with the shared course data, cached per course.
  const forecasts = data?.forecasts;

  const today = stats?.forecast[0];
  const rows = useMemo<QueueRow[] | undefined>(() => {
    if (!activeCourses) return undefined;
    const unordered = activeCourses.map((course) => {
      const forecast = forecasts?.[course.id];
      const summary = summaries?.[course.id];
      const due = summary?.eligible ?? 0;
      const slice = today?.byDeck.find((entry) => entry.sourceId === course.id);
      const pending = pendingUpdateIds?.has(course.id) ?? false;
      return {
        id: course.id,
        name: course.name,
        examDate: course.examDate,
        status: forecast ? forecastStatus(forecast) : course.examDate ? 'ahead' : 'steady',
        state: queueState(summary),
        due,
        learning:
          due === 0 && summary?.unreviewed && summary.completedLessonCount < summary.lessonCount
            ? 'New learning'
            : 'Practice available',
        minutes: slice ? (slice.minutes / Math.max(1, slice.dueCount + slice.newCount)) * due : 0,
        href: pending ? `/course/${course.id}/updates` : `/course/${course.id}`,
        hasPendingUpdate: pending,
      } satisfies QueueRow & { examDate?: number };
    });
    return urgencyOrder(unordered, Date.now());
  }, [activeCourses, forecasts, today, summaries, pendingUpdateIds]);

  const reviewActivity = data?.reviewActivity;
  const week = useMemo(
    () =>
      reviewActivity ? weekSummary([...reviewActivity.values()].flat(), Date.now()) : undefined,
    [reviewActivity],
  );

  // The chart traces each forecast back over the chosen window, which needs graded
  // review history; navigation's shared data carries only review timestamps.
  const [forecastRange] = useForecastRange();
  const chartWindow = forecastWindow(forecastRange);
  const histories = useDashboardForecastHistories(data, chartWindow.past);
  const lines = useMemo<ForecastLine[]>(
    () =>
      (rows ?? []).flatMap((row) => {
        const forecast = forecasts?.[row.id];
        const history = histories?.[row.id];
        return forecast && history
          ? [{ id: row.id, name: row.name, status: row.status, forecast, history }]
          : [];
      }),
    [rows, forecasts, histories],
  );

  // The chart waits on review history anyway, so it loads alongside it rather than at start-up.
  const anyForecast =
    rows?.some((row) => forecasts?.[row.id] && (summaries?.[row.id]?.cardCount ?? 0) > 0) ?? false;
  const {
    Chart: ForecastChart,
    failed: chartFailed,
    retry: retryChart,
    reloadRequired,
  } = useForecastChart(anyForecast);
  const showForecast = anyForecast || (week?.reviewed ?? 0) > 0;

  useLayoutEffect(() => {
    const pending = archiveFocus.current;
    if (!pending || archiveTarget || !rows || rows.some((row) => row.id === pending.courseId))
      return;
    archiveFocus.current = null;
    const active = document.activeElement;
    // Preserve focus if another action was chosen whilst the archive was pending.
    if (active && active !== document.body && !active.closest('[data-course-archive-dialog]'))
      return;
    const next = rows[Math.min(pending.index, rows.length - 1)];
    const target = next
      ? Array.from(
          frame.current?.querySelectorAll<HTMLButtonElement>('[data-course-menu-trigger]') ?? [],
        ).find((button) => button.dataset.courseMenuTrigger === next.id)
      : heading.current;
    target?.focus();
  }, [archiveTarget, rows]);

  // S opens the same course as the leading Study button, never one with no work.
  const leadCourseId = rows ? leadStudyRow(rows)?.id : undefined;
  usePageShortcuts({
    s: leadCourseId ? () => openStudySheet(leadCourseId) : undefined,
  });

  const totalCards = rows?.reduce((sum, row) => sum + row.due, 0) ?? 0;
  // A non-empty queue never reads as zero minutes.
  const totalMinutes = Math.max(
    totalCards > 0 ? 1 : 0,
    Math.round(rows?.reduce((sum, row) => sum + row.minutes, 0) ?? 0),
  );

  const emptyToday = rows?.length === 0;

  return (
    <div ref={frame} className={`${PAGE_FRAME} flex flex-col py-6 sm:py-10`}>
      <div
        className={`flex flex-wrap items-center gap-x-4 gap-y-3 text-ink-soft sm:gap-x-6 ${emptyToday ? 'order-2 mx-auto' : 'mb-5 sm:mb-6'}`}
      >
        <h1
          ref={heading}
          tabIndex={-1}
          className={
            rows?.length
              ? 'font-display text-3xl font-semibold tracking-tight text-ink max-md:sr-only'
              : 'sr-only focus-visible:shadow-none'
          }
        >
          Today
        </h1>
        {rows && rows.length > 1 && (
          <p
            className="flex items-center gap-4 sm:gap-6"
            aria-label={`Today: ${totalCards} ${totalCards === 1 ? 'review' : 'reviews'} due${totalCards > 0 ? `, about ${totalMinutes} ${totalMinutes === 1 ? 'minute' : 'minutes'}` : ''}`}
          >
            <span className="inline-flex items-center gap-2" aria-hidden="true">
              <CardsIcon width={20} height={20} className="max-sm:hidden" />
              <strong className="font-display text-xl font-semibold tracking-tight text-ink tabular-nums sm:text-2xl">
                <CountUp value={totalCards} multiplier={m} />
              </strong>
              {totalCards === 1 ? 'review' : 'reviews'} due
            </span>
            {totalCards > 0 && (
              <span className="inline-flex items-center gap-2" aria-hidden="true">
                <ClockIcon width={20} height={20} className="max-sm:hidden" />
                <strong className="font-display text-xl font-semibold tracking-tight text-ink tabular-nums sm:text-2xl">
                  <CountUp value={totalMinutes} multiplier={m} />
                </strong>
                min
              </span>
            )}
          </p>
        )}
        <Suspense fallback={null}>
          <SyncStatus />
        </Suspense>
        <div
          className={`${emptyToday ? '' : 'ml-auto'} flex max-w-full shrink-0 flex-wrap justify-end gap-2`}
        >
          <div inert={importing} style={{ visibility: importing ? 'hidden' : undefined }}>
            <NewCourseControl
              prominent={rows?.length === 0}
              open={creatingCourse && !importing}
              onOpenChange={setCreatingCourse}
            />
          </div>
          <ImportControl onOpen={() => setCreatingCourse(false)} />
        </div>
      </div>

      <PageLoadingBoundary className={emptyToday ? 'order-1' : undefined}>
        {!rows ? (
          <PageLoading />
        ) : rows.length === 0 ? (
          <EmptyState
            hasArchivedCourses={courses?.some((course) => course.archived) ?? false}
            multiplier={m}
          />
        ) : (
          <div className="today-content flex flex-col gap-6">
            <TodayQueue
              rows={rows}
              onHoverCourse={setHoveredCourse}
              onFocusCourse={(id) => {
                setFocusedCourse(id);
                if (id) setHoveredCourse(null);
              }}
              openMenuId={courseMenu?.course.id}
              multiplier={m}
              onStudy={(id) => openStudySheet(id)}
              onMenu={(id, position, trigger) => {
                const course = activeCourses?.find((entry) => entry.id === id);
                if (!course) return;
                setArchiveTarget(null);
                setCourseMenu({ course, position, trigger });
              }}
            />
            {showForecast && (
              <section aria-label="Forecast and this week" className="today-details grid gap-5">
                <div className="today-forecast min-w-0 rounded-3xl bg-surface p-5 card-surface">
                  {ForecastChart && lines.length > 0 ? (
                    <ForecastChart
                      lines={lines}
                      queueCourse={hoveredCourse ?? focusedCourse}
                      now={Date.now()}
                      past={chartWindow.past}
                      future={chartWindow.future}
                      multiplier={m}
                    />
                  ) : (
                    <div className="flex min-h-36 flex-col items-start justify-center gap-3">
                      <p
                        role={chartFailed ? 'alert' : 'status'}
                        className={`text-sm text-ink-soft ${!chartFailed && !(histories !== undefined && lines.length === 0) ? 'opacity-0' : ''}`}
                      >
                        {chartFailed
                          ? 'Could not load forecast.'
                          : histories !== undefined && lines.length === 0
                            ? 'No cards to forecast.'
                            : 'Loading forecast…'}
                      </p>
                      {chartFailed && (
                        <Button size="sm" onClick={retryChart}>
                          {reloadRequired ? 'Reload' : 'Retry'}
                        </Button>
                      )}
                    </div>
                  )}
                </div>
                {week && stats && <WeekPanel week={week} streak={stats.streak} multiplier={m} />}
              </section>
            )}
          </div>
        )}
      </PageLoadingBoundary>

      {courseMenu && (
        <CourseContextMenu
          {...courseMenu}
          onClose={(restoreFocus = true) => {
            setCourseMenu(null);
            if (restoreFocus) courseMenu.trigger.focus();
          }}
          onArchive={() => {
            setCourseMenu(null);
            setArchiveTarget({ course: courseMenu.course, trigger: courseMenu.trigger });
          }}
        />
      )}

      <AnimatePresence>
        {archiveTarget && (
          <ArchiveCourseDialog
            key="archive"
            course={archiveTarget.course}
            onClose={() => {
              setArchiveTarget(null);
              archiveTarget.trigger.focus();
            }}
            onArchived={() => {
              archiveFocus.current = {
                courseId: archiveTarget.course.id,
                index: Math.max(
                  0,
                  rows?.findIndex((row) => row.id === archiveTarget.course.id) ?? 0,
                ),
              };
              setArchiveTarget(null);
              notify(`${archiveTarget.course.name} archived`, 'positive', {
                actionLabel: 'Undo',
                onAction: () => {
                  void import('../db/courseRepository')
                    .then(({ updateCourse }) =>
                      updateCourse(archiveTarget.course.id, { archived: false }),
                    )
                    .then(() => notify(`${archiveTarget.course.name} restored`, 'positive'))
                    .catch(() =>
                      notify(`Could not restore ${archiveTarget.course.name}`, 'negative'),
                    );
                },
              });
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function EmptyState({
  hasArchivedCourses,
  multiplier,
}: {
  hasArchivedCourses: boolean;
  multiplier: number;
}) {
  return (
    <motion.div
      initial={false}
      animate={{ opacity: 1 }}
      transition={{ duration: MOTION_DURATION.local * multiplier, ease: MOTION_EASING.standard }}
      className="today-empty-state relative flex flex-col items-center justify-center px-4 text-center"
    >
      <div className="relative flex flex-col items-center">
        <StudyDrawing kind="course" className="mb-7 h-28 w-28" />
        <h2 className="mb-2 font-display text-2xl">
          {hasArchivedCourses ? 'No active courses' : 'No courses yet'}
        </h2>
        <p className="mb-6 max-w-sm text-ink-soft">
          {hasArchivedCourses
            ? 'Restore a course from Archived or start another one.'
            : 'Start a course to organise your lessons and cards.'}
        </p>
      </div>
    </motion.div>
  );
}
