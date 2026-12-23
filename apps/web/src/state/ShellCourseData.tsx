import Dexie from 'dexie';
import { useCourseDataClock } from './useExamClock';
import { createContext, useContext, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { finalAssessmentForCourse, hydrateCourse } from '../db/assessmentMigration';
import { performanceForCards } from '../db/backingDecks';
import { readReviewActivity } from '../db/reviewActivityRead';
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

interface ShellCourseData {
  sidebar: SidebarData;
  dashboard?: CourseDashboardData;
}

// null means a missing owner; undefined is an owner's initial loading state.
const ShellCourseDataContext = createContext<ShellCourseData | undefined | null>(null);

const RETAINED_SHELL_TTL_MS = 5 * 60_000;
const BAR_CACHE_BUCKET_MS = 60_000;
let retainedShellData: { value: ShellCourseData; cachedAt: number } | undefined;
const courseBarsCache = new Map<string, { key: string; bars: CourseBar[] }>();

function clearRetainedShellData(): void {
  retainedShellData = undefined;
  courseBarsCache.clear();
}

function courseBarsCacheKey(
  course: Course,
  courseCards: readonly Card[],
  courseLessons: readonly { id: string; examDate?: number; updatedAt: number }[],
  courseAssessments: readonly { id: string; examDate?: number; updatedAt: number }[],
  activity: ReviewActivity,
  now: number,
): string {
  let cardsSig = 0;
  let dueCount = 0;
  let activityCount = 0;
  let lastActivity = 0;
  for (let i = 0; i < courseCards.length; i += 1) {
    const card = courseCards[i];
    cardsSig +=
      (card.updatedAt ?? 0) +
      (card.lastReviewed ?? 0) +
      (card.due ?? 0) +
      (card.buriedUntil ?? 0) +
      (card.suspended ? 1 : 0) +
      card.state;
    if (card.due !== null && card.due !== undefined && card.due <= now) dueCount += 1;
    const ts = activity.get(card.id);
    if (ts && ts.length > 0) {
      activityCount += ts.length;
      const tail = ts[ts.length - 1];
      if (tail > lastActivity) lastActivity = tail;
    }
  }
  let lessonSig = 0;
  for (let i = 0; i < courseLessons.length; i += 1) {
    lessonSig += (courseLessons[i].updatedAt ?? 0) + (courseLessons[i].examDate ?? 0);
  }
  let assessmentSig = 0;
  for (let i = 0; i < courseAssessments.length; i += 1) {
    assessmentSig += (courseAssessments[i].updatedAt ?? 0) + (courseAssessments[i].examDate ?? 0);
  }
  return `${Math.floor(now / BAR_CACHE_BUCKET_MS)}|${course.updatedAt}|${course.examDate ?? ''}|${course.timeZone ?? ''}|${courseCards.length}|${dueCount}|${cardsSig}|${activityCount}|${lastActivity}|${courseLessons.length}|${lessonSig}|${courseAssessments.length}|${assessmentSig}`;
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

export function ShellCourseDataProvider({
  includeDashboard = false,
  deferMs = 0,
  children,
}: {
  includeDashboard?: boolean;
  /** Coalesce background refreshes while a study card animation is running. */
  deferMs?: number;
  children: ReactNode;
}) {
  const [clock, setClockBoundaries] = useCourseDataClock();
  const deferMsRef = useRef(deferMs);
  deferMsRef.current = deferMs;
  const hasLoadedRef = useRef(false);
  const flushDeferRef = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (deferMs <= 0) flushDeferRef.current?.();
  }, [deferMs]);
  useEffect(() => () => flushDeferRef.current?.(), []);
  const retainedRef = useRef<ShellCourseData | undefined>(undefined);
  if (retainedRef.current === undefined) {
    retainedRef.current = readRetainedShellData();
  }
  // Route changes only toggle the dashboard supplement. Keep the shared library
  // snapshot alive so Today navigation never reloads every Card and its text.
  const data = useLiveQuery(async () => {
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
    const [records, lessons, cards, assessments, practiceNodes, concepts, lessonLinks] =
      await db.transaction(
        'r',
        [
          db.courses,
          db.lessons,
          db.cards,
          db.courseAssessments,
          db.concepts,
          db.practiceNodes,
          db.lessonCards,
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
          const concepts = hasPapers ? await db.concepts.toArray() : [];
          const lessonLinks =
            hasPapers && lessons.length
              ? await db.lessonCards
                  .where('lessonId')
                  .anyOf(lessons.map((lesson) => lesson.id))
                  .toArray()
              : [];
          return [
            records,
            lessons,
            cards,
            assessments,
            practiceNodes,
            concepts,
            lessonLinks,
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
    const activity = await readReviewActivity(cards);
    const courseIds = new Set(courses.map((course) => course.id));
    const performance = await performanceForCards(
      cards.filter((card) => card.courseId && courseIds.has(card.courseId)),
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
    const cardsByCourse = groupByCourse(cards);
    const lessonsByCourse = groupByCourse(lessons);
    const assessmentsByCourse = groupByCourse(assessments);
    hasLoadedRef.current = true;
    const sidebarAt = (
      now: number,
      reviewStats = studyReviewStats(cards, now, activity),
    ): SidebarData => ({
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
    });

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
        // Time advances without a database mutation. Refresh eligibility and the
        // sidebar alongside Today while reusing the retained records.
        const now = Date.now();
        const reviewStats = studyReviewStats(cards, now, activity);
        const sidebar = sidebarAt(now, reviewStats);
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
          sidebar,
          dashboard: {
            courses,
            lessons,
            allCards: cards,
            reviewActivity: activity,
            summaries: dashboardSummaries,
            forecasts: sidebar.forecasts,
            bars: sidebar.bars,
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
    if (includeDashboard && retained?.dashboard) return retained;
    if (data) return { sidebar: data.sidebarAt(Date.now()) };
    if (retained) return includeDashboard ? retained : { sidebar: retained.sidebar };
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

/** The shared snapshot, or undefined while loading and outside the app shell. */
export function useOptionalSidebarData(): SidebarData | undefined {
  return useContext(ShellCourseDataContext)?.sidebar;
}

export function useCourseDashboardData(): CourseDashboardData | undefined {
  return useShellCourseData()?.dashboard;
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
