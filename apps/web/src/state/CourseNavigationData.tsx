import Dexie from 'dexie';
import { createContext, useContext, useEffect, useRef, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/schema';
import { replacementLifecycle } from '../db/replacementLifecycle';
import { finalAssessmentForCourse, hydrateCourse } from '../db/assessmentMigration';
import type { Course } from '@lacuna/core/db/types';

const CourseNavigationContext = createContext<Course[] | undefined | null>(null);

const RETAINED_NAV_TTL_MS = 5 * 60_000;
let retainedNavigationCourses: { courses: Course[]; cachedAt: number } | undefined;

function clearRetainedNavigationCourses(): void {
  retainedNavigationCourses = undefined;
}

db.on('close', clearRetainedNavigationCourses);
replacementLifecycle.register({
  invalidate: clearRetainedNavigationCourses,
  quiesce() {},
  clear: clearRetainedNavigationCourses,
});
Dexie.on('storagemutated', (changedParts) => {
  const coursesDeleted = changedParts[`idb://${db.name}/courses/:dels`] as
    { from?: unknown } | undefined;
  if (
    coursesDeleted &&
    (coursesDeleted.from === -Infinity || coursesDeleted.from === Dexie.minKey)
  ) {
    clearRetainedNavigationCourses();
  }
});

function readRetainedNavigationCourses(): Course[] | undefined {
  if (!retainedNavigationCourses) return undefined;
  if (Date.now() - retainedNavigationCourses.cachedAt > RETAINED_NAV_TTL_MS) {
    retainedNavigationCourses = undefined;
    return undefined;
  }
  return retainedNavigationCourses.courses;
}

/** Lightweight identity/permissions stay available across tabs, independently of forecasts. */
export function CourseNavigationDataProvider({
  paused = false,
  children,
}: {
  paused?: boolean;
  children: ReactNode;
}) {
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const hasLoadedRef = useRef(false);
  const flushPauseRef = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (!paused) flushPauseRef.current?.();
  }, [paused]);
  useEffect(() => () => flushPauseRef.current?.(), []);

  const initialRef = useRef<Course[] | undefined>(undefined);
  if (initialRef.current === undefined) {
    initialRef.current = readRetainedNavigationCourses();
  }
  const courses = useLiveQuery(
    async () => {
      if (hasLoadedRef.current && pausedRef.current) {
        await new Promise<void>((resolve) => {
          flushPauseRef.current = () => {
            flushPauseRef.current = null;
            resolve();
          };
        });
      }
      const [records, assessments] = await db.transaction(
        'r',
        [db.courses, db.courseAssessments],
        () =>
          Promise.all([
            db.courses.toArray(),
            db.courseAssessments.where('kind').equals('final').toArray(),
          ]),
      );
      hasLoadedRef.current = true;
      return records.map((record) =>
        hydrateCourse(record, finalAssessmentForCourse(record.id, assessments)),
      );
    },
    [],
    initialRef.current,
  );
  useEffect(() => {
    if (courses !== undefined) {
      retainedNavigationCourses = { courses, cachedAt: Date.now() };
    }
  }, [courses]);
  return (
    <CourseNavigationContext.Provider value={courses}>{children}</CourseNavigationContext.Provider>
  );
}

export function useNavigationCourses() {
  return useContext(CourseNavigationContext);
}
