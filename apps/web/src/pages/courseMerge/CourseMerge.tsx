import { useCallback, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate, useParams } from 'react-router-dom';
import { EditorHead } from '../../components/editor/EditorHead';
import { EditorFoot } from '../../components/editor/EditorFoot';
import { MissingRecord } from '../../components/course/MissingRecord';
import { Button } from '../../components/ui/Button';
import { CloseIcon, UploadIcon } from '../../components/ui/icons';
import { PageLoading } from '../../components/ui/PageLoadingBoundary';
import { NavigationGuard, type NavigationGuardHandle } from '../../components/ui/NavigationGuard';
import { AnimatedDisclosure } from '../../components/ui/AnimatedDisclosure';
import { MeasuredHeight } from '../../components/ui/MeasuredHeight';
import { StepSwap } from '../../components/ui/StepSwap';
import { useToast } from '../../components/ui/Toast';
import { JoinedStrip } from '../../components/course/JoinedStrip';
import '../../components/course/courseRows.css';
import { db } from '../../db/schema';
import { decodeCourseFile, MAX_COURSE_FILE_BYTES, type CourseFile } from '../../db/courseFile';
import { mergeCourses, previewCourseMerge, type CourseMergeInput } from '../../db/mergeCourses';
import { useCourse } from '../../state/useCourseData';
import { useCourseColours, useOptionalSidebarData } from '../../state/ShellCourseData';
import { joinedBars, pileCards, type MergePile, type Review } from './mergeBars';
import { MergeWorkspace, type MergeDecisions } from './MergeWorkspace';

/** A row shows this many bars; the rest of a larger course joins from nothing. */
const ROW_BARS = 80;

function cardCount({ payload }: CourseFile) {
  return payload.lessons.reduce(
    (sum, lesson) => sum + lesson.cards.length,
    payload.bankCards?.length ?? 0,
  );
}

export default function CourseMerge() {
  const { courseId } = useParams<{ courseId: string }>();
  const course = useCourse(courseId);
  if (course === undefined) return <PageLoading />;
  if (!course || course.archived || course.distributedCopy?.locked) {
    return (
      <MissingRecord message="Choose an editable course to merge into." to="/">
        Back to courses
      </MissingRecord>
    );
  }
  return <CourseMergePage key={course.id} courseId={course.id} courseName={course.name} />;
}

function CourseMergePage({ courseId, courseName }: { courseId: string; courseName: string }) {
  const navigate = useNavigate();
  const { notify } = useToast();
  const [selected, setSelected] = useState<string[]>([]);
  const [files, setFiles] = useState<{ file: File; id: string; cards: number }[]>([]);
  const [review, setReview] = useState<Review[]>();
  const met = useOptionalSidebarData()?.bars;
  const colours = useCourseColours();
  const rows = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<{
    input: CourseMergeInput;
    preview: Awaited<ReturnType<typeof previewCourseMerge>>;
  }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const pageTitle = useRef<HTMLHeadingElement>(null);
  const navigation = useRef<NavigationGuardHandle>(null);
  const edited = useRef(false);
  const sources = useLiveQuery(
    async () =>
      Promise.all(
        (await db.courses.toArray())
          .sort((left, right) => left.name.localeCompare(right.name, 'en-GB'))
          .map(async ({ id, name }) => ({
            id,
            name,
            cardIds: await db.cards.where('courseId').equals(id).primaryKeys(),
          })),
      ),
    [],
  );
  const piles = useMemo(
    () =>
      new Map(
        sources?.map(({ id, cardIds }): [string, MergePile] => [
          id,
          { id, cards: pileCards(cardIds, met?.[id]), hue: colours.get(id) },
        ]),
      ),
    [colours, met, sources],
  );
  const others = sources?.filter((source) => source.id !== courseId);
  const bars = useMemo(
    () =>
      joinedBars(
        piles.get(courseId)?.cards ?? [],
        [
          ...selected.flatMap((id) => piles.get(id) ?? []),
          ...files.map(({ id, cards }) => ({
            id,
            cards: pileCards(Array.from({ length: cards }, (_, index) => `${id}:${index}`)),
          })),
        ],
        review,
      ),
    [courseId, files, piles, review, selected],
  );
  // A bar joins from the row that was pressed and goes back to it.
  const placeOf = useCallback(
    (id: string) =>
      rows.current?.querySelector(`[data-card="${CSS.escape(id)}"]`)?.getBoundingClientRect(),
    [],
  );
  const settings = `/course/${courseId}/settings`;
  const step = draft ? 'review' : 'sources';

  useLayoutEffect(() => {
    pageTitle.current?.focus({ preventScroll: true });
  }, [step]);

  async function preview() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const decoded: CourseFile[] = [];
      for (const { file } of files) {
        if (file.size > MAX_COURSE_FILE_BYTES)
          throw new Error('Course files must be 100 MB or smaller.');
        decoded.push(await decodeCourseFile(await file.text()));
      }
      const input = { courseIds: selected, files: decoded };
      setDraft({ input, preview: await previewCourseMerge(courseId, input) });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not prepare the merge.');
    } finally {
      setBusy(false);
    }
  }

  async function addFiles(chosen: File[]) {
    // The chart only needs a count; a file that cannot be read says so when it is reviewed.
    const added = await Promise.all(
      chosen.map(async (file) => ({
        file,
        id: crypto.randomUUID(),
        cards:
          file.size > MAX_COURSE_FILE_BYTES
            ? 0
            : await file
                .text()
                .then(decodeCourseFile)
                .then((decoded) => cardCount(decoded))
                .catch(() => 0),
      })),
    );
    setFiles((current) => [...current, ...added]);
  }

  async function apply(decisions: MergeDecisions) {
    if (!draft || busy) return;
    setBusy(true);
    setError('');
    try {
      await mergeCourses(courseId, draft.input, draft.preview.fingerprint, decisions);
      edited.current = false;
      notify('Courses merged.', 'neutral');
      await navigate(settings);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not merge these courses.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="course-column course-body"
      data-wide
      style={{ '--wide': '1000px' } as CSSProperties}
    >
      <NavigationGuard
        ref={navigation}
        active={() => edited.current}
        title="Discard merge edits?"
        message="Your choices and edits for this merge will be lost."
        leaveLabel="Discard edits"
        onExplicitLeave={() => {
          edited.current = false;
          setError('');
          setDraft(undefined);
          setReview(undefined);
        }}
      />
      <EditorHead
        title={`Merge into ${courseName}`}
        titleRef={pageTitle}
        backLabel={draft ? 'Sources' : 'Course settings'}
        link={draft ? undefined : { to: settings }}
        onBack={() => {
          if (!busy) navigation.current?.requestLeave();
        }}
      />
      {bars.length > 0 && <JoinedStrip bars={bars} place={placeOf} />}
      <MeasuredHeight>
        <StepSwap stepKey={step} direction={draft ? 1 : -1}>
          {draft ? (
            <MergeWorkspace
              preview={draft.preview}
              files={draft.input.files}
              busy={busy}
              onEdit={() => {
                edited.current = true;
              }}
              onReview={setReview}
              onApply={(decisions) => void apply(decisions)}
            />
          ) : (
            <section aria-label="Merge sources">
              <form
                id="merge-sources"
                className="editor-body"
                onSubmit={(event) => {
                  event.preventDefault();
                  void preview();
                }}
              >
                <fieldset className="min-w-0">
                  <legend className="sr-only">Source courses</legend>
                  <div ref={rows} className="course-rows">
                    {others?.map((source) => {
                      const included = selected.includes(source.id);
                      const pile = piles.get(source.id);
                      return (
                        <button
                          key={source.id}
                          type="button"
                          aria-pressed={included}
                          aria-label={source.name}
                          data-press="none"
                          disabled={busy}
                          className="course-row"
                          onClick={() =>
                            setSelected((values) =>
                              values.includes(source.id)
                                ? values.filter((id) => id !== source.id)
                                : [...values, source.id],
                            )
                          }
                        >
                          <span className="course-row-name">
                            <span>{source.name}</span>
                            <small className="tabular-nums">{source.cardIds.length || ''}</small>
                          </span>
                          {pile && pile.cards.length > 0 && (
                            <span
                              className="card-strip"
                              data-away={included || undefined}
                              aria-hidden="true"
                              style={{ '--strip-hue': pile.hue } as CSSProperties}
                            >
                              {pile.cards.slice(0, ROW_BARS).map((card) => (
                                <i
                                  key={card.id}
                                  data-card={card.id}
                                  data-state="due"
                                  style={{ transform: `scaleY(${card.height.toFixed(3)})` }}
                                />
                              ))}
                            </span>
                          )}
                        </button>
                      );
                    })}
                    {files.map(({ file, id, cards }) => (
                      <div key={id} className="relative">
                        <div className="course-row" data-action="">
                          <span className="course-row-name">
                            <span className="break-all">{file.name}</span>
                            <small className="tabular-nums">{cards || ''}</small>
                          </span>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="absolute right-1.5 top-1.5 w-11 px-0!"
                          aria-label={`Remove ${file.name}`}
                          disabled={busy}
                          onClick={() =>
                            setFiles((current) => current.filter((item) => item.id !== id))
                          }
                        >
                          <CloseIcon width={16} height={16} />
                        </Button>
                      </div>
                    ))}
                  </div>
                </fieldset>
                <input
                  ref={fileInput}
                  type="file"
                  className="hidden"
                  aria-label="Course files to merge"
                  multiple
                  accept=".lacuna"
                  onChange={(event) => {
                    void addFiles(Array.from(event.currentTarget.files ?? []));
                    event.currentTarget.value = '';
                  }}
                />
                <div className="-ml-3.5">
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => fileInput.current?.click()}
                  >
                    <UploadIcon width={16} height={16} />
                    Add a file
                  </Button>
                </div>
              </form>
            </section>
          )}
        </StepSwap>
      </MeasuredHeight>
      <AnimatedDisclosure open={busy} innerClassName="pt-4">
        <p role="status" className="text-sm text-ink-soft">
          Working…
        </p>
      </AnimatedDisclosure>
      {draft ? (
        <AnimatedDisclosure open={Boolean(error)} innerClassName="pt-4">
          <p role="alert" className="text-sm text-negative">
            {error}
          </p>
        </AnimatedDisclosure>
      ) : (
        <EditorFoot label="Review merge" error={error}>
          <Button
            type="submit"
            form="merge-sources"
            variant="primary"
            size="lg"
            data-lead
            disabled={busy || (!selected.length && !files.length)}
          >
            Review
          </Button>
        </EditorFoot>
      )}
    </div>
  );
}
