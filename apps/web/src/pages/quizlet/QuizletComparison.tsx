import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from 'react';
import { LazyMotion, domAnimation } from 'motion/react';
import { useFlight } from '../../components/landing/flight';
import { PublicFrame } from '../../components/public/PublicFrame';
import { SUBJECT_HUES } from '../../components/public/subjects';
import { SegmentedPills } from '../../components/ui/SegmentedPills';
import { parseImport } from '../../db/import';
import { speedMultiplier, useMotionSpeed } from '../../state/motionSpeed';
import { ComparisonTable } from './ComparisonTable';
import { faqs, sources, type Category } from './comparisonContent';
import {
  COPIES,
  copiesLay,
  courseLay,
  endLay,
  forecastLay,
  formatsLay,
  gainLay,
  MOST_CARDS,
  N,
  pastedAt,
  pastedLay,
  setsLay,
  tableLay,
  todayAt,
} from './compareScenes';
import { fountain, post, pour, ring, swell, thread, topple } from './compareWays';
import { exampleHistories, forecastExample } from './examReadinessModel';
import { FORMATS, NativeFlashcardDemo } from './NativeFlashcardDemo';
import { wordLay } from './wordBars';
import '../Landing.css';
import './QuizletComparison.css';

const DATES = ['7', '21', '42'] as const;
const EXAMPLE_SET =
  'Enzyme\tA biological catalyst\nActive site\tWhere the substrate binds\nDenaturation\tA change in a protein’s shape';
const WORDS = [
  ['Free', 'No subscription.'],
  ['Yours', 'No account needed. Your work stays on your device.'],
  ['Offline', 'Revise offline after everything loads.'],
] as const;
const wordLays = WORDS.map(([word]) => wordLay(word, N, 'hsl(var(--accent))'));
const pct = (n: number) => `${Math.round(n * 100)}%`;
const never = () => () => {};

/** Lacuna beside Quizlet. One set of bars runs down the page and becomes each thing being compared. */
export function QuizletComparison() {
  // The built page knows nothing of the reader's settings, so they wait for the browser.
  const mounted = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
  const [speed] = useMotionSpeed(),
    m = mounted ? speedMultiplier(speed) : 1;
  const [date, setDate] = useState<(typeof DATES)[number]>('21'),
    [format, setFormat] = useState(0),
    [right, setRight] = useState(() => FORMATS.map(() => 0)),
    [category, setCategory] = useState<Category>('Everything'),
    [updated, setUpdated] = useState(false),
    [text, setText] = useState(EXAMPLE_SET);
  const days = Number(date),
    ranked = useMemo(
      () => exampleHistories.map((x) => forecastExample(x, days)).sort((a, b) => b.gain - a.gain),
      [days],
    ),
    first = ranked[0]!,
    parsed = useMemo(() => parseImport(text).cards, [text]),
    pasted = parsed.slice(0, MOST_CARDS);

  const kind = useRef<HTMLDivElement>(null),
    word = useRef<HTMLDivElement>(null);
  const lays = {
    hero: useMemo(() => forecastLay(first, days), [first, days]),
    gain: useMemo(() => gainLay(ranked.map((x) => x.gain)), [ranked]),
    formats: useMemo(() => formatsLay(format, right), [format, right]),
    table: useMemo(() => tableLay(category), [category]),
    copies: useMemo(() => copiesLay(updated), [updated]),
    pasted: useMemo(() => pastedLay(pasted.length), [pasted.length]),
  };
  const [plays] = useState(() => ({
    kind: (p: number) => {
      const ours = p > 0.42;
      if (kind.current) kind.current.dataset.now = ours ? '1' : '0';
      return ours ? courseLay : setsLay;
    },
    word: (p: number) => {
      const i = Math.min(WORDS.length - 1, Math.floor(p * WORDS.length));
      if (word.current) word.current.dataset.now = String(i);
      return wordLays[i]!;
    },
  }));
  const sheet = useFlight(
    [
      { id: 'hero', lay: lays.hero, loose: true },
      { id: 'gain', lay: lays.gain, way: fountain },
      { id: 'kind', lay: setsLay, play: plays.kind, way: topple },
      { id: 'formats', lay: lays.formats, way: swell, loose: true },
      { id: 'table', lay: lays.table, way: thread },
      { id: 'copies', lay: lays.copies, way: post, loose: true },
      { id: 'pasted', lay: lays.pasted, way: pour, waits: true },
      { id: 'word', lay: wordLays[0]!, play: plays.word, way: ring },
      { id: 'end', lay: endLay, way: 'gather' },
    ],
    m,
  );

  // The words lie over the drawn cards, so they need the drawing's real size.
  const cards = useRef<HTMLDivElement>(null),
    [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const measure = () =>
      setSize({ w: cards.current!.clientWidth, h: cards.current!.clientHeight });
    const observer = new ResizeObserver(measure);
    observer.observe(cards.current!);
    return () => observer.disconnect();
  }, []);

  return (
    <LazyMotion features={domAnimation}>
      <PublicFrame
        className="landing-page compare-page"
        home="/"
        style={{ '--hue': SUBJECT_HUES.Biology, '--motion': m } as CSSProperties}
      >
        <canvas ref={sheet} className="landing-bars" aria-hidden="true" />
        <section className="compare-hero">
          <div className="public-hold">
            <p className="compare-versus">Lacuna vs Quizlet</p>
            <h1>Remember it on exam day.</h1>
            <p>Quizlet helps you learn sets. Lacuna plans revision around your exam.</p>
            <a className="public-start" href="/#/">
              Plan my revision
            </a>
          </div>
          <div className="public-hold compare-when">
            <div className="compare-date">
              <span aria-hidden="true">Exam in</span>
              <SegmentedPills
                label="Exam in"
                stack={false}
                value={date}
                options={DATES.map((value) => ({ value, label: `${value} days` }))}
                motionMultiplier={m}
                onChange={setDate}
              />
            </div>
            <p className="landing-readout" role="status">
              <b>{pct(first.after)} chance of remembering</b> if you review today,{' '}
              {pct(first.before)} if you don’t
            </p>
          </div>
          <div
            className="compare-forecast"
            data-slot="hero"
            role="img"
            aria-label={`Predicted recall for ${first.card.front} on exam day in ${days} days: ${pct(first.before)} without another review, ${pct(first.after)} after a successful review today.`}
          />
          <div
            className="compare-axis"
            aria-hidden="true"
            style={{ '--today': pct(todayAt(days)) } as CSSProperties}
          >
            <span>Today</span>
            <span>Exam day</span>
          </div>
        </section>

        <section className="public-hold">
          <h2>Start where revision helps most</h2>
          <p>
            Lacuna estimates how much reviewing each card today improves your recall on exam day.
          </p>
          <div className="compare-gain" data-slot="gain" aria-hidden="true" />
          <ol className="compare-under compare-gains">
            {ranked.map(({ card, gain }) => (
              <li key={card.id}>
                <b>{card.front}</b> +{Math.round(gain * 100)} percentage{' '}
                {Math.round(gain * 100) === 1 ? 'point' : 'points'}
              </li>
            ))}
          </ol>
        </section>

        <section className="landing-pin" data-pin="">
          <div className="landing-stage">
            <div className="public-hold">
              <div className="compare-turn" ref={kind} data-now={0}>
                <div>
                  <h2>Quizlet has sets</h2>
                  <p>Organise sets and Study Guides in folders.</p>
                </div>
                <div>
                  <h2>Lacuna has courses</h2>
                  <p>Each lesson brings notes, cards and questions together.</p>
                </div>
              </div>
              <div className="compare-kind" data-slot="kind" aria-hidden="true" />
              <div className="compare-under compare-topics" aria-hidden="true">
                <b>Enzymes</b>
                <b>Cell structure</b>
                <b>Diffusion</b>
              </div>
            </div>
          </div>
        </section>

        <section className="public-hold" id="practice">
          <h2>Try the cards</h2>
          <NativeFlashcardDemo
            now={format}
            onChoose={setFormat}
            onRight={() => setRight((all) => all.map((n, i) => (i === format ? n + 1 : n)))}
            chart={<div className="landing-chart" data-slot="formats" aria-hidden="true" />}
          />
        </section>

        <section className="public-hold" id="compare">
          <div className="landing-split">
            <h2>Side by side</h2>
            <SegmentedPills
              label="Comparison categories"
              stack={false}
              value={category}
              semantics="pressed"
              options={[
                { value: 'Everything', label: 'All' },
                { value: 'Learning', label: 'Learning' },
                { value: 'Access', label: 'Access' },
                { value: 'Moving over', label: 'Switching' },
              ]}
              motionMultiplier={m}
              onChange={setCategory}
            />
          </div>
          <ComparisonTable category={category} />
          <p className="compare-note">
            Choose Quizlet for live class games, public sets or textbook solutions.
          </p>
        </section>

        <section className="public-hold" aria-labelledby="compare-teachers">
          <div className="landing-split">
            <h2 id="compare-teachers">Share a whole course with one link</h2>
            <SegmentedPills
              label="Course sharing example"
              value={updated ? 'updates' : 'first'}
              semantics="pressed"
              options={[
                { value: 'first', label: 'First share' },
                { value: 'updates', label: 'Course updates' },
              ]}
              motionMultiplier={m}
              onChange={(value) => setUpdated(value === 'updates')}
            />
          </div>
          <div
            className="landing-chart"
            data-tall=""
            data-slot="copies"
            role="img"
            aria-label="A course and four pupils’ copies of it. Each pupil’s bars show their own progress."
          />
          <div className="compare-under compare-copies" aria-hidden="true">
            {COPIES.map((name) => (
              <b key={name}>{name}</b>
            ))}
          </div>
          <div className="landing-row">
            <div className="landing-readout" aria-live="polite">
              {updated ? (
                <p key="updates">
                  <b>Update the same link.</b> Pupils get new cards and keep their progress.
                </p>
              ) : (
                <p key="first">
                  <b>Pupils can start straight away.</b> Nobody needs an account.
                </p>
              )}
            </div>
            <a className="landing-link" href="/#/share">
              Share a course
            </a>
          </div>
        </section>

        <section className="public-hold" id="switch">
          <h2>Import your sets</h2>
          <p>Export your own Quizlet set and paste it here.</p>
          <div className="compare-paste">
            <textarea
              aria-label="Example terms and definitions"
              value={text}
              onChange={(event) => setText(event.target.value)}
              spellCheck={false}
              maxLength={5000}
            />
            <div className="compare-cards" data-slot="pasted" ref={cards}>
              {pastedAt(size.w, size.h, pasted.length).map((b, i) => (
                <div key={i} style={{ left: b.x, top: b.y, width: b.w, height: b.h }}>
                  <b>{pasted[i]!.front}</b>
                  <span>{pasted[i]!.back}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="landing-row">
            <p className="landing-readout" role="status">
              <b>
                {parsed.length} {parsed.length === 1 ? 'card' : 'cards'}
              </b>{' '}
              ready. Pictures and review history aren’t included.
            </p>
            <a className="landing-link" href="/#/import">
              Import a set
            </a>
          </div>
        </section>

        <section className="public-hold compare-faq" id="questions">
          <h2>Questions</h2>
          {faqs.map(([question, answer]) => (
            <details key={question}>
              <summary>{question}</summary>
              <p>{answer}</p>
            </details>
          ))}
          <details>
            <summary>Where do the Quizlet facts come from?</summary>
            <p>
              Quizlet’s help centre, checked on 27 September 2026. Plans and features can change.
            </p>
            <ul>
              {Object.entries(sources).map(([key, source]) => (
                <li key={key}>
                  <a href={source.url} target="_blank" rel="noreferrer">
                    {source.label}
                  </a>
                </li>
              ))}
            </ul>
          </details>
        </section>

        <section className="landing-pin compare-words" data-pin="">
          <div className="landing-stage">
            <div className="public-hold">
              <div data-slot="word" aria-hidden="true" />
              <div className="compare-turn" ref={word} data-now={0}>
                {WORDS.map(([name, line]) => (
                  <p key={name}>{line}</p>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="public-hold landing-end">
          <div data-slot="end">
            <a className="public-start" href="/#/">
              Start revising
            </a>
          </div>
        </section>
      </PublicFrame>
    </LazyMotion>
  );
}
