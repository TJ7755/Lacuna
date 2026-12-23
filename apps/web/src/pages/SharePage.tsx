import { buttonClassName } from '../components/ui/buttonStyles';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AppLink as Link } from '../components/ui/AppLink';
import { ShareCourse } from '../components/share/ShareCourse';
import { PageLoadingBoundary } from '../components/ui/PageLoadingBoundary';
import { Menu } from '../components/ui/Menu';
import type { Course } from '@lacuna/core/db/types';
import { useNavigationCourses } from '../state/CourseNavigationData';
import { useSidebarData } from '../state/useCourseData';
import { countOf } from '../utils/plural';
import '../components/course/coursePage.css';
import '../components/editor/editor.css';

/**
 * The course a visit opens on, so sharing starts one tap from done: the course
 * asked for, else an active course already being shared, else the first active course.
 * Archived courses remain available when requested or when none are active.
 */
function defaultShareCourse(courses: Course[], requested: string | null): Course | undefined {
  return (
    courses.find((course) => course.id === requested) ??
    courses.find((course) => !course.archived && course.distribution?.shareId) ??
    courses.find((course) => !course.archived) ??
    courses.find((course) => course.distribution?.shareId) ??
    courses[0]
  );
}

/** Share one course: a link by default, with a file, code, QR code or text as alternatives. */
export function SharePage() {
  const navigationCourses = useNavigationCourses();
  const courses = useMemo(
    () => navigationCourses?.toSorted((left, right) => left.createdAt - right.createdAt),
    [navigationCourses],
  );
  const summaries = useSidebarData()?.summaries;
  const [searchParams] = useSearchParams();
  const [chosenId, setChosenId] = useState<string | null>(() => searchParams.get('courseId'));
  const requestedId = searchParams.get('courseId');
  // A later ?courseId= navigation overrides a manual pick: deep links and
  // bookmarks must show the requested course after in-app navigation.
  useEffect(() => {
    setChosenId(requestedId);
  }, [requestedId]);
  const course = courses ? defaultShareCourse(courses, chosenId) : undefined;

  const named = course && (
    <>
      <span className="truncate">{course.name}</span>
      {course.archived && <span className="shrink-0 text-ink-soft"> (Archived)</span>}
    </>
  );

  return (
    <div className="course-column course-body">
      <header className="course-head">
        <div className="share-title editor-title">
          <h1>Share</h1>
          {courses && courses.length > 1 ? (
            <Menu
              label="Course to share"
              chevron
              quiet
              align="start"
              size="md"
              className="max-w-full"
              items={courses.map((candidate) => {
                const summary = summaries?.[candidate.id];
                return {
                  label: `${candidate.name}${candidate.archived ? ' (Archived)' : ''}`,
                  description: `${countOf(summary?.lessonCount ?? 0, 'lesson')}, ${countOf(summary?.cardCount ?? 0, 'card')}`,
                  onSelect: () => setChosenId(candidate.id),
                };
              })}
            >
              <span className="inline-flex min-w-0 max-w-[min(24rem,calc(100vw-13rem))] items-center gap-2">
                {named}
              </span>
            </Menu>
          ) : (
            course && <p className="share-course">{named}</p>
          )}
        </div>
      </header>

      <PageLoadingBoundary pending={!courses} className="flex flex-1 flex-col">
        {!courses ? null : !course ? (
          <div className="share-now">
            <div>
              <h2>Nothing to share yet</h2>
              <p>
                <Link to="/" className={buttonClassName('primary')}>
                  Create a course on Today
                </Link>
              </p>
            </div>
          </div>
        ) : (
          <ShareCourse
            key={course.id}
            course={course}
            lessonCount={summaries?.[course.id]?.lessonCount}
            highlight={searchParams.get('highlight') === 'share-link'}
          />
        )}
      </PageLoadingBoundary>
    </div>
  );
}
