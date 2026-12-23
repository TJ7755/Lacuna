import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useEditorKeys } from '../../hooks/dialogKeys';
import { CardImportDialog } from './CardImportDialog';
import { SharedCourseImport } from './SharedCourseImport';
import { ImportDestination, useImportDestination } from './ImportDestination';
import { importCardsToDestination } from '../../db/cardImport';
import { useCourseColours } from '../../state/ShellCourseData';
import { CourseFoot } from '../course/CourseFoot';
import '../course/coursePage.css';
import { useToast } from '../ui/Toast';
import { Button } from '../ui/Button';
import './ImportPanel.css';
import { normaliseShortClassCode } from '../../insights/classCode';
import { countOf } from '../../utils/plural';
import { CourseLibraryPicker, type LibraryBrowseState } from './CourseLibraryPicker';
import { ShareLinkImport } from './ShareLinkImport';
import type { LibraryCourse } from '../../library/catalogue';
import { IMPORT_FILES } from './importFiles';
import { onboardingDestination } from '../../onboarding/onboardingState';

type Source = 'library' | 'class' | 'lacuna' | 'anki' | 'text';
const sources = [
  { id: 'library', title: 'Course library', detail: 'Ready-made GCSE and IGCSE courses' },
  { id: 'lacuna', title: 'Lacuna course', detail: 'File, link, code or QR' },
  { id: 'anki', title: 'Anki deck', detail: 'Keeps your progress and media' },
  { id: 'text', title: 'Text or spreadsheet', detail: 'Paste cards or open a file' },
  { id: 'class', title: 'Join a class', detail: 'Use your teacher’s code' },
] as const;
const titles = Object.fromEntries(sources.map(({ id, title }) => [id, title])) as Record<
  Source,
  string
>;

function sourceOf(file: File): Source {
  if (/\.lacuna$/i.test(file.name)) return 'lacuna';
  return /\.apkg$/i.test(file.name) ? 'anki' : 'text';
}

/** Where each step starts typing; a chosen course is still loading, so its way back comes first. */
function firstField(source: Source, chosen: boolean): string {
  if (source === 'library') return chosen ? '.import-back' : '#import-library-search';
  if (source === 'class') return '#join-class-code';
  if (source === 'lacuna') return 'textarea[aria-label="Share link or code to import"]';
  return '#card-import-text';
}

export function ImportPanel({
  onClose,
  onBusyChange,
  initialFile,
  page = false,
}: {
  onClose?: () => void;
  /** A file already chosen opens its own steps at once. */
  initialFile?: File;
  onBusyChange?: (busy: boolean) => void;
  /** Fills a page, so it carries the page's heading and way back. */
  page?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [libraryBrowse, setLibraryBrowse] = useState<LibraryBrowseState>({
    query: '',
    subject: null,
  });
  useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);
  const [params] = useSearchParams();
  const [source, setSource] = useState<Source | null>(() =>
    initialFile ? sourceOf(initialFile) : params.has('join') ? 'class' : null,
  );
  const [classCode, setClassCode] = useState('');
  const [classError, setClassError] = useState<string | null>(null);
  const [file, setFile] = useState(initialFile);
  // Each choice gets its own token, so a late import from an earlier choice, or from a closed
  // panel, never navigates.
  const [libraryCourse, setLibraryCourse] = useState<{
    course: LibraryCourse;
    shareUrl: string;
    token: symbol;
  }>();
  const activeLibraryCourse = useRef<symbol>(undefined);
  activeLibraryCourse.current = libraryCourse?.token;
  useEffect(
    () => () => {
      activeLibraryCourse.current = undefined;
    },
    [],
  );
  const [dragging, setDragging] = useState(false);
  const [pastedText, setPastedText] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const sourceButtons = useRef<Partial<Record<Source, HTMLButtonElement | null>>>({});
  const returnSource = useRef<Source | null>(params.has('join') ? 'class' : null);
  const navigate = useNavigate();
  const { notify } = useToast();
  const draft = useImportDestination();
  const { setTitle } = draft;
  const colours = useCourseColours();
  // A new course takes the colour after the ones already in use.
  const hue = colours.get(draft.courseId) ?? `hsl(var(--series-${(colours.size % 6) + 1}))`;

  useLayoutEffect(() => {
    if (source) {
      root.current
        ?.querySelector<HTMLElement>(firstField(source, !!libraryCourse))
        ?.focus({ preventScroll: true });
      return;
    }
    sourceButtons.current[returnSource.current ?? 'library']?.focus({ preventScroll: true });
    returnSource.current = null;
  }, [source, libraryCourse]);

  function chooseFile(next: File | undefined) {
    if (!next) return;
    setFile(next);
    const nextSource = sourceOf(next);
    returnSource.current = nextSource;
    setSource(nextSource);
  }
  function browse(accept: string) {
    if (!input.current) return;
    input.current.accept = accept;
    input.current.click();
  }
  function reset() {
    setSource(null);
    setFile(undefined);
    setLibraryCourse(undefined);
  }
  function back() {
    if (libraryCourse) setLibraryCourse(undefined);
    else if (source) reset();
    else onClose?.();
  }
  // Escape returns to the source list while nothing has been entered; the card import form
  // claims its own keys first.
  const keys = useEditorKeys({
    onCancel: () => {
      if (!busy) back();
    },
  });
  const Title = page ? 'h1' : 'h2';

  return (
    <div
      ref={root}
      className="import-panel"
      data-page={page || undefined}
      data-dragging={dragging || undefined}
      {...keys}
      onKeyDown={(event) => {
        keys.onKeyDown(event);
        // An active editor owns Escape even when it keeps a draft instead of cancelling.
        // A surrounding sheet must not interpret that refusal as permission to close.
        if (event.key === 'Escape' && source) event.preventDefault();
      }}
      onDragOver={(event) => {
        if (source) return;
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragging(false);
      }}
      onDrop={(event) => {
        setDragging(false);
        if (source) return;
        event.preventDefault();
        chooseFile(event.dataTransfer.files[0]);
      }}
    >
      {(page || source) && (
        <header className="course-head">
          <Title>
            {libraryCourse ? libraryCourse.course.subject : source ? titles[source] : 'Import'}
          </Title>
          <Button
            variant="ghost"
            className="import-back"
            disabled={busy}
            aria-label={
              libraryCourse
                ? 'Back to the course library'
                : source
                  ? 'Back to import sources'
                  : undefined
            }
            onClick={back}
          >
            Back
          </Button>
        </header>
      )}
      {!source ? (
        <>
          <ul className="import-sources" aria-label="Import from">
            {sources.map(({ id, title, detail }) => (
              <li key={id}>
                <button
                  type="button"
                  data-press="none"
                  ref={(button) => {
                    sourceButtons.current[id] = button;
                  }}
                  onClick={() => {
                    if (id === 'anki') {
                      browse('.apkg');
                      return;
                    }
                    returnSource.current = id;
                    setSource(id);
                  }}
                >
                  <span>{title}</span>
                  <span>{detail}</span>
                </button>
              </li>
            ))}
          </ul>
          <input
            ref={input}
            type="file"
            hidden
            aria-label="Import file"
            accept={IMPORT_FILES}
            onChange={(event) => {
              chooseFile(event.target.files?.[0]);
              event.target.value = '';
            }}
          />
          <CourseFoot
            form={
              <Button
                variant="secondary"
                size="lg"
                className="w-full max-w-md"
                onClick={() => browse(IMPORT_FILES)}
              >
                {dragging ? 'Drop to open' : 'Choose a file'}
              </Button>
            }
          />
        </>
      ) : source === 'library' ? (
        libraryCourse ? (
          <ShareLinkImport
            code={libraryCourse.shareUrl}
            chosen
            isCurrent={() => activeLibraryCourse.current === libraryCourse.token}
            onBusyChange={setBusy}
            onOpenCourse={(id) =>
              void navigate(onboardingDestination(`/course/${encodeURIComponent(id)}`))
            }
          />
        ) : (
          <CourseLibraryPicker
            browse={libraryBrowse}
            onBrowseChange={setLibraryBrowse}
            onChoose={(course, shareUrl) =>
              setLibraryCourse({ course, shareUrl, token: Symbol(course.id) })
            }
          />
        )
      ) : source === 'class' ? (
        <form
          className="import-class"
          aria-label="Join a class"
          onSubmit={(event) => {
            event.preventDefault();
            const code = normaliseShortClassCode(classCode);
            if (!code) {
              setClassError('Enter the eight-character class code from your teacher.');
              return;
            }
            void navigate(`/s/${code}`);
          }}
        >
          <input
            id="join-class-code"
            className="import-class-code"
            aria-label="Class code"
            aria-invalid={!!classError}
            aria-describedby={classError ? 'join-class-error' : undefined}
            autoComplete="off"
            spellCheck={false}
            value={classCode}
            onChange={(event) => {
              setClassCode(event.target.value);
              setClassError(null);
            }}
            placeholder="ABCD-1234"
          />
          {classError && (
            <p id="join-class-error" role="alert" className="text-negative">
              {classError}
            </p>
          )}
          <CourseFoot
            form={
              <Button type="submit" variant="primary" size="lg" className="w-full max-w-md">
                Join class
              </Button>
            }
          />
        </form>
      ) : source === 'lacuna' ? (
        <SharedCourseImport
          onBusyChange={setBusy}
          initialFile={file}
          onImported={(id) => void navigate(onboardingDestination(`/course/${id}`))}
        />
      ) : (
        <CardImportDialog
          presentation="panel"
          initialFile={file}
          // Pasted text outlives a trip back to the sources.
          initialText={file ? undefined : pastedText}
          onTextChange={setPastedText}
          onSourceName={(name) => setTitle((title) => title || name)}
          onBusyChange={setBusy}
          onCancel={reset}
          hue={hue}
          schedulingUnitId={
            draft.destination?.kind === 'existing' ? draft.destination.schedulingUnitId : undefined
          }
          destination={<ImportDestination draft={draft} />}
          canImport={!!draft.destination}
          onImport={async (content) => {
            if (!draft.destination) throw new Error('Choose where the cards go.');
            const result = await importCardsToDestination(draft.destination, content);
            notify(`${countOf(result.count, 'card')} imported.`, 'positive');
            void navigate(
              onboardingDestination(
                `/course/${result.courseId}${result.lesson ? `/lesson/${result.lesson.id}` : ''}`,
              ),
            );
          }}
        />
      )}
    </div>
  );
}
