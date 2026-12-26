import Dexie from 'dexie';
import { useCourseDataClock } from './useExamClock';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { finalAssessmentForCourse, hydrateCourse } from '../db/assessmentMigration';
import { performanceForCards } from '../db/backingDecks';
import { readReviewActivity } from '../db/reviewActivityRead';
import { addDays, cardReviewTimestamps, type ReviewActivity } from '@lacuna/core/fsrs/heatmap';
import { startOfDay } from '@lacuna/core/utils/datetime';
import { db } from '../db/schema';
import { replacementLifecycle } from '../db/replacementLifecycle';
import type { Card, Course, CourseAssessment, Lesson, LessonCardLink } from '@lacuna/core/db/types';
import type { Concept } from '@lacuna/core/questions/types';
import {
  buildDeckSecondsMap,
  studyReviewStats,
  studyWorkloadForecast,
  type StudyStats,
} from '@lacuna/core/fsrs/stats';
import {
  computeCourseSummaries,
  withCourseSummaryCompletions,
  type CourseSummary,
} from './courseSummaries';
import { courseBars, type CourseBar } from './courseBars';
import { dashboardForecasts } from './dashboardForecasts';
import type { CourseForecast } from '@lacuna/core/fsrs/courseForecast';
import { courseColours } from '../course/colour';
import { lessonOrder } from '@lacuna/core/course/assessmentCoverage';

interface SidebarData {
  courses: Course[];
  lessons: Lesson[];
  summaries: Record<string, CourseSummary>;
  stats: StudyStats;
  /** Keep-to-schedule exam-day forecasts per active course, cached per course. */
  forecasts: Record<string, CourseForecast>;
  /** One bar per card already met, for each active course. */
  bars: Record<string, CourseBar[]>;
}

interface CourseDashboardData extends SidebarData {
  allCards: Card[];
  reviewActivity: ReviewActivity;
}

interface ShellProgressSnapshot {
  courses: Course[];
  lessons: Lesson[];
  cards: Card[];
  assessments: CourseAssessment[];
  activity: ReviewActivity;
  lessonLinks: LessonCardLink[];
  concepts: Concept[];
  hasAllLinksAndConcepts: boolean;
}

interface ShellCourseData {
  sidebar: SidebarData;
  dashboard?: CourseDashboardData;
  raw?: ShellProgressSnapshot;
}

// null means a missing owner; undefined is an owner's initial loading state.
const ShellCourseDataContext = createContext<ShellCourseData | undefined | null>(null);
const DashboardConsumerContext = createContext<(() => () => void) | null>(null);

const RETAINED_SHELL_TTL_MS = 5 * 60_000;
const BAR_CACHE_BUCKET_MS = 60_000;
let retainedShellData: { value: ShellCourseData; cachedAt: number } | undefined;
const courseBarsCache = new Map<string, { key: string; bars: CourseBar[] }>();

function clearRetainedShellData(): void {
  retainedShellData = undefined;
  courseBarsCache.clear();
}

/** Everything the bars are drawn from, so a change to any of it draws them again. */
function courseBarsCacheKey(
  course: Course,
  courseCards: readonly Card[],
  courseLessons: readonly Lesson[],
  courseAssessments: readonly CourseAssessment[],
  activity: ReviewActivity,
  now: number,
): string {
  let hash = 0;
  const mix = (value: number | null | undefined) => {
    // Timestamps outgrow 32 bits, so both halves count.
    const number = value ?? -1;
    hash = Math.imul(hash ^ (number | 0), 0x01000193);
    hash = Math.imul(hash ^ Math.floor(number / 0x100000000), 0x01000193);
  };
  for (const card of courseCards) {
    mix(card.updatedAt);
    mix(card.lastReviewed);
    mix(card.due);
    mix(card.buriedUntil);
    mix(card.state * 2 + (card.suspended ? 1 : 0));
    mix(card.due !== null && card.due <= now ? 1 : 0);
    const lessonId = card.primaryLessonId ?? '';
    for (let i = 0; i < lessonId.length; i += 1) mix(lessonId.charCodeAt(i));
    const timestamps = activity.get(card.id);
    mix(timestamps?.length);
    mix(timestamps?.at(-1));
  }
  return JSON.stringify([
    Math.floor(now / BAR_CACHE_BUCKET_MS),
    hash,
    courseCards.length,
    course,
    courseLessons.map(({ id, examDate, updatedAt, orderIndex }) => [
      id,
      examDate,
      updatedAt,
      orderIndex,
    ]),
    courseAssessments,
  ]);
}

db.on('close', clearRetainedShellData);
replacementLifecycle.register({
  invalidate: clearRetainedShellData,
  quiesce() {},
  clear: clearRetainedShellData,
});
Dexie.on('storagemutated', (changedParts) => {
  const coursesDeleted = changedParts[`idb://${db.name}/courses/:dels`] as
    { from?: unknown } | undefined;
  if (
    coursesDeleted &&
    (coursesDeleted.from === -Infinity || coursesDeleted.from === Dexie.minKey)
  ) {
    clearRetainedShellData();
  }
});

function readRetainedShellData(): ShellCourseData | undefined {
  if (!retainedShellData) return undefined;
  if (Date.now() - retainedShellData.cachedAt > RETAINED_SHELL_TTL_MS) {
    retainedShellData = undefined;
    return undefined;
  }
  return retainedShellData.value;
}

function storeRetainedShellData(next: ShellCourseData): void {
  const previousDashboard = retainedShellData?.value.dashboard;
  retainedShellData = {
    value: next.dashboard ? next : { ...next, dashboard: previousDashboard },
    cachedAt: Date.now(),
  };
}

function groupByCourse<T extends { courseId?: string | null }>(rows: T[]): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    if (!row.courseId) continue;
    const group = groups.get(row.courseId);
    if (group) group.push(row);
    else groups.set(row.courseId, [row]);
  }
  return groups;
}

function countReviewedToday(cards: readonly Card[], now: number, activity: ReviewActivity): number {
  const today = startOfDay(now);
  const tomorrow = addDays(today, 1);
  let reviewedToday = 0;
  for (let i = 0; i < cards.length; i += 1) {
    const timestamps = cardReviewTimestamps(cards[i], activity);
    for (let j = 0; j < timestamps.length; j += 1) {
      const timestamp = timestamps[j];
      if (timestamp >= today && timestamp < tomorrow) reviewedToday += 1;
    }
  }
  return reviewedToday;
}

function makeLazyStats(
  cards: Card[],
  now: number,
  activity: ReviewActivity,
  forecast: StudyStats['forecast'],
  precomputed?: Pick<StudyStats, 'streak' | 'reviewedToday'>,
): StudyStats {
  const reviewedToday = precomputed
    ? precomputed.reviewedToday
    : countReviewedToday(cards, now, activity);
  let cachedStreak = precomputed?.streak;
  return {
    reviewedToday,
    forecast,
    get streak() {
      if (cachedStreak === undefined) {
        cachedStreak = studyReviewStats(cards, now, activity).streak;
      }
      return cachedStreak;
    },
  };
}

export function ShellCourseDataProvider({
  includeDashboard = false,
  paused = false,
  deferMs = 0,
  children,
}: {
  includeDashboard?: boolean;
  /** Hold background refreshes while an immersive session hides the sidebar. */
  paused?: boolean;
  /** Coalesce background refreshes while a study card animation is running. */
  deferMs?: number;
  children: ReactNode;
}) {
  const [clock, setClockBoundaries] = useCourseDataClock();
  const [dashboardConsumers, setDashboardConsumers] = useState(0);
  const registerDashboardConsumer = useCallback(() => {
    setDashboardConsumers((count) => count + 1);
    return () => setDashboardConsumers((count) => count - 1);
  }, []);
  const wantDashboard = includeDashboard && dashboardConsumers > 0;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const deferMsRef = useRef(deferMs);
  deferMsRef.current = deferMs;
  const hasLoadedRef = useRef(false);
  const flushDeferRef = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (!paused && deferMs <= 0) flushDeferRef.current?.();
  }, [paused, deferMs]);
  useEffect(() => () => flushDeferRef.current?.(), []);
  const retainedRef = useRef<ShellCourseData | undefined>(undefined);
  if (retainedRef.current === undefined) {
    retainedRef.current = readRetainedShellData();
  }
  // Route changes only toggle the dashboard supplement. Keep the shared library
  // snapshot alive so Today navigation never reloads every Card and its text.
  const data = useLiveQuery(async () => {
    if (hasLoadedRef.current && pausedRef.current) {
      await new Promise<void>((resolve) => {
        flushDeferRef.current = () => {
          flushDeferRef.current = null;
          resolve();
        };
      });
    }
    const waitMs = hasLoadedRef.current ? deferMsRef.current : 0;
    if (waitMs > 0) {
      await new Promise<void>((resolve) => {
        const timer = window.setTimeout(() => {
          flushDeferRef.current = null;
          resolve();
        }, waitMs);
        flushDeferRef.current = () => {
          window.clearTimeout(timer);
          flushDeferRef.current = null;
          resolve();
        };
      });
    }
    const [
      records,
      lessons,
      cards,
      assessments,
      practiceNodes,
      concepts,
      lessonLinks,
      hasPapers,
      activity,
      performance,
    ] = await db.transaction(
      'r',
      [
        db.courses,
        db.lessons,
        db.cards,
        db.courseAssessments,
        db.concepts,
        db.practiceNodes,
        db.lessonCards,
        db.reviewActivity,
        db.schedulingPerformance,
      ],
      async () => {
        const [records, lessons, cards, assessments, practiceNodes] = await Promise.all([
          db.courses.toArray(),
          db.lessons.toArray(),
          db.cards.toArray(),
          db.courseAssessments.toArray(),
          db.practiceNodes.toArray(),
        ]);
        const hasPapers = assessments.some(
          (assessment) => assessment.coverageMode === 'specification',
        );
        const courseIds = new Set(records.map((course) => course.id));
        const courseCards = cards.filter((card) => card.courseId && courseIds.has(card.courseId));
        const [concepts, lessonLinks, activity, performance] = await Promise.all([
          hasPapers ? db.concepts.toArray() : Promise.resolve([]),
          hasPapers && lessons.length
            ? db.lessonCards
                .where('lessonId')
                .anyOf(lessons.map((lesson) => lesson.id))
                .toArray()
            : Promise.resolve([]),
          readReviewActivity(cards),
          performanceForCards(courseCards),
        ]);
        return [
          records,
          lessons,
          cards,
          assessments,
          practiceNodes,
          concepts,
          lessonLinks,
          hasPapers,
          activity,
          performance,
        ] as const;
      },
    );
    setClockBoundaries({
      exams: [...lessons, ...assessments].map((row) => row.examDate),
      burials: cards.map((card) => card.buriedUntil),
    });
    const courses = records.map((record) =>
      hydrateCourse(record, finalAssessmentForCourse(record.id, assessments)),
    );
    const activeCourseIds = new Set(
      courses.filter((course) => !course.archived).map((course) => course.id),
    );
    const schedulingByCourse = new Map(courses.map((course) => [course.id, course]));
    const paperCourseIds = new Set(
      assessments
        .filter((assessment) => assessment.coverageMode === 'specification')
        .map((assessment) => assessment.courseId),
    );
    const cardsByCourse = groupByCourse(cards);
    const lessonsByCourse = groupByCourse(lessons);
    const assessmentsByCourse = groupByCourse(assessments);
    const practiceNodesByCourse = groupByCourse(practiceNodes);
    const resolveOrder = courses.some((course) => course.localLessonOrder)
      ? (await import('../course/lessonOrder')).resolveCourseLessonOrder
      : (_course: Course, courseLessons: Lesson[]) => [...courseLessons].sort(lessonOrder);
    const orderedLessons = courses.flatMap((course) =>
      resolveOrder(
        course,
        lessonsByCourse.get(course.id) ?? [],
        assessmentsByCourse.get(course.id) ?? [],
        practiceNodesByCourse.get(course.id) ?? [],
      ),
    );
    const deckSeconds = buildDeckSecondsMap(performance);
    const forecastCourses = courses.filter((course) => !paperCourseIds.has(course.id));
    const raw: ShellProgressSnapshot = {
      courses,
      lessons,
      cards,
      assessments,
      activity,
      lessonLinks,
      concepts,
      hasAllLinksAndConcepts: hasPapers,
    };
    hasLoadedRef.current = true;
    const sidebarAt = (
      now: number,
      reviewStats?: Pick<StudyStats, 'streak' | 'reviewedToday'>,
    ): SidebarData => {
      let cachedForecasts: Record<string, CourseForecast> | undefined;
      return {
        courses,
        lessons: orderedLessons,
        summaries: computeCourseSummaries(
          courses,
          lessons,
          cards,
          assessments,
          now,
          { links: lessonLinks, exposures: [], completions: [] },
          activity,
          concepts,
        ),
        stats: makeLazyStats(
          cards,
          now,
          activity,
          studyWorkloadForecast(
            cards,
            deckSeconds,
            now,
            activeCourseIds,
            activity,
            schedulingByCourse,
          ),
          reviewStats,
        ),
        // The legacy forecast assumes one horizon; paper Courses use their per-Card summary.
        // Computed lazily because redesigned screens do not display the legacy forecast.
        get forecasts() {
          if (!cachedForecasts) {
            cachedForecasts = dashboardForecasts(forecastCourses, lessons, cards, now);
          }
          return cachedForecasts;
        },
        bars: Object.fromEntries(
          courses
            .filter((course) => !course.archived)
            .map((course) => {
              const courseCards = cardsByCourse.get(course.id) ?? [];
              const courseLessons = lessonsByCourse.get(course.id) ?? [];
              const courseAssessments = assessmentsByCourse.get(course.id) ?? [];
              const canCache = !paperCourseIds.has(course.id);
              const key = canCache
                ? courseBarsCacheKey(
                    course,
                    courseCards,
                    courseLessons,
                    courseAssessments,
                    activity,
                    now,
                  )
                : undefined;
              const cached = key ? courseBarsCache.get(course.id) : undefined;
              if (cached && cached.key === key) {
                return [course.id, cached.bars];
              }
              const nextBars = courseBars(
                course,
                courseCards,
                {
                  lessons: courseLessons,
                  assessments: courseAssessments,
                  links: lessonLinks,
                  concepts,
                  activity,
                },
                now,
              );
              if (key) courseBarsCache.set(course.id, { key, bars: nextBars });
              return [course.id, nextBars];
            }),
        ),
      };
    };

    return {
      raw,
      sidebarAt,
      // The closure retains the current shared snapshot, not an independent cache:
      // Dexie's live query replaces it whenever its underlying records change.
      loadDashboard: async (): Promise<ShellCourseData> => {
        const [links, exposures, completions, coursePerformance] = await db.transaction(
          'r',
          [db.lessonCards, db.lessonCardExposures, db.lessonCompletions, db.coursePerformance],
          () =>
            Promise.all([
              db.lessonCards.toArray(),
              db.lessonCardExposures.toArray(),
              db.lessonCompletions.toArray(),
              db.coursePerformance.toArray(),
            ]),
        );
        const courseSeconds = new Map<string, number>();
        for (const row of coursePerformance) {
          if (row.totalCorrectReviews > 0 && row.runningMeanResponseTime > 0) {
            courseSeconds.set(row.courseId, row.runningMeanResponseTime);
          }
        }
        // Time advances without a database mutation. Refresh eligibility and the
        // sidebar alongside Today while reusing the retained records.
        const now = Date.now();
        const sidebar = sidebarAt(now);
        const hasExtraCoverageLinks = links.length !== lessonLinks.length;
        const dashboardSummaries = hasExtraCoverageLinks
          ? computeCourseSummaries(
              courses,
              lessons,
              cards,
              assessments,
              now,
              { links, exposures, completions },
              activity,
              concepts,
            )
          : withCourseSummaryCompletions(sidebar.summaries, courses, lessons, cards, {
              links,
              exposures,
              completions,
            });
        return {
          raw,
          sidebar,
          dashboard: {
            courses,
            lessons,
            allCards: cards,
            reviewActivity: activity,
            summaries: dashboardSummaries,
            get forecasts() {
              return sidebar.forecasts;
            },
            bars: sidebar.bars,
            // Dashboard response-time calibration is course-based; navigation keeps
            // scheduling-unit pacing. Sharing the records must not conflate the two.
            stats: makeLazyStats(
              cards,
              now,
              activity,
              studyWorkloadForecast(
                cards,
                courseSeconds,
                now,
                activeCourseIds,
                activity,
                schedulingByCourse,
              ),
            ),
          },
        };
      },
    };
  }, [clock]);

  const dashboard = useLiveQuery(async () => {
    if (!wantDashboard || !data) return undefined;
    return data.loadDashboard();
  }, [wantDashboard, data]);
  // The dashboard query settles asynchronously on exit. Its retired result
  // must not recompute the sidebar after the route has already left Today.
  const activeDashboard = wantDashboard ? dashboard : undefined;
  const value = useMemo<ShellCourseData | undefined>(() => {
    if (activeDashboard) return activeDashboard;
    const retained = retainedRef.current;
    if (wantDashboard && retained?.dashboard) return retained;
    if (data) return { sidebar: data.sidebarAt(Date.now()), raw: data.raw };
    if (retained)
      return wantDashboard ? retained : { sidebar: retained.sidebar, raw: retained.raw };
    return undefined;
  }, [data, activeDashboard, wantDashboard]);

  useEffect(() => {
    if (!value) return;
    if (activeDashboard) {
      retainedRef.current = activeDashboard;
      storeRetainedShellData(activeDashboard);
    } else if (data && !wantDashboard) {
      const merged: ShellCourseData = {
        sidebar: value.sidebar,
        dashboard: retainedRef.current?.dashboard,
        raw: value.raw,
      };
      retainedRef.current = merged;
      storeRetainedShellData(merged);
    }
  }, [value, activeDashboard, data, wantDashboard]);

  return (
    <DashboardConsumerContext.Provider value={registerDashboardConsumer}>
      <ShellCourseDataContext.Provider value={value}>{children}</ShellCourseDataContext.Provider>
    </DashboardConsumerContext.Provider>
  );
}

function useShellCourseData() {
  const data = useContext(ShellCourseDataContext);
  if (data === null) throw new Error('Course data requires ShellCourseDataProvider.');
  return data;
}

export function useSidebarData(): SidebarData | undefined {
  return useShellCourseData()?.sidebar;
}

/** The shared snapshot, or undefined while loading and outside the app shell. */
export function useOptionalSidebarData(): SidebarData | undefined {
  return useContext(ShellCourseDataContext)?.sidebar;
}

export function useCourseDashboardData(): CourseDashboardData | undefined {
  const register = useContext(DashboardConsumerContext);
  useEffect(() => register?.(), [register]);
  return useShellCourseData()?.dashboard;
}

/** Raw shell records for views like All-courses Progress so they avoid rescanning all cards. */
export function useOptionalShellProgressSnapshot(): ShellProgressSnapshot | undefined {
  return useContext(ShellCourseDataContext)?.raw;
}

/** Synchronous access to the active shell's raw records for non-hook query helpers. */
export function getRetainedShellProgressSnapshot(): ShellProgressSnapshot | undefined {
  return readRetainedShellData()?.raw;
}

/** Course identity uses the same complete course list as navigation and the dashboard. */
export function useCourseColours(): ReadonlyMap<string, string> {
  const courses = useContext(ShellCourseDataContext)?.sidebar.courses;
  return useMemo(
    () =>
      // Archived courses keep their place, so archiving one leaves the others alone.
      courseColours(
        [...(courses ?? [])]
          .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id))
          .map((course) => course.id),
      ),
    [courses],
  );
}
