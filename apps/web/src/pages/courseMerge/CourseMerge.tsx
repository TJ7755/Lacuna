import { useLayoutEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate, useParams } from 'react-router-dom';
import { COURSE_PAGE_FRAME, COURSE_PAGE_TITLE } from '../../components/course/coursePageLayout';
import { MissingRecord } from '../../components/course/MissingRecord';
import { AppLink } from '../../components/ui/AppLink';
import { Button, buttonClassName } from '../../components/ui/Button';
import { CheckIcon, ChevronLeftIcon, UploadIcon } from '../../components/ui/icons';
import { PageLoading } from '../../components/ui/PageLoadingBoundary';
import { NavigationGuard, type NavigationGuardHandle } from '../../components/ui/NavigationGuard';
import { AnimatedDisclosure } from '../../components/ui/AnimatedDisclosure';
import { MeasuredHeight } from '../../components/ui/MeasuredHeight';
import { MOTION_DURATION } from '../../components/ui/motion';
import { StepSwap } from '../../components/ui/StepSwap';
import { useToast } from '../../components/ui/Toast';
import { cn } from '../../components/ui/cn';
import { db } from '../../db/schema';
import { decodeCourseFile, MAX_COURSE_FILE_BYTES, type CourseFile } from '../../db/courseFile';
import { mergeCourses, previewCourseMerge, type CourseMergeInput } from '../../db/mergeCourses';
import { useCourse } from '../../state/useCourseData';
import { speedMultiplier, useMotionSpeed } from '../../state/motionSpeed';
import { MergeWorkspace, type MergeDecisions } from './MergeWorkspace';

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
  const [motionSpeed] = useMotionSpeed();
  const feedbackDuration = `${MOTION_DURATION.feedback * speedMultiplier(motionSpeed)}s`;
  const [selected, setSelected] = useState<string[]>([]);
  const [files, setFiles] = useState<File[]>([]);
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
      (await db.courses.toArray())
        .filter((course) => course.id !== courseId)
        .sort((left, right) => left.name.localeCompare(right.name, 'en-GB')),
    [courseId],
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
      for (const file of files) {
        if (file.size > MAX_COURSE_FILE_BYTES)
          throw new Error('The course file exceeds the 100 MB limit.');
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
      className={`${COURSE_PAGE_FRAME} pb-12 [&_:is(button,a):focus-visible]:ring-0! [&_:is(button,a):focus-visible]:ring-offset-0! [&_:is(button,a):focus-visible]:underline [&_:is(button,a):focus-visible]:decoration-2 [&_:is(button,a):focus-visible]:underline-offset-4`}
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
        }}
      />
      <StepSwap className="mt-5 w-fit" stepKey={step}>
        {draft ? (
          <Button
            variant="ghost"
            className="-ml-3 gap-1.5"
            disabled={busy}
            onClick={() => navigation.current?.requestLeave()}
          >
            <ChevronLeftIcon width={16} height={16} />
            Sources
          </Button>
        ) : (
          <AppLink to={settings} className={`${buttonClassName('ghost')} -ml-3 gap-1.5`}>
            <ChevronLeftIcon width={16} height={16} />
            Course settings
          </AppLink>
        )}
      </StepSwap>
      <h1
        id="merge-title"
        ref={pageTitle}
        tabIndex={-1}
        className={`${COURSE_PAGE_TITLE} my-8 break-words focus:shadow-none`}
      >
        Merge into {courseName}
      </h1>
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
              onApply={(decisions) => void apply(decisions)}
            />
          ) : (
            <section aria-label="Merge sources">
              <form
                className="space-y-7"
                onSubmit={(event) => {
                  event.preventDefault();
                  void preview();
                }}
              >
                <fieldset className="min-w-0">
                  <legend className="sr-only">Source courses</legend>
                  <div className="overflow-hidden rounded-2xl bg-surface">
                    {sources?.map((source) => {
                      const included = selected.includes(source.id);
                      return (
                        <button
                          key={source.id}
                          type="button"
                          aria-pressed={included}
                          style={{ transitionDuration: feedbackDuration }}
                          disabled={busy}
                          className={cn(
                            'flex min-h-12 w-full items-center gap-3 px-4 py-3 text-left text-sm text-ink transition-colors',
                            included ? 'bg-accent-soft' : 'hover:bg-ink/[0.03]',
                          )}
                          onClick={() =>
                            setSelected((values) =>
                              values.includes(source.id)
                                ? values.filter((id) => id !== source.id)
                                : [...values, source.id],
                            )
                          }
                        >
                          <span
                            aria-hidden="true"
                            style={{ transitionDuration: feedbackDuration }}
                            className={cn(
                              'grid size-5 shrink-0 place-items-center rounded-full border transition-colors',
                              included
                                ? 'border-accent bg-accent text-accent-fg'
                                : 'border-line-strong',
                            )}
                          >
                            <CheckIcon
                              width={12}
                              height={12}
                              className={cn('transition-opacity', !included && 'opacity-0')}
                              style={{ transitionDuration: feedbackDuration }}
                            />
                          </span>
                          <span className="min-w-0 break-words">{source.name}</span>
                        </button>
                      );
                    })}
                    {sources?.length === 0 && (
                      <p className="px-2 py-4 text-sm text-ink-soft">No other courses</p>
                    )}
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
                    setFiles(Array.from(event.currentTarget.files ?? []));
                    event.currentTarget.value = '';
                  }}
                />
                <div>
                  <MeasuredHeight>
                    {files.length > 0 && (
                      <ul aria-label="Selected files" className="space-y-2 pb-7">
                        {files.map((file, index) => (
                          <li
                            key={index}
                            className="flex flex-wrap items-center justify-between gap-2"
                          >
                            <span className="break-all text-sm text-ink">{file.name}</span>
                            <Button
                              type="button"
                              variant="ghost"
                              aria-label={`Remove ${file.name}`}
                              disabled={busy}
                              onClick={() =>
                                setFiles((current) => current.filter((_, item) => item !== index))
                              }
                            >
                              Remove
                            </Button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </MeasuredHeight>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <Button
                      type="button"
                      variant="ghost"
                      className="-ml-3"
                      disabled={busy}
                      onClick={() => fileInput.current?.click()}
                    >
                      <UploadIcon width={16} height={16} />
                      Upload course files
                    </Button>
                    <Button
                      type="submit"
                      variant="primary"
                      disabled={busy || (!selected.length && !files.length)}
                    >
                      Review merge
                    </Button>
                  </div>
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
      <AnimatedDisclosure open={Boolean(error)} innerClassName="pt-4">
        <p role="alert" className="text-sm text-negative">
          {error}
        </p>
      </AnimatedDisclosure>
    </div>
  );
}
