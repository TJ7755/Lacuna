import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Course } from '@lacuna/core/db/types';
import { ShareLinkImport } from '../components/import/ShareLinkImport';
import { IMPORT_FILES } from '../components/import/importFiles';
import { Button } from '../components/ui/Button';
import { useToast } from '../components/ui/Toast';
import { formatShortClassCode, normaliseShortClassCode } from '../insights/classCode';
import {
  courseCodes,
  libraryCourses,
  resolveCourseShareUrl,
  type LibraryCourse,
} from '../library/catalogue';
import { parseShareCode } from '../shareLinks/client';
import { recordUsageAction } from '../usage/actions';
import '../components/course/coursePage.css';
import './AddCourse.css';

const COUNT = new Intl.NumberFormat('en-GB');
const LIBRARY = libraryCourses
  .filter((course) => resolveCourseShareUrl(course.shareUrl))
  .sort((a, b) => a.subject.localeCompare(b.subject) || a.board.localeCompare(b.board));
/** What learners call a subject when it is not its own name. */
const ALSO: Record<string, string> = {
  'Religious Studies': 're rs religion islam christianity',
  Biology: 'science',
  Chemistry: 'science',
  Physics: 'science',
};

interface Choice {
  id: string;
  name: string;
  detail: string;
  count?: string;
  run: () => void;
}

function shareCodeIn(text: string): string | null {
  try {
    return parseShareCode(text);
  } catch {
    return /GAPS1_[A-Za-z0-9_-]{64}$/.exec(text)?.[0] ?? null;
  }
}

/** Letters alone could be a subject, so a class code needs its hyphen or a digit. */
function classCodeIn(text: string): string | null {
  return /[-\d]/.test(text) && !/\s/.test(text) ? normaliseShortClassCode(text) : null;
}

/** One question. A subject finds a ready-made course; anything else starts one of your own. */
export function AddCourse({
  courses,
  onImport,
  onClose,
}: {
  courses: readonly Course[];
  onImport: (file?: File) => void;
  /** Absent when there is no course to go back to. */
  onClose?: () => void;
}) {
  const navigate = useNavigate();
  const { notify } = useToast();
  const [text, setText] = useState('');
  /** The highlighted row: -1 for none, -2 for the closest match to what was typed. */
  const [at, setAt] = useState(-1);
  /** Create was pressed before a name was typed, so the question asks for one. */
  const [naming, setNaming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [chosen, setChosen] = useState<{ course: LibraryCourse; url: string }>();
  const box = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const showing = useRef<string | undefined>(undefined);
  showing.current = chosen?.course.id;
  useEffect(
    () => () => {
      showing.current = undefined;
    },
    [],
  );

  const name = text.trim();
  const words = name.toLocaleLowerCase('en-GB').split(/\s+/).filter(Boolean);
  const fits = (value: string) => {
    const parts = value.toLocaleLowerCase('en-GB').split(/[\s()/,]+/);
    return words.every((word) => parts.some((part) => part.startsWith(word)));
  };
  const link = shareCodeIn(name);
  const code = link ? null : classCodeIn(name);
  const own = useMemo(
    () =>
      courses.find(
        (course) =>
          !course.archived && course.name.toLocaleLowerCase('en-GB') === name.toLocaleLowerCase(),
      ),
    [courses, name],
  );

  async function write(action: () => Promise<void>, failure: string) {
    if (busy) return;
    setBusy(true);
    try {
      await action();
    } catch (error) {
      setBusy(false);
      notify(error instanceof Error ? error.message : failure, 'negative');
    }
  }
  const create = () =>
    write(async () => {
      recordUsageAction('create-started');
      const [{ createCourse }, { createLesson }] = await Promise.all([
        import('../db/courseRepository'),
        import('../db/lessonRepository'),
      ]);
      const course = await createCourse(name, { schedulingMode: 'steady' });
      await createLesson(course.id, 'Lesson 1');
      recordUsageAction('create-completed');
      void navigate(`/course/${course.id}`, { state: { focusNewCard: true } });
    }, 'Could not create the course.');
  const restore = (course: Course) =>
    write(async () => {
      const { updateCourse } = await import('../db/courseRepository');
      await updateCourse(course.id, { archived: false });
      void navigate(`/course/${course.id}/study`);
    }, `Could not restore ${course.name}`);

  const choices: Choice[] = link
    ? [
        {
          id: 'link',
          name: 'Open this course',
          detail: 'Preview course',
          run: () => void navigate(`/s/${link}`),
        },
      ]
    : code
      ? [
          {
            id: 'code',
            name: `Join class ${formatShortClassCode(code)}`,
            detail: 'Use your teacher’s code',
            run: () => void navigate(`/s/${code}`),
          },
        ]
      : [
          ...courses
            .filter((course) => course.archived && fits(course.name))
            .map((course) => ({
              id: course.id,
              name: course.name,
              detail: 'Restore course',
              run: () => void restore(course),
            })),
          ...LIBRARY.filter((course) =>
            fits(
              `${course.subject} ${course.board} ${course.qualification} ${courseCodes(course)} ${ALSO[course.subject] ?? ''}`,
            ),
          ).map((course) => ({
            id: course.id,
            name: course.subject,
            detail: `${course.qualification}, ${courseCodes(course)}`,
            count: course.stats && `${COUNT.format(course.stats.cards)} cards`,
            run: () => setChosen({ course, url: resolveCourseShareUrl(course.shareUrl)! }),
          })),
        ];
  // First, so it is never lost beneath the ready-made courses.
  if (!link && !code)
    choices.unshift(
      own
        ? {
            id: 'own',
            name: `Open ${own.name}`,
            detail: 'Already added',
            run: () => void navigate(`/course/${own.id}/study`),
          }
        : {
            id: 'own',
            name: name ? `Create “${name}”` : 'Create a course',
            detail: 'Write your own notes and cards',
            run: () => {
              if (name) return void create();
              setNaming(true);
              // Focused inside the press, or phones keep their keyboard closed.
              box.current?.focus();
            },
          },
    );
  /** Typing picks the closest ready-made course, unless the name is for one of your own. */
  const closest = naming || own ? 0 : 1;
  const on = Math.min(at === -2 ? closest : at, choices.length - 1);

  useEffect(() => {
    if (!chosen) box.current?.focus({ preventScroll: true });
  }, [chosen]);
  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [on]);

  if (chosen)
    return (
      <div className="add-course" data-chosen="">
        <header className="course-head">
          <h1>{chosen.course.subject}</h1>
          <Button variant="ghost" disabled={busy} onClick={() => setChosen(undefined)}>
            Back
          </Button>
        </header>
        <ShareLinkImport
          key={chosen.course.id}
          code={chosen.url}
          chosen
          isCurrent={() => showing.current === chosen.course.id}
          onBusyChange={setBusy}
          onOpenCourse={(id) => void navigate(`/course/${encodeURIComponent(id)}/study`)}
        />
      </div>
    );

  return (
    <div className="add-course">
      <h1 className="sr-only">Add course</h1>
      <input
        ref={box}
        className="add-course-ask"
        role="combobox"
        aria-expanded="true"
        aria-controls="add-course-choices"
        aria-activedescendant={on >= 0 ? `add-course-${on}` : undefined}
        aria-label="What are you learning?"
        placeholder={naming ? 'Name your course' : 'What are you learning?'}
        autoComplete="off"
        spellCheck={false}
        maxLength={300}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setAt(event.target.value.trim() ? -2 : -1);
        }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === 'ArrowDown') setAt(Math.min(on + 1, choices.length - 1));
          else if (event.key === 'ArrowUp') setAt(Math.max(on - 1, 0));
          else if (event.key === 'Enter') choices[on]?.run();
          else if (event.key === 'Escape') {
            if (text) {
              setText('');
              setAt(-1);
            } else if (naming) setNaming(false);
            else onClose?.();
          } else return;
          event.preventDefault();
          event.stopPropagation();
        }}
      />
      <div
        ref={list}
        id="add-course-choices"
        role="listbox"
        aria-label="Courses"
        aria-busy={busy || undefined}
        className="scroll-edge-fade"
      >
        {choices.map((choice, index) => (
          <button
            key={choice.id}
            id={`add-course-${index}`}
            type="button"
            role="option"
            data-own={choice.id === 'own' || undefined}
            tabIndex={-1}
            data-press="none"
            aria-selected={index === on}
            disabled={busy}
            onPointerMove={() => setAt(index)}
            onClick={choice.run}
          >
            <span>{choice.name}</span>
            <span>{choice.detail}</span>
            <span>{choice.count}</span>
          </button>
        ))}
      </div>
      <div className="add-course-files">
        <input
          ref={file}
          type="file"
          hidden
          aria-label="Import file"
          accept={IMPORT_FILES}
          onChange={(event) => {
            const next = event.target.files?.[0];
            event.target.value = '';
            if (next) onImport(next);
          }}
        />
        <Button variant="secondary" size="lg" onClick={() => file.current?.click()}>
          Import a file
        </Button>
        <Button variant="ghost" onClick={() => onImport()}>
          Other ways to import
        </Button>
      </div>
    </div>
  );
}
