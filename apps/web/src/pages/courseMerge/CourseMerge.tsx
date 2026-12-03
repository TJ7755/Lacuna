import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate, useParams } from 'react-router-dom';
import { COURSE_PAGE_FRAME, COURSE_PAGE_TITLE } from '../../components/course/coursePageLayout';
import { MissingRecord } from '../../components/course/MissingRecord';
import { AppLink } from '../../components/ui/AppLink';
import { Button, buttonClassName } from '../../components/ui/Button';
import { ChevronLeftIcon, UploadIcon } from '../../components/ui/icons';
import { PageLoading } from '../../components/ui/PageLoadingBoundary';
import { NavigationGuard, type NavigationGuardHandle } from '../../components/ui/NavigationGuard';
import { SectionCard } from '../../components/ui/SectionCard';
import { StepSwap } from '../../components/ui/StepSwap';
import { useToast } from '../../components/ui/Toast';
import { db } from '../../db/schema';
import { decodeCourseFile, MAX_COURSE_FILE_BYTES, type CourseFile } from '../../db/courseFile';
import { mergeCourses, previewCourseMerge, type CourseMergeInput } from '../../db/mergeCourses';
import { useCourse } from '../../state/useCourseData';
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
  const [selected, setSelected] = useState<string[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [draft, setDraft] = useState<{
    input: CourseMergeInput;
    preview: Awaited<ReturnType<typeof previewCourseMerge>>;
  }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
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
    <div className={`${COURSE_PAGE_FRAME} pb-12`}>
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
      <AppLink to={settings} className={`${buttonClassName('ghost')} mt-5 -ml-3 gap-1.5`}>
        <ChevronLeftIcon width={16} height={16} />
        Course settings
      </AppLink>
      <header className="mb-8 mt-5">
        <p className="mb-1 text-sm font-semibold text-ink-soft">{courseName}</p>
        <h1 className={COURSE_PAGE_TITLE}>{draft ? 'Merge editor' : 'Merge courses'}</h1>
      </header>
      <StepSwap stepKey={draft ? 'workspace' : 'sources'} direction={draft ? 1 : -1} moveFocus>
        {draft ? (
          <MergeWorkspace
            preview={draft.preview}
            files={draft.input.files}
            busy={busy}
            onBack={() => navigation.current?.requestLeave()}
            onEdit={() => {
              edited.current = true;
            }}
            onApply={(decisions) => void apply(decisions)}
          />
        ) : (
          <SectionCard className="max-w-2xl">
            <h2 tabIndex={-1} className="mb-3 text-lg font-semibold text-ink">
              Source courses
            </h2>
            <form
              className="space-y-5"
              onSubmit={(event) => {
                event.preventDefault();
                void preview();
              }}
            >
              <fieldset className="space-y-2">
                <legend className="sr-only">Courses to merge</legend>
                {sources?.map((source) => (
                  <label
                    key={source.id}
                    className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium text-ink hover:bg-ink/5 has-checked:bg-accent/10"
                  >
                    <input
                      type="checkbox"
                      className="accent-accent"
                      checked={selected.includes(source.id)}
                      disabled={busy}
                      onChange={(event) =>
                        setSelected((values) =>
                          event.target.checked
                            ? [...values, source.id]
                            : values.filter((id) => id !== source.id),
                        )
                      }
                    />
                    {source.name}
                  </label>
                ))}
                {sources?.length === 0 && (
                  <p className="text-sm text-ink-soft">Upload a course file to continue.</p>
                )}
              </fieldset>
              <input
                ref={fileInput}
                type="file"
                className="hidden"
                aria-label="Course files to merge"
                multiple
                accept=".lacuna"
                onChange={(event) => setFiles(Array.from(event.target.files ?? []))}
              />
              {files.length > 0 && (
                <ul aria-label="Selected files" className="space-y-2">
                  {files.map((file, index) => (
                    <li key={index} className="flex flex-wrap items-center justify-between gap-2">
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
              <div className="flex flex-wrap gap-2">
                <Button
                  type="submit"
                  variant="primary"
                  disabled={busy || (!selected.length && !files.length)}
                >
                  Review merge
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={busy}
                  onClick={() => fileInput.current?.click()}
                >
                  <UploadIcon width={16} height={16} />
                  Upload course files
                </Button>
              </div>
            </form>
          </SectionCard>
        )}
      </StepSwap>
      {busy && (
        <p role="status" className="mt-4 text-sm text-ink-soft">
          Working…
        </p>
      )}
      {error && (
        <p role="alert" className="mt-4 text-sm text-negative">
          {error}
        </p>
      )}
    </div>
  );
}
