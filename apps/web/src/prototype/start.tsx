// PROTOTYPE, throwaway. Starting out: choosing what to learn, and a first few cards about Lacuna itself.
import { useEffect, useRef, useState } from 'react';
import { libraryCourses, type LibraryCourse } from '../library/catalogue';
import { Button } from '../components/ui/Button';
import type { Course, QA } from './data';
import { cardsOf, empty, type Asked } from './cards';
import { lessonFrom, newKey, newLesson, newPlace, rewrite, type Lesson } from './lessons';
import { TEXT, TOPICS } from './samples';
import type { Slip } from './settings';

/** Every answer after the first can be worked out by looking at the screen. */
export const INTRO_HUE = '#2a62d6';
export const INTRO: QA[] = [
  ['How long does sunlight take to reach Earth?', 'About 8 minutes.'],
  [
    'That question became the first bar at the top. What does a bar’s height show?',
    'How well you remember that card. It sinks as you forget, and a review lifts it again.',
  ],
  [
    'The bars at the top are in two colours. Which ones still need you?',
    'The blue ones. Lime ones are done for today.',
  ],
  [
    'You have forgotten an answer. Which button do you press?',
    'Again. That card comes back sooner, and you lose nothing by being honest.',
  ],
  ['What does each bar stand for?', 'One card.', true, [['One card', /card|question/i]]],
];
/** Only what the buttons cannot say for themselves. */
export const COACH: Record<number, [string, string]> = {
  0: ['Press Space or click below to see the answer.', 'Choose a grade or press 1 to 4.'],
  4: ['Type your answer and press Enter.', ''],
};

const ALSO: Record<string, string> = {
  'Religious Studies': 're rs religion islam christianity',
  Biology: 'science',
  Chemistry: 'science',
  Physics: 'science',
};
const LIBRARY = [...libraryCourses].sort(
  (a, b) => a.subject.localeCompare(b.subject) || a.board.localeCompare(b.board),
);
/** The named lessons, each with a little to read. None is learnt yet. */
export const lessonsOf =
  (l: LibraryCourse) =>
  (c: Course): Lesson[] =>
    (TOPICS[l.subject] ?? l.topics).map((name, i) => lessonFrom(c, i, name, TEXT[name] ?? ''));

/** One question and one answer to a line, separated by a tab or a comma. */
function rowsOf(text: string): [string, string][] {
  const tabs = text.includes('\t');
  return text
    .split(/\r?\n/)
    .flatMap((line): [string, string][] => {
      const cells = tabs
        ? line.split('\t')
        : [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map(
            (x) => x[1]?.replaceAll('""', '"') ?? x[2] ?? '',
          );
      const [q, a] = cells.map((x) => x.trim());
      return q && a ? [[q, a]] : [];
    })
    .slice(0, 900);
}
const imported =
  (rows: [string, string][]) =>
  (c: Course): Lesson[] => {
    const l = newLesson(c, 0),
      asked: Record<number, Asked> = {},
      name = 'Imported cards';
    for (const [front, back] of rows) {
      const key = newKey(),
        draft = { ...empty(), front, back };
      asked[key] = { draft, group: key, ...cardsOf(draft)[0]!, place: newPlace(l.id) };
    }
    return [rewrite({ ...l, name, course: { ...l.course, name } }, l.notes, asked)];
  };

type Choice = {
  id: string;
  name: string;
  detail: string;
  count?: string;
  run: (from: DOMRect) => void;
};
/** One question. A subject finds a ready-made course; anything else becomes one of your own. */
export function Add({
  onLink,
  onCode,
  have,
  shelf,
  slip,
  onMake,
  onOpen,
  onShelf,
  onClose,
}: {
  have: Course[];
  shelf: Course[];
  slip?: Slip;
  onMake: (name: string, lessons: (c: Course) => Lesson[], from: DOMRect) => void;
  onOpen: (c: Course) => void;
  onShelf: (c: Course) => void;
  onClose?: () => void;
  onLink: () => void;
  onCode: (code: string) => void;
}) {
  const [text, setText] = useState(''),
    [at, setAt] = useState(-1),
    [said, say] = useState(''),
    box = useRef<HTMLInputElement>(null),
    list = useRef<HTMLDivElement>(null),
    file = useRef<HTMLInputElement>(null);
  const name = text.trim(),
    words = name.toLowerCase().split(/\s+/).filter(Boolean),
    fits = (s: string) =>
      words.every((w) =>
        s
          .toLowerCase()
          .split(/[\s()]+/)
          .some((x) => x.startsWith(w)),
      );
  const own = have.find((c) => c.name.toLowerCase() === name.toLowerCase());
  const link = /getlacuna\.app\/s\/\S+/i.test(name),
    code = /^[a-z0-9]{4}-[a-z0-9]{4}$/i.test(name);
  const choices: Choice[] = link
    ? [{ id: 'link', name: 'Open this course', detail: 'Preview course', run: onLink }]
    : code
      ? [
          {
            id: 'code',
            name: `Join class ${name.toUpperCase()}`,
            detail: 'Use your teacher’s code',
            run: () => onCode(name),
          },
        ]
      : [
          ...shelf
            .filter((c) => fits(c.name))
            .map((c) => ({
              id: c.id,
              name: c.name,
              detail: 'Restore archived course',
              run: () => onShelf(c),
            })),
          ...LIBRARY.filter((l) =>
            fits(`${l.subject} ${l.qualification} ${l.code} ${ALSO[l.subject] ?? ''}`),
          ).map((l) => ({
            id: l.id,
            name: l.subject,
            detail: `${l.qualification}, ${l.code}`,
            count: l.stats ? `${l.stats.cards.toLocaleString('en-GB')} cards` : undefined,
            run: (from: DOMRect) => onMake(l.subject, lessonsOf(l), from),
          })),
          ...(name
            ? [
                own
                  ? {
                      id: 'own',
                      name: `Open ${own.name}`,
                      detail: 'Already in your courses',
                      run: () => onOpen(own),
                    }
                  : {
                      id: 'own',
                      name: `Create “${name}”`,
                      detail: 'Write your own notes and cards',
                      run: () => onMake(name, () => [], box.current!.getBoundingClientRect()),
                    },
              ]
            : []),
        ];
  const on = Math.min(at, choices.length - 1);
  useEffect(() => {
    box.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [on]);
  const choose = (i: number) => {
    const row = list.current?.children[i];
    if (row) choices[i]!.run(row.querySelector('.name')!.getBoundingClientRect());
  };
  const read = async (f?: File) => {
    if (!f) return;
    if (/\.apkg$/i.test(f.name)) {
      say('Anki files are not built here. The app’s own steps would open');
      return;
    }
    const rows = rowsOf(await f.text());
    if (rows.length)
      onMake(f.name.replace(/\.\w+$/, ''), imported(rows), box.current!.getBoundingClientRect());
    else say('No cards found. Use one line per card and a comma or tab between sides.');
  };
  return (
    <div className="add" ref={afterSink}>
      <input
        ref={box}
        className="ask"
        role="combobox"
        aria-expanded="true"
        aria-controls="choices"
        aria-activedescendant={on >= 0 ? `choice${on}` : undefined}
        aria-label="What are you learning?"
        placeholder="What are you learning?"
        autoComplete="off"
        spellCheck={false}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setAt(e.target.value.trim() ? 0 : -1);
          say('');
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') setAt(Math.min(on + 1, choices.length - 1));
          else if (e.key === 'ArrowUp') setAt(Math.max(on - 1, 0));
          else if (e.key === 'Enter') {
            if (on >= 0) choose(on);
          } else if (e.key === 'Escape') {
            if (text) {
              setText('');
              setAt(-1);
            } else onClose?.();
          } else return;
          e.preventDefault();
          e.stopPropagation();
        }}
      />
      <div ref={list} id="choices" role="listbox" aria-label="Courses">
        {choices.map((c, i) => (
          <button
            key={c.id}
            id={`choice${i}`}
            role="option"
            tabIndex={-1}
            data-press="none"
            aria-selected={i === on}
            onPointerMove={() => setAt(i)}
            onClick={() => choose(i)}
          >
            <span className="name">{c.name}</span>
            <span>{c.detail}</span>
            <span>{c.count}</span>
          </button>
        ))}
      </div>
      <div className="last act two">
        <p role="status">{said}</p>
        <input
          ref={file}
          type="file"
          hidden
          accept=".csv,.tsv,.txt,.apkg"
          onChange={(e) => {
            void read(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <Button variant="secondary" size="lg" onClick={() => file.current!.click()}>
          Import a file
        </Button>
        {slip && (
          <Button variant="ghost" onClick={slip.run}>
            {slip.label}
          </Button>
        )}
      </div>
    </div>
  );
}

/** The introduction's bars sink out of sight as it ends. */
/** The words wait until the bars above them have nearly gone, so the two never cross. Typing works throughout. */
const afterSink = (el: HTMLElement | null) => {
  const last = [...document.querySelectorAll('.sunk')]
    .at(-1)
    ?.getAnimations()[0]
    ?.effect?.getComputedTiming().endTime;
  if (el && last) el.style.animationDelay = `${Math.max(0, Number(last) - 60)}ms`;
};

export function sink(m: number) {
  if (!m) return;
  const bars = [...document.querySelectorAll<HTMLElement>('main .strip.live i')];
  bars.forEach((bar, i) => {
    const r = bar.getBoundingClientRect(),
      el = document.createElement('i');
    el.className = 'sunk';
    el.setAttribute('aria-hidden', 'true');
    Object.assign(el.style, {
      left: `${r.left}px`,
      top: `${r.top}px`,
      width: `${r.width}px`,
      height: `${r.height}px`,
      background: getComputedStyle(bar).backgroundColor,
    });
    document.body.append(el);
    void el
      .animate([{ transform: 'none' }, { transform: 'scaleY(0)' }], {
        duration: 260 * m,
        delay: (110 * i * m) / bars.length,
        easing: 'cubic-bezier(.5, 0, .8, .4)',
        fill: 'forwards',
      })
      .finished.finally(() => el.remove());
  });
}
