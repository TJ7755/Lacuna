import { ProgressPage } from '../components/progress/ProgressPage';
import { MissingRecord } from '../components/course/MissingRecord';
// Course-scoped analytics page.
// Route: /course/:courseId/analytics

import { PageLoading } from '../components/ui/PageLoadingBoundary';
import { useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { useCourseReviewHistory } from '../state/useCourseData';
import { useCourseProgressRecords } from '../state/useCourseProgressRecords';
import { useQuestionEvidence } from '../state/useQuestionEvidence';
import { CourseAnalytics as CourseAnalyticsCharts } from '../components/analytics/CourseAnalytics';
import { useCourseQuestionData } from '../components/questions/useQuestionData';
import { useMotionSpeed, speedMultiplier } from '../state/motionSpeed';
import { buildQuestionAnalytics } from '../questions/analytics';
import { CourseForecastCard } from '../components/analytics/CourseForecastCard';
import { ProgressOverview, ProgressScopeSelect } from '../components/analytics/ProgressOverview';
import { QuestionsOverview } from '../components/analytics/QuestionsOverview';
import { AnimatedDisclosure } from '../components/ui/AnimatedDisclosure';
import { ChartIcon, ChevronDownIcon } from '../components/ui/icons';
import { reviewVolume, studyTimeSeries, totalStudyMinutes } from '../components/analytics/prepare';
import { PaperForecastCard } from '../components/analytics/PaperForecastCard';
import {
  buildCourseProgress,
  scopeQuestions,
  selectableAssessments,
} from '../course/courseProgress';
import { progressHeading } from '../fsrs/progressHeading';
import { SpecificationProgress } from '../components/analytics/SpecificationProgress';
import { useCourseConceptPractice } from '../state/useCourseConceptPractice';

export function CourseAnalytics() {
  const { courseId } = useParams<{ courseId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const [motionSpeed] = useMotionSpeed();
  const m = speedMultiplier(motionSpeed);

  // Null-sentinel to distinguish "loading" from "not found", matching CoursePath
  // and CourseSettings.
  const records = useCourseProgressRecords(courseId);
  const course = records?.course;
  const reviewHistory = useCourseReviewHistory(courseId);
  const questionData = useCourseQuestionData(courseId);
  const conceptPractice = useCourseConceptPractice(
    course?.specificationData ? courseId : undefined,
  );
  // The selected scope lives in the URL, so it survives reloads without stored state.
  const requestedAssessmentId = searchParams.get('assessment') ?? undefined;
  const assessments = useMemo(
    () =>
      records?.course
        ? selectableAssessments(records.assessments, records.course.id, Date.now())
        : [],
    [records],
  );
  const assessmentId = assessments.some((assessment) => assessment.id === requestedAssessmentId)
    ? requestedAssessmentId
    : undefined;
  const progress = useMemo(() => {
    if (!records?.course) return null;
    const now = Date.now();
    return {
      now,
      report: buildCourseProgress({
        course: records.course,
        lessons: records.lessons,
        cards: records.cards,
        assessments: records.assessments,
        links: records.links,
        exposures: records.exposures,
        concepts: records.concepts,
        assessmentId,
        now,
      }),
    };
  }, [records, assessmentId]);
  const activity = useMemo(() => {
    if (!records?.course || !reviewHistory) return null;
    const now = Date.now();
    return {
      reviews: reviewVolume(records.cards, 30, now, reviewHistory).reduce(
        (sum, p) => sum + p.reviews,
        0,
      ),
      minutes: totalStudyMinutes(studyTimeSeries(records.cards, 30, now, reviewHistory)),
    };
  }, [records, reviewHistory]);
  // Lesson-linked questions and exam-question evidence both follow the selected scope.
  const questionAnalytics = useMemo(() => {
    if (!questionData || !progress) return null;
    const scoped = scopeQuestions(progress.report, questionData.questions, questionData.attempts);
    return buildQuestionAnalytics(scoped.questions, scoped.attempts);
  }, [questionData, progress]);
  const questionEvidence = useQuestionEvidence(courseId, progress?.report.conceptIds);
  const scopeCardIds = useMemo(
    () => new Set(progress?.report.cards.map((card) => card.id)),
    [progress],
  );
  const sources = useMemo(
    () => (records?.course ? [{ ...records, course: records.course }] : []),
    [records],
  );
  const scopeSelect = useRef<HTMLSelectElement>(null);

  if (records !== undefined && !course) {
    return (
      <MissingRecord message="This course could not be found." to="/">
        Back to Today
      </MissingRecord>
    );
  }

  if (
    records === undefined ||
    !course ||
    !progress ||
    reviewHistory === undefined ||
    questionData === undefined ||
    questionAnalytics === null
  ) {
    return (
      <div role="status" aria-busy="true" aria-label="Loading course analytics">
        <PageLoading />
      </div>
    );
  }

  const { report } = progress;
  const selectScope = (id: string | undefined) => {
    const next = new URLSearchParams(searchParams);
    if (id) next.set('assessment', id);
    else next.delete('assessment');
    setSearchParams(next, { replace: true });
  };
  // The exam-day chart draws one date. A whole course whose cards target different
  // papers has no single date, so only the overview's per-paper figure applies.
  const chartDate =
    report.forecast.kind === 'assessment'
      ? report.forecast.date
      : report.forecast.kind === 'applicable'
        ? report.forecast.sharedDate
        : undefined;

  const scope = report.assessment && {
    assessmentId: report.assessment.id,
    cardIds: scopeCardIds,
    date: report.assessment.examDate,
  };
  const papers = report.forecast.kind === 'applicable' ? report.forecast.papers : [];
  const openPaper = (id: string) => {
    selectScope(id);
    // The paper table leaves with the whole-course scope; keep focus on the scope.
    scopeSelect.current?.focus();
  };

  return (
    <div className="course-column course-body">
      <h2 className="sr-only">Progress</h2>
      <ProgressPage
        sources={sources}
        history={reviewHistory}
        now={progress.now}
        single
        scope={scope}
        onWhole={() => selectScope(undefined)}
      >
        <div className="flex flex-col gap-8">
          <ProgressScopeSelect
            report={report}
            assessments={assessments}
            now={progress.now}
            onScopeChange={selectScope}
            selectRef={scopeSelect}
          />
          <ProgressOverview course={course} report={report} activity={activity} />
        </div>

        {chartDate !== undefined ? (
          <CourseForecastCard
            course={{ ...course, examDate: chartDate }}
            lessons={records.lessons}
            cards={report.cards}
            history={reviewHistory}
            multiplier={m}
          />
        ) : (
          papers.length > 1 && (
            <PaperForecastCard
              papers={papers}
              objectiveLabel={progressHeading(course)}
              timeZone={report.timeZone}
              onSelect={openPaper}
            />
          )
        )}

        {report.laterPapers.length > 0 && (
          <PaperForecastCard
            papers={report.laterPapers}
            informational
            objectiveLabel={progressHeading(course)}
            timeZone={report.timeZone}
            onSelect={openPaper}
          />
        )}

        <SpecificationProgress
          key={course.id}
          input={{ ...records, course, assessmentId, now: progress.now }}
          practice={conceptPractice}
        />

        <QuestionsOverview analytics={questionAnalytics} evidence={questionEvidence} />

        <CardCharts>
          <CourseAnalyticsCharts
            course={course}
            lessons={report.lessons}
            cards={records.cards}
            reviewHistory={reviewHistory}
          />
        </CardCharts>
      </ProgressPage>
    </div>
  );
}

/** The card charts are detail, so they open on request beneath a heading button. */
function CardCharts({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const chartsId = useId();
  return (
    <section className="flex flex-col gap-4 md:gap-6">
      <h2 className="font-display text-2xl text-ink">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={chartsId}
          onClick={() => setOpen(!open)}
          className="flex items-center gap-2 rounded-full hover:text-ink-soft"
        >
          <ChartIcon width={20} height={20} className="text-ink-soft" aria-hidden="true" />
          Cards
          <ChevronDownIcon
            width={18}
            height={18}
            aria-hidden="true"
            className={open ? 'rotate-180 text-ink-soft' : 'text-ink-soft'}
          />
        </button>
      </h2>
      <div id={chartsId}>
        <AnimatedDisclosure open={open}>{children}</AnimatedDisclosure>
      </div>
    </section>
  );
}
