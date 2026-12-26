import Dexie from 'dexie';
import { useCourseDataClock } from './useExamClock';
import { createContext, useContext, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { finalAssessmentForCourse, hydrateCourse } from '../db/assessmentMigration';
import { performanceForCards } from '../db/backingDecks';
import type { ReviewActivity } from '@lacuna/core/fsrs/heatmap';
import { db } from '../db/schema';
import { replacementLifecycle } from '../db/replacementLifecycle';
import type { Card, Course, Lesson } from '@lacuna/core/db/types';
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
}

interface CourseDashboardData extends SidebarData {
  allCards: Card[];
  reviewActivity: ReviewActivity;
  /** True whilst serving a retained snapshot before the live Today query settles. */
  retained?: boolean;
}

interface ShellCourseData {
  sidebar: SidebarData;
  dashboard?: CourseDashboardData;
}

// null means a missing owner; undefined is an owner's initial loading state.
const ShellCourseDataContext = createContext<ShellCourseData | undefined | null>(null);

const RETAINED_SHELL_TTL_MS = 5 * 60_000;
let retainedShellData: { value: ShellCourseData; cachedAt: number } | undefined;

function clearRetainedShellData(): void {
  retainedShellData = undefined;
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

export function ShellCourseDataProvider({
  includeDashboard = false,
  children,
}: {
  includeDashboard?: boolean;
  children: ReactNode;
}) {
  const [clock, setClockBoundaries] = useCourseDataClock();
  const retainedRef = useRef<ShellCourseData | undefined>(undefined);
  if (retainedRef.current === undefined) {
    retainedRef.current = readRetainedShellData();
  }
  // Route changes only toggle the dashboard supplement. Keep the shared library
  // snapshot alive so Today navigation never reloads every Card and its text.
  const data = useLiveQuery(async () => {
    const [
      records,
      lessons,
      cards,
      assessments,
      practiceNodes,
      concepts,
      lessonLinks,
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
        const [records, lessons, cards, assessments, practiceNodes, activityRows] =
          await Promise.all([
            db.courses.toArray(),
            db.lessons.toArray(),
            db.cards.toArray(),
            db.courseAssessments.toArray(),
            db.practiceNodes.toArray(),
            db.reviewActivity.toArray(),
          ]);
        const hasPapers = assessments.some(
          (assessment) => assessment.coverageMode === 'specification',
        );
        const courseIds = new Set(records.map((record) => record.id));
        const [concepts, lessonLinks, performance] = await Promise.all([
          hasPapers ? db.concepts.toArray() : [],
          hasPapers && lessons.length
            ? db.lessonCards
                .where('lessonId')
                .anyOf(lessons.map((lesson) => lesson.id))
                .toArray()
            : [],
          performanceForCards(
            cards.filter((card) => card.courseId && courseIds.has(card.courseId)),
          ),
        ]);
        const activity = new Map<string, number[]>();
        if (cards.length > 0) {
          const liveCardIds = new Set(cards.map((card) => card.id));
          for (const row of activityRows) {
            if (liveCardIds.has(row.cardId)) activity.set(row.cardId, row.timestamps);
          }
        }
        return [
          records,
          lessons,
          cards,
          assessments,
          practiceNodes,
          concepts,
          lessonLinks,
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
    const resolveOrder = courses.some((course) => course.localLessonOrder)
      ? (await import('../course/lessonOrder')).resolveCourseLessonOrder
      : (_course: Course, courseLessons: Lesson[]) => courseLessons.sort(lessonOrder);
    const orderedLessons = courses.flatMap((course) =>
      resolveOrder(
        course,
        lessons.filter((lesson) => lesson.courseId === course.id),
        assessments.filter((assessment) => assessment.courseId === course.id),
        practiceNodes.filter((node) => node.courseId === course.id),
      ),
    );
    const deckSeconds = buildDeckSecondsMap(performance);
    const forecastCourses = courses.filter((course) => !paperCourseIds.has(course.id));
    const hasScopedAssessments = assessments.some(
      (assessment) => assessment.kind === 'checkpoint' || assessment.coverageMode !== 'prefix',
    );
    let cachedSidebar:
      | {
          now: number;
          reviewStats: ReturnType<typeof studyReviewStats>;
          sidebar: SidebarData;
        }
      | undefined;
    const computeSidebar = (
      now: number,
      maxAgeMs: number,
      reviewStats = studyReviewStats(cards, now, activity),
    ): { reviewStats: ReturnType<typeof studyReviewStats>; sidebar: SidebarData } => {
      if (cachedSidebar && now >= cachedSidebar.now && now - cachedSidebar.now <= maxAgeMs) {
        return { reviewStats: cachedSidebar.reviewStats, sidebar: cachedSidebar.sidebar };
      }
      const sidebar: SidebarData = {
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
        stats: {
          ...reviewStats,
          forecast: studyWorkloadForecast(
            cards,
            deckSeconds,
            now,
            activeCourseIds,
            activity,
            schedulingByCourse,
          ),
        },
        // The legacy forecast assumes one horizon; paper Courses use their per-Card summary.
        forecasts: dashboardForecasts(forecastCourses, lessons, cards, now),
      };
      cachedSidebar = { now, reviewStats, sidebar };
      return { reviewStats, sidebar };
    };
    // Leaving Today reuses the current snapshot's sidebar without re-scanning all cards.
    const sidebarAt = (now: number): SidebarData =>
      computeSidebar(now, Number.POSITIVE_INFINITY).sidebar;
    let dashboardLoadedOnce = false;

    return {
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
        // On initial dashboard load, reuse the sidebar just computed for this snapshot.
        // On Today re-entry, time may have advanced without a database mutation, so
        // refresh eligibility and the sidebar from the current clock.
        const now = Date.now();
        const reuseInitialSidebar = !dashboardLoadedOnce;
        dashboardLoadedOnce = true;
        const { reviewStats, sidebar } = computeSidebar(now, reuseInitialSidebar ? 2_000 : -1);
        const hasExtraCoverageLinks = hasScopedAssessments && links.length !== lessonLinks.length;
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
          sidebar,
          dashboard: {
            courses,
            lessons,
            allCards: cards,
            reviewActivity: activity,
            summaries: dashboardSummaries,
            forecasts: sidebar.forecasts,
            // Dashboard response-time calibration is course-based; navigation keeps
            // scheduling-unit pacing. Sharing the records must not conflate the two.
            stats: {
              ...reviewStats,
              forecast: studyWorkloadForecast(
                cards,
                courseSeconds,
                now,
                activeCourseIds,
                activity,
                schedulingByCourse,
              ),
            },
          },
        };
      },
    };
  }, [clock]);

  const dashboard = useLiveQuery(async () => {
    if (!includeDashboard || !data) return undefined;
    return data.loadDashboard();
  }, [includeDashboard, data]);
  // The dashboard query settles asynchronously on exit. Its retired result
  // must not recompute the sidebar after the route has already left Today.
  const activeDashboard = includeDashboard ? dashboard : undefined;
  const value = useMemo<ShellCourseData | undefined>(() => {
    if (activeDashboard) return activeDashboard;
    const retained = retainedRef.current;
    if (includeDashboard && retained?.dashboard) {
      return {
        ...retained,
        dashboard: { ...retained.dashboard, retained: true },
      };
    }
    if (data) return { sidebar: data.sidebarAt(Date.now()) };
    if (retained) {
      return includeDashboard
        ? {
            ...retained,
            dashboard: retained.dashboard ? { ...retained.dashboard, retained: true } : undefined,
          }
        : { sidebar: retained.sidebar };
    }
    return undefined;
  }, [data, activeDashboard, includeDashboard]);

  useEffect(() => {
    if (!value) return;
    if (activeDashboard) {
      retainedRef.current = activeDashboard;
      storeRetainedShellData(activeDashboard);
    } else if (data && !includeDashboard) {
      const merged: ShellCourseData = {
        sidebar: value.sidebar,
        dashboard: retainedRef.current?.dashboard,
      };
      retainedRef.current = merged;
      storeRetainedShellData(merged);
    }
  }, [value, activeDashboard, data, includeDashboard]);

  return (
    <ShellCourseDataContext.Provider value={value}>{children}</ShellCourseDataContext.Provider>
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

/** One course's keep-to-schedule forecast, or undefined outside the app shell. */
export function useCourseForecast(courseId: string | undefined): CourseForecast | undefined {
  const data = useContext(ShellCourseDataContext);
  return courseId && data ? data.sidebar.forecasts[courseId] : undefined;
}

export function useCourseDashboardData(): CourseDashboardData | undefined {
  return useShellCourseData()?.dashboard;
}

/** Course identity uses the same complete course list as navigation and the dashboard. */
export function useCourseColours(): ReadonlyMap<string, string> {
  const courses = useContext(ShellCourseDataContext)?.sidebar.courses;
  return useMemo(
    () =>
      courseColours(courses?.filter((course) => !course.archived).map((course) => course.id) ?? []),
    [courses],
  );
}
