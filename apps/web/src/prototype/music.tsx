// PROTOTYPE, throwaway. /music.html: one bar is one music skill. There is always a question on the page, and answering it moves its bar.
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { createRoot } from 'react-dom/client';
import { LazyMotion, m as motion } from 'motion/react';
import { Button } from '../components/ui/Button';
import { SegmentedPills } from '../components/ui/SegmentedPills';
import { expandingActionSpring } from '../components/ui/motion';
import { installPressFeedback } from '../components/ui/pressFeedback';
import { Stave } from '../music/notation/Stave';
import type { MusicModuleId } from '../music/store/musicCourse';
import { LETTERS, LETTER_SEMITONES, type Letter } from '../music/theory/pitch';
import { PianoKeys, SplitPianoKeys, stepSplitPianoCursor } from '../music/ui/Piano';
import { speedMultiplier, useMotionSpeed } from '../state/motionSpeed';
import { MODULES, SKILLS, ask, hush, secondsFor, strike, type Question } from './music-questions';
import { WriteNotes, signs } from './music-write';
import { useBars, type Mark } from './progress';
import { Head, count, stream } from './side';
import '../index.css';
import '../music/music.css';
import './quiet.css';
import './side.css';
import './tune.css';
import { PhoneList } from './phone';

type Place = MusicModuleId | 'today';
type Mode = 'practise' | 'timed';
const HUE = 'var(--c)',
  REST = 'hsl(var(--line-strong))',
  DONE = 'hsl(var(--accent))',
  TINT = '#c8407a';
const noise = (s: string) => {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};
const ALL = MODULES.flatMap((x) => SKILLS[x.id]);
const GROUPS = [
  ['theory', 'Theory'],
  ['aural', 'Listening'],
  ['igcse', 'IGCSE'],
] as const;
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const often = (s: number) => (s === 60 ? '60 seconds' : `${s / 60} minutes`);
interface Said {
  right: boolean;
  picked: string;
}

function Music() {
  const m = speedMultiplier(useMotionSpeed()[0]),
    { sheet, engine } = useBars(m),
    query = useMemo(() => new URLSearchParams(location.search), []);
  const [dark] = useState(() =>
    query.has('light')
      ? false
      : query.has('dark') || matchMedia('(prefers-color-scheme: dark)').matches,
  );
  const [sure, setSure] = useState(
    () =>
      new Map(
        ALL.map((s) => [
          s.id,
          noise(`d${s.id}`) < 0.13 ? 0.15 + noise(s.id) * 0.35 : 0.42 + noise(s.id) * 0.56,
        ]),
      ),
  );
  const [due, setDue] = useState(
      () => new Set(ALL.filter((s) => noise(`d${s.id}`) < 0.13).map((s) => s.id)),
    ),
    [done, setDone] = useState<Set<string>>(() => new Set());
  const [today] = useState(() =>
    MODULES.map((x) => ({
      name: x.shortTitle,
      ids: SKILLS[x.id].filter((s) => due.has(s.id)).map((s) => s.id),
    })).filter((g) => g.ids.length),
  );
  const [place, setPlace] = useState<Place>((query.get('module') as Place | null) ?? 'today'),
    [topic, setTopic] = useState<string>(),
    [over, setOver] = useState<string>();
  const [mode, setMode] = useState<Mode>('practise'),
    [run, setRun] = useState<{
      left: number;
      score: number;
      going: boolean;
      over: boolean;
      was: number;
    }>({ left: 60, score: 0, going: false, over: false, was: 0 }),
    [bests, setBests] = useState<Record<string, number>>({});
  const mod = MODULES.find((x) => x.id === place),
    best = mod ? (bests[mod.id] ?? 7 + Math.floor(noise(`b${mod.id}`) * 16)) : 0;
  const groups = useMemo(() => {
    if (!mod) return today;
    const by = new Map<string, string[]>();
    SKILLS[mod.id].forEach((s) => by.set(s.topic, [...(by.get(s.topic) ?? []), s.id]));
    return [...by].map(([name, ids]) => ({ name, ids }));
  }, [mod, today]);
  const field = useRef<HTMLDivElement>(null),
    marks = useRef<Mark[]>([]),
    size = useRef(''),
    timer = useRef(0),
    missed = useRef(false);
  useLayoutEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);

  /** What's due first, then whatever is known least well. Never the same skill twice running if there's another. */
  const next = (
    to = groups,
    only = topic,
    last?: string,
    left = due,
    all = place !== 'today' || mode === 'timed',
  ): Question | undefined => {
    const pool = to.filter((g) => !only || g.name === only).flatMap((g) => g.ids),
      others = pool.filter((k) => k !== last),
      late = others.filter((k) => left.has(k));
    if (!all) {
      const list = late.length ? late : pool.filter((k) => left.has(k));
      return list.length ? ask(list[Math.floor(Math.random() * list.length)]!) : undefined;
    }
    const list = late.length && mode === 'practise' ? late : others.length ? others : pool,
      drawn = [0, 1, 2].map(() => list[Math.floor(Math.random() * list.length)]!);
    return ask(
      mode === 'practise' ? drawn.sort((a, b) => sure.get(a)! - sure.get(b)!)[0]! : drawn[0]!,
    );
  };
  const [q, setQ] = useState<Question | undefined>(() => next()),
    [said, say] = useState<Said>(),
    [wrong, setWrong] = useState<Set<string>>(() => new Set()),
    [cursor, setCursor] = useState('F');
  const box = useRef<HTMLDivElement>(null),
    rail = useRef<HTMLSpanElement>(null),
    heard = useRef<Animation>(undefined);
  const timed = mode === 'timed' && !!mod,
    locked = !!said || (timed && run.over);

  const play = useCallback(
    (x = q) => {
      if (!x?.play) return;
      const s = x.play();
      heard.current?.cancel();
      heard.current = rail.current?.animate(
        [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }],
        { duration: s * 1000, easing: 'linear' },
      );
    },
    [q],
  );
  // A question to listen to plays itself, once the browser allows sound.
  useEffect(() => {
    if (q?.heard && navigator.userActivation?.hasBeenActive && !run.over) play(q);
    return hush;
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps
  const show = (x?: Question) => {
    clearTimeout(timer.current);
    hush();
    heard.current?.cancel();
    missed.current = false;
    say(undefined);
    setWrong(new Set());
    setQ(x);
  };
  const go = (to: Place) => {
    const t = MODULES.find((x) => x.id === to),
      list = t ? undefined : today;
    setPlace(to);
    setTopic(undefined);
    setOver(undefined);
    setMode('practise');
    show(
      next(
        list ?? [{ name: '', ids: SKILLS[t!.id].map((s) => s.id) }],
        undefined,
        undefined,
        due,
        !!t,
      ),
    );
  };
  const reset = () =>
    setRun({
      left: secondsFor(place as MusicModuleId),
      score: 0,
      going: false,
      over: false,
      was: best,
    });
  const change = (to: Mode) => {
    setMode(to);
    reset();
    show(next());
  };
  const narrow = (name: string) => {
    const to = topic === name ? undefined : name;
    setTopic(to);
    if (!to || !groups.find((g) => g.name === to)!.ids.includes(q?.skill ?? ''))
      show(next(groups, to, q?.skill));
  };

  useEffect(() => {
    if (!run.going) return;
    const end = performance.now() + run.left * 1000,
      tick = setInterval(
        () =>
          setRun((r) => {
            const left = Math.max(0, Math.ceil((end - performance.now()) / 1000));
            return left === r.left
              ? r
              : left
                ? { ...r, left }
                : { ...r, left, going: false, over: true };
          }),
        100,
      );
    return () => clearInterval(tick);
  }, [run.going]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (run.over && mod) {
      hush();
      clearTimeout(timer.current);
      if (run.score > best) setBests((b) => ({ ...b, [mod.id]: run.score }));
    }
  }, [run.over]); // eslint-disable-line react-hooks/exhaustive-deps

  /** The answer itself becomes the skill's bar: it narrows on its way up, and the bar grows as it arrives. */
  const settle = (right: boolean, from?: Element | null) => {
    if (!q) return;
    const id = q.skill,
      first = !missed.current,
      bar = marks.current.find((x) => x.k === (timed ? `run${run.score}` : id));
    if (timed && !run.going) setRun((r) => ({ ...r, going: true }));
    if (!right) missed.current = true;
    if (right && (timed || first) && bar && from)
      stream(
        [{ r: from.getBoundingClientRect(), colour: DONE }],
        () => ({ r: new DOMRect(bar.x, bar.y, bar.w, bar.h), colour: DONE }),
        m,
      );
    const land = () => {
      if (timed) {
        if (right) setRun((r) => ({ ...r, score: r.score + 1 }));
      }
      if (first) {
        setSure((s) =>
          new Map(s).set(id, right ? s.get(id)! + (1 - s.get(id)!) * 0.55 : s.get(id)! * 0.6),
        );
        if (right && !timed) setDone((d) => new Set(d).add(id));
      }
    };
    if (right && m && from) setTimeout(land, 260 * m);
    else land();
    const left = new Set(due);
    if (right && first) {
      left.delete(id);
      setDue(left);
    }
    if (right) {
      clearTimeout(timer.current);
      timer.current = window.setTimeout(
        () => onward.current(left),
        timed ? 260 : q.after || q.dictation ? 1500 : Math.max(420, 620 * m),
      );
    }
  };
  const onward = useRef<(left?: Set<string>) => void>(() => undefined);
  onward.current = (left = due) => show(next(groups, topic, q?.skill, left));
  const answer = (v: string) => {
    if (!q || locked) return;
    const right = v === q.answer,
      el =
        box.current?.querySelector(`[data-v="${CSS.escape(v)}"]`) ??
        box.current?.querySelector('.piano-keys');
    if (timed && !right) {
      setWrong((w) => new Set(w).add(v));
      settle(false);
      return;
    }
    say({ right, picked: v });
    if (q.piano === 'keys') strike(60 + Number(v));
    else if (q.play && !q.heard) q.play();
    settle(
      right,
      q.piano
        ? ([...box.current!.querySelectorAll('.piano-keys button')].find((b) => keyOf(b) === v) ??
            el)
        : el,
    );
  };
  const keyOf = (b: Element) => {
    const l = b.getAttribute('aria-label')!;
    return q?.piano === 'names'
      ? l.replace('♯', '#').replace('♭', 'b')
      : String((LETTER_SEMITONES[l[0] as Letter] + (l.includes('♯') ? 1 : 0)) % 12);
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const at = document.activeElement,
      pill = at?.getAttribute('role') === 'radio';
    if (e.key === 'Escape' && topic) {
      narrow(topic);
      return;
    }
    if (
      (e.key === 'Enter' || e.key === ' ') &&
      at instanceof HTMLButtonElement &&
      !at.closest('[data-answers]') &&
      !pill &&
      at.matches(':focus-visible')
    )
      return;
    if (pill && e.key.startsWith('Arrow')) return;
    if (run.over && timed) {
      if (e.key === 'Enter') {
        e.preventDefault();
        change('timed');
      }
      return;
    }
    if (e.key === ' ') {
      e.preventDefault();
      play();
      return;
    }
    if (!q || q.dictation || q.transpose) return;
    if (said) {
      if (e.key === 'Enter' || said.right) {
        e.preventDefault();
        onward.current();
      }
      return;
    }
    if (q.options) {
      const n = Number(e.key);
      if (n && q.options[n - 1]) answer(q.options[n - 1]!.v);
      return;
    }
    const up = e.key.toUpperCase() as Letter,
      dir = (
        { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' } as Record<
          string,
          'left' | 'right' | 'up' | 'down' | undefined
        >
      )[e.key];
    if (dir) {
      e.preventDefault();
      if (q.piano === 'names') setCursor((c) => stepSplitPianoCursor(c, dir, q.names));
      else if (dir === 'left' || dir === 'right')
        setCursor((c) =>
          String(
            Math.max(
              0,
              Math.min(11, (Number.isNaN(Number(c)) ? 5 : Number(c)) + (dir === 'right' ? 1 : -1)),
            ),
          ),
        );
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (q.piano === 'names' ? q.names!.has(cursor) : !Number.isNaN(Number(cursor)))
        answer(cursor);
    } else if (LETTERS.includes(up)) {
      if (q.piano === 'keys') answer(String(LETTER_SEMITONES[up]));
      else if (q.names!.has(up)) answer(up);
    }
  };
  const latestKey = useRef(onKey);
  latestKey.current = onKey;
  useEffect(() => {
    const f = (e: KeyboardEvent) => latestKey.current(e);
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  }, []);
  useEffect(() => {
    setCursor((c) =>
      q?.piano === 'names'
        ? q.names!.has(c)
          ? c
          : q.names!.has('F')
            ? 'F'
            : 'G'
        : q?.piano === 'keys' && Number.isNaN(Number(c))
          ? '5'
          : c,
    );
  }, [q]);

  // One note stays one note: it slides along the stave to its next place.
  const was = useRef<{ clef: string; y: number }>(undefined);
  useLayoutEffect(() => {
    const note = box.current?.querySelector('.score svg > g:last-of-type'),
      shape =
        q?.stave?.events.length === 1 && q.stave.events[0]!.pitches.length === 1
          ? note?.querySelector('path, ellipse')
          : undefined,
      y =
        shape &&
        Number(/translate\([^,]+,([\d.-]+)/.exec(shape.getAttribute('transform') ?? '')?.[1]);
    if (!shape || !y || Number.isNaN(y)) {
      was.current = undefined;
      return;
    }
    if (was.current && was.current.clef === q!.stave!.clef && m)
      note!.animate([{ transform: `translateY(${was.current.y - y}px)` }, { transform: 'none' }], {
        duration: 340 * m,
        easing: 'cubic-bezier(.3, 1.35, .4, 1)',
      });
    was.current = { clef: q!.stave!.clef, y };
  }, [q, m]);

  const fits = !!mod && groups.length <= 9,
    all = groups.reduce((a, g) => a + g.ids.length, 0);
  const lay = (jump = false) => {
    const root = field.current;
    if (!root) {
      marks.current = [];
      engine.current?.set([], jump);
      return;
    }
    const list: Mark[] = [];
    if (timed) {
      const r = root.getBoundingClientRect(),
        n = Math.max(run.was + 5, run.score + 1),
        pitch = r.width / n;
      for (let i = 0; i < n; i++) {
        const full = i < run.score,
          old = i < run.was;
        list.push({
          k: `run${i}`,
          x: r.x + i * pitch,
          y: full || old ? r.y : r.bottom - 3,
          w: pitch - 2,
          h: full || old ? r.height : 3,
          tone: full ? DONE : REST,
        });
      }
    } else
      root.querySelectorAll<HTMLElement>('.slot').forEach((slot, n) => {
        const g = groups[n]!,
          r = slot.getBoundingClientRect(),
          pitch = Math.min(26, r.width / g.ids.length),
          space = pitch > 5 ? 2 : pitch > 2.5 ? 1 : 0;
        g.ids.forEach((k, i) => {
          const h = r.height * sure.get(k)!;
          list.push({
            k,
            x: r.x + i * pitch,
            y: r.bottom - h,
            w: pitch - space,
            h,
            tone: done.has(k) ? DONE : due.has(k) ? HUE : REST,
            hue: TINT,
            dim: !!(topic ?? over) && (topic ?? over) !== g.name,
          });
        });
      });
    marks.current = list;
    engine.current?.set(list, jump);
  };
  const latest = useRef(lay);
  latest.current = lay;
  useLayoutEffect(() => {
    const now = `${innerWidth}x${innerHeight}`;
    lay(size.current !== '' && size.current !== now);
    size.current = now;
  });
  useEffect(() => {
    const again = () => latest.current(true);
    addEventListener('resize', again);
    void document.fonts.ready.then(again);
    return () => removeEventListener('resize', again);
  }, []);

  const mark = (
      <motion.span
        layoutId="place"
        className="glide"
        style={{ borderRadius: 18 }}
        transition={expandingActionSpring(m)}
      />
    ),
    late = (ids: readonly { id: string }[]) => ids.filter((s) => due.has(s.id)).length;
  const about = groups.find((g) => g.name === (over ?? topic)),
    heardNow = q?.heard && !(said && q.after),
    picture = said && q?.after ? q.after : q?.stave;
  const seen = picture && {
    ...picture,
    events: picture.events.map((e) => ({
      ...e,
      state: said && !q?.after ? (said.right ? ('correct' as const) : ('wrong' as const)) : e.state,
    })),
  };
  const beat = run.score - run.was;

  return (
    <>
      <nav aria-label="Music">
        <button
          data-press="none"
          className="day tuned"
          aria-current={place === 'today' || undefined}
          onClick={() => go('today')}
        >
          {place === 'today' && mark}
          <h2>Music</h2>
          <span>{due.size ? `${due.size} due` : 'Done'}</span>
        </button>
        <ul>
          {GROUPS.map(([id, name]) => (
            <li key={id} className="family">
              <h3>{name}</h3>
              <ul>
                {MODULES.filter((x) => x.group === id).map((x) => (
                  <li key={x.id} style={{ '--hue': TINT } as CSSProperties}>
                    <button
                      data-press="none"
                      aria-current={place === x.id || undefined}
                      onClick={() => go(x.id)}
                    >
                      {place === x.id && mark}
                      <span className="name">
                        {x.title
                          .replace('Orchestral Instruments', 'Orchestral instruments')
                          .replace('World Music Instruments', 'World instruments')
                          .replace('Music terminology', 'Terms')
                          .replace('Note Reading', 'Note reading')
                          .replace('Key Signatures', 'Key signatures')}
                      </span>
                      <span className="n">{late(SKILLS[x.id]) || ''}</span>
                      <span
                        className="strip"
                        data-many={SKILLS[x.id].length > 100 || undefined}
                        aria-hidden="true"
                      >
                        {SKILLS[x.id].map((s) => (
                          <i
                            key={s.id}
                            data-k={s.id}
                            className={done.has(s.id) ? 'fresh' : due.has(s.id) ? 'due' : ''}
                            style={{ transform: `scaleY(${sure.get(s.id)})` }}
                          />
                        ))}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </nav>
      <PhoneList />
      <main className="tune" style={{ '--hue': TINT } as CSSProperties}>
        <Head
          acts={
            mod && (
              <SegmentedPills
                label="How to practise"
                value={mode}
                onChange={change}
                options={[
                  { value: 'practise', label: 'Practise' },
                  { value: 'timed', label: often(secondsFor(mod.id)) },
                ]}
              />
            )
          }
        >
          <span className="name">
            {mod
              ? mod.title
                  .replace(/ (Reading|Signatures|Instruments|Music)/g, (s) => s.toLowerCase())
                  .replace('Music terminology', 'Terms')
              : 'Due today'}
          </span>
        </Head>
        <div
          ref={field}
          className="skillmap"
          data-timed={timed || undefined}
          data-fits={fits || undefined}
          style={{
            gridTemplateColumns: timed
              ? '1fr'
              : groups
                  .map(
                    (g) =>
                      `minmax(0, ${fits ? Math.max(g.ids.length, all / groups.length / 1.6) : g.ids.length}fr)`,
                  )
                  .join(' '),
          }}
        >
          {!timed &&
            groups.map((g) => (
              <button
                key={g.name}
                data-press="none"
                aria-pressed={topic === g.name}
                aria-label={`Only ${g.name}`}
                onClick={() => narrow(g.name)}
                onPointerEnter={() => setOver(g.name)}
                onPointerLeave={() => setOver(undefined)}
                onFocus={() => setOver(g.name)}
                onBlur={() => setOver(undefined)}
              >
                <span className="slot" />
                {fits && (
                  <span className="tag">
                    {signs(g.name.replace('saxophone', 'sax').replace(' in ', ' '))}
                  </span>
                )}
              </button>
            ))}
        </div>
        {(timed || !fits) && (
          <p className="tell">
            {timed ? (
              <>
                <span>{run.going || run.over ? `${run.score} right` : `Best ${run.was}`}</span>
                <span role="timer">{clock(run.left)}</span>
              </>
            ) : (
              <span>
                {about
                  ? `${about.name.replace(/^AoS \d+ /, '')}, ${count(about.ids.length, 'skill')}`
                  : `${count(groups.length, mod ? 'topic' : 'module')}, ${count(all, 'skill')}`}
              </span>
            )}
          </p>
        )}
        <div className="study" ref={box}>
          {timed && run.over ? (
            <>
              <div className="words">
                <h2>{run.score} right</h2>
                <p className="hush">
                  {beat > 0
                    ? `${beat} more than your best of ${run.was}`
                    : beat === 0
                      ? 'The same as your best'
                      : `Your best is ${run.was}`}
                </p>
              </div>
              <div className="last act two">
                <Button variant="primary" size="lg" onClick={() => change('timed')}>
                  Play again
                </Button>
                <Button variant="ghost" size="lg" onClick={() => change('practise')}>
                  Practise
                </Button>
              </div>
            </>
          ) : !q ? (
            <>
              <div className="words">
                <h2>Done for today</h2>
              </div>
            </>
          ) : q.dictation || q.transpose ? (
            <WriteNotes
              key={q.n}
              q={q}
              onPlay={play}
              rail={rail}
              onSettle={settle}
              onNext={() => onward.current()}
            />
          ) : (
            <>
              <div className="words asked" data-long={q.ask.length > 70 || undefined}>
                <h2>{signs(q.ask)}</h2>
                <div className="score" data-blank={!heardNow && !seen ? '' : undefined}>
                  {heardNow ? (
                    <button data-press="none" className="listen" onClick={() => play()}>
                      <span ref={rail} className="along" />
                      <b>Listen</b>
                    </button>
                  ) : (
                    seen && (
                      <Stave
                        clef={seen.clef}
                        fifths={seen.fifths}
                        events={seen.events}
                        ariaLabel={seen.label}
                        width={600}
                        height={186}
                      />
                    )
                  )}
                </div>
                <div className="because" role="status">
                  {said && (
                    <>
                      <span>
                        {said.right ? (
                          signs(q.why)
                        ) : (
                          <>
                            <b>
                              {q.piano === 'keys'
                                ? ''
                                : signs(
                                    `${q.answer.replace('#', '♯').replace(/(?<=^[A-G])b$/, '♭')}. `,
                                  )}
                            </b>
                            {q.why === q.answer ? '' : signs(q.why)}
                          </>
                        )}
                      </span>
                      {!said.right && (
                        <Button variant="secondary" onClick={() => onward.current()}>
                          Next
                        </Button>
                      )}
                    </>
                  )}
                </div>
              </div>
              <div className="last" data-answers data-said={said ? '' : undefined}>
                {q.piano === 'keys' ? (
                  <PianoKeys
                    cursor={said ? undefined : Number(cursor)}
                    active={said ? Number(q.answer) : undefined}
                    wrong={
                      said && !said.right
                        ? Number(said.picked)
                        : wrong.size
                          ? Number([...wrong].at(-1))
                          : undefined
                    }
                    disabled={locked}
                    onPlay={(s) => answer(String(s % 12))}
                  />
                ) : q.piano === 'names' ? (
                  <SplitPianoKeys
                    validNames={q.names}
                    cursor={said ? undefined : cursor}
                    active={said ? q.answer : undefined}
                    wrong={said && !said.right ? new Set([said.picked]) : wrong}
                    disabled={locked}
                    onSelect={answer}
                  />
                ) : (
                  <div className="choices" data-n={q.options!.length}>
                    {q.options!.map((o, i) => (
                      <Button
                        key={o.v}
                        data-v={o.v}
                        variant="secondary"
                        size="lg"
                        disabled={wrong.has(o.v)}
                        className={
                          said
                            ? o.v === q.answer
                              ? 'yes'
                              : o.v === said.picked
                                ? 'no'
                                : 'rest'
                            : ''
                        }
                        onClick={() => answer(o.v)}
                      >
                        <small>{i + 1}</small>
                        <span>{signs(o.text)}</span>
                      </Button>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </main>
      <canvas ref={sheet} className="bars" aria-hidden="true" />
    </>
  );
}
installPressFeedback();
createRoot(document.getElementById('root')!).render(
  <LazyMotion features={() => import('../motionFeatures').then((x) => x.default)}>
    <Music />
  </LazyMotion>,
);
