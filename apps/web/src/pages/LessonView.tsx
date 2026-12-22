// Lesson page: its name and cards as a strip, then notes and cards to read, with studying as
// the one main action. It renders in one of two modes, resolved by src/course/lessonViewMode.ts:
// View (read-only) or Edit (the same layout with edit controls), driven by the course's own
// Course.lessonViewMode.
// Route: /course/:courseId/lesson/:lessonId
// British English throughout.

import { useEffect, useMemo, useRef, useState } from 'react';
import { RelatedQuestionSets } from '../components/question-sets/RelatedQuestionSets';
import { MissingRecord } from '../components/course/MissingRecord';
import { CardStrip } from '../components/course/CardStrip';
import { CourseFoot } from '../components/course/CourseFoot';
import { DeckFind } from '../components/search/DeckFind';
import { EditableName } from '../components/ui/EditableName';
import { useCourseColours, useOptionalSidebarData } from '../state/ShellCourseData';
import { PageLoading } from '../components/ui/PageLoadingBoundary';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useLessonViewData } from '../state/useLessonViewData';
import { LessonNotesCard } from '../components/notes/LessonNotesCard';
import { LessonCardsList } from '../components/cards/LessonCardsList';
import { LessonSpellingControl } from '../components/cards/LessonSpellingControl';
import { Button } from '../components/ui/Button';
import { updateCourse } from '../db/courseRepository';
import { ArchivedCourseRestoreNotice } from '../components/course/ArchivedCourseState';
import {
  canEditLessons,
  isLessonAuthoringMode,
  resolveLessonViewMode,
} from '../course/lessonViewMode';
import { reorderLessons, updateLesson } from '../db/lessonRepository';
import { moveLessonIds } from '../components/course/useLessonPathReorder';
import {
  focusAfterLessonDeletion,
  LessonActionsMenu,
  lessonContextMenu,
} from '../components/course/LessonActionsMenu';
import type { MenuHandle } from '../components/ui/Menu';
import { useToast } from '../components/ui/Toast';
import { SimpleLearnOptions } from '../components/learn/SimpleLearnOptions';
import { usePageShortcuts } from '../hooks/usePageShortcuts';
import './lessonView.css';

export function LessonView() {
  const { courseId, lessonId } = useParams<{ courseId: string; lessonId: string }>();

  const navigate = useNavigate();
  // A caller can request focus on the first card action.
  const focusNewCard =
    (useLocation().state as { focusNewCard?: boolean } | null)?.focusNewCard === true;
  const { notify } = useToast();
  const lessonMenu = useRef<MenuHandle>(null);
  const { lesson, course, lessons, notes, lessonCards } = useLessonViewData(courseId, lessonId);
  // Counts requests to rename the lesson from its menu.
  const [renames, setRenames] = useState(0);
  const bars = useOptionalSidebarData()?.bars[courseId ?? ''];
  const hue = useCourseColours().get(courseId ?? '');
  const lessonBars = useMemo(() => {
    const ids = new Set(lessonCards?.map((card) => card.id));
    return bars?.filter((bar) => ids.has(bar.cardId)) ?? [];
  }, [bars, lessonCards]);
  const newCardRef = useRef<HTMLButtonElement>(null);
  const awaitsFirstCard = focusNewCard && lessonCards?.length === 0;
  useEffect(() => {
    if (awaitsFirstCard) newCardRef.current?.focus();
  }, [awaitsFirstCard]);

  const shortcutArchived = course?.archived === true;
  usePageShortcuts({
    s:
      !shortcutArchived && lessonCards && lessonCards.length > 0
        ? () => navigate(`/lesson/${encodeURIComponent(lessonId ?? '')}/learn`)
        : undefined,
    n:
      courseId &&
      lessonId &&
      course &&
      !shortcutArchived &&
      isLessonAuthoringMode(course) &&
      resolveLessonViewMode(course) === 'edit'
        ? () => navigate(`/course/${courseId}/lesson/${lessonId}/cards/new`)
        : undefined,
  });

  // Loading state.
  if (
    lesson === undefined ||
    course === undefined ||
    lessons === undefined ||
    notes === undefined ||
    lessonCards === undefined
  ) {
    return <PageLoading />;
  }

  // Not found.
  if (lesson === null || course === null) {
    return (
      <MissingRecord
        message={
          lesson === null ? 'This lesson could not be found.' : 'This course could not be found.'
        }
        to={courseId ? `/course/${courseId}` : '/'}
      >
        {courseId ? 'Back to course' : 'Back to Today'}
      </MissingRecord>
    );
  }

  const archived = course.archived === true;

  const viewMode = archived ? 'study' : resolveLessonViewMode(course);
  const switchToEdit =
    !archived && canEditLessons(course)
      ? () =>
          void updateCourse(course.id, { lessonViewMode: 'edit' }).catch(() => {
            notify('Could not switch to Edit. Try again.', 'negative');
          })
      : undefined;
  const authoring = !archived && isLessonAuthoringMode(course);
  const lessonPosition = lessons.findIndex((candidate) => candidate.id === lesson.id);
  const editing = viewMode === 'edit';
  const hasCards = lessonCards.length > 0;
  const notesView = (editing || notes.length > 0) && (
    <LessonNotesCard lessonId={lesson.id} notes={notes} editable={editing} />
  );
  const newCard = (primary: boolean) => (
    <Button
      ref={newCardRef}
      variant={primary ? 'primary' : 'ghost'}
      size={primary ? 'lg' : undefined}
      className={primary ? 'w-full max-w-md' : undefined}
      onClick={() => navigate(`/course/${course.id}/lesson/${lesson.id}/cards/new`)}
    >
      New card
    </Button>
  );

  return (
    <div
      key={lesson.id}
      data-lesson-workspace-mode={viewMode}
      className="course-column course-body gap-6 pt-2"
    >
      <div>
        <div
          className="lesson-title"
          {...(authoring ? lessonContextMenu(() => lessonMenu.current) : undefined)}
        >
          <EditableName
            name={lesson.name}
            label="Lesson name"
            startSignal={renames}
            onRename={authoring ? (name) => updateLesson(lesson.id, { name }) : undefined}
          />
          <DeckFind cards={lessonCards} course={course} lesson={lesson} />
          {authoring && (
            <LessonActionsMenu
              lesson={lesson}
              position={lessonPosition}
              count={lessons.length}
              handle={lessonMenu}
              onRename={() => setRenames((count) => count + 1)}
              onMove={(delta) => {
                const ids = lessons.map((candidate) => candidate.id);
                reorderLessons(
                  course.id,
                  moveLessonIds(ids, lesson.id, lessonPosition + delta),
                ).catch(() => notify('Lesson order could not be saved.', 'negative'));
              }}
              onDeleted={() => {
                void navigate(`/course/${course.id}`);
                focusAfterLessonDeletion(['#course-path-heading', 'main h1']);
              }}
            />
          )}
        </div>
        {lesson.description && <p className="mt-2 text-ink-soft">{lesson.description}</p>}
        {archived && <ArchivedCourseRestoreNotice />}
      </div>

      {hasCards && (
        <CardStrip
          courseId={`${course.id}:${lesson.id}`}
          bars={lessonBars}
          hue={hue}
          className="lesson-strip"
        />
      )}
      {notes.length > 0 && notesView}
      {hasCards ? (
        <LessonCardsList
          courseId={course.id}
          lessonId={lesson.id}
          cards={lessonCards}
          editable={editing}
        />
      ) : (
        <p className="text-ink-soft">No cards yet.</p>
      )}
      {notes.length === 0 && notesView}
      {(authoring || (!archived && hasCards)) && (
        <div>
          {authoring && <LessonSpellingControl lesson={lesson} />}
          {!archived && hasCards && (
            <SimpleLearnOptions courseId={course.id} initialLessonId={lesson.id} />
          )}
        </div>
      )}
      <RelatedQuestionSets courseId={course.id} lessonId={lesson.id} />

      {!archived && (hasCards || editing || switchToEdit) && (
        <CourseFoot
          more={
            <>
              {editing && hasCards && newCard(false)}
              {!editing && switchToEdit && (
                <Button variant="ghost" onClick={switchToEdit}>
                  Edit
                </Button>
              )}
            </>
          }
        >
          {hasCards ? (
            // Named for its scope: course-level Study opens the session plan instead.
            <Button
              variant="primary"
              size="lg"
              className="w-full max-w-md"
              onClick={() => navigate(`/lesson/${encodeURIComponent(lesson.id)}/learn`)}
            >
              Study lesson
            </Button>
          ) : (
            editing && newCard(true)
          )}
        </CourseFoot>
      )}
    </div>
  );
}
