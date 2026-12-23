import { resolveCourseLessonOrder } from '../course/lessonOrder';
import { courseLessonOrderPreference } from '@lacuna/core/course/lessonOrder';
import { isLearnerOwnedCheckpoint } from '../course/assessmentOwnership';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/schema';
import { MissingRecord } from '../components/course/MissingRecord';
import { localLessonOrderUnavailableReason } from '../course/lessonOrder';
// Course path page — renders the ordered sequence of lessons for a course.
// Route: /course/:courseId
// British English throughout.

import { PageLoading } from '../components/ui/PageLoadingBoundary';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AppLink as Link } from '../components/ui/AppLink';
import { AnimatePresence } from 'motion/react';
import { usePendingMergeReview } from '../state/useCourseData';
import { useCourseColours, useOptionalSidebarData } from '../state/ShellCourseData';
import { useCoursePathRecords } from '../state/useCourseStudyFlowRecords';
import { lessonEffectiveReleaseDates } from '../course/path';
import { PracticeNodeEditor } from '../components/course/PracticeNodeEditor';
import { QuestionSetPathEditor } from '../components/course/QuestionSetPathEditor';
import { AssessmentPathEditor } from '../components/course/AssessmentPathEditor';
import { lockHintFor } from '../components/course/lockHint';
import { canEditLessons } from '../course/lessonViewMode';
import { useStudySheet } from '../components/learn/StudySheetContext';
import { CourseOverview } from '../components/course/CourseOverview';
import { useCoursePathData } from '../components/course/useCoursePathData';
import { ArchivedCourseRestoreNotice } from '../components/course/ArchivedCourseState';

import { updateCourse } from '../db/courseRepository';
import { useCoursePathReorder } from '../components/course/useCoursePathReorder';
import { useToast } from '../components/ui/Toast';
import type { CourseAssessment, PracticeNode } from '@lacuna/core/db/types';
import { usePageShortcuts } from '../hooks/usePageShortcuts';
import { loadLessonView } from '../routes/lessonRoute';
import { loadRouteModule } from '../routes/routeModule';
import { scheduleIdlePrefetch } from '../routes/idlePrefetch';

function prefetchLessonView(): void {
  void loadRouteModule(loadLessonView).catch(() => {
    // Speculative failures must leave navigation free to retry.
  });
}

export const preloadCoursePath = useCoursePathRecords.preload;

export function CoursePath() {
  const { courseId } = useParams<{ courseId: string }>();
  const navigate = useNavigate();
  const { openStudySheet } = useStudySheet();
  const { notify } = useToast();

  const [practiceEditor, setPracticeEditor] = useState<{
    node?: PracticeNode;
    defaultPosition?: number;
  } | null>(null);
  const [addingQuestionSet, setAddingQuestionSet] = useState(false);
  const [assessmentEditor, setAssessmentEditor] = useState<{
    assessment?: CourseAssessment;
    defaultAfterLessonId?: string | null;
    schoolTest?: boolean;
  } | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedAssessmentId = searchParams.get('exam');
  const setSelectedAssessmentId = (id: string | null) => {
    const next = new URLSearchParams(searchParams);
    if (id) next.set('exam', id);
    else next.delete('exam');
    setSearchParams(next, { replace: true });
  };

  const records = useCoursePathRecords(courseId);
  const {
    course,
    lessons,
    courseCards,
    assessments,
    practiceNodes,
    lessonLinks,
    archived,
    authoring,
    dataLoaded,
    lessonCardsById,
    examDateContext,
    dueReviewCardIds,
    practiceProgressByKey,
    visibleNodes,
  } = useCoursePathData(records);
  const lineageId = course?.distributedCopy?.lineageId;
  const lineageMapping = useLiveQuery(
    () => (lineageId ? db.lineageIdMappings.get(lineageId) : undefined),
    [lineageId],
  );
  const learnerCheckpointIds = useMemo(
    () =>
      (assessments ?? [])
        .filter((assessment) => isLearnerOwnedCheckpoint(course, assessment, lineageMapping))
        .map((assessment) => assessment.id),
    [course, assessments, lineageMapping],
  );
  const lessonPrefetchKey =
    lessons
      ?.slice(0, 1)
      .map((lesson) => `/course/${courseId}/lesson/${lesson.id}`)
      .join('\n') ?? '';
  useEffect(
    () => scheduleIdlePrefetch(lessonPrefetchKey.split('\n').filter(Boolean), prefetchLessonView),
    [lessonPrefetchKey],
  );
  const pendingUpdate = usePendingMergeReview(courseId);
  const bars = useOptionalSidebarData()?.bars[courseId ?? ''];
  const hue = useCourseColours().get(courseId ?? '');
  const lessonBars = useMemo(() => {
    const place = new Map(bars?.map((bar, index) => [bar.cardId, index]));
    return new Map(
      [...lessonCardsById].map(([id, cards]) => [
        id,
        // In the order the course draws them, so each lesson slopes as the course does.
        cards
          .flatMap((card) => place.get(card.id) ?? [])
          .sort((a, b) => a - b)
          .map((index) => bars![index]),
      ]),
    );
  }, [bars, lessonCardsById]);
  const notifyReorderError = useCallback(
    (message: string) => notify(message, 'negative'),
    [notify],
  );

  const localOrder = !!course?.distributedCopy?.locked && !archived;
  const lessonReorder = useCoursePathReorder(
    courseId ?? '',
    visibleNodes,
    lessons ?? [],
    courseCards ?? [],
    lessonLinks ?? [],
    authoring || localOrder,
    notifyReorderError,
    localOrder,
    learnerCheckpointIds,
    examDateContext?.specificationContext,
  );

  usePageShortcuts({
    s: dataLoaded && course && !archived ? () => openStudySheet(courseId) : undefined,
  });

  // Wait for course and lesson data before showing access-dependent actions.
  if (!dataLoaded) {
    return <PageLoading />;
  }

  // Course not found.
  if (course === null) {
    return (
      <MissingRecord message="This course could not be found." to="/">
        Back to Today
      </MissingRecord>
    );
  }

  const lastLesson = resolveCourseLessonOrder(course, lessons, assessments, practiceNodes).at(-1);
  const orderReason = course.localLessonOrder
    ? localLessonOrderUnavailableReason(course, lessons, assessments, practiceNodes)
    : undefined;
  const orderNotice = orderReason ? (
    <p role="status" className="text-sm text-ink-soft">
      Saved lesson order is suspended. {orderReason} Using publisher order.
    </p>
  ) : null;
  const pathEditors = archived ? null : (
    <AnimatePresence>
      {selectedAssessmentId &&
        assessments.find((assessment) => assessment.id === selectedAssessmentId) && (
          <AssessmentPathEditor
            key={selectedAssessmentId}
            courseId={course.id}
            assessment={assessments.find((assessment) => assessment.id === selectedAssessmentId)!}
            schedulingOnly
            lessons={lessons}
            cards={courseCards}
            links={lessonLinks}
            preferredLessonIds={courseLessonOrderPreference(course)}
            timeZone={course.timeZone}
            onSaved={() => {
              setSelectedAssessmentId(null);
            }}
          />
        )}
      {practiceEditor && (
        <PracticeNodeEditor
          courseId={course.id}
          lessons={lessons}
          cards={courseCards}
          links={lessonLinks}
          node={practiceEditor.node}
          defaultPosition={practiceEditor.defaultPosition}
          onSaved={() => setPracticeEditor(null)}
        />
      )}
      {assessmentEditor && (
        <AssessmentPathEditor
          courseId={course.id}
          assessment={assessmentEditor.assessment}
          defaultAfterLessonId={assessmentEditor.defaultAfterLessonId}
          lessons={lessons}
          cards={courseCards}
          links={lessonLinks}
          timeZone={course.timeZone}
          preferredLessonIds={courseLessonOrderPreference(course)}
          learnerOwnedOnly={localOrder}
          schoolTest={assessmentEditor.schoolTest}
          onSaved={() => setAssessmentEditor(null)}
        />
      )}
    </AnimatePresence>
  );

  // Release-date map for the "locked" hint (see lockHintFor below) — only
  // consulted under `linear` unlock mode.
  const effectiveDates = lessonEffectiveReleaseDates(course, lessons);

  const detailForLesson = (lessonId: string) => {
    const cards = lessonCardsById.get(lessonId) ?? [];
    return {
      cardCount: cards.length,
      dueCount: cards.filter((card) => dueReviewCardIds.has(card.id)).length,
    };
  };
  return (
    <div key={course.id} className="course-column course-body">
      {orderNotice}
      {!archived && pendingUpdate && (
        <Link
          to={`/course/${courseId}/updates`}
          className="mb-3 self-start rounded-full bg-accent-soft px-4 py-2 text-sm font-semibold text-accent-ink"
        >
          Review updates
        </Link>
      )}
      {archived && <ArchivedCourseRestoreNotice />}
      <CourseOverview
        courseId={course.id}
        nodes={visibleNodes}
        lessonCount={lessons.length}
        assessments={assessments}
        timeZone={course.timeZone}
        authoring={authoring}
        localOrder={localOrder}
        learnerCheckpointIds={learnerCheckpointIds}
        archived={archived}
        announcement={lessonReorder.announcement}
        reorderFor={lessonReorder.interactionFor}
        onLessonMove={lessonReorder.moveBy}
        detailForLesson={detailForLesson}
        barsForLesson={(id) => lessonBars.get(id) ?? []}
        hue={hue}
        onEdit={
          !archived && !authoring && canEditLessons(course)
            ? () => {
                void updateCourse(course.id, { lessonViewMode: 'edit' }).catch(() =>
                  notify('Could not turn on editing. Try again.', 'negative'),
                );
              }
            : undefined
        }
        lockHint={(id) => lockHintFor(course, id, effectiveDates)}
        practiceProgress={practiceProgressByKey}
        onLessonOpen={(id) => navigate(`/course/${courseId}/lesson/${id}`)}
        onLessonCreated={(lesson) => navigate(`/course/${courseId}/lesson/${lesson.id}`)}
        onPracticeOpen={(node) =>
          authoring && node.practiceNode
            ? setPracticeEditor({ node: node.practiceNode })
            : navigate(`/course/${courseId}/study?practiceNode=${encodeURIComponent(node.nodeKey)}`)
        }
        onPracticeEdit={(node) =>
          node.practiceNode && setPracticeEditor({ node: node.practiceNode })
        }
        onAddTest={() => {
          if (!archived)
            setAssessmentEditor({ defaultAfterLessonId: lastLesson?.id ?? null, schoolTest: true });
        }}
        onAssessmentOpen={(id) => {
          const assessment = assessments.find((item) => item.id === id);
          if (!assessment || archived) return;
          if (authoring || learnerCheckpointIds.includes(id)) setAssessmentEditor({ assessment });
          else setSelectedAssessmentId(id);
        }}
        onAdd={(kind) => {
          if (localOrder && kind !== 'checkpoint') return;
          if (kind === 'practice') setPracticeEditor({ defaultPosition: lastLesson?.orderIndex });
          else if (kind === 'question-set') setAddingQuestionSet(true);
          else setAssessmentEditor({ defaultAfterLessonId: lastLesson?.id ?? null });
        }}
      />
      {pathEditors}
      {addingQuestionSet && lastLesson && (
        <QuestionSetPathEditor
          courseId={course.id}
          afterLessonId={lastLesson.id}
          onClose={() => setAddingQuestionSet(false)}
        />
      )}
    </div>
  );
}
