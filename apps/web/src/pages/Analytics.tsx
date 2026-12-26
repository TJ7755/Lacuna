import { useCallback, useMemo, useState } from 'react';
import { ProgressPage } from '../components/progress/ProgressPage';
import { PageLoading } from '../components/ui/PageLoadingBoundary';
import { useOptionalShellProgressSnapshot } from '../state/ShellCourseData';
import { useAllCards, useAllReviewHistory } from '../state/useData';
import { useCourses } from '../state/useCourseData';
import { useProgressSources } from '../state/useProgressSources';

/** Progress across every course that is not archived. */
export function Analytics() {
  const [needsHistory, setNeedsHistory] = useState(false);
  const requestHistory = useCallback(() => setNeedsHistory(true), []);
  const shell = useOptionalShellProgressSnapshot();
  // Reuse the shell's already-loaded courses, cards, lessons, assessments and
  // reviewActivity when mounted inside AppShell; fall back for standalone tests.
  const fallbackCourses = useCourses(shell === undefined);
  const fallbackCards = useAllCards(shell === undefined);
  const courses = shell?.courses ?? fallbackCourses;
  const allCards = shell?.cards ?? fallbackCards;
  const reviewHistory = useAllReviewHistory(needsHistory);

  const active = useMemo(() => (courses ?? []).filter((course) => !course.archived), [courses]);
  const ids = useMemo(() => new Set(active.map((course) => course.id)), [active]);
  const cards = useMemo(
    () => (allCards ?? []).filter((card) => card.courseId && ids.has(card.courseId)),
    [allCards, ids],
  );
  const history = useMemo(
    () =>
      needsHistory && reviewHistory !== undefined
        ? reviewHistory.filter((entry) => entry.courseId && ids.has(entry.courseId))
        : undefined,
    [needsHistory, reviewHistory, ids],
  );
  const records = useProgressSources(
    active,
    cards,
    courses !== undefined && allCards !== undefined,
    shell,
  );
  const chart = useMemo(() => records && { sources: records, now: Date.now() }, [records]);

  if (!courses || !allCards || !chart)
    return (
      <div role="status" aria-busy="true" aria-label="Loading progress">
        <PageLoading />
      </div>
    );

  return (
    <div className="course-column course-body">
      <header className="course-head">
        <h1>All courses</h1>
      </header>
      <ProgressPage
        sources={chart.sources}
        history={history}
        now={chart.now}
        single={false}
        onNeedHistory={requestHistory}
      />
    </div>
  );
}
