import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { m as motion } from 'motion/react';
import { useEditorKeys } from '../../hooks/dialogKeys';
import { CardImportDialog } from './CardImportDialog';
import { SharedCourseImport } from './SharedCourseImport';
import { ImportDestination, useImportDestination } from './ImportDestination';
import { importCardsToDestination } from '../../db/cardImport';
import { useToast } from '../ui/Toast';
import { Button } from '../ui/Button';
import { StepSwap } from '../ui/StepSwap';
import { expandingActionSpring } from '../ui/motion';
import { speedMultiplier, useMotionSpeed } from '../../state/motionSpeed';
import {
  UploadIcon,
  CardsIcon,
  FileTextIcon,
  ShareIcon,
  ChevronLeftIcon,
  BookIcon,
} from '../ui/icons';
import './ImportPanel.css';
import { Field, Input } from '../ui/Field';
import { normaliseShortClassCode } from '../../insights/classCode';
import { countOf } from '../../utils/plural';
import { CourseLibraryPicker, type LibraryBrowseState } from './CourseLibraryPicker';
import { ShareLinkImport } from './ShareLinkImport';
import type { LibraryCourse } from '../../library/catalogue';
import { IMPORT_FILES } from './importFiles';
import { onboardingDestination } from '../../onboarding/onboardingState';

type Source = 'library' | 'class' | 'lacuna' | 'anki' | 'text';
const sources = [
  {
    id: 'library',
    title: 'Course library',
    detail: 'Ready-made GCSE and IGCSE courses',
    icon: BookIcon,
  },
  { id: 'lacuna', title: 'Lacuna course', detail: 'File, link, code or QR', icon: ShareIcon },
  { id: 'anki', title: 'Anki deck', detail: 'Anki package (.apkg)', icon: CardsIcon },
  { id: 'text', title: 'Text or spreadsheet', detail: 'Paste or upload cards', icon: FileTextIcon },
  {
    id: 'class',
    title: 'Join a class',
    detail: 'Enter your teacher’s class code',
    icon: ShareIcon,
  },
] as const;

function sourceOf(file: File): Source {
  if (/\.lacuna$/i.test(file.name)) return 'lacuna';
  return /\.apkg$/i.test(file.name) ? 'anki' : 'text';
}

export function ImportPanel({
  onClose,
  onBusyChange,
  initialFile,
}: {
  onClose?: () => void;
  /** A file already chosen opens its own steps at once. */
  initialFile?: File;
  onBusyChange?: (busy: boolean) => void;
}) {
  const [motionSpeed] = useMotionSpeed();
  const multiplier = speedMultiplier(motionSpeed);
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
  const pageRoot = useRef<HTMLDivElement>(null);
  const stepContent = useRef<HTMLDivElement>(null);
  const [stepHeight, setStepHeight] = useState<number>();
  const sourceButtons = useRef<Partial<Record<Source, HTMLButtonElement | null>>>({});
  const returnSource = useRef<Source | null>(params.has('join') ? 'class' : null);
  const navigate = useNavigate();
  const { notify } = useToast();
  const draft = useImportDestination();

  useLayoutEffect(() => {
    const content = stepContent.current;
    if (!content) return;
    // Measure the incoming step in flow; departing StepSwap surfaces are absolute.
    const measure = () => setStepHeight(content.getBoundingClientRect().height);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(content);
    return () => observer.disconnect();
  }, [source, libraryCourse]);

  useLayoutEffect(() => {
    if (source) {
      // A fast return can revive an exiting form, so mount-only autofocus is insufficient.
      const focusInput = () => {
        const selector =
          source === 'library'
            ? // A chosen course is still loading, so its way back is the first stable control.
              activeLibraryCourse.current
              ? 'button[aria-label="Back to the course library"]'
              : '#import-library-search'
            : source === 'class'
              ? '#join-class-code'
              : source === 'lacuna'
                ? 'textarea[aria-label="Share link or code to import"]'
                : source === 'anki'
                  ? '.card-import-package button'
                  : '#card-import-text';
        const target = [...(pageRoot.current?.querySelectorAll<HTMLElement>(selector) ?? [])].find(
          (element) => !element.closest('[inert]'),
        );
        target?.focus({ preventScroll: true });
      };
      if (multiplier === 0) {
        focusInput();
        return;
      }
      const frame = requestAnimationFrame(focusInput);
      return () => cancelAnimationFrame(frame);
    }
    if (!returnSource.current) return;
    sourceButtons.current[returnSource.current]?.focus({ preventScroll: true });
    returnSource.current = null;
  }, [source, libraryCourse, multiplier]);

  function chooseFile(next: File | undefined) {
    if (!next) return;
    setFile(next);
    const nextSource = sourceOf(next);
    returnSource.current = nextSource;
    setSource(nextSource);
  }
  function reset() {
    setSource(null);
    setFile(undefined);
    setLibraryCourse(undefined);
  }
  function back() {
    if (libraryCourse) setLibraryCourse(undefined);
    else reset();
  }
  // Escape returns to the source list while nothing has been entered; the card import form
  // claims its own keys first.
  const keys = useEditorKeys({
    onCancel: () => {
      if (!busy) {
        if (source) back();
        else onClose?.();
      }
    },
  });
  const cardSource = source === 'text' || source === 'anki';
  const sourceNavigation = (
    <button
      type="button"
      disabled={busy}
      aria-label={libraryCourse ? 'Back to the course library' : 'Back to import sources'}
      onClick={back}
      className="import-back inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full text-sm font-semibold text-ink-soft transition-colors hover:bg-ink/5 hover:text-ink active:bg-ink/10 disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ink"
    >
      <ChevronLeftIcon width={16} height={16} />
      {libraryCourse ? 'Course library' : 'Sources'}
    </button>
  );

  return (
    <div
      ref={pageRoot}
      className="import-panel"
      style={{ '--import-motion-duration': `${200 * multiplier}ms` } as CSSProperties}
      {...keys}
      onKeyDown={(event) => {
        keys.onKeyDown(event);
        // An active editor owns Escape even when it keeps a draft instead of cancelling.
        // A surrounding sheet must not interpret that refusal as permission to close.
        if (event.key === 'Escape' && source) event.preventDefault();
      }}
    >
      <motion.div
        initial={false}
        animate={{ height: multiplier > 0 ? (stepHeight ?? 'auto') : 'auto' }}
        transition={expandingActionSpring(multiplier)}
        className="import-step-height"
      >
        <div ref={stepContent}>
          <StepSwap
            stepKey={libraryCourse ? `library/${libraryCourse.course.id}` : (source ?? 'sources')}
            direction={source ? 1 : -1}
          >
            <>
              <h2 className="sr-only">Import</h2>
              {source && !cardSource && (
                <header className="import-step-header">{sourceNavigation}</header>
              )}
              {!source ? (
                <>
                  <div className="import-sources">
                    {sources.map(({ id, title, detail, icon: Icon }, index) => (
                      <button
                        key={id}
                        type="button"
                        autoFocus={index === 0}
                        data-featured={id === 'library' || undefined}
                        ref={(button) => {
                          sourceButtons.current[id] = button;
                        }}
                        onClick={() => {
                          returnSource.current = id;
                          setSource(id);
                        }}
                      >
                        <Icon width={24} height={24} />
                        <strong>{title}</strong>
                        <span>{detail}</span>
                      </button>
                    ))}
                  </div>
                  <div
                    className="import-drop import-drop-zone"
                    data-dragging={dragging}
                    onDragOver={(event) => {
                      event.preventDefault();
                      setDragging(true);
                    }}
                    onDragLeave={(event) => {
                      if (!event.currentTarget.contains(event.relatedTarget as Node))
                        setDragging(false);
                    }}
                    onDrop={(event) => {
                      event.preventDefault();
                      setDragging(false);
                      chooseFile(event.dataTransfer.files[0]);
                    }}
                  >
                    <span className="import-drop-icon" aria-hidden="true">
                      <UploadIcon width={22} height={22} />
                    </span>
                    <h2>Drop a file here</h2>
                    <p>Lacuna, Anki, CSV, TSV, Markdown, JSON or text</p>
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
                    <Button variant="secondary" onClick={() => input.current?.click()}>
                      Choose file
                    </Button>
                  </div>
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
                  className="grid gap-4"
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
                  <h2 className="font-display text-xl font-semibold">Join a class</h2>
                  <Field label="Class code" error={classError ?? undefined}>
                    <Input
                      id="join-class-code"
                      autoFocus
                      autoComplete="off"
                      spellCheck={false}
                      value={classCode}
                      onChange={(event) => {
                        setClassCode(event.target.value);
                        setClassError(null);
                      }}
                      placeholder="ABCD-1234"
                      className="font-mono text-xl"
                    />
                  </Field>
                  <Button type="submit" variant="primary" className="justify-self-end">
                    Join class
                  </Button>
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
                  panelNavigation={sourceNavigation}
                  initialFile={file}
                  // Pasted text outlives a trip back to All sources.
                  initialText={source === 'text' && !file ? pastedText : undefined}
                  onTextChange={source === 'text' ? setPastedText : undefined}
                  preferPackage={source === 'anki'}
                  onBusyChange={setBusy}
                  onCancel={reset}
                  schedulingUnitId={
                    draft.destination?.kind === 'existing'
                      ? draft.destination.schedulingUnitId
                      : undefined
                  }
                  reviewOptions={<ImportDestination draft={draft} />}
                  canImport={!!draft.destination}
                  onImport={async (content) => {
                    if (!draft.destination)
                      throw new Error('Choose a destination and study target.');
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
            </>
          </StepSwap>
        </div>
      </motion.div>
    </div>
  );
}
