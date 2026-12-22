// PROTOTYPE, throwaway. Two whole-workspace layouts: /redesign.html?variant=desk and ?variant=table
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { COURSES, recallOf, type Course } from './data';
import './prototype.css';

const GRADES = [
  ['Again', '10 min', 0.12],
  ['Hard', '2 days', 0.6],
  ['Good', '6 days', 0.94],
  ['Easy', '15 days', 0.99],
] as const;
const TABS = ['Study', 'Lessons', 'Cards'] as const;
type Tab = (typeof TABS)[number];
type Variant = 'desk' | 'table';
interface Progress {
  done: number;
  recall: number[];
}
type All = Record<string, Progress>;

/** Shared elements keep their identity between states, as in PowerPoint's Morph. */
function morph(change: () => void) {
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches)
    return change();
  document.startViewTransition(() => flushSync(change));
}
const hue = (course: Course) => ({ '--hue': course.hue }) as CSSProperties;
const left = (course: Course, p: Progress) => course.due - p.done;
const minutes = (course: Course, p: Progress) =>
  left(course, p) ? Math.max(1, Math.round((course.min * left(course, p)) / course.due)) : 0;
const mean = (p: Progress) =>
  Math.round((p.recall.reduce((a, b) => a + b, 0) / p.recall.length) * 100);
const fresh = () =>
  Object.fromEntries(COURSES.map((c) => [c.id, { done: 0, recall: recallOf(c) }])) as All;
const horizon = (c: Course) => (c.exam ? `on ${c.exam}` : 'in four weeks');

function Strip({
  course,
  p,
  live,
  name,
}: {
  course: Course;
  p: Progress;
  live?: boolean;
  name?: string;
}) {
  const first = course.cards - course.due;
  return (
    <span
      className={`strip${live ? ' live' : ''}`}
      aria-hidden="true"
      style={{ ...hue(course), viewTransitionName: name }}
    >
      {p.recall.map((r, i) => (
        <i
          key={i}
          className={i >= first + p.done ? 'due' : i >= first ? 'fresh' : ''}
          data-now={live && i === first + p.done ? '' : undefined}
          style={{ transform: `scaleY(${r})` }}
        />
      ))}
    </span>
  );
}

/** One piece of material that travels to the selected item, stretching with the distance and settling. */
function Glide({ on, axis }: { on: string; axis: 'x' | 'y' }) {
  const ref = useRef<HTMLSpanElement>(null);
  const was = useRef<{ x: number; y: number } | null>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    const place = (animate: boolean) => {
      const to = el.parentElement!.querySelector<HTMLElement>(
        '[aria-current="true"], [aria-selected="true"]',
      );
      el.hidden = !to;
      if (!to) return;
      const at = { x: to.offsetLeft, y: to.offsetTop };
      const from = was.current;
      was.current = at;
      Object.assign(el.style, {
        left: `${at.x}px`,
        top: `${at.y}px`,
        width: `${to.offsetWidth}px`,
        height: `${to.offsetHeight}px`,
      });
      if (!from || !animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const d = axis === 'y' ? from.y - at.y : from.x - at.x;
      if (!d) return;
      const pull = Math.min(0.35, Math.abs(d) / 500);
      const f = (move: number, along: number, across: number) =>
        axis === 'y'
          ? `translateY(${move}px) scale(${across}, ${along})`
          : `translateX(${move}px) scale(${along}, ${across})`;
      el.getAnimations().forEach((a) => a.cancel());
      el.animate(
        [
          { transform: f(d, 1, 1) },
          { transform: f(d * 0.4, 1 + pull, 1 - pull * 0.12), offset: 0.3 },
          { transform: f(-d * 0.02, 1 - pull * 0.12, 1.01), offset: 0.72 },
          { transform: 'none' },
        ],
        { duration: 340, easing: 'cubic-bezier(.3, 0, .2, 1)' },
      );
    };
    place(true);
    const watch = new ResizeObserver(() => place(false));
    watch.observe(el.parentElement!);
    return () => watch.disconnect();
  }, [on, axis]);
  return <span ref={ref} className="glide" aria-hidden="true" />;
}

interface StudyProps {
  course: Course;
  p: Progress;
  shown: boolean;
  typed: string;
  onType: (v: string) => void;
  onShow: () => void;
  onGrade: (g: number) => void;
  onUndo?: () => void;
  next?: Course;
  onNext: () => void;
}
function Study({
  course,
  p,
  shown,
  typed,
  onType,
  onShow,
  onGrade,
  onUndo,
  next,
  onNext,
}: StudyProps) {
  const [ways, setWays] = useState(false);
  const [edit, setEdit] = useState(false);
  const [fixed, setFixed] = useState<Record<string, string>>({});
  const input = useRef<HTMLInputElement>(null);
  const n = left(course, p);
  const [question, original, typing] = course.qa[p.done % course.qa.length]!;
  const answer = fixed[question] ?? original;
  useEffect(() => {
    setEdit(false);
    setWays(false);
    if (typing && n) input.current?.focus({ preventScroll: true });
  }, [course.id, p.done, typing, n]);
  if (n === 0)
    return (
      <div className="card">
        <div className="words">
          <h2>{p.done ? 'Done for today' : 'Nothing due today'}</h2>
          <p>
            If you stopped now, you would still recall {mean(p)}% of {course.name} {horizon(course)}
            .
          </p>
        </div>
        <div className="foot">
          {onUndo && (
            <button onClick={onUndo}>
              Undo <kbd>U</kbd>
            </button>
          )}
        </div>
        <div className="grades">
          <button className="show solo" onClick={onNext}>
            {next ? `Study ${next.name}` : 'Finish'}
          </button>
        </div>
      </div>
    );
  const right = typed.trim().toLowerCase() === answer.toLowerCase();
  return (
    <div className="card">
      <div className="words" key={`${course.id}${p.done}`}>
        <h2>{question}</h2>
        {typing && !shown && (
          <input
            ref={input}
            aria-label="Your answer"
            placeholder="Type your answer"
            value={typed}
            onChange={(e) => onType(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                e.stopPropagation();
                onShow();
              }
            }}
          />
        )}
        {shown && typing && typed && !right && <p className="wrong">{typed}</p>}
        {shown &&
          (edit ? (
            <textarea
              autoFocus
              aria-label="Answer"
              defaultValue={answer}
              onBlur={(e) => {
                setFixed({ ...fixed, [question]: e.target.value });
                setEdit(false);
              }}
            />
          ) : (
            <p className="answer">
              {answer}
              {typing && typed && right && <b className="ok">Correct</b>}
            </p>
          ))}
      </div>
      <div className="foot">
        {onUndo && (
          <button onClick={onUndo}>
            Undo <kbd>U</kbd>
          </button>
        )}
        {shown && <button onClick={() => setEdit(true)}>Edit card</button>}
        <span className="end ways">
          <button aria-expanded={ways} onClick={() => setWays(!ways)}>
            Other ways to study
          </button>
          {ways && (
            <span className="menu">
              {[
                'Only due cards',
                'Review earlier material',
                'Practise for the exam',
                'Choose exam questions',
              ].map((w) => (
                <button key={w} onClick={() => setWays(false)}>
                  {w}
                </button>
              ))}
            </span>
          )}
        </span>
      </div>
      <div className={`grades${shown ? ' split' : ''}`}>
        <span className="goo" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
        </span>
        {GRADES.map(([label, when], g) => (
          <button
            key={label}
            tabIndex={shown ? 0 : -1}
            aria-hidden={!shown}
            className={shown && typing && typed && g === (right ? 2 : 0) ? 'hint' : ''}
            onClick={() => (shown ? onGrade(g) : onShow())}
          >
            <b>{label}</b>
            <small>{when}</small>
          </button>
        ))}
        {!shown && (
          <button className="show" onClick={onShow}>
            {typing ? 'Check answer' : 'Show answer'}
          </button>
        )}
      </div>
    </div>
  );
}

function Lessons({ course, p }: { course: Course; p: Progress }) {
  const size = Math.floor(course.cards / course.lessons.length);
  return (
    <div className="sheet">
      <div className="line head four">
        <span>Lesson</span>
        <span>Cards</span>
        <span>Recall</span>
        <span>Status</span>
      </div>
      {course.lessons.map((l, i) => {
        const part = p.recall.slice(i * size, (i + 1) * size);
        const m = Math.round((part.reduce((a, b) => a + b, 0) / part.length) * 100);
        return (
          <button className="line four" key={l}>
            <span>{l}</span>
            <span>{size}</span>
            <span>{m}%</span>
            <span>{i === course.lessons.length - 1 ? 'Up next' : 'Learnt'}</span>
          </button>
        );
      })}
      <button className="line add">Add a lesson</button>
    </div>
  );
}
function Cards({ course, p }: { course: Course; p: Progress }) {
  const [find, setFind] = useState('');
  const rows = Array.from({ length: Math.min(24, course.cards) }, (_, i) => ({
    qa: course.qa[i % course.qa.length]!,
    r: p.recall[course.cards - 1 - i * Math.floor(course.cards / Math.min(24, course.cards))]!,
    i,
  })).filter((r) => r.qa[0].toLowerCase().includes(find.toLowerCase()));
  return (
    <div className="sheet">
      <div className="find">
        <input
          aria-label="Find a card"
          placeholder={`Find in ${course.cards} cards`}
          value={find}
          onChange={(e) => setFind(e.target.value)}
        />
        <button className="plain">Add card</button>
      </div>
      <div className="line head three">
        <span>Question</span>
        <span>Answer</span>
        <span>Recall</span>
      </div>
      {rows.map(({ qa, r, i }) => (
        <button className="line three" key={i}>
          <span>{qa[0]}</span>
          <span>{qa[1]}</span>
          <span className={r < 0.5 ? 'low' : ''}>{Math.round(r * 100)}%</span>
        </button>
      ))}
    </div>
  );
}

function App() {
  const params = new URLSearchParams(location.search);
  const [variant, setVariant] = useState<Variant>(
    params.get('variant') === 'table' ? 'table' : 'desk',
  );
  const [dark, setDark] = useState(params.has('dark'));
  const [few, setFew] = useState(params.has('few'));
  const courses = useMemo(() => (few ? COURSES.slice(0, 4) : COURSES), [few]);
  const [all, setAll] = useState(fresh);
  const [past, setPast] = useState<{ all: All; id: string }[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('Study');
  const [shown, setShown] = useState(false);
  const [typed, setTyped] = useState('');
  const [filter, setFilter] = useState('');
  const active = courses.find((c) => c.id === open) ?? (variant === 'desk' ? courses[0]! : null);
  const reviews = courses.reduce((n, c) => n + left(c, all[c.id]!), 0);
  const time = courses.reduce((n, c) => n + minutes(c, all[c.id]!), 0);
  const next = courses.find((c) => c !== active && left(c, all[c.id]!));

  const clear = () => {
    setShown(false);
    setTyped('');
  };
  const select = (id: string | null) => {
    const f = () => {
      setOpen(id);
      setTab('Study');
      clear();
      (document.activeElement as HTMLElement | null)?.blur();
    };
    if (variant === 'table') morph(f);
    else f();
  };
  const grade = (g: number) => {
    if (!active) return;
    const p = all[active.id]!;
    const at = active.cards - active.due + p.done;
    setPast([...past, { all, id: active.id }]);
    setAll({
      ...all,
      [active.id]: {
        done: p.done + 1,
        recall: p.recall.map((r, i) => (i === at ? GRADES[g]![2] : r)),
      },
    });
    clear();
  };
  const undo = () => {
    const last = past.at(-1);
    if (!last) return;
    setAll(last.all);
    setPast(past.slice(0, -1));
    setOpen(last.id);
    setTab('Study');
    setTyped('');
    setShown(true);
  };
  const flip = () =>
    morph(() => {
      setVariant(variant === 'desk' ? 'table' : 'desk');
      setOpen(null);
      setTab('Study');
      clear();
    });
  const onward = () => select(next?.id ?? null);

  useEffect(() => {
    history.replaceState(null, '', `?variant=${variant}${dark ? '&dark' : ''}${few ? '&few' : ''}`);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  }, [variant, dark, few]);

  const keys = useRef<(e: KeyboardEvent) => void>(undefined);
  keys.current = (e) => {
    const t = e.target as HTMLElement;
    if (e.metaKey || e.ctrlKey || e.altKey || t.matches('input, textarea')) return;
    const go = (d: number) =>
      select(courses[(courses.indexOf(active!) + d + courses.length) % courses.length]!.id);
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') flip();
    else if (variant === 'desk' && e.key === 'ArrowDown') go(1);
    else if (variant === 'desk' && e.key === 'ArrowUp') go(-1);
    else if (e.key === 'Escape' && variant === 'table' && open) select(null);
    else if (e.key.toLowerCase() === 'u') undo();
    else if (e.key === '/') document.querySelector<HTMLInputElement>('.search')?.focus();
    else if (e.key === ' ') {
      if (t.matches('button:focus-visible')) return;
      if (!active) onward();
      else if (tab !== 'Study') return;
      else if (left(active, all[active.id]!)) setShown(true);
      else onward();
    } else if (shown && tab === 'Study' && '1234'.includes(e.key)) grade(Number(e.key) - 1);
    else return;
    e.preventDefault();
  };
  useEffect(() => {
    const on = (e: KeyboardEvent) => keys.current?.(e);
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, []);

  const summary = reviews ? `${reviews} reviews, ${time} minutes` : 'Done for today';
  const list = courses.filter((c) => c.name.toLowerCase().includes(filter.toLowerCase()));
  const search = (
    <input
      className="search"
      aria-label="Search"
      placeholder="Search"
      value={filter}
      onChange={(e) => setFilter(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          setFilter('');
          e.currentTarget.blur();
        }
        if (e.key === 'Enter' && list[0]) {
          select(list[0].id);
          setFilter('');
          e.currentTarget.blur();
        }
      }}
    />
  );
  const work = active && (
    <main style={hue(active)}>
      <header className="now">
        <h1 style={{ viewTransitionName: variant === 'table' ? 'course-name' : undefined }}>
          {active.name}
        </h1>
        <span className="tabs" role="tablist">
          <Glide on={tab + active.id} axis="x" />
          {TABS.map((t) => (
            <button key={t} role="tab" aria-selected={t === tab} onClick={() => setTab(t)}>
              {t}
            </button>
          ))}
        </span>
        <span className="end">
          <b>{mean(all[active.id]!)}%</b> {horizon(active)}
        </span>
      </header>
      {tab === 'Study' ? (
        <>
          <Strip
            live
            course={active}
            p={all[active.id]!}
            key={active.id}
            name={variant === 'table' ? 'strip' : undefined}
          />
          <div className="plan">
            <b>{left(active, all[active.id]!)} reviews left</b>
            <span>then {active.lessons.at(-1)}, 6 new cards</span>
            {active.exam && <span>then 2 exam questions</span>}
            <span className="end">Each bar is a card. Taller means better remembered.</span>
          </div>
          <Study
            course={active}
            p={all[active.id]!}
            shown={shown}
            typed={typed}
            onType={setTyped}
            onShow={() => setShown(true)}
            onGrade={grade}
            onUndo={past.length ? undo : undefined}
            next={next}
            onNext={onward}
          />
        </>
      ) : tab === 'Lessons' ? (
        <Lessons course={active} p={all[active.id]!} />
      ) : (
        <Cards course={active} p={all[active.id]!} />
      )}
    </main>
  );

  return (
    <>
      {variant === 'desk' ? (
        <div className="desk">
          <nav aria-label="Courses">
            <div className="day">
              <strong>Today</strong>
              <span>{summary}</span>
            </div>
            {search}
            <ul>
              <Glide on={active!.id + filter + few} axis="y" />
              {list.map((c) => (
                <li key={c.id}>
                  <button
                    aria-current={c === active || undefined}
                    style={hue(c)}
                    onClick={() => select(c.id)}
                  >
                    <span className="name">
                      {c.name}
                      {c.exam && <small>{c.exam}</small>}
                    </span>
                    <span className="n">{left(c, all[c.id]!) || ''}</span>
                    <Strip course={c} p={all[c.id]!} />
                  </button>
                </li>
              ))}
            </ul>
            <div className="tools">
              <button>Add course</button>
              <button>Progress</button>
              <button>Settings</button>
            </div>
          </nav>
          {work}
        </div>
      ) : (
        <div className="table">
          <div className="top">
            {open ? (
              <button onClick={() => select(null)}>Back to today</button>
            ) : (
              <strong>Today</strong>
            )}
            <span className="end" />
            {!open && search}
            <button>Add course</button>
            <button>Progress</button>
            <button>Settings</button>
          </div>
          {work ?? (
            <main className="list">
              <h1>{summary}</h1>
              <div className="cols">
                <span>Course</span>
                <span>Each bar is a card. Taller means better remembered.</span>
                <span>Exam</span>
                <span>Recall</span>
                <span>Due</span>
                <span>Time</span>
              </div>
              {list.map((c) => {
                const p = all[c.id]!;
                return (
                  <button
                    className="row"
                    key={c.id}
                    style={hue(c)}
                    onClick={(e) => {
                      e.currentTarget.querySelector<HTMLElement>(
                        '.name',
                      )!.style.viewTransitionName = 'course-name';
                      e.currentTarget.querySelector<HTMLElement>(
                        '.strip',
                      )!.style.viewTransitionName = 'strip';
                      select(c.id);
                    }}
                  >
                    <span className="name">{c.name}</span>
                    <Strip course={c} p={p} />
                    <span>{c.exam || '–'}</span>
                    <span>{mean(p)}%</span>
                    <span className="n">{left(c, p) || '–'}</span>
                    <span>{minutes(c, p) ? `${minutes(c, p)} min` : p.done ? 'Done' : '–'}</span>
                  </button>
                );
              })}
            </main>
          )}
        </div>
      )}
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
        <filter id="goo" x="-5%" y="-30%" width="110%" height="160%">
          <feGaussianBlur in="SourceGraphic" stdDeviation="5" result="b" />
          <feColorMatrix in="b" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -10" />
        </filter>
      </svg>
      <div id="bar">
        <button onClick={flip} aria-label="Previous layout">
          ←
        </button>
        <span>{variant === 'desk' ? 'Desk, 1 of 2' : 'Table, 2 of 2'}</span>
        <button onClick={flip} aria-label="Next layout">
          →
        </button>
        <button
          onClick={() => {
            setFew(!few);
            setOpen(null);
            clear();
          }}
        >
          {few ? '10 courses' : '4 courses'}
        </button>
        <button onClick={() => setDark(!dark)}>{dark ? 'Light' : 'Dark'}</button>
        <button
          onClick={() => {
            setAll(fresh());
            setPast([]);
            setOpen(null);
            clear();
          }}
        >
          Reset
        </button>
      </div>
    </>
  );
}
createRoot(document.getElementById('root')!).render(<App />);
