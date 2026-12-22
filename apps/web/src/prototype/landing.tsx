// PROTOTYPE, throwaway. /landing.html: the landing page, made of the same bars as the app.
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
import { LazyMotion } from 'motion/react';
import { StudyControls } from '../pages/learn/StudyControls';
import type { StudyGradeFeedback } from '../pages/learn/StudyGradeButton';
import { Button } from '../components/ui/Button';
import { LacunaIcon } from '../components/ui/icons';
import { SegmentedPills } from '../components/ui/SegmentedPills';
import { installPressFeedback } from '../components/ui/pressFeedback';
import { speedMultiplier, useMotionSpeed } from '../state/motionSpeed';
import '../index.css';
import './quiet.css';
import './landing.css';
import { useFlight, type Bar, type Lay } from './flight';
import { LOGO } from './logo';
import type { Question } from './lessons';
import { QuestionPage } from './question';
import { libraryCourses } from '../library/catalogue';
import {
  CARDS,
  LINKS,
  LOOSE,
  PAPER,
  PUPILS,
  SCORES,
  SUBJECTS,
  TERMS,
  TOPICS,
} from './landing-data';

const HUE = '#9445b8',
  N = 100,
  DUE = CARDS.length,
  LONGEST = 60,
  SOONEST = 7;
const REST = 'hsl(var(--line-strong))',
  DONE = 'hsl(var(--accent))',
  C = 'var(--c)';
const GRADES = [0.12, 0.6, 0.94, 0.99];
/** Recall on exam day, weakest first. */
const RECALL = Array.from({ length: N }, (_, j) => 0.05 + 0.92 * (j / (N - 1)) ** 1.7);
const pct = (n: number) => `${Math.round(n * 100)}%`,
  mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
const row = (w: number, h: number, j: number, tall: number, tone: string, gap: number): Bar => ({
  x: (j * (w + gap)) / N,
  w: (w + gap) / N - gap,
  y: h * (1 - tall),
  h: h * tall,
  tone,
});
const dayOf = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
};

/** A graded question condenses into its own bar, as it does in the app. */
function condense(
  h: HTMLElement,
  to: { x: number; w: number; foot: number },
  m: number,
  right: boolean,
) {
  if (m === 0) return;
  const range = document.createRange();
  range.selectNodeContents(h);
  const text = range.getBoundingClientRect(),
    box = h.getBoundingClientRect(),
    dx = to.x + to.w / 2 - text.left - text.width / 2,
    dy = to.foot - text.top - text.height / 2,
    end = Math.min(0.12, (to.w * 2) / text.width);
  const ghost = h.cloneNode(true) as HTMLElement;
  ghost.className = `ghost${right ? ' right' : ''}`;
  ghost.setAttribute('aria-hidden', 'true');
  Object.assign(ghost.style, {
    left: `${box.left}px`,
    top: `${box.top}px`,
    width: `${box.width}px`,
    font: getComputedStyle(h).font,
    transformOrigin: `${text.left + text.width / 2 - box.left}px ${text.top + text.height / 2 - box.top}px`,
    transitionDuration: `${200 * m}ms`,
  });
  document.body.append(ghost);
  void ghost.offsetWidth;
  ghost.classList.add('go');
  void ghost
    .animate(
      Array.from({ length: 13 }, (_, i) => {
        const t = i / 12,
          p = t * t * (3 - 2 * t);
        return {
          transform: `translate(${dx * p ** 1.5}px, ${dy * p}px) scale(${1 + (end - 1) * p})`,
          opacity: t > 0.75 ? 1 - (t - 0.75) * 3 : 1,
        };
      }),
      { duration: 300 * m, fill: 'forwards' },
    )
    .finished.finally(() => ghost.remove());
}

/** The start button grows into the app it opens. */
function open(e: MouseEvent<HTMLElement>, m: number) {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || m === 0) return;
  e.preventDefault();
  if (document.querySelector('.flood')) return;
  const r = e.currentTarget.getBoundingClientRect(),
    flood = document.createElement('div');
  flood.className = 'flood';
  flood.setAttribute('aria-hidden', 'true');
  document.body.append(flood);
  flood
    .animate(
      [
        {
          left: `${r.left}px`,
          top: `${r.top}px`,
          width: `${r.width}px`,
          height: `${r.height}px`,
          borderRadius: `${r.height / 2}px`,
          backgroundColor: 'hsl(var(--accent))',
        },
        { offset: 0.55, backgroundColor: 'hsl(var(--accent))' },
        {
          left: 0,
          top: 0,
          width: `${innerWidth}px`,
          height: `${innerHeight}px`,
          borderRadius: '0px',
          backgroundColor: 'hsl(var(--paper))',
        },
      ],
      { duration: 460 * m, easing: 'cubic-bezier(.5, 0, .2, 1)', fill: 'forwards' },
    )
    .finished.then(
      () => {
        location.href = START;
      },
      () => {},
    );
}
const START = `/quiet.html?new${document.documentElement.classList.contains('dark') ? '&dark' : ''}`;
const Start = ({ m, wide }: { m: number; wide?: boolean }) => (
  <a className={`start${wide ? ' wide' : ''}`} href={START} onClick={(e) => open(e, m)}>
    Start revising
  </a>
);

function Study({
  done,
  onGrade,
  m,
  slot,
}: {
  done: Record<number, number>;
  onGrade: (j: number, g: number) => void;
  m: number;
  slot: React.RefObject<HTMLDivElement | null>;
}) {
  const now = CARDS.findIndex((_, j) => done[j] === undefined),
    card = CARDS[now];
  const [shown, setShown] = useState(false),
    [feedback, setFeedback] = useState<StudyGradeFeedback>(),
    field = useRef<HTMLInputElement>(null),
    box = useRef<HTMLDivElement>(null),
    busy = useRef(false);
  const show = () => {
    setShown(true);
    box.current?.focus({ preventScroll: true });
  };
  const grade = (g: number) => {
    if (!shown || !card || busy.current) return;
    busy.current = true;
    setFeedback({ input: (g + 1) as 1 | 2 | 3 | 4, serial: now + 1 });
    setTimeout(() => {
      const r = slot.current!.getBoundingClientRect(),
        w = r.width / N;
      condense(
        box.current!.querySelector('h3')!,
        { x: r.left + now * w, w, foot: r.bottom },
        m,
        g > 1,
      );
      busy.current = false;
      setShown(false);
      setFeedback(undefined);
      onGrade(now, GRADES[g]!);
      box.current?.focus({ preventScroll: true });
    }, 60 * m);
  };
  return (
    <div
      className="try"
      ref={box}
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.metaKey || e.ctrlKey || e.altKey || !card) return;
        if (e.key === ' ' && !shown) show();
        else if (shown && /^[1-4]$/.test(e.key)) grade(Number(e.key) - 1);
        else if (e.key !== ' ' || e.target !== box.current) return;
        e.preventDefault();
      }}
    >
      {card ? (
        <>
          <div className="card-face">
            <h3 key={now}>{card[0]}</h3>
            {shown && <p className="answer">{card[1]}</p>}
          </div>
          <StudyControls
            key={now}
            phase={shown ? 'answer' : 'question'}
            feedback={feedback}
            isTypingCard={false}
            isTouchMode={false}
            gradingMode="manual"
            typedAnswer=""
            typingInputRef={field}
            onTypedAnswer={() => {}}
            onReveal={show}
            onAnswer={(g) => grade(Number(g) - 1)}
            m={m}
          />
        </>
      ) : (
        <div className="card-face">
          <h3>That’s everything due today</h3>
        </div>
      )}
    </div>
  );
}

/** The paper: which question each of its hundred marks belongs to. */
const SIZES = [
  1, 2, 3, 4, 2, 1, 6, 3, 2, 4, 1, 3, 2, 5, 3, 4, 2, 6, 3, 3, 1, 4, 2, 3, 6, 2, 4, 3, 1, 6, 2, 4, 2,
];
const PLACES = SIZES.flatMap((n, q) => Array.from({ length: n }, () => q));
const HERE = [
  SIZES.slice(0, 18).reduce((a, b) => a + b, 0),
  SIZES.slice(0, 19).reduce((a, b) => a + b, 0),
];
const EARLIER = (j: number) => (j * 7 + PLACES[j]! * 3) % 5 !== 0;
const paperAt = (w: number, j: number) => {
  const gap = Math.min(7, w / 130),
    one = (w - gap * (SIZES.length - 1) + 1) / N;
  return { x: j * one + PLACES[j]! * gap, w: Math.max(1, one - 1) };
};

/** What practising each day does, up to the exam. A simplified schedule on a real forgetting curve: recall falls to 90% after `s` days, and each review makes `s` longer. */
function playOut(days: number, start: number[]) {
  const now = start.map((r) => {
      const s = 1 + 12 * r;
      return { s, last: -((r ** -2 - 1) * 81 * s) / 19 };
    }),
    most = Math.max(5, Math.ceil(190 / days));
  const recall = (c: { s: number; last: number }, d: number) =>
      (1 + (19 / 81) * ((d - c.last) / c.s)) ** -0.5,
    holds = (j: number) => 1.6 + ((j * 61) % 100) / 45;
  const pick = (d: number) =>
    now
      .map((c, j) => ({ j, r: recall(c, d) }))
      .filter((x) => x.r < 0.87)
      .sort((a, b) => a.r - b.r)
      .slice(0, most)
      .map((x) => x.j);
  let next = pick(1);
  return Array.from({ length: days + 1 }, (_, d) => {
    const did = new Set(d ? next : []);
    did.forEach((j) => {
      now[j]!.s = Math.max(1.4 + holds(j), now[j]!.s * holds(j));
      now[j]!.last = d;
    });
    next = pick(d + 1);
    const soon = new Set(next),
      r = now.map((c) => Math.min(0.995, recall(c, d)));
    return {
      mean: mean(r),
      lay: ((w, h) =>
        r.map((up, j) =>
          row(
            w,
            h,
            j,
            up,
            d === days || did.has(j) ? DONE : soon.has(j) ? C : REST,
            w > 700 ? 3 : 1,
          ),
        )) as Lay,
    };
  });
}

/** The Library's real courses as books: thicker with more cards, taller with more marks of practice. */
const BOOKS = libraryCourses
  .filter((c) => c.stats && c.shareUrl)
  .sort((a, b) => a.subject.localeCompare(b.subject) || a.board.localeCompare(b.board));
const THICK = (() => {
  const all = BOOKS.reduce((n, c) => n + c.stats!.cards, 0),
    exact = BOOKS.map((c) => (c.stats!.cards * N) / all),
    whole = exact.map((n) => Math.max(3, Math.floor(n)));
  const order = exact.map((n, i) => ({ i, left: n - whole[i]! })).sort((a, b) => b.left - a.left);
  for (let k = 0, spare = N - whole.reduce((a, b) => a + b, 0); k < spare; k++)
    whole[order[k % order.length]!.i]!++;
  return whole;
})();
const MARKS = BOOKS.map((c) => c.stats!.practiceMarks),
  SHORT = Math.min(...MARKS),
  TALLEST = Math.max(...MARKS);
/** Where each book stands. Two shelves on a narrow page. */
function shelfAt(w: number, h: number) {
  const rows = w < 700 ? 2 : 1,
    half = Math.ceil(BOOKS.length / rows),
    gap = rows > 1 ? 3 : 4,
    high = (h - (rows - 1) * 28) / rows;
  return BOOKS.map((_, i) => {
    const line = Math.floor(i / half),
      from = line * half,
      mates = THICK.slice(from, from + half),
      one = (w - gap * (mates.length - 1)) / mates.reduce((a, b) => a + b, 0),
      before = THICK.slice(from, i).reduce((a, b) => a + b, 0),
      tall = high * (0.66 + 0.28 * ((MARKS[i]! - SHORT) / (TALLEST - SHORT)));
    return {
      x: before * one + (i - from) * gap,
      w: THICK[i]! * one,
      h: tall,
      y: line * (high + 28) + high - tall,
      one,
    };
  });
}

function App() {
  const [speed] = useMotionSpeed(),
    m = speedMultiplier(speed);
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
  const [done, setDone] = useState<Record<number, number>>({}),
    [over, setOver] = useState<number>(),
    [days, setDays] = useState(35);
  const [turned, setTurned] = useState<number>(),
    [book, setBook] = useState<number>();
  const [given, setGiven] = useState<boolean[][]>([]),
    [by, setBy] = useState<'question' | 'pupil'>('question');
  const strip = useRef<HTMLDivElement>(null),
    marks = useRef<HTMLDivElement>(null),
    count = useRef<HTMLElement>(null),
    sure = useRef<HTMLElement>(null),
    hero = useRef<HTMLDivElement>(null),
    keys = useRef<((k: string) => boolean) | undefined>(undefined);
  const tall = (j: number) => done[j] ?? RECALL[j]!,
    shade = (j: number) => (done[j] !== undefined ? DONE : j < DUE ? C : REST);
  const at = given.length,
    asked = PAPER[at] as Question | undefined;

  const heroLay = useMemo<Lay>(
    () => (w, h) =>
      RECALL.map((_, j) =>
        row(w, h, j, tall(j), j === over ? 'hsl(var(--ink))' : shade(j), Math.min(4, w / 400)),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `tall` and `shade` only read `done`
    [done, over],
  );
  const studyLay = useMemo<Lay>(
    () => (w, h) => RECALL.map((_, j) => row(w, h, j, tall(j), shade(j), w > 700 ? 2 : 1)),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as above
    [done],
  );
  const plan = useMemo(() => {
    // What is already done takes the first places, so getting ahead shows as days already filled.
    const all = RECALL.map((_, j) => j).sort(
        (x, y) => Number(done[y] !== undefined) - Number(done[x] !== undefined) || x - y,
      ),
      used: number[] = [],
      where: [number, number][] = [];
    all.forEach((j, n) => {
      const d = Math.floor((n * days) / N);
      where[j] = [d, used[d] ?? 0];
      used[d] = (used[d] ?? 0) + 1;
    });
    return { where, most: Math.max(...used), daily: Math.max(1, Math.round(N / days)) };
  }, [done, days]);
  const planLay = useMemo<Lay>(
    () => (w, h) => {
      const one = w / LONGEST,
        gap = Math.min(3, one / 4),
        up = Math.min(h / plan.most, h * 0.24);
      return plan.where.map(([d, n], j) => ({
        x: d * one,
        w: one - gap,
        y: h - (n + 1) * up + gap,
        h: up - gap,
        tone: done[j] !== undefined ? DONE : d === 0 ? C : REST,
      }));
    },
    [plan, done],
  );
  const paperLay = useMemo<Lay>(
    () => (w, h) =>
      PLACES.map((q, j) => {
        const own = HERE.findIndex((start, i) => j >= start && j < start + PAPER[i]!.points.length),
          won = own >= 0 ? given[own]?.[j - HERE[own]!] : j < HERE[0]! && EARLIER(j),
          up = won ? 1 : 0.06;
        return {
          ...paperAt(w, j),
          y: h * (1 - up),
          h: h * up,
          tone: won ? DONE : own >= 0 && own === given.length ? C : REST,
          q,
        };
      }),
    [given],
  );
  const group = useMemo(() => {
    const pupils = PUPILS.map((name, p) => ({ name, p, r: mean(SCORES[p]!) })).sort(
        (a, b) => b.r - a.r,
      ),
      topics = TOPICS.map((name, q) => ({
        name,
        q,
        r: mean(SCORES.map((s) => s[q]!)),
        order: PUPILS.map((_, p) => p).sort((a, b) => SCORES[b]![q]! - SCORES[a]![q]! || a - b),
      }));
    return { pupils, topics, low: topics.reduce((a, b) => (b.r < a.r ? b : a)) };
  }, []);
  const groupLay = useMemo<Lay>(
    () => (w, h) =>
      Array.from({ length: N }, (_, j) => {
        const q = Math.floor(j / 20),
          p = group.topics[q]!.order[j % 20]!,
          r = SCORES[p]![q]!,
          up = Math.max(0.03, r),
          many = by === 'question',
          gap = many ? Math.min(28, w / 40) : Math.min(12, w / 90),
          size = many ? 20 : 5,
          sets = N / size;
        const set = many ? q : group.pupils.findIndex((x) => x.p === p),
          n = many ? j % 20 : q,
          wide = (w + gap) / sets - gap,
          thin = many ? 2 : 1,
          one = (wide + thin) / size;
        return {
          x: set * (wide + gap) + n * one,
          w: Math.max(1, one - thin),
          y: h * (1 - up),
          h: h * up,
          tone: (many ? q === group.low.q : set >= PUPILS.length - 3) ? C : REST,
        };
      }),
    [by, group],
  );
  const story = useMemo(
    () =>
      playOut(
        days,
        RECALL.map((_, j) => tall(j)),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `tall` only reads `done`
    [done, days],
  );
  const play = (p: number) => {
    const d = Math.round(p * days),
      left = days - d;
    if (count.current)
      count.current.textContent =
        left === 0 ? 'Exam day' : `${left} ${left === 1 ? 'day' : 'days'} to go`;
    if (sure.current) sure.current.textContent = pct(story[d]!.mean);
    return story[d]!.lay;
  };
  const shelfLay = useMemo<Lay>(
    () => (w, h) =>
      shelfAt(w, h).flatMap((b, i) =>
        Array.from({ length: THICK[i]! }, (_, n) => ({
          x: b.x + n * b.one,
          w: b.one + (n < THICK[i]! - 1 ? 0.6 : 0),
          y: b.y - (i === book ? 18 : 0),
          h: b.h,
          tone: SUBJECTS[BOOKS[i]!.subject] ?? HUE,
        })),
      ),
    [book],
  );
  /** Lying along the phrases, they are the highlighter. */
  const sayLay = useMemo<Lay>(
    () => (_w, _h, slot) => {
      const o = slot.getBoundingClientRect(),
        lines = [...slot.querySelectorAll('mark')]
          .flatMap((el) => [...el.getClientRects()])
          .map((r) => ({
            x: r.left - o.left - 5,
            y: r.top - o.top + r.height * 0.1,
            w: r.width + 10,
            h: r.height * 0.84,
          })),
        all = lines.reduce((n, l) => n + l.w, 0);
      let n = 0,
        sum = 0;
      return lines.flatMap((l, i) => {
        sum += l.w;
        const upto = i === lines.length - 1 ? N : Math.max(n + 1, Math.round((sum / all) * N)),
          k = upto - n;
        n = upto;
        return Array.from({ length: k }, (_, j) => ({
          x: l.x + (j * l.w) / k,
          w: l.w / k + (j < k - 1 ? 0.6 : 0),
          y: l.y,
          h: l.h,
          tone: 'color-mix(in srgb, hsl(var(--accent)) var(--stroke), hsl(var(--paper)))',
        }));
      });
    },
    [],
  );
  /** Side by side, they are the button. */
  const endLay = useMemo<Lay>(
    () => (w, h) =>
      Array.from({ length: N }, (_, j) => {
        const r = h / 2,
          mid = ((j + 0.5) * w) / N,
          edge = Math.min(mid, w - mid),
          half = edge < r ? Math.sqrt(r * r - (r - edge) ** 2) : r;
        return { x: (j * w) / N, w: w / N + 0.6, y: r - half, h: half * 2, tone: DONE };
      }),
    [],
  );
  const sheet = useFlight(
    [
      { id: 'hero', lay: heroLay, loose: true },
      { id: 'study', lay: studyLay, way: 'narrow', loose: true },
      { id: 'plan', lay: planLay, way: 'drop' },
      { id: 'days', lay: story[0]!.lay, play, way: 'hop', loose: true },
      { id: 'paper', lay: paperLay, way: 'fold' },
      { id: 'shelf', lay: shelfLay, way: 'shelve' },
      { id: 'group', lay: groupLay, way: 'deal', loose: true },
      { id: 'say', lay: sayLay, way: 'draw' },
      { id: 'logo', lay: LOGO, way: 'write', tile: true },
      { id: 'end', lay: endLay, way: 'gather' },
    ],
    HUE,
    m,
  );

  useLayoutEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);
  // The marks of the question being answered, for its drops to rise into.
  const [wide, setWide] = useState(0),
    [shelfTall, setShelfTall] = useState(0),
    shelf = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const o = new ResizeObserver(([e]) => {
      setWide(e!.contentRect.width);
      setShelfTall(shelf.current!.offsetHeight);
    });
    o.observe(marks.current!);
    setShelfTall(shelf.current!.offsetHeight);
    return () => o.disconnect();
  }, []);
  const point = (x: number) => {
    const r = hero.current!.getBoundingClientRect();
    setOver(Math.min(N - 1, Math.max(0, Math.floor(((x - r.left) / r.width) * N))));
  };
  const total = given.flat(),
    low = group.pupils.slice(-3).map((x) => x.name),
    held = book === undefined ? undefined : BOOKS[book]!;

  return (
    <div className="land" style={{ '--hue': HUE } as CSSProperties}>
      <canvas ref={sheet} className="bars" aria-hidden="true" />
      <header>
        <a href="/landing.html" className="brand">
          <LacunaIcon />
          Lacuna
        </a>
        <span>
          <a href="https://library.getlacuna.app">Library</a>
          <a href="https://getlacuna.app/download">Download</a>
        </span>
      </header>
      <main>
        <section className="hero">
          <div className="hold">
            <h1>Your revision, built around your exam.</h1>
            <p>Practise with cards and exam questions.</p>
            <Start m={m} />
          </div>
          <div
            className="floor"
            data-slot="hero"
            ref={hero}
            role="img"
            aria-label="100 Biology cards as bars. Each bar’s height is how likely you are to remember that card in the exam."
            onPointerMove={(e) => point(e.clientX)}
            onPointerLeave={() => setOver(undefined)}
          >
            {over !== undefined && (
              <span
                className="tip"
                style={{
                  left: `${((over + 0.5) * 100) / N}%`,
                  bottom: `calc(${tall(over) * 100}% + 10px)`,
                }}
                data-side={over < 12 ? 'left' : over > 88 ? 'right' : undefined}
              >
                <b>{TERMS[over]}</b> {pct(tall(over))}
              </span>
            )}
          </div>
          {LOOSE.map(([j, q, a, x, y, lean], n) => (
            <button
              key={j}
              className="loose"
              data-rider={j}
              data-lean={lean}
              style={
                {
                  left: `min(${x}%, 100% - 256px)`,
                  top: `${y}%`,
                  rotate: 'none',
                  transform: `rotate(${lean}deg)`,
                  '--n': n,
                  '--shade': shade(j),
                } as CSSProperties
              }
              aria-label={turned === j ? `${q} ${a}` : `${q} Show the answer`}
              data-turned={turned === j || undefined}
              onClick={() => setTurned(turned === j ? undefined : j)}
            >
              <span>
                <b>{q}</b>
                <b>{a}</b>
              </span>
            </button>
          ))}
        </section>

        <section className="hold">
          <h2>Every bar is a card</h2>
          <p>Taller bars mean better recall on exam day.</p>
          <div className="chart" data-slot="study" ref={strip} aria-hidden="true" />
          <Study
            done={done}
            onGrade={(j, g) => setDone((d) => ({ ...d, [j]: g }))}
            m={m}
            slot={strip}
          />
        </section>

        <section className="hold">
          <h2>Change the exam date and your plan adjusts</h2>
          <p>Start with what you’re most likely to forget.</p>
          <div className="time">
            <div className="tower" data-slot="plan" aria-hidden="true" />
            <div className="rail" style={{ '--at': days / LONGEST } as CSSProperties}>
              <input
                type="range"
                min={0}
                max={LONGEST}
                value={days}
                aria-label="Exam date"
                aria-valuetext={`${dayOf(days)}, ${days} days away`}
                onChange={(e) => setDays(Math.max(SOONEST, Number(e.target.value)))}
              />
              <span>Today</span>
              <output>Exam, {dayOf(days)}</output>
            </div>
          </div>
          <p className="readout" role="status">
            <b>
              About {plan.daily} {plan.daily === 1 ? 'card' : 'cards'} a day
            </b>{' '}
            for {days} days
          </p>
        </section>

        <section className="pin" data-pin="">
          <div className="stage">
            <div className="hold">
              <h2>Then watch it build</h2>
              <div className="big">
                <b ref={count}>{days} days to go</b>
                <span>
                  <b ref={sure}>{pct(story[0]!.mean)}</b> likely to remember
                </span>
              </div>
              <div
                className="days"
                data-slot="days"
                role="img"
                aria-label={`Practising a little every day takes your average recall from ${pct(story[0]!.mean)} to ${pct(story[days]!.mean)} by the exam.`}
              />
            </div>
          </div>
        </section>

        <section className="hold">
          <h2>See which words earned the marks</h2>
          <p>AI marking is optional, and you can change any mark.</p>
          <div className="chart strip live" data-slot="paper" ref={marks} aria-hidden="true">
            {asked?.points.map((_, i) => {
              const b = paperAt(wide, HERE[at]! + i);
              return <i key={`${at}/${i}`} data-now="" style={{ left: b.x, width: b.w }} />;
            })}
          </div>
          <div
            className="sitting"
            onKeyDown={(e) => {
              if (
                e.metaKey ||
                e.ctrlKey ||
                e.altKey ||
                (e.target as HTMLElement).closest('button, textarea')
              )
                return;
              if (keys.current?.(e.key)) e.preventDefault();
            }}
          >
            {asked ? (
              <QuestionPage
                key={at}
                demo
                question={asked}
                draft={asked.sample}
                onDraft={() => {}}
                onDone={(won) => setGiven((g) => [...g, won])}
                keys={keys}
                jev="on"
                onJev={() => {}}
                m={m}
              />
            ) : (
              <div className="card-face">
                <h3>
                  {total.filter(Boolean).length} of {total.length} marks
                </h3>
                <Button variant="secondary" size="lg" onClick={() => setGiven([])}>
                  Try again
                </Button>
              </div>
            )}
          </div>
        </section>

        <section className="hold">
          <h2>Choose a ready-made course</h2>
          <p>{BOOKS.length} free GCSE and International GCSE courses</p>
          <div
            className="shelf"
            data-slot="shelf"
            ref={shelf}
            onPointerLeave={() => setBook(undefined)}
          >
            {wide > 0 &&
              shelfAt(wide, shelfTall).map((b, i) => {
                const c = BOOKS[i]!;
                return (
                  <a
                    key={c.id}
                    href={c.shareUrl!}
                    aria-label={`${c.subject}, ${c.qualification} ${c.code}`}
                    data-out={i === book || undefined}
                    style={{ left: b.x, top: b.y, width: b.w, height: b.h }}
                    onPointerEnter={() => setBook(i)}
                    onFocus={() => setBook(i)}
                    onBlur={() => setBook(undefined)}
                  >
                    <span>
                      <b>{c.subject}</b> {c.code}
                    </span>
                  </a>
                );
              })}
          </div>
          <div className="gaps">
            <p className="readout" role="status">
              {held ? (
                <>
                  <b>{held.subject}</b>, {held.qualification} {held.code}.{' '}
                  {held.stats!.cards.toLocaleString('en-GB')} cards and{' '}
                  {held.stats!.practiceMarks.toLocaleString('en-GB')} marks of practice
                </>
              ) : (
                <>
                  <b>Choose a course.</b>
                </>
              )}
            </p>
            <a className="to-gaps" href="https://library.getlacuna.app">
              Open the Library
            </a>
          </div>
        </section>

        <section className="hold">
          <div className="split">
            <div>
              <h2>See how your class answered</h2>
            </div>
            <SegmentedPills
              label="Arrange by"
              value={by}
              options={[
                { value: 'question', label: 'By question' },
                { value: 'pupil', label: 'By pupil' },
              ]}
              motionMultiplier={m}
              onChange={setBy}
            />
          </div>
          <div className="chart tall" data-slot="group" aria-hidden="true" />
          <div className={`names ${by}`}>
            {by === 'question'
              ? group.topics.map((x) => (
                  <span key={x.name} data-low={x === group.low || undefined}>
                    {x.name} <b>{pct(x.r)}</b>
                  </span>
                ))
              : group.pupils.map((x, i) => (
                  <span key={x.name} data-low={i >= PUPILS.length - 3 || undefined}>
                    {x.name}
                  </span>
                ))}
          </div>
          <div className="gaps">
            <p className="readout" role="status">
              {by === 'question' ? (
                <>
                  <b>Teach {group.low.name.toLowerCase()} again.</b> The class averaged{' '}
                  {pct(group.low.r)}
                </>
              ) : (
                <>
                  <b>
                    {low[0]}, {low[1]} and {low[2]}
                  </b>{' '}
                  may need some help
                </>
              )}
            </p>
            <a className="to-gaps" href="https://gaps.getlacuna.app">
              Open Gaps
            </a>
          </div>
        </section>

        <section className="hold claims">
          <p data-slot="say">
            Lacuna is <mark>free</mark> and <mark>open source</mark>. There’s{' '}
            <mark>no account</mark> to make. Your work <mark>stays on your device</mark> unless you
            share it, sync it or turn on AI marking. Import your <mark>Anki decks</mark>, study{' '}
            <mark>offline</mark>, and answer <mark>from the keyboard</mark>.
          </p>
        </section>

        <section className="pin logo" data-pin="" aria-hidden="true">
          <div className="stage">
            <div data-slot="logo" />
          </div>
        </section>

        <section className="hold end">
          <h2>Ready for your first session?</h2>
          <div data-slot="end">
            <Start m={m} wide />
          </div>
        </section>
      </main>
      <footer className="hold">
        <span className="brand">
          <LacunaIcon />
          Lacuna
        </span>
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
