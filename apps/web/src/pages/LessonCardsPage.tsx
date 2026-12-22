import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { AnimatePresence } from 'motion/react';
import {
  useLocation,
  useNavigate,
  useNavigationType,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import { isLessonAuthoringMode } from '../course/lessonViewMode';
import { useLessonViewData } from '../state/useLessonViewData';
import { useLessonCardLinks, useOcclusions, useSequences } from '../state/useCourseData';
import { usePageShortcuts } from '../hooks/usePageShortcuts';
import { originFrom, useReturn } from '../utils/editorOrigin';
import { orderOcclusionSiblings } from '../components/cards/lessonCardRow';
import { LessonCardDocument } from '../components/cards/LessonCardDocument';
import { LessonCardsSection } from '../components/cards/LessonCardsSection';
import { CourseFoot } from '../components/course/CourseFoot';
import { MissingRecord } from '../components/course/MissingRecord';
import { AppLink } from '../components/ui/AppLink';
import { Button } from '../components/ui/Button';
import { ChevronLeftIcon } from '../components/ui/icons';
import { PageLoading } from '../components/ui/PageLoadingBoundary';
import './lessonCards.css';

export function LessonCardsPage() {
  const { courseId, lessonId } = useParams<{ courseId: string; lessonId: string }>();
  const { lesson, course, lessonCards, lessonDeck } = useLessonViewData(courseId, lessonId);
  const links = useLessonCardLinks(lessonId);
  const occlusions = useOcclusions(courseId);
  const sequences = useSequences(courseId);
  const [params] = useSearchParams();
  const location = useLocation();
  const navigation = useNavigationType();
  const navigate = useNavigate();
  const documentRef = useRef<HTMLDivElement>(null);
  const selected = params.get('card');
  const [selecting, setSelecting] = useState(false);
  const focusedOnArrival = useRef(false);
  const skipEntrance = useRef(navigation === 'POP');
  const returnTo = useReturn({
    path: `/course/${courseId}/lesson/${lessonId}`,
    label: 'Back to lesson',
  });
  const ordered = orderOcclusionSiblings(lessonCards ?? [], occlusions ?? []);
  const editable = Boolean(course && !course.archived && isLessonAuthoringMode(course));

  function moveCard(direction: number) {
    if (documentRef.current?.querySelector('[aria-expanded="true"]')) return;
    const rows = Array.from(
      documentRef.current?.querySelectorAll<HTMLElement>('[data-lesson-card]') ?? [],
    );
    const focused = rows.findIndex((row) => row.contains(document.activeElement));
    const target =
      rows[Math.max(0, Math.min(rows.length - 1, focused < 0 ? 0 : focused + direction))];
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: 'nearest' });
  }
  usePageShortcuts({
    arrowdown: () => moveCard(1),
    j: () => moveCard(1),
    arrowup: () => moveCard(-1),
    k: () => moveCard(-1),
    e: editable
      ? () => {
          const row = document.activeElement?.closest('[data-lesson-card]');
          row?.querySelector<HTMLButtonElement>('button[data-card-edit]')?.click();
        }
      : undefined,
  });

  useEffect(() => {
    if (ordered.length > 0) skipEntrance.current = true;
  }, [ordered.length]);

  useEffect(() => {
    if (
      focusedOnArrival.current ||
      !lessonCards ||
      !occlusions ||
      !sequences ||
      !links ||
      (editable && lessonCards.length > 0 && !lessonDeck)
    )
      return;
    focusedOnArrival.current = true;
    // Browser Back restores the document's existing position through scrollMemory.
    if (!selected || navigation === 'POP') return;
    const target = document.getElementById(`lesson-card-${selected}`);
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: 'start' });
  }, [lessonCards, occlusions, sequences, selected, navigation, links, lessonDeck, editable]);

  if (
    lesson === undefined ||
    course === undefined ||
    lessonCards === undefined ||
    occlusions === undefined ||
    sequences === undefined ||
    links === undefined ||
    (editable && lessonCards.length > 0 && !lessonDeck)
  )
    return <PageLoading />;
  if (!lesson || !course || lesson.courseId !== course.id)
    return (
      <MissingRecord message="This lesson could not be found." to={`/course/${courseId}`}>
        Back to course
      </MissingRecord>
    );

  const renderDocument = (selection?: ComponentProps<typeof LessonCardDocument>['selection']) => (
    <div ref={documentRef} className="lesson-card-documents" data-page-part="">
      <AnimatePresence>
        {ordered.map((card, index) => (
          <LessonCardDocument
            key={card.id}
            card={card}
            course={course}
            lessonId={lessonId!}
            position={index + 1}
            count={ordered.length}
            staggerIndex={index}
            skipAnimation={skipEntrance.current}
            editable={editable}
            sequences={sequences}
            occlusions={occlusions}
            selection={selection}
          />
        ))}
      </AnimatePresence>
      {ordered.length === 0 && <p className="text-ink-soft">No cards yet.</p>}
    </div>
  );

  const foot = editable && (
    <CourseFoot hidden={selecting}>
      <Button
        variant="primary"
        size="lg"
        className="w-full max-w-md"
        onClick={() =>
          void navigate(`/course/${courseId}/lesson/${lessonId}/cards/new`, {
            state: originFrom(location, 'Lesson cards'),
          })
        }
      >
        New card
      </Button>
    </CourseFoot>
  );

  const renderPageHeader = (actions?: ReactNode) => (
    <header
      className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2"
      data-page-part=""
    >
      <h1 className="lesson-cards-title">{lesson.name}</h1>
      {actions && <div className="flex flex-wrap items-center gap-1">{actions}</div>}
    </header>
  );

  return (
    <div className="course-column course-body">
      <AppLink
        {...returnTo.linkProps}
        className="inline-flex min-h-11 items-center gap-1.5 self-start rounded-md text-sm text-ink-soft hover:text-ink focus-visible:ring-2 focus-visible:ring-accent-ink"
      >
        <ChevronLeftIcon width={14} height={14} />
        {returnTo.label}
      </AppLink>
      {editable && lessonCards.length > 0 && lessonDeck ? (
        <LessonCardsSection
          courseId={course.id}
          lessonId={lessonId!}
          lessonName={lesson.name}
          lessonCards={ordered}
          lessonSchedulingConfig={lessonDeck}
          linkedCardIds={new Set(links.map((link) => link.cardId))}
          renderHeader={({ selectButton, selectMode, settingsControl }) =>
            renderPageHeader(
              <>
                {selectButton}
                {!selectMode && settingsControl}
              </>,
            )
          }
          renderCards={renderDocument}
          onSelectModeChange={setSelecting}
        />
      ) : (
        <>
          {renderPageHeader()}
          {renderDocument()}
        </>
      )}
      {foot}
    </div>
  );
}
