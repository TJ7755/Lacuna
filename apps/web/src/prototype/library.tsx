// PROTOTYPE, throwaway. /library.html: the public pages. The Library, downloads, privacy and terms.
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
} from 'react';
import { createRoot } from 'react-dom/client';
import { LazyMotion, motion } from 'motion/react';
import { MemoryRouter } from 'react-router-dom';
import { LacunaIcon } from '../components/ui/icons';
import { scaledSpring } from '../components/ui/motion';
import { SegmentedPills } from '../components/ui/SegmentedPills';
import { installPressFeedback } from '../components/ui/pressFeedback';
import {
  courseCodes,
  libraryCourses,
  resolveCourseShareUrl,
  type LibraryCourse,
} from '../library/catalogue';
import { Privacy, Terms } from '../pages/PublicInformation';
import { speedMultiplier, useMotionSpeed } from '../state/motionSpeed';
import '../index.css';
import './quiet.css';
import './landing.css';
import './library.css';
import { Download } from './download';
import { LINKS, SUBJECTS } from './landing-data';

type By = 'subject' | 'board';
interface Place {
  x: number;
  y: number;
  w: number;
  h: number;
  thin?: boolean;
  open?: boolean;
  line: number;
}

const num = (n: number) => n.toLocaleString('en-GB'),
  HUE = '#9445b8';
const BOOKS = libraryCourses.filter((c) => c.stats),
  MARKS = BOOKS.map((c) => c.stats!.practiceMarks),
  LEAST = Math.min(...MARKS),
  MOST = Math.max(...MARKS);
/** The board is on the shelf or on the book, so the qualification needn't repeat it. */
const level = (c: LibraryCourse) =>
  c.qualification
    .replace(c.board, '')
    .trim()
    .replace('9–1', '9\u2060–\u20601')
    .replace(' (', '\u00a0(');
const has = (c: LibraryCourse, find: string) => {
  const all = `${c.subject} ${c.board} ${c.qualification} ${courseCodes(c)}`.toLocaleLowerCase(
    'en-GB',
  );
  return find
    .toLocaleLowerCase('en-GB')
    .split(/\s+/)
    .every((t) => all.includes(t));
};

/**
 * Where every book stands. Thickness follows cards and height follows marks of practice. Groups share a shelf when they
 * fit. An open book moves to the start of its shelf, and the others on it stand thin at the far end.
 */
function stack(w: number, books: LibraryCourse[], by: By, open: string | undefined, tall: number) {
  const small = w < 760,
    k = small ? Math.min(1, w / 460) : w / 1040,
    head = small ? 40 : 52,
    gap = 4,
    between = small ? 26 : 44;
  const thick = (c: LibraryCourse) => (98 + c.stats!.cards * 0.022) * k,
    high = (c: LibraryCourse) =>
      (small ? 126 : 142) + 54 * ((c.stats!.practiceMarks - LEAST) / (MOST - LEAST));
  const place: Record<string, Place> = {},
    labels: { name: string; x: number; y: number }[] = [],
    rails: number[] = [];
  let panel: { x: number; y: number; w: number } | undefined,
    y = 0,
    line = 0;
  const groups = [...new Set(books.map((c) => c[by]))]
    .sort((a, b) => {
      const size = (g: string) => (books.filter((c) => c[by] === g).length > 1 ? 0 : 1);
      return size(a) - size(b) || a.localeCompare(b);
    })
    .map((name) => {
      const own = books
        .filter((c) => c[by] === name)
        .sort(
          (a, b) =>
            (by === 'subject'
              ? a.board.localeCompare(b.board)
              : a.subject.localeCompare(b.subject)) || a.code.localeCompare(b.code),
        );
      return {
        name,
        own,
        w: Math.max(
          name.length * (small ? 11 : 15),
          own.reduce((n, c) => n + thick(c) + gap, -gap),
        ),
      };
    });
  const shelves: (typeof groups)[] = [];
  for (const g of groups) {
    const last = shelves.at(-1);
    if (last && last.reduce((n, x) => n + x.w + 36, 0) + g.w <= w) last.push(g);
    else shelves.push([g]);
  }
  /** Stands books side by side, starting another line when one is full. */
  const stand = (own: LibraryCourse[], from: number) => {
    let x = from,
      row: LibraryCourse[] = [];
    const settle = () => {
      if (!row.length) return;
      const foot = y + Math.max(...row.map(high));
      row.forEach((c) => (place[c.id] = { ...place[c.id]!, y: foot - high(c), h: high(c) }));
      rails.push(foot);
      y = foot + 10;
      row = [];
      line++;
    };
    for (const c of own) {
      const t = thick(c);
      if (x > from && x + t > w + 1) {
        settle();
        x = from;
      }
      place[c.id] = { x, w: t, y: 0, h: 0, line };
      row.push(c);
      x += t + gap;
    }
    settle();
    y -= 10;
  };
  for (const shelf of shelves) {
    const all = shelf.flatMap((g) => g.own),
      chosen = all.find((c) => c.id === open),
      top = y;
    y += head;
    if (chosen) {
      const rest = all.filter((c) => c !== chosen);
      labels.push({ name: chosen[by], x: 0, y: top });
      if (small) {
        place[chosen.id] = { x: 0, y, w, h: 132, open: true, line };
        panel = { x: 0, y: y + 132 + 24, w };
        y += 132 + 24 + tall + 24;
        line++;
        rails.push(y - 12);
        if (rest.length) stand(rest, 0);
        else y -= 12;
      } else {
        const thin = 38,
          side = rest.length * (thin + gap),
          h = Math.max(360, tall),
          foot = y + h;
        place[chosen.id] = { x: 0, y, w: 264, h, open: true, line };
        rest.forEach(
          (c, i) =>
            (place[c.id] = {
              x: w - side + gap + i * (thin + gap),
              y: foot - high(c),
              w: thin,
              h: high(c),
              thin: true,
              line,
            }),
        );
        panel = { x: 264 + 40, y, w: w - 304 - (side ? side + 40 : 0) };
        y = foot;
        line++;
        rails.push(foot);
      }
    } else if (shelf.length === 1) {
      labels.push({ name: shelf[0]!.name, x: 0, y: top });
      stand(shelf[0]!.own, 0);
    } else {
      let x = 0;
      const foot = y + Math.max(...all.map(high));
      for (const g of shelf) {
        labels.push({ name: g.name, x, y: top });
        let at = x;
        for (const c of g.own) {
          const t = thick(c);
          place[c.id] = { x: at, w: t, y: foot - high(c), h: high(c), line };
          at += t + gap;
        }
        x += g.w + 36;
      }
      y = foot;
      line++;
      rails.push(foot);
    }
    y += between;
  }
  return {
    place,
    labels,
    rails,
    panel,
    height: Math.max(0, y - between + 2),
    order: Object.entries(place)
      .sort(([, a], [, b]) => a.line - b.line || a.x - b.x)
      .map(([id]) => id),
  };
}

function Inside({ c }: { c: LibraryCourse }) {
  const s = c.stats!,
    link = resolveCourseShareUrl(c.shareUrl),
    report = new URLSearchParams({
      title: `Course mistake: ${c.id}`,
      body: `Course: ${c.id}\nRevision: ${c.revision ?? 'unknown'}`,
    });
  return (
    <>
      <p className="sums">
        <span>
          <b>{num(s.cards)}</b> cards
        </span>
        <span>
          <b>{num(s.notes)}</b> notes
        </span>
        <span>
          <b>{num(s.practiceMarks)}</b> marks of practice
        </span>
      </p>
      <p className="covers">Topics include</p>
      <ol>
        {c.topics.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ol>
      <div className="take">
        {link ? (
          <a className="start" href={link}>
            Open in Lacuna
          </a>
        ) : (
          <p>Available soon</p>
        )}
        <a className="aside" href={`https://github.com/TJ7755/Lacuna/issues/new?${report}`}>
          Report a mistake
        </a>
      </div>
    </>
  );
}

function Library({ open, onOpen, m }: { open?: string; onOpen: (id?: string) => void; m: number }) {
  const [find, setFind] = useState(''),
    [by, setBy] = useState<By>('subject'),
    [w, setW] = useState(0),
    [tall, setTall] = useState(360),
    [help, setHelp] = useState(false),
    [settled, setSettled] = useState(false);
  const stage = useRef<HTMLDivElement>(null),
    panel = useRef<HTMLDivElement>(null),
    field = useRef<HTMLInputElement>(null),
    last = useRef<Record<string, Place>>({});
  const shown = useMemo(() => BOOKS.filter((c) => has(c, find.trim())), [find]);
  const chosen = shown.find((c) => c.id === open),
    at = useMemo(() => stack(w || 1040, shown, by, chosen?.id, tall), [w, shown, by, chosen, tall]);
  /** The order of the shelves when nothing is open, for the arrow keys. */
  const order = useMemo(() => stack(w || 1040, shown, by, undefined, 0).order, [w, shown, by]);
  useLayoutEffect(() => {
    const o = new ResizeObserver(() => setW(stage.current!.clientWidth));
    o.observe(stage.current!);
    setW(stage.current!.clientWidth);
    return () => o.disconnect();
  }, []);
  useLayoutEffect(() => {
    if (!panel.current) return;
    const el = panel.current,
      read = () => setTall(el.offsetHeight),
      o = new ResizeObserver(read);
    o.observe(el);
    read();
    return () => o.disconnect();
  }, [chosen]);
  useEffect(() => {
    Object.assign(last.current, at.place);
  });
  useEffect(() => {
    const t = setTimeout(() => setSettled(true), 700 * m);
    return () => clearTimeout(t);
  }, [m]);
  // An open book is brought into view if any of it is outside.
  useEffect(() => {
    if (!chosen) return;
    const p = at.place[chosen.id]!,
      top = stage.current!.getBoundingClientRect().top + p.y,
      foot = top + Math.max(p.h, at.panel!.y - p.y + tall);
    if (top - 60 < 0 || foot > innerHeight - 20)
      scrollBy({
        top: Math.min(top - 72, Math.max(foot - innerHeight + 40, top - 72)),
        behavior: m ? 'smooth' : 'auto',
      });
  }, [chosen?.id, by]); // eslint-disable-line react-hooks/exhaustive-deps -- only when another book opens
  const reach = (id?: string) =>
    stage.current
      ?.querySelector<HTMLElement>(`[data-book="${id}"]`)
      ?.focus({ preventScroll: false });
  const live = useRef<(e: KeyboardEvent) => void>(undefined);
  live.current = (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const typing = e.target === field.current,
      held = (document.activeElement as HTMLElement | null)?.dataset.book ?? chosen?.id,
      i = held ? order.indexOf(held) : -1;
    if (e.key === 'Escape') {
      if (chosen) {
        onOpen();
        requestAnimationFrame(() => reach(chosen.id));
      } else if (find) setFind('');
      else return;
    } else if (typing && e.key === 'Enter' && order[0]) onOpen(order[0]);
    else if (typing && e.key === 'ArrowDown') reach(order[0]);
    else if (
      typing ||
      (e.key.startsWith('Arrow') && (e.target as HTMLElement).closest('[role=radiogroup]'))
    )
      return;
    else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && order.length) {
      const next =
        order[Math.min(order.length - 1, Math.max(0, i + (e.key === 'ArrowLeft' ? -1 : 1)))];
      if (chosen) onOpen(next);
      reach(next);
    } else if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && i >= 0 && !chosen) {
      const from = at.place[held!]!,
        line = from.line + (e.key === 'ArrowUp' ? -1 : 1),
        next = order
          .filter((id) => at.place[id]!.line === line)
          .sort((a, b) => Math.abs(at.place[a]!.x - from.x) - Math.abs(at.place[b]!.x - from.x))[0];
      if (next) reach(next);
      else if (line < 0) field.current?.focus();
    } else if (e.key === '/' || /^[a-z0-9]$/i.test(e.key)) {
      field.current?.focus();
      if (e.key !== '/') return;
    } else return;
    e.preventDefault();
  };
  useEffect(() => {
    const go = (e: KeyboardEvent) => live.current?.(e);
    addEventListener('keydown', go);
    return () => removeEventListener('keydown', go);
  }, []);
  const spring = scaledSpring(m, 300, 30);

  return (
    <section className="hold library">
      <h1>Find your exam course</h1>
      <p className="lead">Free cards, notes and exam questions for your syllabus.</p>
      <div className="lookup">
        <input
          ref={field}
          type="search"
          value={find}
          onChange={(e) => {
            setFind(e.target.value);
            if (open) onOpen();
          }}
          placeholder="Subject, exam board or code"
          aria-label="Find a course"
          autoComplete="off"
          spellCheck={false}
        />
        <SegmentedPills
          label="Arrange by"
          value={by}
          options={[
            { value: 'subject', label: 'By subject' },
            { value: 'board', label: 'By exam board' },
          ]}
          motionMultiplier={m}
          onChange={setBy}
        />
      </div>
      <p className="none" role="status">
        {shown.length ? (
          <span className="sr-only">{num(shown.length)} courses</span>
        ) : (
          <>No courses match “{find.trim()}”</>
        )}
      </p>
      <div className="stacks" ref={stage} style={{ height: at.height, '--m': m } as CSSProperties}>
        {at.labels.map((l) => (
          <motion.h2 key={l.name} initial={false} animate={{ x: l.x, y: l.y }} transition={spring}>
            {l.name}
          </motion.h2>
        ))}
        {at.rails.map((y, i) => (
          <motion.i
            key={i}
            className="plank"
            initial={false}
            animate={{ y }}
            transition={spring}
            aria-hidden="true"
          />
        ))}
        {w > 0 &&
          BOOKS.map((c) => {
            const p = at.place[c.id],
              was = last.current[c.id],
              to = p ?? { x: was?.x ?? 0, y: (was?.y ?? 0) + (was?.h ?? 0), w: was?.w ?? 0, h: 0 },
              n = order.indexOf(c.id);
            return (
              <motion.button
                key={c.id}
                data-book={c.id}
                className="book"
                inert={!p}
                data-thin={p?.thin}
                data-open={p?.open}
                data-press="none"
                aria-expanded={!!p?.open}
                aria-label={`${c.subject}, ${c.qualification} ${courseCodes(c)}`}
                style={{ '--ink-of': SUBJECTS[c.subject] ?? HUE } as CSSProperties}
                initial={m ? { x: to.x, y: to.y + to.h, width: to.w, height: 0 } : false}
                animate={{ x: to.x, y: to.y, width: to.w, height: to.h }}
                transition={
                  settled || !m
                    ? spring
                    : { ...scaledSpring(m, 230, 22), delay: (0.11 * Math.max(0, n)) / BOOKS.length }
                }
                onClick={() => onOpen(p?.open ? undefined : c.id)}
              >
                <span>
                  <b>{by === 'subject' ? c.board : c.subject}</b>
                  <span>{level(c)}</span>
                  <span className="code">{courseCodes(c)}</span>
                </span>
              </motion.button>
            );
          })}
        {chosen && at.panel && (
          <div
            className="inside"
            key={chosen.id}
            ref={panel}
            style={{ left: at.panel.x, top: at.panel.y, width: at.panel.w }}
          >
            <Inside c={chosen} />
          </div>
        )}
      </div>
      <div className="unsure">
        <button aria-expanded={help} onClick={() => setHelp(!help)}>
          Not sure which one is yours?
        </button>
        {help && (
          <div>
            <p>
              GCSE and IGCSE are different qualifications. Check your school’s exam board and the
              code on your exam timetable. If you can’t find the code, ask your teacher.
            </p>
            <p>Combined Science is separate from Biology, Chemistry and Physics.</p>
          </div>
        )}
      </div>
    </section>
  );
}

const PAGES = { download: 'Download', privacy: 'Privacy', terms: 'Terms' } as const;
function App() {
  const [speed] = useMotionSpeed(),
    m = speedMultiplier(speed),
    [dark, setDark] = useState(() => document.documentElement.classList.contains('dark')),
    [at, setAt] = useState(() => location.hash.slice(1));
  const page = at in PAGES ? (at as keyof typeof PAGES) : undefined;
  useLayoutEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);
  useEffect(() => {
    const back = () => setAt(location.hash.slice(1));
    addEventListener('popstate', back);
    return () => removeEventListener('popstate', back);
  }, []);
  const go = (to = '') => {
    if (to === at) return;
    history.pushState(null, '', `${location.pathname}${location.search}${to && `#${to}`}`);
    setAt(to);
    if (to in PAGES || page) scrollTo(0, 0);
  };
  useEffect(() => {
    const c = BOOKS.find((x) => x.id === at);
    document.title = page
      ? `${PAGES[page]} | Lacuna`
      : c
        ? `${c.subject} ${c.code} | Lacuna Library`
        : 'Lacuna Library';
  }, [at, page]);
  /** Links between these pages stay on the page. */
  const follow = (e: MouseEvent) => {
    const to = (e.target as HTMLElement)
      .closest('a')
      ?.getAttribute('href')
      ?.match(
        /^(?:#|\/library\.html$|https:\/\/library\.getlacuna\.app$|(?:https:\/\/getlacuna\.app)?\/(?=(?:privacy|terms|download)$))(\w*)$/,
      )?.[1];
    if (to === undefined || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    e.stopPropagation();
    go(to);
  };
  return (
    <div className="land public" style={{ '--hue': HUE } as CSSProperties} onClickCapture={follow}>
      <header>
        <a href="/landing.html" className="brand">
          <LacunaIcon />
          Lacuna
        </a>
        <span>
          <a href="#" aria-current={!page ? 'page' : undefined}>
            Library
          </a>
          <a href="#download" aria-current={page === 'download' ? 'page' : undefined}>
            Download
          </a>
          <a href="/quiet.html">Open Lacuna</a>
        </span>
      </header>
      <main key={page ?? 'library'}>
        {page === 'download' ? (
          <Download m={m} />
        ) : page ? (
          <div className="hold legal">
            <MemoryRouter>{page === 'privacy' ? <Privacy /> : <Terms />}</MemoryRouter>
          </div>
        ) : (
          <Library open={at || undefined} onOpen={go} m={m} />
        )}
      </main>
      <footer className="hold">
        <a href="/landing.html" className="brand">
          <LacunaIcon />
          Lacuna
        </a>
        <span>
          {LINKS.map(([name, href]) => (
            <a key={name} href={href}>
              {name}
            </a>
          ))}
        </span>
      </footer>
      <div id="bar">
        <button onClick={() => setDark(!dark)}>{dark ? 'Light' : 'Dark'}</button>
        <button onClick={() => location.assign('/quiet.html')}>App</button>
      </div>
    </div>
  );
}

const params = new URLSearchParams(location.search);
document.documentElement.classList.toggle(
  'dark',
  params.has('dark') ||
    (!params.has('light') && matchMedia('(prefers-color-scheme: dark)').matches),
);
installPressFeedback();
const features = () => import('../motionFeatures').then((x) => x.default);
createRoot(document.getElementById('root')!).render(
  <LazyMotion features={features}>
    <App />
  </LazyMotion>,
);
