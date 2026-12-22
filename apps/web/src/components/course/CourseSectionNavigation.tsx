import { useCourse } from '../../state/useCourseData';
import { useIdleRoutePrefetch } from '../../routes/useIdleRoutePrefetch';
import { ArchivedCourseBadge } from './ArchivedCourseState';
import { CourseName } from './CourseName';
import { CourseTabs } from './CourseTabs';
import { COURSE_SECTIONS } from './courseSections';
import './coursePage.css';

/** The course's name and sections, which stay put while the page beneath them changes. */
export function CourseSectionNavigation({
  courseId,
  pathname = '',
}: {
  courseId: string;
  pathname?: string;
}) {
  const course = useCourse(courseId);
  useIdleRoutePrefetch(COURSE_SECTIONS.map(({ suffix }) => `/course/${courseId}${suffix}`));
  if (course === null) return null;
  return (
    <header className="course-column course-head">
      {/* A lesson's page is headed by the lesson. */}
      <CourseName course={course} as={pathname.includes('/lesson/') ? 'p' : 'h1'} />
      {course?.archived ? <ArchivedCourseBadge /> : <CourseTabs courseId={courseId} />}
    </header>
  );
}
