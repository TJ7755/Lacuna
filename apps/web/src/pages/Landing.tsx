import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from 'react';
import { useFlight } from '../components/landing/flight';
import { LOGO } from '../components/landing/logo';
import { LOOSE, PAPER, PUPILS, TERMS } from '../components/landing/sample';
import {
  BOOKS,
  CLASS,
  endLay,
  groupLay,
  HERE,
  heroLay,
  LONGEST,
  N,
  paperAt,
  paperLay,
  planFor,
  playOut,
  sayLay,
  shade,
  shelfAt,
  shelfLay,
  SOONEST,
  STRUGGLING,
  studyLay,
  tall,
  type ClassOrder,
  type Done,
} from '../components/landing/scenes';
import { PublicFrame } from '../components/public/PublicFrame';
import { SUBJECT_HUES } from '../components/public/subjects';
import { Button } from '../components/ui/Button';
import { SegmentedPills } from '../components/ui/SegmentedPills';
import { LandingCta } from '../components/welcome/LandingCta';
import { LIBRARY_ORIGIN } from '../config/origins';
import { speedMultiplier, useMotionSpeed } from '../state/motionSpeed';
import './Landing.css';

// The built page already shows both, so their code can follow the opening's.
const LandingStudy = lazy(() =>
  import('../components/landing/LandingStudy').then((x) => ({ default: x.LandingStudy })),
);
const MarkingDemo = lazy(() =>
  import('../components/landing/MarkingDemo').then((x) => ({ default: x.MarkingDemo })),
);
const pct = (n: number) => `${Math.round(n * 100)}%`;
const dayOf = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
};
const never = () => () => {};
const skip = (
  <a
    className="landing-skip"
    href="#how-it-works"
    onClick={(event) => {
      // The address belongs to the router, so the page moves without it.
      event.preventDefault();
      const section = document.getElementById('how-it-works');
      section?.focus({ preventScroll: true });
      section?.scrollIntoView();
    }}
  >
    Skip to Lacuna
  </a>
);

/** One set of a hundred bars, carried by the scroll from section to section, each showing something true about them. */
export function Landing() {
  // The built page knows neither the date nor the reader's settings, so both wait for the browser.
  const mounted = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
  const [speed] = useMotionSpeed(),
    m = mounted ? speedMultiplier(speed) : 1;
  const [done, setDone] = useState<Done>({}),
    [over, setOver] = useState<number>(),
    [turned, setTurned] = useState<number>(),
    [days, setDays] = useState(35),
    [given, setGiven] = useState<boolean[][]>([]),
    [book, setBook] = useState<number>(),
    [by, setBy] = useState<ClassOrder>('question');
  const strip = useRef<HTMLDivElement>(null),
    marks = useRef<HTMLDivElement>(null),
    shelf = useRef<HTMLDivElement>(null),
    count = useRef<HTMLElement>(null),
    sure = useRef<HTMLElement>(null);

  const plan = useMemo(() => planFor(done, days), [done, days]),
    story = useMemo(() => playOut(done, days), [done, days]);
  const lays = {
    hero: useMemo(() => heroLay(done, over), [done, over]),
    study: useMemo(() => studyLay(done), [done]),
    paper: useMemo(() => paperLay(given), [given]),
    shelf: useMemo(() => shelfLay(book), [book]),
    group: useMemo(() => groupLay(by), [by]),
  };
  /** The words change with the bars, without a render for every day that passes. */
  const play = useCallback(
    (p: number) => {
      const d = Math.round(p * days),
        left = days - d;
      if (count.current)
        count.current.textContent =
          left === 0 ? 'Exam day' : `${left} ${left === 1 ? 'day' : 'days'} to go`;
      if (sure.current) sure.current.textContent = pct(story[d]!.mean);
      return story[d]!.lay;
    },
    [days, story],
  );
  const sheet = useFlight(
    [
      { id: 'hero', lay: lays.hero, loose: true },
      { id: 'study', lay: lays.study, way: 'narrow', loose: true },
      { id: 'plan', lay: plan.lay, way: 'drop' },
      { id: 'days', lay: story[0]!.lay, play, way: 'hop', loose: true },
      { id: 'paper', lay: lays.paper, way: 'fold' },
      { id: 'shelf', lay: lays.shelf, way: 'shelve' },
      { id: 'group', lay: lays.group, way: 'deal', loose: true },
      { id: 'say', lay: sayLay, way: 'draw' },
      { id: 'logo', lay: LOGO, way: 'write', tile: true },
      { id: 'end', lay: endLay, way: 'gather' },
    ],
    m,
  );

  // Links lie over the drawn books, and marks rise into the drawn bars, so both need the bars' real sizes.
  const [size, setSize] = useState({ marks: 0, shelf: 0, tall: 0 });
  useEffect(() => {
    const measure = () =>
      setSize({
        marks: marks.current!.clientWidth,
        shelf: shelf.current!.clientWidth,
        tall: shelf.current!.clientHeight,
      });
    const observer = new ResizeObserver(measure);
    observer.observe(marks.current!);
    observer.observe(shelf.current!);
    return () => observer.disconnect();
  }, []);

  const at = given.length,
    asked = PAPER[at],
    total = given.flat(),
    held = book === undefined ? undefined : BOOKS[book]!,
    low = CLASS.pupils.slice(-STRUGGLING).map((x) => x.name),
    exam = mounted ? dayOf(days) : '';
  return (
    <PublicFrame
      className="landing-page"
      skip={skip}
      style={{ '--hue': SUBJECT_HUES.Biology, '--motion': m } as CSSProperties}
    >
      <canvas ref={sheet} className="landing-bars" aria-hidden="true" />
      <section className="landing-hero" aria-label="Revision around your exam">
        <div className="public-hold">
          <h1>Your revision, built around your exam.</h1>
          <p>Practise with cards and exam questions.</p>
          <LandingCta>Start revising</LandingCta>
        </div>
        <div
          className="landing-floor"
          data-slot="hero"
          role="img"
          aria-label="100 Biology cards as bars. Each bar’s height is how likely you are to remember that card in the exam."
          onPointerMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            setOver(Math.min(N - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * N))));
          }}
          onPointerLeave={() => setOver(undefined)}
        >
          {over !== undefined && (
            <span
              className="landing-tip"
              style={{
                left: `${((over + 0.5) * 100) / N}%`,
                bottom: `calc(${tall(done, over) * 100}% + 10px)`,
              }}
              data-side={over < 12 ? 'left' : over > 88 ? 'right' : undefined}
            >
              <b>{TERMS[over]}</b> {pct(tall(done, over))}
            </span>
          )}
        </div>
        {LOOSE.map(([j, question, answer, x, y, lean], n) => (
          <button
            key={j}
            type="button"
            className="landing-loose"
            data-press="none"
            data-rider={j}
            data-lean={lean}
            style={
              {
                left: `min(${x}%, 100% - 256px)`,
                top: `${y}%`,
                transform: `rotate(${lean}deg)`,
                '--n': n,
                '--shade': shade(done, j),
              } as CSSProperties
            }
            aria-label={turned === j ? `${question} ${answer}` : `${question} Show the answer`}
            data-turned={turned === j || undefined}
            onClick={() => setTurned(turned === j ? undefined : j)}
          >
            <span>
              <b>{question}</b>
              <b>{answer}</b>
            </span>
          </button>
        ))}
      </section>

      <section className="public-hold" id="how-it-works" tabIndex={-1}>
        <h2>Every bar is a card</h2>
        <p>Taller bars mean better recall on exam day.</p>
        <div className="landing-chart" data-slot="study" ref={strip} aria-hidden="true" />
        <Suspense fallback={<div className="landing-try" />}>
          <LandingStudy
            done={done}
            onGrade={(card, recall) => setDone((d) => ({ ...d, [card]: recall }))}
            strip={strip}
            m={m}
          />
        </Suspense>
      </section>

      <section className="public-hold">
        <h2>Change the exam date and your plan adjusts</h2>
        <p>Start with what you’re most likely to forget.</p>
        <div className="landing-plan" data-slot="plan" aria-hidden="true" />
        <div className="landing-rail" style={{ '--at': days / LONGEST } as CSSProperties}>
          <input
            type="range"
            min={0}
            max={LONGEST}
            value={days}
            aria-label="Exam date"
            aria-valuetext={exam ? `${exam}, ${days} days away` : `${days} days away`}
            onChange={(e) => setDays(Math.max(SOONEST, Number(e.target.value)))}
          />
          <span>Today</span>
          <output>{exam ? `Exam, ${exam}` : 'Exam'}</output>
        </div>
        <p className="landing-readout" role="status">
          <b>
            About {plan.daily} {plan.daily === 1 ? 'card' : 'cards'} a day
          </b>{' '}
          for {days} days
        </p>
      </section>

      <section className="landing-pin" data-pin="">
        <div className="landing-stage">
          <div className="public-hold">
            <h2>Then watch it build</h2>
            <div className="landing-count">
              <b ref={count}>{`${days} days to go`}</b>
              <span>
                <b ref={sure}>{pct(story[0]!.mean)}</b> likely to remember
              </span>
            </div>
            <div
              className="landing-days"
              data-slot="days"
              role="img"
              aria-label={`Practising a little every day takes your average recall from ${pct(story[0]!.mean)} to ${pct(story[days]!.mean)} by the exam.`}
            />
          </div>
        </div>
      </section>

      <section className="public-hold">
        <h2>See which words earned the marks</h2>
        <p>AI marking is optional, and you can change any mark.</p>
        <div className="landing-chart" data-slot="paper" ref={marks} aria-hidden="true">
          {asked?.points.map((point, i) => {
            const b = paperAt(size.marks, HERE[at]! + i);
            return <i key={point.text} data-now="" style={{ left: b.x, width: b.w }} />;
          })}
        </div>
        <div className="landing-sitting">
          {asked ? (
            <Suspense>
              <MarkingDemo
                key={at}
                question={asked}
                strip={marks}
                onDone={(won) => setGiven((all) => [...all, won])}
                m={m}
              />
            </Suspense>
          ) : (
            <div className="landing-card">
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

      <section className="public-hold">
        <h2>Choose a ready-made course</h2>
        <p>{BOOKS.length} free GCSE and International GCSE courses</p>
        <div
          className="landing-shelf"
          data-slot="shelf"
          ref={shelf}
          onPointerLeave={() => setBook(undefined)}
        >
          {size.shelf > 0 &&
            shelfAt(size.shelf, size.tall).map((b, i) => {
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
        <div className="landing-row">
          <p className="landing-readout" role="status">
            {held ? (
              <>
                <b>{held.subject}</b>, {held.qualification} {held.code}.{' '}
                {held.stats!.cards.toLocaleString('en-GB')} cards and{' '}
                {held.stats!.practiceMarks.toLocaleString('en-GB')} marks of practice
              </>
            ) : (
              <b>Choose a course.</b>
            )}
          </p>
          <a className="landing-link" href={LIBRARY_ORIGIN}>
            Open the Library
          </a>
        </div>
      </section>

      <section className="public-hold">
        <div className="landing-split">
          <h2>See how your class answered</h2>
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
        <div className="landing-chart" data-tall="" data-slot="group" aria-hidden="true" />
        <div className="landing-names" data-by={by}>
          {by === 'question'
            ? CLASS.topics.map((x) => (
                <span key={x.name} data-low={x === CLASS.low || undefined}>
                  {x.name} <b>{pct(x.r)}</b>
                </span>
              ))
            : CLASS.pupils.map((x, i) => (
                <span key={x.name} data-low={i >= PUPILS.length - STRUGGLING || undefined}>
                  {x.name}
                </span>
              ))}
        </div>
        <div className="landing-row">
          <p className="landing-readout" role="status">
            {by === 'question' ? (
              <>
                <b>Teach {CLASS.low.name.toLowerCase()} again.</b> The class averaged{' '}
                {pct(CLASS.low.r)}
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
          <a className="landing-link" href="https://gaps.getlacuna.app">
            Open Gaps
          </a>
        </div>
      </section>

      <section className="public-hold landing-claims">
        <p data-slot="say">
          Lacuna is <mark>free</mark> and <mark>open source</mark>. There’s <mark>no account</mark>{' '}
          to make. Your work <mark>stays on your device</mark> unless you share it, sync it or turn
          on AI marking. Import your <mark>Anki decks</mark>, study <mark>offline</mark>, and answer{' '}
          <mark>from the keyboard</mark>.
        </p>
      </section>

      <section className="landing-pin landing-logo" data-pin="" aria-hidden="true">
        <div className="landing-stage">
          <div data-slot="logo" />
        </div>
      </section>

      <section className="public-hold landing-end">
        <h2>Ready for your first session?</h2>
        <div data-slot="end">
          <LandingCta>Start revising</LandingCta>
        </div>
      </section>
    </PublicFrame>
  );
}
