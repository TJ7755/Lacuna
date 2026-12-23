import { useNavigate, useParams } from 'react-router-dom';
import { AppLink } from '../components/ui/AppLink';
import { buttonClassName } from '../components/ui/buttonStyles';
import { MissingRecord } from '../components/course/MissingRecord';
import { PageLoading } from '../components/ui/PageLoadingBoundary';
import { useCourse } from '../state/useCourseData';
import { createEnrolmentSetting } from '../insights/enrolment';
import { CourseInsightsSection } from './settings/CourseInsightsSection';
import '../components/course/coursePage.css';

export function PupilClassPage() {
  const { courseId } = useParams();
  const navigate = useNavigate();
  const course = useCourse(courseId);
  // The hook keys its subscription by course, so in-app navigation re-reads
  // the new course's stored enrolment instead of showing stale state.
  const [enrolment] = createEnrolmentSetting(courseId ?? '').use();

  if (course === undefined) return <PageLoading />;
  if (
    !course ||
    course.archived ||
    !enrolment ||
    enrolment.lineageId !== course.distributedCopy?.lineageId
  ) {
    return (
      <MissingRecord
        message="This class is not connected to an active course on this device."
        to="/?import=1&join=1"
      >
        Join a class
      </MissingRecord>
    );
  }

  return (
    <div className="course-column course-body pb-10">
      <header className="course-head">
        <h1>Gaps</h1>
        <AppLink to={`/course/${course.id}`} className={buttonClassName('ghost', 'sm')}>
          Open course
        </AppLink>
      </header>
      <h2 className="mb-6 break-words font-display text-2xl">{course.name}</h2>
      <CourseInsightsSection
        embedded
        key={course.id}
        courseId={course.id}
        onDisconnected={() => navigate(`/course/${course.id}`, { replace: true })}
      />
    </div>
  );
}
