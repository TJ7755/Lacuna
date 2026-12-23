// Route: /course/:courseId/analytics
import { useCallback, useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { MissingRecord } from '../components/course/MissingRecord';
import { ProgressPage } from '../components/progress/ProgressPage';
import { PageLoading } from '../components/ui/PageLoadingBoundary';
import { useCourseReviewHistory } from '../state/useCourseData';
import { useCourseProgressRecords } from '../state/useCourseProgressRecords';

/** One course's Progress. The exam it is about lives in the address, so it survives a reload. */
export function CourseAnalytics() {
  const { courseId } = useParams<{ courseId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const [needsHistory, setNeedsHistory] = useState(false);
  const requestHistory = useCallback(() => setNeedsHistory(true), []);
  const records = useCourseProgressRecords(courseId);
  const history = useCourseReviewHistory(needsHistory ? courseId : undefined, records?.cards);
  const chart = useMemo(
    () => records?.course && { sources: [{ ...records, course: records.course }], now: Date.now() },
    [records],
  );

  if (records && !records.course)
    return (
      <MissingRecord message="This course could not be found." to="/">
        Back to Today
      </MissingRecord>
    );

  if (!records || !chart)
    return (
      <div role="status" aria-busy="true" aria-label="Loading course progress">
        <PageLoading />
      </div>
    );

  const requested = searchParams.get('assessment');
  const exam = records.assessments.find((row) => row.id === requested);
  const selectScope = (id: string | undefined) => {
    const next = new URLSearchParams(searchParams);
    if (id) next.set('assessment', id);
    else next.delete('assessment');
    setSearchParams(next, { replace: true });
  };

  return (
    <div className="course-column course-body">
      <h2 className="sr-only">Progress</h2>
      <ProgressPage
        sources={chart.sources}
        history={needsHistory ? history : undefined}
        now={chart.now}
        single
        assessmentId={exam?.id}
        onScope={selectScope}
        onNeedHistory={requestHistory}
      />
    </div>
  );
}
