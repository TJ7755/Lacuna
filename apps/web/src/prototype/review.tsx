// PROTOTYPE, throwaway. Choosing what to take from another version of a course, one change at a time, and joining two courses.
import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { flushSync } from 'react-dom';
import { Button } from '../components/ui/Button';
import type { Course } from './data';
import type { Lesson } from './lessons';
import { fold } from './maker';
import { Head, count, type PageKeys } from './side';

interface Change {
  lesson: string;
  kind: 'changed' | 'new' | 'gone' | 'both';
  was?: [string, string];
  now?: [string, string];
}
/** Invented changes to the History course. */
export const CHANGES: Change[] = [
  {
    lesson: 'The Treaty of Versailles',
    kind: 'changed',
    was: ['How large was the German army allowed to be?', '100,000 men.'],
    now: [
      'How large was the German army allowed to be?',
      '100,000 volunteers, with no conscription.',
    ],
  },
  {
    lesson: 'The Ruhr and hyperinflation',
    kind: 'changed',
    was: ['When was the Rentenmark introduced?', 'In 1923.'],
    now: ['When was the Rentenmark introduced?', 'In November 1923, by Stresemann’s government.'],
  },
  {
    lesson: 'The Ruhr and hyperinflation',
    kind: 'both',
    was: [
      'What was passive resistance?',
      'Workers in the Ruhr went on strike instead of working for the French.',
    ],
    now: [
      'What was passive resistance?',
      'Workers in the Ruhr refused to work for the occupying troops, paid by the German government.',
    ],
  },
  {
    lesson: 'The Stresemann years',
    kind: 'new',
    now: ['What did the Dawes Plan of 1924 lend Germany?', '800 million gold marks.'],
  },
  {
    lesson: 'The Stresemann years',
    kind: 'new',
    now: ['When did Germany join the League of Nations?', 'In 1926.'],
  },
  {
    lesson: 'The rise of the Nazis',
    kind: 'gone',
    was: ['What was the Nazi Party called before 1920?', 'The German Workers’ Party.'],
  },
];
const SAYS = {
  changed: 'Changed',
  new: 'New',
  gone: 'Removed',
  both: 'You changed this too',
} as const;
const DOES = {
  changed: ['Keep mine', 'Accept'],
  both: ['Keep mine', 'Accept'],
  new: ['Skip', 'Add'],
  gone: ['Keep', 'Remove'],
} as const;

/** Words shared by both versions stay; the rest are struck out or marked as added. */
function diff(a: string, b: string): { text: string; as?: 'out' | 'in' }[] {
  const x = a.split(/(?<=\s)/),
    y = b.split(/(?<=\s)/),
    key = (w: string) => w.trim().replace(/[.,;]$/, ''),
    t = Array.from({ length: x.length + 1 }, () => new Array<number>(y.length + 1).fill(0));
  for (let i = x.length - 1; i >= 0; i--)
    for (let j = y.length - 1; j >= 0; j--)
      t[i]![j] =
        key(x[i]!) === key(y[j]!) ? t[i + 1]![j + 1]! + 1 : Math.max(t[i + 1]![j]!, t[i]![j + 1]!);
  const out: { text: string; as?: 'out' | 'in' }[] = [];
  let i = 0,
    j = 0;
  const put = (text: string, as?: 'out' | 'in') => {
    const last = out.at(-1);
    if (last && last.as === as) last.text += text;
    else out.push({ text, as });
  };
  while (i < x.length || j < y.length) {
    if (i < x.length && j < y.length && key(x[i]!) === key(y[j]!)) {
      put(y[j]!);
      i++;
      j++;
    } else if (i < x.length && (j >= y.length || t[i + 1]![j]! >= t[i]![j + 1]!))
      put(`${x[i++]!.trimEnd()} `, 'out');
    else put(`${y[j++]!.trimEnd()} `, 'in');
  }
  return out;
}
const Diff = ({ from, to }: { from?: string; to?: string }) =>
  from === undefined
    ? to
    : to === undefined || from === to
      ? from
      : diff(from, to).map((x, i) =>
          x.as === 'out' ? (
            <span key={i}>
              <del>{x.text.trimEnd()}</del>{' '}
            </span>
          ) : x.as === 'in' ? (
            <span key={i}>
              <ins>{x.text.trimEnd()}</ins>{' '}
            </span>
          ) : (
            <span key={i}>{x.text}</span>
          ),
        );

export function Updates({
  course,
  onClose,
  onDone,
  keys,
  m,
}: {
  course: Course;
  onClose: () => void;
  onDone: () => void;
  keys: PageKeys;
  m: number;
}) {
  const [taken, setTaken] = useState<boolean[]>([]),
    chart = useRef<HTMLDivElement>(null),
    words = useRef<HTMLDivElement>(null);
  const at = taken.length,
    now = CHANGES[at],
    left = CHANGES.length - at;
  const choose = (use: boolean) => {
    if (!now) return;
    const box = words.current!.getBoundingClientRect(),
      bar = chart.current!.querySelectorAll('i')[at]!.getBoundingClientRect(),
      base = chart.current!.getBoundingClientRect();
    flushSync(() => setTaken([...taken, use]));
    fold(
      new DOMRect(box.left, box.top, Math.min(box.width, 560), Math.min(box.height, 190)),
      new DOMRect(bar.left, base.top, bar.width, base.height),
      m,
      true,
    );
  };
  const undo = () => setTaken(taken.slice(0, -1)),
    rest = () => setTaken(CHANGES.map((_, i) => taken[i] ?? true));
  keys.current = (k) => {
    if (now && (k === '1' || k === 'ArrowLeft')) choose(false);
    else if (now && (k === '2' || k === 'ArrowRight' || k === ' ')) choose(true);
    else if (k === 'u' && at) undo();
    else if (!now && k === ' ') onDone();
    else return false;
    return true;
  };
  const used = taken.filter(Boolean).length;
  return (
    <>
      <Head
        acts={
          <>
            {at > 0 && (
              <Button variant="ghost" onClick={undo}>
                Undo
              </Button>
            )}
            <Button variant="ghost" onClick={onClose}>
              {now ? 'Later' : 'Done'}
            </Button>
          </>
        }
      >
        <span className="name">Update to {course.name}</span>
      </Head>
      <div className="chart" ref={chart}>
        <span className="strip live few" aria-hidden="true">
          {CHANGES.map((_, i) => (
            <i
              key={i}
              className={i >= at ? 'due' : taken[i] ? 'fresh' : ''}
              style={{ transform: `scaleY(${i >= at || taken[i] ? 1 : 0.3})` }}
            />
          ))}
        </span>
      </div>
      <div className="study">
        {now ? (
          <>
            <div className="words" ref={words}>
              <div key={at} className={at ? 'next' : ''} style={{ '--m': m } as CSSProperties}>
                <span className="where">
                  {SAYS[now.kind]}, {now.lesson}
                </span>
                <h2>
                  {now.kind === 'gone' ? (
                    <del>{now.was![0]}</del>
                  ) : (
                    <Diff from={now.was?.[0]} to={now.now?.[0]} />
                  )}
                </h2>
                <p>
                  {now.kind === 'gone' ? (
                    <del>{now.was![1]}</del>
                  ) : (
                    <Diff from={now.was?.[1]} to={now.now?.[1]} />
                  )}
                </p>
              </div>
            </div>
            <div className="last">
              <div className="choose wide">
                <Button variant="secondary" size="lg" onClick={() => choose(false)}>
                  {DOES[now.kind][0]}
                </Button>
                <Button variant="primary" size="lg" onClick={() => choose(true)}>
                  {DOES[now.kind][1]}
                </Button>
              </div>
              <Button variant="ghost" onClick={rest}>
                {left === CHANGES.length ? `Accept all ${left}` : `Accept the rest (${left})`}
              </Button>
            </div>
          </>
        ) : (
          <>
            <div className="words">
              <h2>{used ? 'Up to date' : 'Nothing changed'}</h2>
            </div>
            <div className="last">
              <Button variant="primary" size="lg" className="w-full max-w-md" onClick={onDone}>
                Open {course.name}
              </Button>
            </div>
          </>
        )}
      </div>
    </>
  );
}

interface Pile {
  id: string;
  name: string;
  hue: string;
  bars: number[];
  /** By place. */ by: number[];
  lessons: Lesson[];
}
/** Two courses become one. The chart is the course as it will be. */
export function Merge({
  course,
  bars,
  others,
  onMerge,
  onClose,
  keys,
  m,
}: {
  course: Course;
  bars: number[];
  others: Pile[];
  onMerge: (from: string, lessons: string[]) => void;
  onClose: () => void;
  keys: PageKeys;
  m: number;
}) {
  const [from, setFrom] = useState<string>(),
    [out, setOut] = useState<ReadonlySet<string>>(new Set()),
    root = useRef<HTMLDivElement>(null),
    was = useRef<Map<string, number>>(undefined);
  const pile = others.find((o) => o.id === from),
    chosen = pile?.lessons.filter((l) => !out.has(l.id)) ?? [],
    cards = chosen.reduce((n, l) => n + l.at.length, 0);
  // The chosen course's bars leave its row and stand beside this one's.
  useLayoutEffect(() => {
    const before = was.current;
    was.current = undefined;
    if (!before || !m) return;
    root.current!.querySelectorAll<HTMLElement>('.joins i[data-l]').forEach((el, i, all) => {
      if (before.has(el.dataset.k!)) return;
      el.animate([{ transform: 'scaleY(0)' }, { transform: el.style.transform }], {
        duration: 420 * m,
        delay: (110 * m * i) / all.length,
        easing: 'cubic-bezier(.3, 1.3, .4, 1)',
        fill: 'backwards',
      });
    });
  });
  const mark = () => {
    was.current = new Map(
      [...root.current!.querySelectorAll<HTMLElement>('.joins i[data-l]')].map((el) => [
        el.dataset.k!,
        1,
      ]),
    );
  };
  const merge = () =>
    pile &&
    chosen.length &&
    onMerge(
      pile.id,
      chosen.map((l) => l.id),
    );
  keys.current = (k) => {
    const rows = [...root.current!.querySelectorAll<HTMLElement>('.lessons .row')],
      i = rows.indexOf(document.activeElement as HTMLElement);
    if (k === 'ArrowDown' || k === 'ArrowUp')
      rows[
        Math.max(0, Math.min(rows.length - 1, i < 0 ? 0 : i + (k === 'ArrowDown' ? 1 : -1)))
      ]?.focus();
    else if (k === 'Escape' && pile) setFrom(undefined);
    else if (k === ' ' && pile) merge();
    else return false;
    return true;
  };
  const many = bars.length + cards > 250 || undefined;
  return (
    <div className="over" ref={root}>
      <Head
        acts={
          <>
            {pile && (
              <Button variant="ghost" onClick={() => setFrom(undefined)}>
                Another course
              </Button>
            )}
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
          </>
        }
      >
        <span className="name">
          {pile ? `${pile.name} into ${course.name}` : `Merge into ${course.name}`}
        </span>
      </Head>
      <div className="chart">
        <span className="strip live joins" data-many={many} aria-hidden="true">
          {bars.map((h, i) => (
            <i key={i} style={{ transform: `scaleY(${h})` }} />
          ))}
          {pile?.lessons.flatMap((l) =>
            out.has(l.id)
              ? []
              : l.at.map((p, i) => (
                  <i
                    key={`${l.id}/${p}`}
                    data-k={`${l.id}/${p}`}
                    data-l=""
                    className="due"
                    style={
                      {
                        '--c': pile.hue,
                        transform: `scaleY(${pile.by[p] ?? 0.06})`,
                        marginLeft: i ? undefined : 3,
                      } as CSSProperties
                    }
                  />
                )),
          )}
        </span>
      </div>
      <div className="lessons">
        {pile
          ? pile.lessons.map((l) => {
              const on = !out.has(l.id);
              return (
                <button
                  key={l.id}
                  className="row tick"
                  role="checkbox"
                  aria-checked={on}
                  data-press="none"
                  style={{ '--c': pile.hue } as CSSProperties}
                  onClick={() => {
                    mark();
                    setOut((s) => {
                      const next = new Set(s);
                      if (on) next.add(l.id);
                      else next.delete(l.id);
                      return next;
                    });
                  }}
                >
                  <span className="name">{l.name || 'New lesson'}</span>
                  <span>{l.at.length || ''}</span>
                </button>
              );
            })
          : others.map((o) => (
              <button
                key={o.id}
                className="row"
                data-press="none"
                style={{ '--hue': o.hue } as CSSProperties}
                onClick={() => {
                  mark();
                  setOut(new Set());
                  setFrom(o.id);
                }}
              >
                <span className="name">{o.name}</span>
                <span
                  className="strip"
                  data-many={o.bars.length > 250 || undefined}
                  aria-hidden="true"
                >
                  {o.bars.map((h, i) => (
                    <i key={i} style={{ transform: `scaleY(${h})` }} />
                  ))}
                </span>
              </button>
            ))}
      </div>
      <div className="last act two">
        {pile && (
          <>
            <Button variant="primary" size="lg" disabled={!chosen.length} onClick={merge}>
              {chosen.length
                ? `Add ${count(chosen.length, 'lesson')} (${count(cards, 'card')})`
                : 'Choose a lesson'}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
