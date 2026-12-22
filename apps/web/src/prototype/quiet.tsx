// PROTOTYPE, throwaway. /quiet.html: Desk with the text around the charts removed, driven by the keyboard.
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { LazyMotion, m as motion } from 'motion/react';
import { COURSES, type Course, type More, type Pic, type QA } from './data';
import {
  LESSONS,
  give,
  lessonRecall,
  newId,
  newKey,
  newLesson,
  newPlace,
  ranked,
  rewrite,
  startRecall,
  take,
  type Lesson,
  type Question,
  type Taken,
} from './lessons';
import { CardIndex, entry, type Find } from './cardlist';
import { LessonList, type Outline } from './outline';
import { cardsOf, empty, flat, link, near, type Asked, type Draft } from './cards';
import { Extra, Maker, Picture, Rich, Rows, fold, forget } from './maker';
import { Notes, gather, type Pen } from './notes';
import { textOf } from './text';
import {
  EXAMS,
  after,
  clock,
  daysShown,
  daysTo,
  holder,
  inOrder,
  lessonOf,
  nearest,
  recallIn,
  relate,
  say as sayDate,
  today,
  type Exam,
} from './exams';
import {
  Progress,
  WEAK,
  gapOf,
  useBars,
  weakest,
  type Item,
  type Spot as Place,
  type View,
} from './progress';
import { ChoicePage, QuestionPage } from './question';
import { SETS, blankLine, isEmpty, listOf, tidy, type QSet } from './sets';
import { Writer, type Quill } from './writer';
import {
  FINDABLE,
  MINE,
  PREFS,
  SECTIONS,
  Settings,
  cap,
  focusRow,
  meant,
  stepRow,
  stretch,
  type Copy,
  type Keys,
  type Mine,
  type Prefs,
  type Section,
  type Slip,
} from './settings';
import { Permit } from './permit';
import { Add, COACH, INTRO, INTRO_HUE, sink } from './start';
import { Share, Shared, LINKS, sentLessons, SENT } from './share';
import { CHANGES, Merge, Updates } from './review';
import { Classroom, type Joined } from './classroom';
import { Bring, type Brought } from './bring';
import { Lines } from './lines';
import { PIECES, sequence, type Piece } from './pieces';
import { Help, Lost, type Where } from './help';
import { Head, type SideKind } from './side';
import { StudyControls } from '../pages/learn/StudyControls';
import type { StudyGradeFeedback } from '../pages/learn/StudyGradeButton';
import { Button } from '../components/ui/Button';
import { SegmentedPills } from '../components/ui/SegmentedPills';
import { PlusIcon, SearchIcon, SettingsIcon } from '../components/ui/icons';
import { expandingActionSpring, scaledSpring } from '../components/ui/motion';
import { installPressFeedback } from '../components/ui/pressFeedback';
import { installTypingFeedback } from '../components/ui/typingFeedback';
import { speedMultiplier, useMotionSpeed } from '../state/motionSpeed';
import '../index.css';
import './quiet.css';
import './side.css';
import { PhoneList } from './phone';

const GRADES = [0.12, 0.6, 0.94, 0.99];
const TABS = ['Study', 'Lessons', 'Questions', 'Cards', 'Progress'] as const;
const VIEWS: View[] = ['groups', 'exams', 'weakest', 'coming', 'month'];
/** The arrangements of one exam. */
const PARTS: View[] = ['cover', 'weakest', 'date'];
type Tab =
  | (typeof TABS)[number]
  | 'Settings'
  | 'Add'
  | /** A page that lies over the course: sharing, help and so on. */ 'Side';
interface Card {
  id: number;
  q: string;
  a: string;
  typed?: boolean;
  parts?: [string, RegExp][];
  pic?: Pic;
  more?: More;
  draft?: Draft;
}
const cardOf = (id: number, [q, a, typed, parts, pic, more]: QA): Card => ({
  id,
  q,
  a,
  typed,
  parts,
  pic,
  more,
});
/** The card editor: for a lesson's cards, or one from the course's sample deck. */
interface Making {
  lesson: string;
  /** Opened while writing notes, so leaving goes back to writing. */ notes?: boolean;
  group?: number;
  deck?: number;
  start?: Draft;
  from?: DOMRect;
  row?: number;
}
interface Verdict {
  kind: 'right' | 'partly' | 'unsure' | 'wrong';
  missed: string[];
  from: { word: string; x: number; y: number }[];
}
/**
 * `seen` lists the cards graded today, by place. `order` is how the bars stand, set when the day starts and left alone
 * until the next, so nothing moves while you work. `when` is the day each card comes round.
 */
interface State {
  seen: number[];
  recall: number[];
  order: number[];
  when: number[];
}
/** A review of chosen cards, studied exactly like a lesson. `of` is the course each came from. */
interface Pick extends Lesson {
  of: string[];
  before: number;
}
type All = Record<string, State>;
type Decks = Record<string, Card[]>;

let ids = 0;
const EVERY = Object.values(LESSONS).flat(),
  WRITTEN = Object.fromEntries(Object.entries(LESSONS).map(([c, l]) => [c, [...l]]));
/** A card's recall on the day it is needed, given the exams. */
const aimWith = (exams: Exam[]) => {
  const days = new Map(
    COURSES.flatMap((c) => {
      const mine = exams.filter((e) => e.c === c.id);
      return LESSONS[c.id]!.map((l) => [l.id, daysTo(nearest(mine, l.id)?.date ?? '')] as const);
    }),
  );
  return (k: string, raw: number) => recallIn(k.split(':')[0]!, raw, days.get(lessonOf(k)) ?? 0);
};
/** The start of a day: yesterday's work joins the rest, strongest first, with whatever is now due together at the end. */
const settled = (
  id: string,
  s: Omit<State, 'order' | 'seen'>,
  aim: (k: string, raw: number) => number,
): State => {
  const r = s.recall.map((x, i) => aim(`${id}:${i}`, x)),
    due = (i: number) => Number(s.when[i]! <= clock.day);
  return {
    ...s,
    seen: [],
    order: r.flatMap((x, i) => (x > 0 ? [i] : [])).sort((a, b) => due(a) - due(b) || r[b]! - r[a]!),
  };
};
/** A lesson, or any chosen cards, to study now. The cards to study are the last ones. */
const deal = (recall: number[], due: number, rank: (i: number) => number = (i) => i): State => {
  const first = recall.length - due,
    all = recall.map((_, i) => i);
  return {
    seen: [],
    recall,
    when: all.map((i) => (i < first ? Infinity : 0)),
    order: [...all.slice(0, first).sort((a, b) => rank(a) - rank(b)), ...all.slice(first)],
  };
};
/** Sample due dates: about as many each day as today, the weakest soonest. */
const firstDue = (c: Course, i: number) => {
  const before = c.cards - c.due - 1 - i,
    daily = Math.max(2, c.due);
  return before < 0
    ? Math.round((8 * (before + 1)) / Math.max(1, c.due)) + 0
    : 1 + Math.floor((before + ((i * 7) % daily)) / daily);
};
const START = Object.fromEntries([
  ...COURSES.map((c) => {
    const recall: number[] = [],
      when: number[] = [];
    for (const x of ranked(c)) {
      recall[x.place] = x.recall;
      when[x.place] = firstDue(c, x.i);
    }
    return [c.id, settled(c.id, { recall, when }, aimWith(EXAMS))];
  }),
  ...EVERY.map((l) => [l.id, deal(startRecall(l), l.course.due)]),
]) as All;
const DECKS = Object.fromEntries(
  [...COURSES, ...EVERY.map((l) => l.course)].map((c) => [
    c.id,
    c.qa.map((qa) => cardOf(++ids, qa)),
  ]),
) as Decks;
const queue = (s: State) => s.order.filter((i) => s.when[i]! <= clock.day && !s.seen.includes(i));
const left = (s: State) => queue(s).length;
/** Every course at once, on Progress only. */
const ALL: Course = {
  id: 'all',
  name: 'Every course',
  hue: 'hsl(var(--ink-soft))',
  cards: 0,
  due: 0,
  min: 0,
  recall: 0,
  exam: '',
  lessons: [],
  qa: [],
};
const mins = (c: Course, s: State) =>
  left(s) ? Math.max(1, Math.round((c.due ? c.min / c.due : 0.3) * left(s))) : 0;
const hue = (c: Course) => ({ '--hue': c.hue }) as CSSProperties;

const shade = (s: State, i: number) =>
  s.seen.includes(i) ? 'fresh' : s.when[i]! <= clock.day ? 'due' : '';
/** Which card of which course a bar stands for. */
const keyAt = (course: Course, own: Lesson | undefined, i: number) =>
  own ? `${(own as Pick).of?.[i] ?? course.id.split(':')[0]}:${own.at[i]}` : `${course.id}:${i}`;
/** A card's recall on the day it is needed: its nearest exam, or today without one. */
const Aim = createContext<(k: string, raw: number) => number>((_, raw) => raw);
function Strip({
  course,
  s,
  live,
  own,
}: {
  course: Course;
  s: State;
  live?: boolean;
  own?: Lesson;
}) {
  const now = live ? queue(s)[0] : undefined,
    aim = useContext(Aim);
  return (
    <span
      className={`strip${live ? ' live' : ''}`}
      data-many={s.order.length > 250 || undefined}
      aria-hidden="true"
    >
      {s.order.map((i) => (
        <i
          key={i}
          data-k={keyAt(course, own, i)}
          data-key={own?.keys[i - own.rest.length]}
          className={shade(s, i)}
          data-now={i === now ? '' : undefined}
          style={{ transform: `scaleY(${aim(keyAt(course, own, i), s.recall[i] ?? 0.06)})` }}
        />
      ))}
    </span>
  );
}

/**
 * A graded question condenses into its own bar, arriving at the foot so that it seems to push the
 * bar up; Undo draws it back out. The next question is live underneath throughout.
 */
function condense(index: number, m: number, right: boolean, out = false) {
  const h = document.querySelector<HTMLElement>('.words h2'),
    bar = document.querySelectorAll('.strip.live i')[index],
    strip = document.querySelector('.strip.live');
  if (!h || !bar || !strip || m === 0) return;
  const range = document.createRange();
  range.selectNodeContents(h);
  const text = range.getBoundingClientRect(),
    box = h.getBoundingClientRect(),
    to = bar.getBoundingClientRect(),
    foot = strip.getBoundingClientRect().bottom;
  const dx = to.left + to.width / 2 - (text.left + text.width / 2),
    dy = foot - (text.top + text.height / 2);
  const end = Math.min(0.12, (to.width * 2) / text.width);
  // Rises first and swings across late, so it curves into the bar rather than cutting a straight line.
  const frames = Array.from({ length: 13 }, (_, i) => {
    const t = i / 12,
      p = t * t * (3 - 2 * t);
    return {
      transform: `translate(${dx * p ** 1.5}px, ${dy * p}px) scale(${1 + (end - 1) * p})`,
      opacity: t > 0.75 ? 1 - (t - 0.75) * 3 : 1,
    };
  });
  const origin = `${text.left + text.width / 2 - box.left}px ${text.top + text.height / 2 - box.top}px`;
  if (out) {
    h.style.transformOrigin = origin;
    h.animate(frames.reverse(), { duration: 280 * m });
    return;
  }
  const ghost = h.cloneNode(true) as HTMLElement;
  ghost.className = `ghost${right ? ' right' : ''}`;
  ghost.setAttribute('aria-hidden', 'true');
  Object.assign(ghost.style, {
    left: `${box.left}px`,
    top: `${box.top}px`,
    width: `${box.width}px`,
    transformOrigin: origin,
    transitionDuration: `${200 * m}ms`,
  });
  document.body.append(ghost);
  void ghost.offsetWidth;
  ghost.classList.add('go');
  void ghost
    .animate(frames, { duration: 300 * m, fill: 'forwards' })
    .finished.finally(() => ghost.remove());
}

const plain = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
/** The same word, forgiving one slip in a longer one. Numbers must be exact. */
function same(a: string, b: string) {
  if (a === b) return a !== '';
  if (Math.min(a.length, b.length) < 5 || /\d/.test(a + b) || Math.abs(a.length - b.length) > 1)
    return false;
  let i = 0,
    j = 0;
  while (a[i] && a[i] === b[i]) i++;
  while (j < Math.min(a.length, b.length) - i && a.at(-1 - j) === b.at(-1 - j)) j++;
  return Math.max(a.length, b.length) - i - j <= 1;
}
const exact = (card: Card, typed: string, strict: Prefs['strict']) => {
  const [a, b] = [typed, card.a].map((x) => x.trim()) as [string, string];
  return strict === 'exact'
    ? a === b
    : strict === 'standard'
      ? a.toLowerCase() === b.toLowerCase()
      : plain(a) === plain(b);
};
/** Answers that can be checked here, without reading for meaning. Nothing is sent for these. */
const plainly = (card: Card, typed: string, strict: Prefs['strict']) =>
  card.more?.within !== undefined ||
  !!card.more?.exact ||
  exact(card, typed, strict) ||
  (strict === 'lenient' && same(plain(typed), plain(card.a)));
/** Stands in for Jev, which reads meaning. This only looks for patterns written into the sample cards. */
function judge(card: Card, typed: string, strict: Prefs['strict']): Omit<Verdict, 'from'> {
  if (card.more?.within !== undefined)
    return { kind: near(typed, card.a, card.more.within) ? 'right' : 'wrong', missed: [] };
  if (
    exact(card, typed, card.more?.exact ? 'exact' : strict) ||
    (strict === 'lenient' && !card.more?.exact && same(plain(typed), plain(card.a)))
  )
    return { kind: 'right', missed: [] };
  // A card that is not normally typed has nothing to be marked against, so the learner grades it.
  if (!card.parts && !card.typed) return { kind: 'unsure', missed: [] };
  const parts = card.parts ?? [],
    missed = parts.filter(([, find]) => !find.test(typed)).map(([part]) => part),
    got = parts.length - missed.length;
  return {
    kind: !got ? 'wrong' : !missed.length ? 'right' : got * 2 > parts.length ? 'partly' : 'unsure',
    missed: got ? missed : [],
  };
}
const Words = ({ text }: { text: string }) =>
  text.split(/(\s+)/).map((w, i) => (w.trim() ? <span key={i}>{w}</span> : w));
/** The model answer, with each missed part marked. */
function Said({ text, missed }: { text: string; missed: string[] }) {
  const out = [];
  let at = 0;
  for (const part of missed) {
    const i = text.indexOf(part, at);
    if (i < 0) continue;
    out.push(
      <Words key={at} text={text.slice(at, i)} />,
      <mark key={`m${i}`}>
        <Words text={part} />
      </mark>,
    );
    at = i + part.length;
  }
  return (
    <p className="answer said">
      {out}
      <Words key="end" text={text.slice(at)} />
    </p>
  );
}
const place = (el: Element) => {
  const r = el.getBoundingClientRect();
  return { word: plain(el.textContent!), x: r.left, y: r.top };
};
/** The words that were right travel from the learner's line into the model answer, then what they missed fills the gaps. */
function settle(from: Verdict['from'], m: number) {
  if (m === 0) return;
  const spare = [...from];
  let gap = 0;
  document.querySelectorAll<HTMLElement>('.said span').forEach((el) => {
    const to = place(el),
      missed = el.closest('mark'),
      i = missed ? -1 : spare.findIndex((w) => same(w.word, to.word));
    if (i >= 0) {
      const [w] = spare.splice(i, 1);
      // Words heading left pass over those heading right, so a reordered answer never tangles.
      const dx = w!.x - to.x,
        dy = w!.y - to.y,
        arc = Math.sign(-dx) * Math.min(20, Math.abs(dx) * 0.2);
      el.animate(
        Array.from({ length: 13 }, (_, k) => {
          const t = k / 12,
            e = 1 - (1 - t) ** 3;
          return {
            transform: `translate(${dx * (1 - e)}px, ${dy * (1 - e) + arc * Math.sin(Math.PI * e)}px)`,
          };
        }),
        { duration: 460 * m },
      );
    } else
      el.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 220 * m,
        delay: (missed ? 340 + 70 * gap++ : 180) * m,
        fill: 'backwards',
      });
  });
  document.querySelectorAll('.said mark').forEach((el, i) =>
    el.animate([{ backgroundColor: 'transparent' }, {}], {
      duration: 300 * m,
      delay: (340 + 70 * i) * m,
      fill: 'backwards',
    }),
  );
}
/** The verdict breaks away from the bead as a drop and rises into the card's bar with the question. */
function release(index: number, m: number) {
  const pill = document.querySelector('[data-flow-reveal] button'),
    bar = document.querySelectorAll('.strip.live i')[index],
    strip = document.querySelector('.strip.live');
  if (!pill || !bar || !strip || m === 0) return;
  const p = pill.getBoundingClientRect(),
    to = bar.getBoundingClientRect(),
    size = p.height;
  const x = p.left + p.width / 2,
    y = p.top + size / 2,
    dx = to.left + to.width / 2 - x,
    dy = strip.getBoundingClientRect().bottom - y;
  const drop = document.createElement('div');
  drop.className = 'drop';
  Object.assign(drop.style, {
    left: `${x - size / 2}px`,
    top: `${y - size / 2}px`,
    width: `${size}px`,
    height: `${size}px`,
  });
  document.body.append(drop);
  // Stretches along its path as it speeds up, and narrows to the width of the bar.
  const frames = Array.from({ length: 13 }, (_, i) => {
    const t = i / 12,
      e = t * t * (3 - 2 * t),
      w = 1 + (to.width / size - 1) * e ** 0.7,
      tall = 1 + 1.6 * Math.sin(Math.PI * t);
    return {
      transform: `translate(${dx * e ** 1.5}px, ${dy * e}px) scale(${w}, ${w * tall})`,
      backgroundColor: `color-mix(in oklab, hsl(var(--accent)) ${e * 100}%, hsl(var(--positive)))`,
    };
  });
  void drop
    .animate(frames, { duration: 320 * m, fill: 'forwards' })
    .finished.finally(() => drop.remove());
}

/** Where every bar on the page stands, before a new day moves it. */
type Stand = Map<HTMLElement, { x: number; w: number; scale: string; colour: string }>;
const standing = (): Stand =>
  new Map(
    [...document.querySelectorAll<HTMLElement>('.strip [data-k]')].map((el) => {
      const now = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return [
        el,
        { x: r.left + r.width / 2, w: r.width, scale: now.transform, colour: now.backgroundColor },
      ];
    }),
  );
/** Yesterday's bars lose their lime and glide to where they now belong. Each strip moves as one, left to right. */
function regroup(from: Stand, m: number) {
  if (m === 0) return;
  const here = [...from].filter(([el]) => el.isConnected);
  // The usual fade would otherwise report the old colour as the new one.
  for (const [el] of here) el.style.transition = 'none';
  const to = here.map(([el, was]) => {
    const box = el.parentElement!.getBoundingClientRect(),
      r = el.getBoundingClientRect(),
      now = getComputedStyle(el);
    return {
      el,
      was,
      dx: was.x - r.left - r.width / 2,
      wide: was.w / Math.max(0.1, r.width),
      part: (r.left - box.left) / box.width,
      scale: el.style.transform,
      rest: now.transform,
      colour: now.backgroundColor,
    };
  });
  for (const { el, was, dx, wide, part, scale, rest, colour } of to) {
    if (
      Math.abs(dx) < 0.5 &&
      Math.abs(wide - 1) < 0.05 &&
      was.colour === colour &&
      was.scale === rest
    )
      continue;
    el.animate(
      [
        {
          transform: `translateX(${dx}px) scaleX(${wide}) ${was.scale === 'none' ? '' : was.scale}`,
          backgroundColor: was.colour,
        },
        { backgroundColor: colour, offset: 0.45 },
        { transform: `translateX(0) scaleX(1) ${scale}`, backgroundColor: colour },
      ],
      {
        duration: 760 * m,
        delay: 110 * part * m,
        easing: 'cubic-bezier(.35, 1.12, .4, 1)',
        fill: 'backwards',
      },
    );
  }
  for (const [el] of here) el.style.transition = '';
}
interface Spot {
  name: DOMRect;
  strip: DOMRect;
}
const spot = (box: Element): Spot => ({
  name: box.querySelector('.name')!.getBoundingClientRect(),
  strip: box.querySelector('.strip')!.getBoundingClientRect(),
});
/** A row's name and bars become the page's heading and chart, and the reverse. */
function become(from: Spot, box: Element, m: number) {
  if (m === 0) return;
  const to = spot(box);
  for (const part of ['name', 'strip'] as const) {
    const a = from[part],
      z = to[part];
    if (!a.height || !z.height || !a.width || !z.width) continue;
    const el = box.querySelector<HTMLElement>(`.${part}`)!,
      by = a.height / z.height;
    el.animate(
      [
        {
          transformOrigin: 'left top',
          transform: `translate(${a.left - z.left}px, ${a.top - z.top}px) scale(${part === 'name' ? by : a.width / z.width}, ${by})`,
        },
        { transformOrigin: 'left top', transform: 'none' },
      ],
      { duration: 400 * m, easing: 'cubic-bezier(.3, 1.15, .4, 1)' },
    );
  }
}

interface Command {
  name: string;
  key?: string;
  run?: () => void;
  /** Other words that find it. */ also?: string;
  /** Only listed once someone searches. */ deep?: boolean;
}
/** Where the search field is, unless the courses are hidden. */
const seek = () => {
  const r = document.querySelector('nav:not([inert]) .seek')?.getBoundingClientRect();
  return r?.width ? r : undefined;
};
/** Also used to choose from a list, in which case it grows out of what was pressed. */
function Palette({
  commands,
  onClose,
  m,
  label = 'Search and commands',
  hint = 'Search or run a command',
  out,
}: {
  commands: Command[];
  onClose: () => void;
  m: number;
  label?: string;
  hint?: string;
  out?: DOMRect;
}) {
  const [text, setText] = useState('');
  const [at, setAt] = useState(0);
  const list = commands
    .filter((c) =>
      text
        ? `${c.name} ${c.also ?? ''}`.toLowerCase().includes(text.trim().toLowerCase())
        : !c.deep,
    )
    .slice(0, 40);
  const box = useRef<HTMLDialogElement>(null);
  const skin = useRef<HTMLSpanElement>(null),
    [from] = useState(() => out ?? seek()),
    body = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const d = box.current!;
    if (!d.open) d.showModal();
    if (!from || !m) return;
    const to = d.getBoundingClientRect();
    skin.current!.animate(
      [
        {
          left: `${from.left - to.left}px`,
          top: `${from.top - to.top}px`,
          width: `${from.width}px`,
          height: `${from.height}px`,
          borderRadius: '18px',
        },
        { left: 0, top: 0, width: `${to.width}px`, height: `${to.height}px`, borderRadius: '26px' },
      ],
      { duration: 320 * m, easing: 'cubic-bezier(.3, 1.2, .4, 1)' },
    );
    body.current!.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: 160 * m,
      delay: 120 * m,
      fill: 'backwards',
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, as it opens
  }, []);
  const shut = () => {
    const r = box.current?.getBoundingClientRect(),
      to = out ?? seek();
    onClose();
    if (r?.width && to) fold(r, to, m);
  };
  useEffect(() => {
    box.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [at]);
  const run = (c?: Command) => {
    if (!c?.run) return;
    onClose();
    c.run();
  };
  return (
    <dialog
      ref={box}
      className={`palette search${from ? ' grown' : ''}`}
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault();
        shut();
      }}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && shut()}
    >
      <span ref={skin} className="back" aria-hidden="true" />
      <div ref={body}>
        <input
          autoFocus
          role="combobox"
          aria-expanded="true"
          aria-controls="commands"
          aria-activedescendant={list[at] ? `cmd${at}` : undefined}
          aria-label={label}
          placeholder={hint}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setAt(0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') setAt(Math.min(at + 1, list.length - 1));
            else if (e.key === 'ArrowUp') setAt(Math.max(at - 1, 0));
            else if (e.key === 'Enter') run(list[at]);
            else return;
            e.preventDefault();
          }}
        />
        <div id="commands" role="listbox">
          {list.map((c, i) => (
            <button
              key={`${c.name}${c.key}${i}`}
              id={`cmd${i}`}
              role="option"
              tabIndex={-1}
              aria-selected={i === at}
              aria-disabled={!c.run}
              onPointerMove={() => setAt(i)}
              onClick={() => run(c)}
            >
              <span>{c.name}</span>
              {c.key && <kbd>{c.key}</kbd>}
            </button>
          ))}
          {!list.length && <p>Nothing matches</p>}
        </div>
      </div>
    </dialog>
  );
}

const keyList = (k: Keys, two: boolean) => {
  const all = (...a: (keyof Keys)[]) => a.map((x) => cap(k[x])).join(', ');
  return [
    [cap(k.show), 'Show the answer'],
    two
      ? [all('again', 'hard'), 'No, Yes']
      : [all('again', 'hard', 'good', 'easy'), 'Again, Hard, Good, Easy'],
    [`Hold ${cap(k.show)}`, 'Keep the answer visible'],
    [cap(k.undo), 'Undo'],
    [cap(k.edit), 'Edit card or lesson'],
    [cap(k.new), 'New card, lesson, question or exam'],
    [all('study', 'lessons', 'questions', 'cards'), 'Study, Lessons, Questions, Cards'],
    ['1 to 5', 'Reorder bars in Progress'],
    ['Left, Right', 'Move between bars'],
    [all('progress', 'exams'), 'Progress, Exams'],
    ['Space', 'Add or remove a lesson'],
    ['Shift Space', 'Every lesson up to this one'],
    ['D', 'Choose the exam’s date'],
    [all('next', 'prev', 'every'), 'Next, previous or every course'],
    [cap(k.course), 'Add a course'],
    [cap(k.hide), 'Show or hide courses'],
    [cap(k.settings), 'Settings'],
    [`${cap(k.search)}, or Cmd or Ctrl K`, 'Search or run a command'],
    ['Esc', 'Step back'],
  ] as string[][];
};
const LIST_KEYS = [
  ['Alt Up, Down', 'Move a lesson'],
  ['Delete', 'Delete a lesson but keep its cards'],
  ['Cmd or Ctrl F', 'Find a card'],
  ['Space', 'Select a card'],
  ['Shift Up, Down', 'Select more'],
  ['Cmd or Ctrl A', 'Select all results'],
  ['Delete', 'Delete selected cards'],
  ['Esc', 'Clear the selection'],
];
const NOTE_KEYS = [
  ['Cmd or Ctrl Enter', 'New card'],
  ['# then Space', 'Heading'],
  ['- then Space', 'List'],
  ['Cmd or Ctrl B, I', 'Bold, italic'],
  ['Cmd or Ctrl V', 'Paste text or a picture'],
  ['Cmd or Ctrl Z', 'Undo'],
  ['Esc', 'Stop writing'],
];
const QUESTION_KEYS = [
  ['Tab', 'Question, mark scheme, next question'],
  ['Enter', 'Next mark, or next question if blank'],
  ['Tab, Shift Tab', 'Turn an empty question into a part, and back'],
  ['Alt Up, Down', 'Move a question'],
  ['Left, then Space', 'Mark an answer as correct'],
  ['Cmd or Ctrl Z', 'Undo'],
  ['Esc', 'Done'],
];
const EDITOR_KEYS = [
  ['Tab', 'Front, back, then save'],
  ['Cmd or Ctrl Enter', 'Save and add another'],
  ['Cmd or Ctrl B, I', 'Bold, italic'],
  ['Cmd or Ctrl Shift C', 'Hide selected words'],
  ['Enter', 'Cover part of a picture'],
  ['Arrows', 'Move it; with Shift, resize it'],
  ['Esc', 'Keep draft and close'],
];

type Given = (boolean[] | undefined)[];
/** A bar per mark, grouped by question: tall once won, a stub if missed. */
const Scores = ({ list, given, live }: { list: Question[]; given: Given; live?: boolean }) => {
  const now = given.findIndex((x) => !x);
  return (
    <span className={`strip scores${live ? ' live' : ''}`} aria-hidden="true">
      {list.flatMap((q, i) =>
        q.points.map((_, j) => (
          <i
            key={`${q.key}/${j}`}
            className={given[i]?.[j] ? 'fresh' : given[i] ? '' : 'due'}
            data-now={live && i === now ? '' : undefined}
            data-first={i > 0 && j === 0 ? '' : undefined}
            style={{
              transform: `scaleY(${given[i]?.[j] ? 1 : 0.06})`,
              transitionDelay: live && given[i]?.[j] ? `${0.24 + 0.06 * j}s` : undefined,
            }}
          />
        )),
      )}
    </span>
  );
};
/** Which bar the pointer is over. */
const barAt = (e: { currentTarget: Element; clientX: number }) => {
  const i = [...e.currentTarget.querySelectorAll('.strip i')].findIndex(
    (b) => e.clientX <= b.getBoundingClientRect().right + 2,
  );
  return i < 0 ? null : i;
};

const monthsTo = (iso: string) => {
  const now = new Date(),
    [y, mo] = iso.split('-').map(Number) as [number, number];
  return (y - now.getFullYear()) * 12 + mo - 1 - now.getMonth();
};

/** A course that has been put away, with what is needed to bring it back. */
interface Gone {
  course: Course;
  at: number;
  exams: Exam[];
}
/** The sample courses as written, for Reset. */
const COURSES_WERE = COURSES.map((c) => ({ ...c })),
  HUE_OF = Object.fromEntries(EVERY.map((l) => [l.id, l.course.hue]));

/** What was taken away or moved, and how its course stood before. `lesson` is one deleted whole, `at` its place in the list. */
interface Lost {
  c: string;
  label: string;
  cards: Taken[];
  state: State;
  lesson?: Lesson;
  at: number;
  exams: string[];
  keep?: boolean;
  deck: [Card, number][];
}
const everythingIs = (c: Course) => c === ALL;
const learntIn = (order: number[], l: Lesson) =>
  !l.fresh || (l.at.length > 0 && l.at.every((p) => order.includes(p)));

function App() {
  const params = new URLSearchParams(location.search);
  const [prefs, setPrefs] = useState<Prefs>({
      ...PREFS,
      jev: params.has('ask') ? 'ask' : 'on',
      theme: params.has('dark') ? 'dark' : params.has('light') ? 'light' : 'auto',
    }),
    [night, setNight] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches);
  useEffect(() => {
    const q = matchMedia('(prefers-color-scheme: dark)'),
      on = () => setNight(q.matches);
    q.addEventListener('change', on);
    return () => q.removeEventListener('change', on);
  }, []);
  const dark = prefs.theme === 'auto' ? night : prefs.theme === 'dark',
    two = prefs.grades === 'silent';
  const prefer = (p: Partial<Prefs>) => setPrefs((was) => ({ ...was, ...p }));
  const [speed, setSpeed] = useMotionSpeed();
  const [chosen, setSection] = useState<Section>('Look'),
    [more, setMore] = useState(false),
    [each, setEach] = useState<Record<string, Mine>>({}),
    [slip, setSlip] = useState<Slip>(),
    [shelf, setShelf] = useState<Gone[]>([]);
  const came = useRef<{ id: string; tab: Tab; open: number | null }>(undefined);
  const m = speedMultiplier(speed);
  const [departing, setDeparting] = useState(false);
  const [feedback, setFeedback] = useState<StudyGradeFeedback>();
  const [mark, setMark] = useState<{ pending: true } | { pending: false; correct: boolean }>();
  const [verdict, setVerdict] = useState<Verdict>();
  const [held, setHeld] = useState(false),
    [asks, setAsks] = useState(false);
  const lift = useRef<DOMRect>(undefined),
    field = useRef<DOMRect>(undefined);
  const commit = useRef<number>(undefined);
  const back = useRef(false);
  const [all, setAll] = useState(START);
  const [decks, setDecks] = useState(DECKS);
  const [past, setPast] = useState<{ all: All; id: string }[]>([]);
  const [id, setId] = useState(() => COURSES[0]!.id);
  const [turned, setTab] = useState<Tab>('Study');
  const [shown, setShown] = useState(false);
  const [typed, setTyped] = useState('');
  const [away, setAway] = useState(false);
  const [view, setView] = useState<View>('groups');
  const [pick, setPick] = useState<number | null>(null);
  const [weak, setWeak] = useState<Pick>();
  const [exams, setExams] = useState(EXAMS);
  const [day, setDay] = useState(0);
  /** How everything stood when the day began, to compare with at the end of a session. */
  const [dawn, setDawn] = useState(START);
  const stood = useRef<Stand>(undefined);
  const [paper, setPaper] = useState<string>();
  const [part, setPart] = useState<View>('cover');
  const [page, setPage] = useState(0);
  const [removed, setRemoved] = useState<Exam>();
  const places = useRef<Place[]>([]);
  const { sheet: bars, engine } = useBars(m);
  const [making, setMaking] = useState<Making>(),
    [dropped, setDropped] = useState<
      | { lesson: string; asked: Record<number, Asked>; notes: [number, string][] }
      | { deck: Card[]; course: string }
    >();
  const recent = useRef<Record<string, string>>({}),
    [relinked, setRelinked] = useState(0);
  const [sheet, setSheet] = useState<'commands' | 'keys' | 'move' | 'pages' | null>(null);
  const [side, setSide] = useState<SideKind>('help'),
    under = useRef<{ id: string; tab: Tab; open: number | null }>(undefined),
    [links, setLinks] = useState(LINKS),
    [joined, setJoined] = useState<Joined>(),
    [codeIn, setCodeIn] = useState<string>(),
    [into, setInto] = useState<string>(),
    [anki, setAnki] = useState(0),
    arriving = useRef<string>(undefined);
  const [pieces, setPieces] = useState(PIECES),
    [pieceOf, setPiece] = useState<{ id: string; editing: boolean }>(),
    [changesIn, setChangesIn] = useState(true),
    [mistake, setMistake] = useState<{ c: string; label: string; run: () => void }>();
  const [bar, setBar] = useState<number | null>(null);
  const answer = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [scores, setScores] = useState<Record<number, boolean[]>>({});
  const [sets, setSets] = useState(SETS),
    [writing, setWriting] = useState<{
      id: string;
      key?: number;
      /** Opened from the questions themselves, so leaving goes back to them. */ page?: boolean;
    }>();
  const quill = useRef<Quill>(null),
    [lost, setLost] = useState(false),
    [gone1, setGone1] = useState<{ set: QSet; at: number; c: string }>(),
    lastSet = useRef<Record<string, string>>({});
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const pageKeys = useRef<(k: string) => boolean>(undefined);
  const main = useRef<HTMLElement>(null);
  /** Lessons and cards that were deleted or moved, newest last, with all that is needed to put them back. */
  const [taken, setTaken] = useState<Lost[]>([]),
    outline = useRef<Outline>(null),
    find = useRef<Find>({ text: '', top: 0 }),
    [, setFinding] = useState(0),
    begins = useRef<string>(undefined),
    sending = useRef<{ ids: number[]; from: DOMRect; done: () => void }>(undefined);
  const morph = useRef<{ from: Spot; row?: number }>(undefined);

  /** The introduction, studied like any other cards. Without a course there is only one thing to do: add one. */
  const intro = weak?.id === id && id === 'intro:weak',
    none = !COURSES.length,
    tab: Tab =
      none &&
      !intro &&
      turned !== 'Settings' &&
      !(turned === 'Side' && ['help', 'shared', 'lost'].includes(side))
        ? 'Add'
        : turned,
    section: Section = none && chosen === 'Course' ? 'Look' : chosen;
  const home = COURSES.find((c) => c.id === id.split(':')[0]) ?? ALL;
  const [written, setWritten] = useState(0);
  const lessons = useMemo(() => {
    relate();
    return [...(LESSONS[home.id] ?? [])];
    // eslint-disable-next-line react-hooks/exhaustive-deps -- lessons are rewritten in place
  }, [home, written]);
  const pen = useRef<Pen>(undefined);
  const own: Lesson | Pick | undefined = weak?.id === id ? weak : lessons.find((l) => l.id === id),
    picked = own && own === weak ? weak : undefined;
  const course = own?.course ?? home;
  const exam =
      tab === 'Progress' ? exams.find((e) => e.id === paper && e.c === home.id) : undefined,
    shape = exam ? part : view;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the pretend clock moves with the day
  const aim = useMemo(() => aimWith(exams), [exams, day, written]);
  const mean = (x: State) =>
    Math.round(
      (x.order.reduce((a, i) => a + aim(keyAt(course, own, i), x.recall[i]!), 0) /
        Math.max(1, x.order.length)) *
        100,
    );
  const s = all[id] ?? { seen: [], recall: [], order: [], when: [] };
  const n = left(s),
    turnOf = queue(s)[0] ?? 0,
    barOf = (i: number) => s.order.indexOf(i);
  const ready = (decks[id] ?? []).filter((c) => c.q.trim());
  /** A card made in a lesson, by its place in the course. */
  const fromNotes = (c: string, i: number): Card | undefined => {
    if (i < 1000) return;
    const l = holder(`${c}:${i}`),
      qa = l?.course.qa[l.at.indexOf(i) - l.rest.length];
    return qa && cardOf(i, qa);
  };
  const learnt = (l: Lesson) => learntIn(all[home.id]!.order, l);
  const card =
    (own ? undefined : fromNotes(home.id, turnOf)) ??
    ready[
      Math.max(
        0,
        barOf(turnOf) -
          s.order.length +
          s.order.filter((i) => s.when[i]! <= day || s.seen.includes(i)).length,
      ) % Math.max(1, ready.length)
    ];
  const reading = tab === 'Lessons' && open !== null ? lessons[open]! : undefined;
  const mySets = sets[home.id] ?? [],
    penned = writing && mySets.find((x) => x.id === writing.id);
  // A score belongs to its question, wherever that moves, until its mark scheme has a different number of marks.
  const givenOf = (list: Question[]): Given =>
    list.map((q) => (scores[q.key]?.length === q.points.length ? scores[q.key] : undefined));
  const shownSet = tab === 'Questions' && open !== null && !penned ? mySets[open] : undefined,
    asking = shownSet && { name: shownSet.name, list: listOf(shownSet) },
    given = asking ? givenOf(asking.list) : [],
    nowAt = given.findIndex((x) => !x),
    nowQ = asking?.list[nowAt];
  const openSet = mySets.findIndex((x) => givenOf(listOf(x)).some((g) => !g));
  const next = COURSES.find((c) => c !== home && left(all[c.id]!));
  const time = COURSES.reduce((t, c) => t + mins(c, all[c.id]!), 0);
  const gone =
      !!making ||
      !!penned ||
      (turned === 'Side' && side === 'lines' && !!pieceOf && !pieceOf.editing) ||
      (away && tab !== 'Settings' && tab !== 'Side' && (tab === 'Study' || open !== null)),
    setting = tab === 'Settings' && !making,
    adding = tab === 'Add' && !making,
    sided = tab === 'Side' && !making;
  const subject = everythingIs(home) ? (COURSES[0] ?? home) : home,
    scripts = pieces[subject.id] ?? [],
    script = side === 'lines' ? scripts.find((x) => x.id === pieceOf?.id) : undefined;
  const typing = !!card && (prefs.by === 'course' ? !!card.typed : prefs.by === 'type');

  const clear = () => {
    setShown(false);
    setTyped('');
    setBar(null);
    setMark(undefined);
    setVerdict(undefined);
    setHeld(false);
    setAsks(false);
  };
  const go = (to: string, t: Tab = 'Study') => {
    clearTimeout(commit.current);
    find.current = { text: '', top: 0 };
    setDeparting(false);
    if (t === 'Progress') engine.current?.lift();
    if (to.split(':')[0] !== home.id) setPaper(undefined);
    setMaking(undefined);
    setWriting(undefined);
    setId(to);
    setTab(t);
    setOpen(null);
    setPick(null);
    clear();
    (document.activeElement as HTMLElement | null)?.blur();
  };
  // On Progress the list has one more stop, above the courses: all of them.
  const step = (d: number) => {
    if (none) return;
    if (setting && section === 'Course') {
      chooseCourse(COURSES[(COURSES.indexOf(home) + d + COURSES.length) % COURSES.length]!.id);
      return;
    }
    setAway(false);
    const stops = tab === 'Progress' ? [ALL, ...COURSES] : COURSES;
    go(
      stops[(stops.indexOf(home) + d + stops.length) % stops.length]!.id,
      tab === 'Progress' ? 'Progress' : 'Study',
    );
  };
  const turn = (t: Tab) => {
    if (none) return;
    clearTimeout(commit.current);
    if (tab !== 'Cards' || t !== 'Cards') find.current = { text: '', top: 0 };
    setDeparting(false);
    if (t === 'Progress' && tab !== t) {
      engine.current?.lift();
      if (!picked) setPaper(undefined);
    }
    if (own || (home === ALL && t !== 'Progress')) {
      setId(home === ALL && t !== 'Progress' ? COURSES[0]!.id : home.id);
      clear();
    }
    setTab(t);
    setOpen(null);
    setPick(null);
    setMaking(undefined);
    setWriting(undefined);
    setAway(false);
  };
  const deckOf = (l: Lesson): Card[] => l.course.qa.map((qa, i) => cardOf(l.keys[i]!, qa));
  const replaceLesson = (l: Lesson) => {
    const list = LESSONS[home.id]!,
      i = list.findIndex((x) => x.id === l.id);
    list[i] = l;
    return l;
  };
  /** Notes save as they are written. Nothing else on the page depends on them, so it is not drawn again. */
  const write = (id: string, notes: Lesson['notes']) => {
    const was = LESSONS[home.id]!.find((l) => l.id === id)!;
    replaceLesson(rewrite(was, notes, was.asked));
  };
  /** Cards join their lesson, and the course too once the lesson has been learnt. Bars that were there keep their place. */
  const file = (id: string, notes: Lesson['notes'], asked: Lesson['asked']) => {
    const c = id.split(':')[0]!,
      list = LESSONS[c]!,
      i = list.findIndex((l) => l.id === id),
      was = list[i]!,
      known = learntIn(all[c]!.order, was),
      now = rewrite(was, notes, asked);
    list[i] = now;
    relate();
    setWritten((x) => x + 1);
    const fresh = new Map(now.keys.map((k) => [asked[k]!.place, cardOf(0, asked[k]!.qa)]));
    setDecks((d) => ({
      ...Object.fromEntries(
        Object.entries(d).map(([k, deck]) => [
          k,
          deck.map((x) =>
            x.id >= 1000 && fresh.has(x.id) ? { ...fresh.get(x.id)!, id: x.id } : x,
          ),
        ]),
      ),
      [id]: deckOf(now),
    }));
    if (`${was.at}` === `${now.at}`) return;
    setPast([]);
    setAll((a) => {
      const course = a[c]!,
        recall = [...course.recall],
        when = [...course.when],
        gone = was.at.filter((x) => !now.at.includes(x)),
        added = known ? now.at.filter((x) => !was.at.includes(x)) : [];
      for (const x of added) {
        recall[x] ??= 0.06;
        when[x] ??= day;
      }
      const mine = known
        ? {
            recall,
            when,
            seen: course.seen.filter((x) => !gone.includes(x)),
            order: [...course.order.filter((x) => !gone.includes(x)), ...added],
          }
        : course;
      const old = a[id],
        place = now.at.map((x) => was.at.indexOf(x)),
        kept = (list: number[]) =>
          list.flatMap((x) => {
            const to = now.at.indexOf(was.at[x]!);
            return to < 0 ? [] : [to];
          });
      const own =
        old?.order.length === was.at.length
          ? {
              recall: place.map((x, k) =>
                x < 0 ? (mine.recall[now.at[k]!] ?? 0.06) : old.recall[x]!,
              ),
              when: place.map((x) => (x < 0 ? 0 : old.when[x]!)),
              seen: kept(old.seen),
              order: [...kept(old.order), ...place.flatMap((x, k) => (x < 0 ? [k] : []))],
            }
          : deal(lessonRecall(now, mine.recall), now.course.due, (x) =>
              mine.order.indexOf(now.at[x]!),
            );
      return { ...a, [c]: mine, [id]: own };
    });
  };
  const rename = (l: Lesson, name: string) => {
    replaceLesson({ ...l, name, course: { ...l.course, name } });
    setWritten((x) => x + 1);
  };
  const titling = useRef(false);
  const addLesson = () => {
    if (everything || adding) return;
    const list = LESSONS[home.id]!,
      l = newLesson(home, newId(home.id)),
      i = list.filter((x) => !x.loose).length;
    list.splice(i, 0, l);
    setWritten((x) => x + 1);
    titling.current = true;
    enter('Lessons', i, undefined, l);
  };
  /**
   * Lessons are moved, deleted or put back, and their cards with them. Learnt cards keep their place among the bars.
   * One that has never been studied joins the reviews once it is outside a lesson still to be learnt.
   */
  const arrange = (
    to: Lesson[],
    was?: Lost,
    seeds: number[] = [],
    brought: [number, number, number][] = [],
  ) => {
    const c = home.id,
      old = LESSONS[c]!,
      next = [...to.filter((l) => !l.loose), ...to.filter((l) => l.loose && l.at.length)],
      now = all[c]!,
      here = new Set(next.flatMap((l) => l.at));
    const recall = [...now.recall],
      when = [...now.when];
    let order = now.order.filter((p) => here.has(p)),
      seen = now.seen.filter((p) => here.has(p));
    for (const p of seeds) {
      recall[p] ??= 0.8;
      when[p] ??= day + 3;
    }
    for (const [p, r, w] of brought) {
      recall[p] = r;
      when[p] = w;
    }
    if (was) {
      const before = was.state.order;
      for (const { place: p } of was.cards) {
        if (!here.has(p)) continue;
        if (!before.includes(p)) {
          if (was.lesson && !seen.includes(p)) order = order.filter((x) => x !== p);
          continue;
        }
        if (!order.includes(p)) {
          let j = before.indexOf(p) - 1;
          while (j >= 0 && !order.includes(before[j]!)) j--;
          order.splice(j < 0 ? 0 : order.indexOf(before[j]!) + 1, 0, p);
        }
        if (was.state.seen.includes(p) && !seen.includes(p)) seen = [...seen, p];
      }
    }
    const inIt = new Set(order);
    for (const l of next) {
      const before = old.find((x) => x.id === l.id);
      if (l.fresh && (!before || !learntIn(now.order, before))) continue;
      for (const p of l.at)
        if (!inIt.has(p)) {
          recall[p] ??= 0.06;
          when[p] ??= day;
          order.push(p);
        }
    }
    const mine: State = { recall, when, order, seen },
      changed = next.filter((l) => `${old.find((x) => x.id === l.id)?.at}` !== `${l.at}`);
    old.splice(0, Infinity, ...next);
    relate();
    setWritten((x) => x + 1);
    setPast([]);
    setDropped(undefined);
    setAll({
      ...all,
      [c]: mine,
      ...Object.fromEntries(
        changed.map((l) => [
          l.id,
          deal(lessonRecall(l, recall), l.course.due, (i) => order.indexOf(l.at[i]!)),
        ]),
      ),
    });
    setDecks((d) => ({ ...d, ...Object.fromEntries(changed.map((l) => [l.id, deckOf(l)])) }));
  };
  const moveLesson = (i: number, to: number) => {
    const list = LESSONS[home.id]!,
      [l] = list.splice(i, 1);
    list.splice(to, 0, l!);
    setWritten((x) => x + 1);
  };
  const dropLesson = (i: number, keep: boolean) => {
    const l = lessons[i]!,
      rest = lessons.filter((x) => x !== l),
      [, cards] = take([l], new Set(l.at));
    setTaken([
      ...taken,
      {
        c: home.id,
        label: l.name || 'lesson',
        lesson: l,
        at: i,
        cards,
        keep,
        state: all[home.id]!,
        exams: exams.filter((e) => e.lessons.includes(l.id)).map((e) => e.id),
        deck: [],
      },
    ]);
    setExams(
      exams.map((e) =>
        e.lessons.includes(l.id) ? { ...e, lessons: e.lessons.filter((x) => x !== l.id) } : e,
      ),
    );
    arrange(keep ? give(home, rest, cards, () => undefined) : rest);
  };
  /** Cards leave their lessons, for another one or for good. Those from a sample deck are written out first. */
  const takeCards = (ids: number[], to?: string) => {
    stood.current = standing();
    const places = new Set(
        lessons.flatMap((l) => l.keys.flatMap((k) => (ids.includes(k) ? [l.asked[k]!.place] : []))),
      ),
      [rest, cards] = take(lessons, places),
      old = decks[home.id]!,
      deck = old.flatMap((c, i): [Card, number][] => (ids.includes(-c.id) ? [[c, i]] : []));
    const made = to
      ? deck.map(([c]): Taken => {
          const key = newKey(),
            place = newPlace(to);
          return {
            place,
            from: '',
            key,
            one: {
              draft: c.draft ?? { ...empty(), front: c.q, back: c.a, typed: !!c.typed },
              group: key,
              part: '',
              place,
              qa: [c.q, c.a, c.typed, c.parts, c.pic, c.more],
            },
          };
        })
      : [];
    setTaken([
      ...taken,
      {
        c: home.id,
        label: ids.length === 1 ? 'card' : `${ids.length} cards`,
        cards: [...cards, ...made],
        at: 0,
        state: all[home.id]!,
        exams: [],
        deck,
      },
    ]);
    if (deck.length)
      setDecks((d) => ({ ...d, [home.id]: old.filter((c) => !ids.includes(-c.id)) }));
    arrange(
      to ? give(home, rest, [...cards, ...made], () => to) : rest,
      undefined,
      made.map((t) => t.place),
    );
  };
  const mayReturn = taken.findLast(
    (x) => x.c === home.id && (tab === 'Lessons' ? x.lesson : !x.lesson),
  );
  /** Cards that have been moved, edited or studied since keep what happened to them. */
  const giveBack = () => {
    const x = mayReturn;
    if (!x) return;
    setTaken(taken.filter((y) => y !== x));
    const now = LESSONS[home.id]!,
      places = new Set(x.cards.map((t) => t.place));
    if (x.lesson) {
      outline.current?.mark(x.lesson.id);
      const l = x.lesson,
        [rest, cards] = take(
          now.filter((y) => y.loose),
          places,
        ),
        back = new Map(cards.map((t) => [t.place, t])),
        still = (p: number) => !x.keep || back.has(p);
      const asked = Object.fromEntries(
          l.keys.flatMap((k) => {
            const was = l.asked[k]!;
            return still(was.place) ? [[k, back.get(was.place)?.one ?? was]] : [];
          }),
        ) as Lesson['asked'],
        notes = l.keys.reduce((n, k) => (asked[k] ? n : link(n, k, '')), l.notes);
      const list = now.filter((y) => !y.loose);
      list.splice(Math.min(x.at, list.length), 0, {
        ...rewrite({ ...l, rest: l.rest.filter(still) }, notes, asked),
      });
      setExams(
        exams.map((e) =>
          x.exams.includes(e.id) && !e.lessons.includes(l.id)
            ? { ...e, lessons: [...e.lessons, l.id] }
            : e,
        ),
      );
      arrange([...list, ...rest], x);
    } else {
      stood.current = standing();
      const [rest, moved] = take(now, places),
        since = new Map(moved.map((t) => [t.place, t]));
      if (x.deck.length)
        setDecks((d) => {
          const list = [...d[home.id]!];
          for (const [c, i] of x.deck) list.splice(i, 0, c);
          return { ...d, [home.id]: list };
        });
      arrange(
        give(
          home,
          rest,
          x.cards.flatMap((t) => (t.from ? [{ ...t, one: since.get(t.place)?.one ?? t.one }] : [])),
          (t) => t.from,
        ),
        x,
      );
    }
  };
  useLayoutEffect(() => {
    if (!titling.current) return;
    const box = main.current?.querySelector<HTMLInputElement>('h1 input');
    if (box) {
      titling.current = false;
      box.focus();
    }
  });
  // A lesson left with neither a name nor any notes was never really made.
  const reads = tab === 'Lessons' && open !== null ? lessons[open]?.id : undefined,
    readBefore = useRef(reads);
  useEffect(() => {
    const last = readBefore.current;
    readBefore.current = reads;
    if (!last || last === reads) return;
    const list = LESSONS[last.split(':')[0]!]!,
      i = list.findIndex((l) => l.id === last),
      l = list[i];
    if (!l || l.name.trim()) return;
    if (!l.at.length && !l.notes.some((b) => b.kind === 'pic' || textOf(b).trim()))
      list.splice(i, 1);
    else list[i] = { ...l, name: 'New lesson', course: { ...l.course, name: 'New lesson' } };
    setWritten((x) => x + 1);
  }, [reads]);
  // Rows open into pages and close back into rows.
  const enter = (
    t: 'Lessons' | 'Questions',
    i: number,
    row?: Element,
    l = lessons[i]!,
    c = home,
  ) => {
    if (row) morph.current = { from: spot(row) };
    if (own) {
      setId(c.id);
      clear();
    }
    if (t === 'Lessons') {
      setDecks({ ...decks, [l.id]: deckOf(l) });
      setAll({
        ...all,
        [l.id]: deal(lessonRecall(l, all[c.id]!.recall), l.course.due, (i) =>
          all[c.id]!.order.indexOf(l.at[i]!),
        ),
      });
    }
    setTab(t);
    setBar(null);
    setOpen(i);
    setAway(true);
  };
  // Question sets are written as one sheet, and save as they are written.
  const mine1 = (next: QSet[]) => setSets((all) => ({ ...all, [home.id]: next }));
  const write1 = (set: QSet, what?: number | 'new', row?: Element, page?: boolean) => {
    if (row) morph.current = { from: spot(row) };
    if (own) {
      setId(home.id);
      clear();
    }
    const lines = set.lines.length ? set.lines : [blankLine()],
      blank = what === 'new' && !isEmpty(lines, lines.length - 1) ? blankLine() : undefined,
      next = { ...set, lines: blank ? [...lines, blank] : lines };
    lastSet.current[home.id] = set.id;
    setLost(false);
    setGone1(undefined);
    mine1(
      mySets.some((x) => x.id === set.id)
        ? mySets.map((x) => (x.id === set.id ? next : x))
        : [...mySets, next],
    );
    setTab('Questions');
    setMaking(undefined);
    setBar(null);
    if (!page) setOpen(null);
    setWriting({ id: set.id, key: what === 'new' ? next.lines.at(-1)!.key : what, page });
  };
  const newQuestion = () => {
    if (none || home === ALL) return;
    const i =
        open !== null && tab === 'Questions'
          ? open
          : Math.max(
              mySets.findIndex((x) => x.id === lastSet.current[home.id]),
              0,
            ),
      focused = [...(main.current?.querySelectorAll('.lessons .row') ?? [])],
      on = tab === 'Questions' ? focused.indexOf(document.activeElement!) : -1,
      to = on >= 0 ? on : i;
    if (mySets[to])
      write1(
        mySets[to],
        'new',
        tab === 'Questions' && open === null ? focused[to] : undefined,
        open !== null && tab === 'Questions',
      );
    else write1({ id: `s${++ids}`, name: 'Exam questions', lines: [] }, 'new');
  };
  const newSet = () => {
    if (none || home === ALL) return;
    titling.current = true;
    write1({ id: `s${++ids}`, name: '', lines: [] });
  };
  const editSet = () => {
    if (shownSet) write1(shownSet, nowQ?.key ?? shownSet.lines[0]?.key, undefined, true);
  };
  /** Blank lines go as the sheet closes. A set left with no questions was never really made. */
  const closed = (list: QSet[], id: string) =>
    list.flatMap((x) => {
      if (x.id !== id) return [x];
      const lines = tidy(x.lines);
      return lines.length ? [{ ...x, name: x.name.trim() || 'New set', lines }] : [];
    });
  const leaveWriter = () => {
    if (!writing || !penned) return;
    const next = closed(mySets, writing.id),
      i = next.findIndex((x) => x.id === writing.id),
      page = writing.page && i >= 0 && listOf(next[i]!).length > 0;
    if (!page && i >= 0) morph.current = { from: spot(main.current!), row: i };
    mine1(next);
    setWriting(undefined);
    setOpen(page ? i : null);
    setAway(!!page);
  };
  const wrote = useRef<string>(undefined);
  useLayoutEffect(() => {
    const was = wrote.current;
    wrote.current = writing?.id;
    if (was && was !== writing?.id)
      setSets((all) =>
        Object.fromEntries(
          Object.entries(all).map(([c, list]) => [
            c,
            list.some((x) => x.id === was) ? closed(list, was) : list,
          ]),
        ),
      );
  }, [writing]);
  const dropSet = () => {
    if (!penned) return;
    const at = mySets.indexOf(penned);
    setGone1({ set: penned, at, c: home.id });
    mine1(mySets.filter((x) => x !== penned));
    setWriting(undefined);
    setOpen(null);
    setAway(false);
  };
  const setBack = () => {
    if (!gone1) return;
    setSets((all) => {
      const list = [...(all[gone1.c] ?? [])],
        lines = tidy(gone1.set.lines);
      if (lines.length)
        list.splice(gone1.at, 0, { ...gone1.set, name: gone1.set.name.trim() || 'New set', lines });
      return { ...all, [gone1.c]: list };
    });
    setGone1(undefined);
  };
  const openASet = (i: number, row?: Element) => {
    if (listOf(mySets[i]!).length) enter('Questions', i, row);
    else write1(mySets[i]!, mySets[i]!.lines[0]?.key, row);
  };
  const leave = () => {
    if (open === null) return;
    if (tab === 'Lessons' || tab === 'Questions')
      morph.current = { from: spot(main.current!), row: open };
    setOpen(null);
    setAway(false);
    setBar(null);
  };
  useLayoutEffect(() => {
    const now = morph.current,
      box = main.current;
    if (!now || !box) return;
    morph.current = undefined;
    const row =
      now.row === undefined ? box : box.querySelectorAll<HTMLElement>('.lessons .row')[now.row];
    if (row) {
      if (row !== box) row.scrollIntoView({ block: 'nearest' });
      become(now.from, row, m);
      if (row !== box) row.focus({ preventScroll: true });
    }
  });
  const gathered = useRef(false);
  useLayoutEffect(() => {
    if (!gathered.current) return;
    gathered.current = false;
    if (m)
      document.querySelector('.study .words')?.animate(
        [
          { opacity: 0, transform: 'translateY(8px)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 220 * m, delay: 360 * m, easing: 'ease-out', fill: 'backwards' },
      );
  });
  const begin = (l: Lesson) => {
    if (!l.course.due) return;
    setMaking(undefined);
    gathered.current = true;
    gather(l, m);
    setDecks({ ...decks, [l.id]: deckOf(l) });
    go(l.id);
    setAway(true);
  };
  const show = () => {
    if (departing || asks) return;
    if (prefs.hide) setAway(true);
    const wrote = typing && !!typed.trim(),
      here = wrote && (intro || plainly(card, typed, prefs.strict));
    if (wrote) field.current = lift.current = answer.current?.getBoundingClientRect();
    if (wrote && !here && prefs.jev === 'ask') {
      setAsks(true);
      return;
    }
    setShown(true);
    if (wrote && (here || prefs.jev === 'on')) setMark({ pending: true });
  };
  const permit = (agreed: boolean) => {
    prefer({ jev: agreed ? 'on' : 'off' });
    setAsks(false);
    setShown(true);
    if (agreed) setMark({ pending: true });
  };
  /** Days until a card comes round again, given what its course aims for. */
  const wait = (k: string, r: number) =>
    Math.max(1, Math.round(gapOf(k, r) * stretch(each[k.split(':')[0]!]?.target ?? MINE.target)));
  const grade = (g: number) => {
    if (!shown || departing) return;
    const at = turnOf;
    setFeedback({
      input: two && !mark ? g > 0 : ((g + 1) as 1 | 2 | 3 | 4),
      serial: (feedback?.serial ?? 0) + 1,
    });
    setDeparting(true);
    condense(barOf(at), m, g > 0);
    if (mark && g > 0) release(barOf(at), m);
    commit.current = window.setTimeout(() => {
      setPast([...past, { all, id }]);
      const recall = s.recall.map((r, i) => (i === at ? GRADES[g]! : r)),
        after: All = {
          ...all,
          [id]: {
            ...s,
            seen: [...s.seen, at],
            recall,
            when: own
              ? s.when
              : s.when.map((d, i) => (i === at ? day + wait(`${id}:${i}`, GRADES[g]!) : d)),
          },
        };
      // A lesson's cards are the course's cards too; a new lesson's join the course as it is finished.
      if (own && (picked || learnt(own) || n === 1))
        (own.fresh ? own.at.map((_, k) => k) : [at]).forEach((k) => {
          const c = picked?.of[k] ?? home.id,
            was = after[c]!,
            place = own.at[k]!,
            now = [...was.recall],
            when = [...was.when];
          now[place] = recall[k]!;
          when[place] = day + wait(`${c}:${place}`, recall[k]!);
          after[c] = {
            recall: now,
            when,
            order: was.order.includes(place) ? was.order : [...was.order, place],
            seen: was.seen.includes(place) ? was.seen : [...was.seen, place],
          };
        });
      setAll(after);
      setDeparting(false);
      if (n === 1 && !own) setAway(false);
      clear();
    }, 60 * m);
  };
  /** With two grades, No is Again and Yes is Good. */
  const answered = (yes: boolean) => grade(yes ? 2 : 0);
  // Typed answers mark themselves. The words leave the field, wait while they are read, then settle into the answer.
  // If the marker is unsure, clearing the mark lets the bead split into the ordinary grades.
  const score = verdict?.kind === 'right' ? 2 : verdict?.kind === 'partly' ? 1 : 0;
  const accept = useRef(grade);
  accept.current = grade;
  useEffect(() => {
    if (!mark || making || tab !== 'Study' || !card || (held && !mark.pending)) return;
    const timer = setTimeout(
      () => {
        if (!mark.pending) {
          accept.current(score);
          return;
        }
        const v = judge(card, typed, prefs.strict);
        setVerdict({ ...v, from: [...document.querySelectorAll('.yours span')].map(place) });
        setMark(v.kind === 'unsure' ? undefined : { pending: false, correct: v.kind !== 'wrong' });
      },
      mark.pending
        ? exact(card, typed, prefs.strict)
          ? 420
          : 1200
        : exact(card, typed, prefs.strict)
          ? 900
          : 1500 + (verdict?.kind === 'right' ? 0 : 45 * card.a.length),
    );
    return () => clearTimeout(timer);
  }, [mark, making, held, card, typed, verdict, score, tab, prefs.strict]);
  const judging = mark?.pending,
    lifted = asks || shown;
  useLayoutEffect(() => {
    const el = document.querySelector<HTMLElement>('.yours'),
      from = lift.current;
    lift.current = undefined;
    if (!lifted || !el || !from || m === 0) return;
    const to = el.getBoundingClientRect(),
      size = 18 / 22;
    el.animate(
      [
        {
          transform: `translate(${from.left + 21 - to.left}px, ${from.top + from.height / 2 - (to.height * size) / 2 - to.top}px) scale(${size})`,
        },
        { transform: 'none' },
      ],
      { duration: 440 * m, easing: 'cubic-bezier(.3, 1.2, .4, 1)' },
    );
  }, [lifted, m]);
  useLayoutEffect(() => {
    if (verdict) settle(verdict.from, m);
  }, [verdict, m]);
  const undo = () => {
    const last = past.at(-1);
    if (!last || departing) return;
    setAll(last.all);
    setPast(past.slice(0, -1));
    go(last.id);
    if (prefs.hide || last.id.includes(':')) setAway(true);
    setShown(true);
    back.current = true;
  };
  useLayoutEffect(() => {
    if (back.current) {
      back.current = false;
      condense(barOf(turnOf), m, true, true);
    }
  });
  // The card editor. It opens over whatever was there, and leaving it goes straight back.
  const makes =
    making && LESSONS[making.lesson.split(':')[0]!]!.find((l) => l.id === making.lesson);
  const openMaker = (to: Making) => {
    const c = to.lesson.split(':')[0]!,
      l = LESSONS[c]!.find((x) => x.id === to.lesson)!;
    recent.current[c] = l.id;
    if (all[l.id]?.order.length !== l.at.length)
      setAll({
        ...all,
        [l.id]: deal(lessonRecall(l, all[c]!.recall), l.course.due, (i) =>
          all[c]!.order.indexOf(l.at[i]!),
        ),
      });
    setMaking(to);
  };
  const newCard = (from?: Element | null, notes?: boolean) => {
    const c = home === ALL ? COURSES[0] : home;
    if (!c || adding) return;
    const list = LESSONS[c.id]!;
    if (!list.some((l) => !l.loose)) {
      const l = newLesson(c, newId(c.id)),
        name = 'Lesson 1';
      list.unshift({ ...l, name, course: { ...l.course, name } });
      setWritten((x) => x + 1);
    }
    openMaker({
      lesson:
        reading?.id ??
        (own && !picked ? own.id : undefined) ??
        list.find((l) => l.id === recent.current[c.id] && !l.loose)?.id ??
        list.findLast((l) => !l.loose)!.id,
      from: from?.getBoundingClientRect(),
      notes,
    });
  };
  const openLessonCard = (l: Lesson, key: number, row?: Element) =>
    openMaker({
      lesson: l.id,
      group: l.asked[key]!.group,
      start: l.asked[key]!.draft,
      from: row?.getBoundingClientRect(),
      row: key,
    });
  const openDeckCard = (c: Card, row?: Element) =>
    openMaker({
      lesson: LESSONS[home.id]!.at(-1)?.id ?? `${home.id}:0`,
      deck: c.id,
      start: c.draft ?? { ...empty(), front: c.q, back: c.a, typed: !!c.typed },
      from: row?.getBoundingClientRect(),
      row: -c.id,
    });
  const editCard = () => {
    if (!card) return;
    const c = picked?.of[turnOf] ?? home.id,
      place = own ? own.at[turnOf]! : turnOf,
      l = LESSONS[c]!.find((x) => x.keys.some((k) => x.asked[k]!.place === place)),
      key = l?.keys.find((k) => l.asked[k]!.place === place);
    if (l && key !== undefined && (own || place >= 1000)) openLessonCard(l, key);
    else openDeckCard(card);
  };
  const rowOf = (key?: number) =>
    key === undefined ? undefined : document.querySelector<HTMLElement>(`[data-card="${key}"]`);
  const leaveMaker = (box?: DOMRect) => {
    const row = making?.row;
    flushSync(() => setMaking(undefined));
    const to = rowOf(row);
    to?.focus({ preventScroll: true });
    to?.scrollIntoView({ block: 'nearest' });
    if (making?.notes) pen.current?.write();
    if (box) fold(box, to?.getBoundingClientRect(), m);
  };
  /** The bar a card just became springs up as the card reaches it. */
  const land = (box: DOMRect, place: number, c: string) => {
    const bar = document.querySelector<HTMLElement>(`.strip.live [data-k="${c}:${place}"]`);
    if (!bar) {
      fold(box, undefined, m);
      return;
    }
    fold(box, bar.getBoundingClientRect(), m, true);
    if (m)
      bar.animate(
        [
          { transform: 'scaleY(0)' },
          { transform: 'scaleY(.5)', offset: 0.4 },
          { transform: bar.style.transform },
        ],
        { duration: 420 * m, delay: 290 * m, easing: 'ease-out', fill: 'backwards' },
      );
  };
  const saveCard = (d: Draft, again: boolean, box: DOMRect) => {
    if (!making || !makes) return;
    setDropped(undefined);
    if (making.deck !== undefined) {
      const made = cardsOf(d).map(({ qa }, i) => ({
        ...cardOf(i ? ++ids : making.deck!, qa),
        draft: d,
      }));
      flushSync(() =>
        setDecks((all) =>
          Object.fromEntries(
            Object.entries(all).map(([k, deck]) => [
              k,
              k === home.id || k === weak?.id
                ? deck.flatMap((c) =>
                    c.id !== making.deck
                      ? [c]
                      : k === home.id
                        ? made
                        : [{ ...made[0]!, parts: c.a === made[0]!.a ? c.parts : undefined }],
                  )
                : deck,
            ]),
          ),
        ),
      );
      leaveMaker(box);
      return;
    }
    const group = making.group ?? newKey(),
      old = Object.entries(makes.asked).filter(([, x]) => x.group === group),
      asked = Object.fromEntries(
        Object.entries(makes.asked).filter(([, x]) => x.group !== group),
      ) as Lesson['asked'];
    let notes = makes.notes,
      added: number | undefined,
      made: number | undefined;
    for (const one of cardsOf(d)) {
      const was = old.find(([, x]) => x.part === one.part),
        key = was ? Number(was[0]) : newKey(),
        place = was?.[1].place ?? newPlace(makes.id);
      asked[key] = { draft: d, group, ...one, place };
      if (was?.[1].qa[1] !== one.qa[1])
        notes = link(
          notes,
          key,
          d.kind === 'front_back' || d.kind === 'occlusion' ? one.qa[1] : '',
        );
      if (!was) {
        added = place;
        made ??= key;
      }
    }
    for (const [k] of old) if (!asked[Number(k)]) notes = link(notes, Number(k), '');
    flushSync(() => file(makes.id, notes, asked));
    if (making.group !== undefined) {
      leaveMaker(box);
      return;
    }
    if (!again) flushSync(() => setMaking(undefined));
    const row = again ? undefined : rowOf(made);
    row?.scrollIntoView({ block: 'nearest' });
    if (row && (tab === 'Cards' || !document.querySelector('.strip.live'))) {
      row.focus({ preventScroll: true });
      fold(box, row.getBoundingClientRect(), m);
    } else if (added !== undefined) land(box, added, makes.id.split(':')[0]!);
  };
  const dropCard = () => {
    if (!making || !makes) return;
    if (making.deck !== undefined) {
      setDropped({ deck: decks[home.id]!, course: home.id });
      setDecks({ ...decks, [home.id]: decks[home.id]!.filter((c) => c.id !== making.deck) });
    } else {
      const gone = Object.entries(makes.asked).filter(([, x]) => x.group === making.group),
        asked = Object.fromEntries(
          Object.entries(makes.asked).filter(([, x]) => x.group !== making.group),
        ) as Lesson['asked'];
      setDropped({
        lesson: makes.id,
        asked: Object.fromEntries(gone),
        notes: gone.map(([k, x]) => [Number(k), x.qa[1]]),
      });
      file(
        makes.id,
        gone.reduce((n, [k]) => link(n, Number(k), ''), makes.notes),
        asked,
      );
    }
    setMaking(undefined);
    if (tab === 'Study') setAway(true);
  };
  const putBack = () => {
    if (!dropped) return;
    if ('deck' in dropped) setDecks({ ...decks, [dropped.course]: dropped.deck });
    else {
      const l = LESSONS[dropped.lesson.split(':')[0]!]!.find((x) => x.id === dropped.lesson);
      if (l)
        file(
          l.id,
          dropped.notes.reduce((n, [k, a]) => link(n, k, a), l.notes),
          { ...l.asked, ...dropped.asked },
        );
      setRelinked(relinked + 1);
    }
    setDropped(undefined);
  };
  const mayPutBack =
    dropped &&
    (tab === 'Study'
      ? !picked && ('deck' in dropped ? dropped.course : dropped.lesson.split(':')[0]) === home.id
      : 'deck' in dropped
        ? tab === 'Cards' && dropped.course === home.id
        : reading
          ? reading.id === dropped.lesson
          : tab === 'Cards' && dropped.lesson.startsWith(`${home.id}:`));
  // What comes after the reviews: a lesson not yet learnt, then exam questions, then the next course.
  const fresh = lessons.findIndex((l) => l.course.due > 0 && !learnt(l)),
    bare = !lessons.some((l) => !l.loose);
  const learnt1 = COURSES.reduce((n, c) => n + (all[c.id]?.order.length ?? 0), 0),
    blank = home !== ALL && !all[home.id]!.order.length,
    last = lessons.at(-1);
  const follow = intro
    ? { label: none ? 'Add a course' : 'Done', run: () => endIntro() }
    : home !== ALL && !last
      ? { label: 'New lesson', run: addLesson }
      : blank && !own && fresh >= 0
        ? { label: `First lesson: ${lessons[fresh]!.name}`, run: () => enter('Lessons', fresh) }
        : blank && !own && last
          ? {
              label: `Open ${last.name || 'lesson'}`,
              run: () => enter('Lessons', lessons.length - 1),
            }
          : home === ALL && !learnt1 && COURSES[0]
            ? { label: COURSES[0].name, run: () => go(COURSES[0]!.id) }
            : picked
              ? { label: 'View progress', run: () => turn('Progress') }
              : fresh >= 0
                ? {
                    label: `Next lesson: ${lessons[fresh]!.name}`,
                    run: () => enter('Lessons', fresh),
                  }
                : openSet >= 0 && openSet !== open
                  ? {
                      label: open === null ? 'Exam questions' : mySets[openSet]!.name,
                      run: () => enter('Questions', openSet),
                    }
                  : next
                    ? {
                        label: next.name,
                        run: () => {
                          setAway(false);
                          go(next.id);
                        },
                      }
                    : undefined;
  const everything = home === ALL,
    shownCourse = everything ? COURSES[0] : home,
    shownCourses = everything ? COURSES : [home];
  const itemsOf = (list: Course[]): Item[] =>
    list.flatMap((c) =>
      all[c.id]!.order.map((i) => {
        const r = all[c.id]!.recall[i]!,
          deck = decks[c.id]!,
          kind = shade(all[c.id]!, i);
        return {
          k: `${c.id}:${i}`,
          c,
          i,
          r: exam ? recallIn(c.id, r, daysTo(exam.date)) : aim(`${c.id}:${i}`, r),
          raw: r,
          next: Math.ceil(all[c.id]!.when[i]! - day),
          due: kind === 'due',
          seen: kind === 'fresh',
          q: (fromNotes(c.id, i) ?? deck[i % deck.length])?.q || 'Card',
        };
      }),
    );
  const items = tab === 'Progress' ? itemsOf(shownCourses) : [];
  const session = (list: Item[], name: string) => {
    const to = `${home.id}:weak`;
    setWeak({
      id: to,
      name,
      fresh: false,
      notes: [],
      asked: {},
      keys: [],
      rest: [],
      at: list.map((x) => x.i),
      of: list.map((x) => x.c.id),
      before: Math.round((list.reduce((a, x) => a + aim(x.k, x.raw), 0) / list.length) * 100),
      course: { ...home, id: to, name, cards: list.length, due: list.length },
    });
    setAll({
      ...all,
      [to]: deal(
        list.map((x) => x.raw),
        list.length,
      ),
    });
    setDecks({
      ...decks,
      [to]: list.map((x) => fromNotes(x.c.id, x.i) ?? decks[x.c.id]![x.i % decks[x.c.id]!.length]!),
    });
    go(to);
    setAway(true);
  };
  // Exams. One left with neither a date nor any lessons was never really made.
  const mineExams = exams.filter((e) => everything || e.c === home.id),
    covers = exam ? items.filter((x) => exam.lessons.includes(lessonOf(x.k))) : items,
    dueFor = covers.filter((x) => x.due);
  const weakOnes = weakest(covers).slice(0, WEAK);
  const change = (to: Partial<Exam>) =>
    setExams(exams.map((e) => (e.id === paper ? { ...e, ...to } : e)));
  const toggle = (l: string, upTo?: boolean) => {
    if (!exam) return;
    const place = lessons.findIndex((x) => x.id === l);
    change({
      lessons: upTo
        ? lessons.slice(0, place + 1).map((x) => x.id)
        : exam.lessons.includes(l)
          ? exam.lessons.filter((x) => x !== l)
          : [...exam.lessons, l],
    });
  };
  const showPart = (v: View) => {
    setPart(v);
    setPick(null);
    if (v === 'date')
      setPage(exam?.date ? Math.max(0, Math.floor(monthsTo(exam.date) / 3) * 3) : 0);
  };
  const openExam = (e: Exam) => {
    if (e.c !== home.id) go(e.c, 'Progress');
    else if (tab !== 'Progress') turn('Progress');
    setView('exams');
    setPaper(e.id);
    setPart('cover');
    setPick(null);
  };
  const closeExam = () => {
    dating.current = false;
    setPaper(undefined);
    setPick(null);
    setView('exams');
  };
  const showExams = () => {
    if (tab !== 'Progress') turn('Progress');
    closeExam();
  };
  const naming = useRef(false);
  const newExam = () => {
    if (everything) return;
    const have = exams.filter((e) => e.c === home.id).map((e) => e.name);
    let k = 1;
    while (have.includes(`Paper ${k}`)) k++;
    const e: Exam = { id: `x${++ids}`, c: home.id, name: `Paper ${k}`, date: '', lessons: [] };
    setRemoved(undefined);
    setExams([...exams, e]);
    openExam(e);
    naming.current = true;
  };
  const dating = useRef(false);
  const addDate = () => {
    const e: Exam = {
      id: `x${++ids}`,
      c: home.id,
      name: 'Exam',
      date: '',
      lessons: lessons.filter((l) => !l.loose).map((l) => l.id),
    };
    dating.current = true;
    setExams([...exams, e]);
    openExam(e);
    setPart('date');
    setPage(0);
  };
  const dated = (date: string) => {
    change({ date });
    if (dating.current) {
      dating.current = false;
      setPaper(undefined);
      setPart('cover');
      turn('Study');
    } else showPart('cover');
  };
  const removeExam = () => {
    if (!exam) return;
    setRemoved(exam);
    setExams(exams.filter((e) => e !== exam));
    closeExam();
  };
  const restore = () => {
    if (!removed) return;
    setExams([...exams, removed]);
    setRemoved(undefined);
  };
  useEffect(() => {
    setExams((list) => {
      const kept = list.filter((e) => e.id === paper || e.date || e.lessons.length);
      return kept.length === list.length ? list : kept;
    });
  }, [paper]);
  useLayoutEffect(() => {
    if (!naming.current) return;
    naming.current = false;
    main.current?.querySelector<HTMLInputElement>('h1 input')?.select();
  });
  // Arrows in the calendar move by a day or a week, and turn the page at either end.
  const walk = (days: number) => {
    const tall = main.current!.querySelector('.field')!.clientHeight,
      list = daysShown(page, tall),
      to =
        pick === null
          ? exam?.date && list.includes(exam.date)
            ? exam.date
            : list[0]!
          : after(list[pick]!, days);
    if (to < today()) return;
    const next = list.includes(to) ? page : Math.max(0, page + (days > 0 ? 3 : -3));
    setPage(next);
    setPick(daysShown(next, tall).indexOf(to));
  };
  const look = (key: string) => {
    const l = lessons.findIndex((x) => x.id === key);
    if (lessons[l]?.loose) {
      begins.current = key;
      turn('Cards');
    } else if (l >= 0) enter('Lessons', l);
    else go(key, 'Progress');
  };
  const dueNow = everything
    ? COURSES.find((c) => left(all[c.id]!))
    : left(all[home.id]!)
      ? home
      : undefined;
  const act =
    tab !== 'Progress'
      ? undefined
      : shape === 'weakest'
        ? weakOnes.length
          ? {
              label: `Study these ${weakOnes.length}`,
              run: () => session(weakOnes, 'Weakest cards'),
            }
          : undefined
        : shape === 'cover'
          ? dueFor.length
            ? { label: `Study ${dueFor.length} due`, run: () => session(dueFor, exam!.name) }
            : undefined
          : shape === 'exams'
            ? everything
              ? undefined
              : { label: 'New exam', run: newExam }
            : shape === 'coming' && dueNow
              ? {
                  label: `Study ${everything ? dueNow.name : `${left(all[home.id]!)} due`}`,
                  run: () => go(dueNow.id),
                }
              : undefined;
  const wasProgress = useRef(false);
  useLayoutEffect(() => {
    if (wasProgress.current && tab !== 'Progress') engine.current?.land();
    wasProgress.current = tab === 'Progress';
  }, [tab, engine]);
  const nextDay = () => {
    clearTimeout(commit.current);
    setDeparting(false);
    clear();
    setPick(null);
    setMaking(undefined);
    setWriting(undefined);
    if (own || open !== null) {
      setId(home.id);
      setOpen(null);
      if (own) setTab('Study');
    }
    stood.current = standing();
    clock.day = day + 1;
    const now = aimWith(exams),
      then = {
        ...all,
        ...Object.fromEntries(COURSES.map((c) => [c.id, settled(c.id, all[c.id]!, now)])),
      };
    setDay(day + 1);
    setAll(then);
    setDawn(then);
    setPast([]);
    setAway(false);
  };
  useLayoutEffect(() => {
    if (stood.current) regroup(stood.current, m);
    stood.current = undefined;
  });
  useLayoutEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.palette = prefs.palette;
    root.style.fontSize = `${prefs.scale * 100}%`;
    if (prefs.accent === 'default') delete root.dataset.accent;
    else root.dataset.accent = prefs.accent;
  }, [prefs.palette, prefs.accent, prefs.scale]);

  // Settings lie over whatever was there, and leaving goes back to it.
  const openSettings = (to: Section = section, row?: string) => {
    if (tab !== 'Settings') {
      came.current = { id, tab, open };
      setSlip(undefined);
    }
    flushSync(() => {
      if (tab === 'Progress') engine.current?.lift();
      setMaking(undefined);
      setTab('Settings');
      setSection(to);
      setPick(null);
      if (to === 'Course' && everything && !none) setId(COURSES[0]!.id);
      if (row && to === 'Course')
        setMore(
          more || !['name', 'colour', 'target', 'aim', 'exams', 'unlock', 'practice'].includes(row),
        );
    });
    if (row) focusRow(row);
    else if (tab !== 'Settings') (document.activeElement as HTMLElement | null)?.blur();
  };
  const closeSettings = () => {
    const was = came.current;
    came.current = undefined;
    setSlip(undefined);
    if (!was || (was.id !== ALL.id && !COURSES.some((c) => c.id === was.id.split(':')[0]))) {
      go(home === ALL ? (COURSES[0]?.id ?? ALL.id) : home.id);
      return;
    }
    if (was.tab === 'Progress') engine.current?.lift();
    setId(was.id);
    setTab(was.tab);
    setOpen(was.open);
    (document.activeElement as HTMLElement | null)?.blur();
  };
  // Adding a course lies over whatever was there too.
  const openAdd = () => {
    if (tab === 'Progress') engine.current?.lift();
    if (tab !== 'Settings' && !adding) {
      came.current = { id, tab, open };
      setSlip(undefined);
    }
    setMaking(undefined);
    setTab('Add');
    setOpen(null);
    setPick(null);
    clear();
    setAway(false);
  };
  const closeAdd = none ? undefined : closeSettings;
  const nextHue =
    COURSES_WERE.map((c) => c.hue)
      .sort((a, b) => Number(b === INTRO_HUE) - Number(a === INTRO_HUE))
      .find((h) => !COURSES.some((c) => c.hue === h)) ??
    COURSES_WERE[COURSES.length % COURSES_WERE.length]!.hue;
  /** What was chosen or typed becomes the new course's heading. */
  const carried = useRef<DOMRect>(undefined);
  useLayoutEffect(() => {
    const from = carried.current,
      el = main.current?.querySelector<HTMLElement>('h1 .name');
    carried.current = undefined;
    if (!from || !el || !m) return;
    const to = el.getBoundingClientRect(),
      by = Math.min(from.height, 41) / to.height;
    el.animate(
      [
        {
          transformOrigin: 'left top',
          transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${by})`,
        },
        { transformOrigin: 'left top', transform: 'none' },
      ],
      { duration: 400 * m, easing: 'cubic-bezier(.3, 1.15, .4, 1)' },
    );
  });
  // Pages over a course: sharing, classes, bringing cards in, help. Leaving goes back to whatever was there.
  const openSide = (to: SideKind) => {
    if (tab === 'Progress') engine.current?.lift();
    if (tab !== 'Side') under.current = { id, tab, open };
    clearTimeout(commit.current);
    setDeparting(false);
    setMaking(undefined);
    setWriting(undefined);
    setPiece(undefined);
    clear();
    setPick(null);
    setOpen(null);
    if (to === 'updates') setId('hi');
    else if (own || (everything && to !== 'help' && to !== 'lost' && to !== 'shared'))
      setId(subject.id);
    if (to === 'bring') setInto(reading?.id);
    setSide(to);
    setTab('Side');
    (document.activeElement as HTMLElement | null)?.blur();
  };
  const closeSide = () => {
    const was = under.current;
    under.current = undefined;
    setCodeIn(undefined);
    if (!was || (was.id !== ALL.id && !COURSES.some((c) => c.id === was.id.split(':')[0]))) {
      go(COURSES[0]?.id ?? ALL.id);
      return;
    }
    if (was.tab === 'Progress') engine.current?.lift();
    setId(was.id);
    setTab(was.tab);
    setOpen(was.open);
  };
  const helped = (to: Where) => {
    const c = subject.id;
    if (to === 'intro') startIntro();
    else if (to === 'keys') setSheet('keys');
    else if (to === 'add') openAdd();
    else if (to === 'data') openSettings('Data');
    else if (to === 'connections') openSettings('Connections', 'jev');
    else if (to === 'studying') openSettings('Studying');
    else if (to === 'course') openSettings('Course', 'target');
    else if (none) openAdd();
    else if (to === 'exams') showExams();
    else if (to === 'lessons' || to === 'cards' || to === 'questions' || to === 'progress')
      go(
        c,
        (
          {
            lessons: 'Lessons',
            cards: 'Cards',
            questions: 'Questions',
            progress: 'Progress',
          } as const
        )[to],
      );
    else openSide(to);
  };
  const addShared = (from: DOMRect, date: string) => {
    const c = makeCourse(SENT.name, sentLessons, from);
    setTab('Lessons');
    if (date)
      setExams((list) => [
        ...list,
        { id: `x${++ids}`, c: c.id, name: 'Exam', date, lessons: LESSONS[c.id]!.map((l) => l.id) },
      ]);
  };
  const barsOf = (c: Course) =>
    (all[c.id]?.order ?? []).map((i) => ({
      k: `${c.id}:${i}`,
      tall: aim(`${c.id}:${i}`, all[c.id]!.recall[i]!),
      kind: shade(all[c.id]!, i),
    }));
  /** Lessons are copied, with what is known about their cards. The course they came from is left alone. */
  const mergeIn = (from: string, chosen: string[]) => {
    const held = freeze(),
      theirs = all[from]!,
      brought: [number, number, number][] = [];
    const copied = LESSONS[from]!.filter((l) => chosen.includes(l.id)).map((l): Lesson => {
      const base = newLesson(home, newId(home.id)),
        keyOf = new Map(l.keys.map((k) => [k, newKey()])),
        groups = new Map<number, number>(),
        place = (p: number) => {
          const to = newPlace(base.id);
          if (theirs.order.includes(p))
            brought.push([to, theirs.recall[p]!, Math.max(theirs.when[p]!, day)]);
          return to;
        };
      const asked = Object.fromEntries(
        l.keys.map((k) => {
          const x = l.asked[k]!,
            group = groups.get(x.group) ?? keyOf.get(k)!;
          groups.set(x.group, group);
          return [keyOf.get(k)!, { ...x, group, place: place(x.place) }];
        }),
      );
      return rewrite(
        {
          ...base,
          name: l.name,
          fresh: l.fresh && !l.at.some((p) => theirs.order.includes(p)),
          rest: l.rest.map(place),
          course: { ...base.course, name: l.name },
        },
        l.notes.map((b) => ({
          ...b,
          runs: b.runs.map((r) =>
            r.key !== undefined && keyOf.has(r.key) ? { ...r, key: keyOf.get(r.key)! } : r,
          ),
        })),
        asked,
      );
    });
    const list = LESSONS[home.id]!;
    arrange(
      [...list.filter((l) => !l.loose), ...copied, ...list.filter((l) => l.loose)],
      undefined,
      [],
      brought,
    );
    setMistake({
      c: home.id,
      label: 'Undo merge',
      run: () => {
        thaw(held);
        setMistake(undefined);
      },
    });
    under.current = undefined;
    setTab('Lessons');
  };
  const bringIn = (to: string, cards: Brought[]) => {
    const held = freeze(),
      l = LESSONS[home.id]!.find((x) => x.id === to)!,
      asked = { ...l.asked },
      known: [number, number][] = [];
    for (const { q, a, known: r } of cards) {
      const key = newKey(),
        place = newPlace(to),
        draft = { ...empty(), front: q, back: a };
      asked[key] = { draft, group: key, ...cardsOf(draft)[0]!, place };
      if (r !== undefined) known.push([place, r]);
    }
    file(to, l.notes, asked);
    if (known.length)
      setAll((x) => {
        const mine = x[home.id]!,
          recall = [...mine.recall],
          when = [...mine.when];
        for (const [p, r] of known) {
          recall[p] = r;
          when[p] = day + (r > 0.6 ? wait(`${home.id}:${p}`, r) : 0);
        }
        return { ...x, [home.id]: { ...mine, recall, when } };
      });
    setMistake({
      c: home.id,
      label: 'Undo import',
      run: () => {
        thaw(held);
        setMistake(undefined);
        setOpen(null);
        setAway(false);
      },
    });
    under.current = undefined;
    arriving.current = to;
  };
  useLayoutEffect(() => {
    const to = arriving.current;
    if (!to) return;
    arriving.current = undefined;
    const i = lessons.findIndex((l) => l.id === to);
    if (i >= 0) enter('Lessons', i);
  });
  const rescript = (key: string, to: Partial<Piece>) =>
    setPieces((x) => ({
      ...x,
      [subject.id]: (x[subject.id] ?? []).map((p) => (p.id === key ? { ...p, ...to } : p)),
    }));
  const newPiece = () => {
    const one: Piece = { id: `p${++ids}`, name: '', text: '', part: '', size: 0, done: [] };
    setPieces((x) => ({ ...x, [subject.id]: [...(x[subject.id] ?? []), one] }));
    setPiece({ id: one.id, editing: true });
  };
  /** Something begun and left empty was never really made. */
  const leavePiece = () => {
    setPieces((x) => ({
      ...x,
      [subject.id]: (x[subject.id] ?? []).flatMap((p) =>
        p.text.trim() ? [{ ...p, name: p.name.trim() || 'Untitled' }] : [],
      ),
    }));
    setPiece(undefined);
  };
  const early = (name: string, by: (x: Item) => boolean) => {
    const list = weakest(itemsOf([subject]).filter((x) => by(x) && !x.seen)).slice(0, 20);
    return list.length ? () => session(list, name) : undefined;
  };
  const makeCourse = (name: string, make: (c: Course) => Lesson[], from: DOMRect) => {
    const c: Course = {
      id: `n${++ids}`,
      name,
      hue: nextHue,
      cards: 0,
      due: 0,
      min: 0,
      recall: 0,
      exam: '',
      lessons: [],
      qa: [],
    };
    slide();
    COURSES.push(c);
    LESSONS[c.id] = make(c);
    setAll((a) => ({ ...a, [c.id]: { seen: [], recall: [], order: [], when: [] } }));
    setDecks((d) => ({ ...d, [c.id]: [] }));
    setWritten((x) => x + 1);
    came.current = undefined;
    setSlip(undefined);
    carried.current = from;
    go(c.id);
    return c;
  };
  // Courses close up, or make room, when one leaves or joins them.
  const stops = useRef<Map<string, number>>(undefined);
  const slide = () => {
    stops.current = new Map(
      [...document.querySelectorAll<HTMLElement>('nav [data-c]')].map((el) => [
        el.dataset.c!,
        el.getBoundingClientRect().top,
      ]),
    );
  };
  useLayoutEffect(() => {
    const was = stops.current;
    stops.current = undefined;
    if (!was || !m) return;
    document.querySelectorAll<HTMLElement>('nav [data-c]').forEach((el) => {
      const from = was.get(el.dataset.c!),
        by = from === undefined ? 0 : from - el.getBoundingClientRect().top;
      if (from === undefined)
        el.animate(
          [
            { opacity: 0, transform: 'translateY(-10px)' },
            { opacity: 1, transform: 'none' },
          ],
          { duration: 320 * m, easing: 'cubic-bezier(.3, 1.2, .4, 1)' },
        );
      else if (Math.abs(by) > 1)
        el.animate([{ transform: `translateY(${by}px)` }, { transform: 'none' }], {
          duration: 320 * m,
          easing: 'cubic-bezier(.3, 1.2, .4, 1)',
        });
    });
  });
  useEffect(() => {
    document.querySelector('nav li [aria-current]')?.scrollIntoView({ block: 'nearest' });
  }, [id, turned]);
  const startIntro = () => {
    if (tab !== 'Settings' && !adding) came.current = { id, tab, open };
    const to = 'intro:weak',
      at = INTRO.map((_, i) => i),
      recall = at.map(() => 0.35);
    setWeak({
      id: to,
      name: 'How Lacuna works',
      fresh: false,
      notes: [],
      asked: {},
      keys: [],
      rest: [],
      at,
      of: at.map(() => 'intro'),
      before: 0,
      course: {
        ...ALL,
        id: to,
        name: 'How Lacuna works',
        hue: INTRO_HUE,
        cards: at.length,
        due: at.length,
        min: 1,
      },
    });
    setAll((a) => ({
      ...a,
      intro: { seen: [], recall, order: at, when: at.map(() => Infinity) },
      [to]: deal(recall, at.length),
    }));
    setDecks((d) => ({ ...d, [to]: INTRO.map((qa, i) => cardOf(-1 - i, qa)) }));
    setPast([]);
    go(to);
    setAway(true);
  };
  const endIntro = () => {
    clearTimeout(commit.current);
    setDeparting(false);
    sink(m);
    setWeak(undefined);
    setPast([]);
    setAway(false);
    clear();
    closeSettings();
  };
  const chooseCourse = (to: string) => {
    setId(to);
    setSlip(undefined);
  };
  const mine = each[home.id] ?? MINE,
    setMine = (p: Partial<Mine>) => setEach({ ...each, [home.id]: { ...mine, ...p } });
  /** Lessons carry their own copy of the course's name and colour. */
  const reshape = (to: { name?: string; hue?: string }) => {
    Object.assign(
      COURSES.find((c) => c.id === home.id)!,
      to,
    );
    if (to.hue)
      LESSONS[home.id]!.forEach((l) => {
        l.course.hue = to.hue!;
      });
    setWritten((x) => x + 1);
  };
  /** A higher target brings every card forward; a lower one lets it wait. Cards done today, or never seen, stay put. */
  const setTarget = (target: number) => {
    const whole = (x: number) => (Math.abs(x - Math.round(x)) < 1e-6 ? Math.round(x) : x);
    const by = stretch(target) / stretch(mine.target),
      since = (i: number) => 1 + ((i * 5) % 6) + Math.max(0, -(START[home.id]!.when[i] ?? 0));
    setMine({ target });
    setPast([]);
    setAll((a) => {
      const x = a[home.id]!;
      return {
        ...a,
        [home.id]: {
          ...x,
          when: x.when.map((d, i) =>
            START[home.id]?.when[i] === undefined || x.seen.includes(i)
              ? d
              : whole((d + since(i)) * by - since(i)),
          ),
        },
      };
    });
  };
  const putAway = (how: 'archived' | 'deleted') => {
    const at = COURSES.indexOf(home),
      was: Gone = { course: home, at, exams: exams.filter((e) => e.c === home.id) };
    slide();
    COURSES.splice(at, 1);
    setExams(exams.filter((e) => e.c !== home.id));
    setPast([]);
    setWeak(undefined);
    setMore(false);
    if (how === 'archived') setShelf([...shelf, was]);
    if (!COURSES.length) {
      came.current = undefined;
      setTab('Add');
    }
    chooseCourse(COURSES[Math.min(at, COURSES.length - 1)]?.id ?? ALL.id);
    (document.activeElement as HTMLElement | null)?.blur();
    setSlip({ label: `Restore ${home.name}`, run: () => bringBack.current(was) });
  };
  const bringBack = useRef<(g: Gone) => void>(() => {});
  bringBack.current = (g) => {
    slide();
    COURSES.splice(Math.min(g.at, COURSES.length), 0, g.course);
    setExams((list) => [...list, ...g.exams]);
    setShelf((list) => list.filter((x) => x.course !== g.course));
    setSlip(undefined);
    if (turned === 'Add') {
      came.current = undefined;
      go(g.course.id);
    } else if (section === 'Course') setId(g.course.id);
    setWritten((x) => x + 1);
  };
  // Restore points hold the courses, their lessons, cards, exams and reviews. How Lacuna looks is not part of them.
  const freeze = () => ({
    sets,
    scores,
    courses: COURSES.map((c) => ({ ...c })),
    lessons: Object.fromEntries(Object.entries(LESSONS).map(([c, l]) => [c, [...l]])),
    all,
    decks,
    exams,
    each,
    shelf,
  });
  const thaw = (f: ReturnType<typeof freeze>) => {
    COURSES.splice(0, Infinity, ...f.courses.map((c) => ({ ...c })));
    for (const c of Object.keys(f.lessons)) {
      LESSONS[c]!.splice(0, Infinity, ...f.lessons[c]!);
      const hue = [...f.courses, ...f.shelf.map((x) => x.course)].find((x) => x.id === c)?.hue;
      if (hue)
        LESSONS[c]!.forEach((l) => {
          l.course.hue = hue;
        });
    }
    setSets(f.sets);
    setScores(f.scores);
    setWriting(undefined);
    setGone1(undefined);
    setAll(f.all);
    setDecks(f.decks);
    setExams(f.exams);
    setEach(f.each);
    setShelf(f.shelf);
    setPast([]);
    setWeak(undefined);
    setDropped(undefined);
    setTaken([]);
    relate();
    setWritten((x) => x + 1);
    if (!f.courses.some((c) => c.id === home.id)) setId(f.courses[0]?.id ?? ALL.id);
  };
  const [copies, setCopies] = useState(() => [{ id: 0, at: new Date(), held: freeze() }]);
  const restoreTo = (held: ReturnType<typeof freeze>) => {
    const now = freeze();
    thaw(held);
    came.current = undefined;
    setSlip({
      label: 'Undo restore',
      run: () => {
        thaw(now);
        setSlip(undefined);
      },
    });
  };
  const points: Copy[] = copies.map(({ id, at, held }) => ({
    id,
    at,
    done: held.courses.reduce((n, c) => n + held.all[c.id]!.seen.length, 0),
    take: () => restoreTo(held),
  }));

  const keys = useRef<(e: KeyboardEvent) => void>(undefined),
    heldKey = useRef(' ');
  keys.current = (e) => {
    const t = e.target as HTMLElement;
    if (intro && !sheet) {
      if (e.key === 'Escape' && t !== answer.current) {
        e.preventDefault();
        endIntro();
        return;
      }
      const k = meant(e.key.length === 1 ? e.key.toLowerCase() : e.key, prefs.keys, true);
      if (
        e.metaKey ||
        e.ctrlKey ||
        (t !== answer.current && !' 1234u?'.includes(k || '-') && !/^(Arrow|Enter$|Tab$)/.test(k))
      ) {
        if (e.metaKey || e.ctrlKey) {
          if (!'k,'.includes(e.key.toLowerCase())) return;
        }
        e.preventDefault();
        return;
      }
    }
    if ((e.metaKey || e.ctrlKey) && e.key === ',' && !making && !penned && !sheet) {
      e.preventDefault();
      if (setting) closeSettings();
      else openSettings();
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      setSheet(sheet ? null : 'commands');
      return;
    }
    if (e.key === 'Escape' && t === answer.current) {
      t.blur();
      setAway(false);
      return;
    }
    if (making && !sheet) {
      if (e.key === 'Escape') {
        e.preventDefault();
        leaveMaker();
      }
      return;
    }
    if (penned && !sheet) {
      if (e.defaultPrevented) return;
      if (e.key === 'Escape' || ((e.metaKey || e.ctrlKey) && e.key === 'Enter')) {
        e.preventDefault();
        leaveWriter();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !t.matches('input')) {
        e.preventDefault();
        quill.current?.undo();
      }
      return;
    }
    if (
      tab === 'Cards' &&
      !sheet &&
      (e.metaKey || e.ctrlKey) &&
      'fa'.includes(e.key.toLowerCase()) &&
      !(e.key.toLowerCase() === 'a' && t.matches('input'))
    ) {
      e.preventDefault();
      pageKeys.current?.(e.key.toLowerCase() === 'f' ? 'find' : 'all');
      return;
    }
    if (
      sheet ||
      e.metaKey ||
      e.ctrlKey ||
      e.altKey ||
      t.matches('input:not([type=range]), textarea') ||
      t.isContentEditable
    )
      return;
    const k = meant(e.key.length === 1 ? e.key.toLowerCase() : e.key, prefs.keys, tab === 'Study'),
      study = tab === 'Study' && n > 0,
      progress = tab === 'Progress';
    if ((k === ' ' || k === 'Enter') && t.matches('button:focus-visible')) return;
    if ((asking || tab === 'Cards' || sided) && pageKeys.current?.(k)) {
      e.preventDefault();
      return;
    }
    if (setting && !'/?jkslqcpxan+'.includes(k || ' ')) {
      if (k === 'Escape' || k === ',') closeSettings();
      else if ('123456'.includes(k) && k) openSettings(SECTIONS[Number(k) - 1]);
      else if (k === 'ArrowDown' || k === 'ArrowUp')
        stepRow(main.current!, k === 'ArrowDown' ? 1 : -1);
      else if (k === 'u' && slip) slip.run();
      else return;
      e.preventDefault();
      return;
    }
    if (sided && !'/?jkslqcpxan+,'.includes(k || ' ')) {
      if (k !== 'Escape') return;
      if (pieceOf) leavePiece();
      else if (side === 'lost') go(ALL.id, 'Progress');
      else closeSide();
      e.preventDefault();
      return;
    }
    if (k === '+') openAdd();
    else if (adding) {
      if (k === 'Escape') closeAdd?.();
      else if (k === '/') setSheet('commands');
      else if (k === ',') openSettings();
      else if (k === '?') setSheet('keys');
      else if (k === 'j' || k === 'k') step(k === 'j' ? 1 : -1);
      else return;
    } else if (k === '/') setSheet('commands');
    else if (k === ',') openSettings();
    else if (k === '?') setSheet('keys');
    else if (k === 'Escape') {
      if (progress && pick !== null) setPick(null);
      else if (exam) {
        if (part === 'cover') closeExam();
        else showPart('cover');
      } else if (open !== null) leave();
      else if (own) turn(picked ? 'Progress' : 'Lessons');
      else if (tab !== 'Study') turn('Study');
      else setAway(false);
    } else if (exam && k && '123'.includes(k)) showPart(PARTS[Number(k) - 1]!);
    else if (progress && !exam && k && '12345'.includes(k)) {
      setView(VIEWS[Number(k) - 1]!);
      setPick(null);
    } else if (exam && k === 'd') showPart('date');
    else if (exam && part === 'date' && /^Arrow/.test(k)) {
      if (t.matches('[role=radio]')) return;
      walk({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[k]!);
    } else if (progress && /^Arrow/.test(k)) {
      if (t.matches('[role=radio]')) return;
      const size = places.current.length,
        across =
          exam && part === 'cover' && /Left|Right/.test(k)
            ? places.current.filter((s) => s.x === places.current[0]!.x).length
            : 1,
        d = k === 'ArrowRight' || k === 'ArrowDown' ? across : -across;
      if (pick !== null && across > 1 && (pick + d < 0 || pick + d >= size)) return;
      setPick(pick === null ? (d > 0 ? 0 : size - 1) : Math.max(0, Math.min(size - 1, pick + d)));
    } else if (
      progress &&
      (k === 'Enter' || (k === ' ' && exam && part !== 'weakest')) &&
      pick !== null &&
      places.current[pick]?.open
    )
      places.current[pick]!.open!(e.shiftKey);
    else if (progress && view === 'exams' && !exam && k === 'n') newExam();
    else if (progress && view === 'exams' && !exam && k === 'u' && removed) restore();
    else if (k === 'x') showExams();
    else if (progress && k === ' ' && act) act.run();
    else if (k === 'j') step(1);
    else if (k === 'k') step(-1);
    else if (k === 's') turn('Study');
    else if (k === 'l') turn('Lessons');
    else if (k === 'q') turn('Questions');
    else if (reading && (k === 'ArrowDown' || k === 'ArrowUp')) {
      const rows = [...main.current!.querySelectorAll<HTMLElement>('.rows > button')],
        i = rows.indexOf(document.activeElement as HTMLElement);
      rows[
        Math.max(0, Math.min(rows.length - 1, i < 0 ? 0 : i + (k === 'ArrowDown' ? 1 : -1)))
      ]?.focus();
    } else if (mayPutBack && k === 'u') putBack();
    else if (mayReturn && k === 'u' && ((tab === 'Lessons' && open === null) || tab === 'Cards'))
      giveBack();
    else if (mistake?.c === home.id && k === 'u' && tab === 'Lessons') mistake.run();
    else if (reading && k === ' ') begin(reading);
    else if (reading && (k === 'e' || k === 'Enter')) pen.current?.write();
    else if (tab === 'Lessons' && open === null && k === 'n') addLesson();
    else if (tab === 'Questions' && k === 'n') newQuestion();
    else if (asking && k === 'e') editSet();
    else if (tab === 'Questions' && k === 'u' && gone1?.c === home.id) setBack();
    else if (asking && !nowQ && k === ' ') follow?.run();
    else if (
      (k === 'ArrowDown' || k === 'ArrowUp') &&
      open === null &&
      (tab === 'Lessons' || tab === 'Questions')
    ) {
      const rows = [...main.current!.querySelectorAll<HTMLElement>('.lessons .row')],
        i = rows.indexOf(document.activeElement as HTMLElement);
      rows[
        Math.max(0, Math.min(rows.length - 1, i < 0 ? 0 : i + (k === 'ArrowDown' ? 1 : -1)))
      ]?.focus();
    } else if (k === 'c') turn('Cards');
    else if (k === 'n') newCard();
    else if (k === 'p') turn(progress ? 'Study' : 'Progress');
    else if (k === 'a') {
      setAway(false);
      go(ALL.id, 'Progress');
    } else if (k === 'f') setAway(!away);
    else if (k === 'u') undo();
    else if (k === 'e' && study) editCard();
    else if (study && !shown && (k === ' ' || k === 'ArrowUp')) show();
    else if (study && mark && k === ' ') {
      heldKey.current = e.key;
      setHeld(true);
    } else if (study && shown && !mark && k === 'ArrowDown') setShown(false);
    else if (
      study &&
      shown &&
      !mark &&
      two &&
      (k === '1' || k === '2' || k === 'ArrowLeft' || k === 'ArrowRight')
    )
      answered(k === '2' || k === 'ArrowRight');
    else if (study && shown && !mark && !two && k && '1234'.includes(k)) grade(Number(k) - 1);
    else if (k === ' ' && !n && tab === 'Study' && follow) follow.run();
    else return;
    e.preventDefault();
  };
  useEffect(() => {
    const on = (e: KeyboardEvent) => keys.current?.(e);
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, []);
  // Holding Space keeps a marked answer on screen; letting go, or a tap, moves on.
  useEffect(() => {
    if (!held) return;
    const up = (e: KeyboardEvent) => {
        if (e.key !== heldKey.current) return;
        setHeld(false);
        if (mark && !mark.pending) accept.current(score);
      },
      lost = () => setHeld(false);
    addEventListener('keyup', up);
    addEventListener('blur', lost);
    return () => {
      removeEventListener('keyup', up);
      removeEventListener('blur', lost);
    };
  }, [held, mark, score]);

  const drawn = useMemo(
    () =>
      new Map(
        tab === 'Cards'
          ? all[home.id]!.order.map((p) => [
              p,
              {
                kind: shade(all[home.id]!, p),
                tall: aim(`${home.id}:${p}`, all[home.id]!.recall[p]!),
              },
            ])
          : [],
      ),
    [tab, all, home, aim],
  );
  const parts = useMemo(
    () =>
      tab !== 'Cards'
        ? []
        : [
            {
              id: 'deck',
              name: '',
              cards: decks[home.id]!.map((c) => entry(-c.id, -c.id, c.q, c.a, c.draft?.tags)),
            },
            ...lessons.map((l) => ({
              id: l.id,
              name: l.name || 'New lesson',
              cards: l.keys.map((key) => {
                const x = l.asked[key]!,
                  k = `${home.id}:${x.place}`;
                return {
                  ...entry(key, x.group, x.qa[0], x.qa[1], x.draft.tags),
                  bar: l.rest.length
                    ? undefined
                    : { k, ...(drawn.get(x.place) ?? { kind: '', tall: 0.06 }) },
                };
              }),
            })),
          ],
    [tab, lessons, decks, home, drawn],
  );
  const commands: Command[] = [
    ...COURSES.map((c) => ({
      name: c.name,
      run: () => {
        setAway(false);
        go(c.id);
      },
    })),
    ...inOrder(exams).map((e) => ({
      name: `${e.name}, ${COURSES.find((c) => c.id === e.c)!.name}`,
      run: () => openExam(e),
    })),
    ...(none
      ? []
      : ([
          { name: 'New card', key: cap(prefs.keys.new), run: () => newCard() },
          { name: 'New exam question', run: everything || adding ? undefined : newQuestion },
          { name: 'New question set', run: everything || adding ? undefined : newSet },
          { name: 'New lesson', run: everything || adding ? undefined : addLesson },
          { name: 'New exam', run: everything || adding ? undefined : newExam },
          { name: 'Exams', key: cap(prefs.keys.exams), run: showExams },
          {
            name: 'Edit this card',
            key: cap(prefs.keys.edit),
            run: n && tab === 'Study' ? editCard : undefined,
          },
          { name: 'Lessons', key: cap(prefs.keys.lessons), run: () => turn('Lessons') },
          { name: 'Exam questions', key: cap(prefs.keys.questions), run: () => turn('Questions') },
          { name: 'Cards', key: cap(prefs.keys.cards), run: () => turn('Cards') },
          { name: 'Progress', key: cap(prefs.keys.progress), run: () => turn('Progress') },
          {
            name: 'Progress in every course',
            key: cap(prefs.keys.every),
            run: () => {
              setAway(false);
              go(ALL.id, 'Progress');
            },
          },
        ] as Command[])),
    { name: 'Keyboard shortcuts', key: cap(prefs.keys.help), run: () => setSheet('keys') },
    {
      name: 'Add course',
      key: cap(prefs.keys.course),
      also: 'new subject library import create',
      run: openAdd,
    },
    { name: 'How Lacuna works', also: 'help tutorial introduction guide bars', run: startIntro },
    ...(none || sheet !== 'commands'
      ? []
      : ([
          {
            name: 'Review earlier material',
            also: 'ahead early extra more',
            run: early('Earlier material', (x) => !x.due),
          },
          {
            name: 'Practise for the exam',
            also: 'revise cram weakest',
            run: early('Exam practice', (x) => {
              const e = nearest(
                exams.filter((y) => y.c === x.c.id),
                lessonOf(x.k),
              );
              return !!e?.date;
            }),
          },
          {
            name: 'Import cards',
            also: 'import paste csv anki quizlet spreadsheet file',
            run: () => openSide('bring'),
          },
          {
            name: 'Learn by heart',
            also: 'poem speech script lines recite sequence quotation',
            run: () => openSide('lines'),
          },
          {
            name: 'Share this course',
            also: 'send link publish friend teacher',
            run: () => openSide('share'),
          },
          {
            name: joined ? 'Your class' : 'Join a class',
            also: 'teacher code pupil',
            run: () => openSide('class'),
          },
          { name: 'Merge courses', also: 'combine join', deep: true, run: () => openSide('merge') },
        ] as Command[])),
    { name: 'Help', also: 'support stuck question how', run: () => openSide('help') },
    { name: 'Settings', key: cap(prefs.keys.settings), run: () => openSettings() },
    {
      name: dark ? 'Use light mode' : 'Use dark mode',
      also: 'appearance theme light dark mode',
      deep: true,
      run: () => prefer({ theme: dark ? 'light' : 'dark' }),
    },
    ...FINDABLE.filter(
      ([to, row]) => ((to !== 'Course' || !none) && row !== 'shelf') || shelf.length,
    ).map(([to, row, name, also]) => ({
      name,
      key: to,
      also: `${also ?? ''} settings`,
      deep: true,
      run: () => openSettings(to, row),
    })),
    ...(sheet !== 'commands'
      ? []
      : [home, ...COURSES.filter((c) => c !== home)]
          .filter((c) => c !== ALL)
          .flatMap((c) =>
            LESSONS[c.id]!.filter((l) => !l.loose).map((l) => ({
              name: l.name || 'New lesson',
              key: c.name,
              also: 'lesson',
              deep: true,
              run: () => {
                go(c.id);
                enter('Lessons', LESSONS[c.id]!.indexOf(l), undefined, l, c);
              },
            })),
          )),
    ...(sheet !== 'commands'
      ? []
      : [home, ...COURSES.filter((c) => c !== home)]
          .filter((c) => c !== ALL)
          .flatMap((c) =>
            LESSONS[c.id]!.flatMap((l) =>
              l.keys.map((key) => ({
                name: flat(l.asked[key]!.qa[0]),
                key: l.name || 'New lesson',
                also: l.asked[key]!.qa[1],
                deep: true,
                run: () => {
                  go(c.id, 'Cards');
                  openLessonCard(l, key);
                },
              })),
            ),
          )),
  ];
  const glide = scaledSpring(m, 380, 34);
  const newUser = () => {
    COURSES.length = 0;
    setExams([]);
    prefer({ jev: 'ask' });
    setShelf([]);
    setEach({});
    setSlip(undefined);
    setRemoved(undefined);
    setDropped(undefined);
    startIntro();
    came.current = undefined;
  };
  // Someone arriving from the landing page starts at the beginning.
  useLayoutEffect(() => {
    if (params.has('new')) newUser();
    const to = params.get('page');
    if (to) openSide(to as SideKind);
    if (params.has('anki')) setAnki(1);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once, on arrival
  return (
    <Aim value={aim}>
      <motion.nav
        initial={false}
        animate={{ x: gone ? '-100%' : 0 }}
        transition={expandingActionSpring(m)}
        inert={gone}
        aria-label="Courses"
      >
        <button
          data-press="none"
          className="day"
          aria-current={(everything && !setting && !adding && !intro) || undefined}
          onClick={() => go(ALL.id, 'Progress')}
          aria-label="Progress in every course"
        >
          {everything && !setting && !adding && !intro && (
            <motion.span
              layoutId="course"
              className="glide"
              style={{ borderRadius: 18 }}
              transition={glide}
            />
          )}
          <h2>Today</h2>
          <span>{time ? `${time} min` : learnt1 ? 'Done' : ''}</span>
        </button>
        <ul>
          {COURSES.map((c) => (
            <li key={c.id} data-c={c.id}>
              <button
                data-press="none"
                aria-current={
                  (c === home && !adding && (!setting || section === 'Course')) || undefined
                }
                style={hue(c)}
                aria-label={`${c.name}, ${left(all[c.id]!)} due`}
                onClick={() =>
                  setting && section === 'Course'
                    ? chooseCourse(c.id)
                    : go(c.id, tab === 'Progress' ? 'Progress' : 'Study')
                }
              >
                {c === home && !adding && (!setting || section === 'Course') && (
                  <motion.span
                    layoutId="course"
                    className="glide"
                    style={{ borderRadius: 18 }}
                    transition={glide}
                  />
                )}
                <span className="name">{c.name}</span>
                <span className="n">{left(all[c.id]!) || ''}</span>
                <Strip course={c} s={all[c.id]!} />
              </button>
            </li>
          ))}
        </ul>
        <button
          data-press="none"
          data-c="add"
          className="plus"
          aria-current={adding || undefined}
          onClick={() => (adding ? closeAdd?.() : openAdd())}
        >
          {adding && (
            <motion.span
              layoutId="course"
              className="glide"
              style={{ borderRadius: 18 }}
              transition={glide}
            />
          )}
          <PlusIcon width={18} height={18} />
          <span>Add course</span>
        </button>
        <div className="foot">
          <button
            data-press="none"
            className="seek"
            data-open={sheet === 'commands' || undefined}
            aria-haspopup="dialog"
            onClick={() => setSheet('commands')}
          >
            <SearchIcon width={18} height={18} />
            <span>Search</span>
            <kbd>{cap(prefs.keys.search)}</kbd>
          </button>
          <button
            data-press="none"
            className="gear"
            aria-label="Settings"
            title={`Settings (${cap(prefs.keys.settings)})`}
            aria-current={(setting && section !== 'Course') || undefined}
            onClick={() => (setting ? closeSettings() : openSettings())}
          >
            {setting && section !== 'Course' && (
              <motion.span
                layoutId="course"
                className="glide"
                style={{ borderRadius: 18 }}
                transition={glide}
              />
            )}
            <SettingsIcon width={20} height={20} />
          </button>
        </div>
      </motion.nav>
      <PhoneList />
      <main
        ref={main}
        style={adding ? hue({ ...ALL, hue: nextHue }) : hue(makes?.course ?? course)}
      >
        {!sided && (
          <header>
            <h1>
              {penned ? (
                <input
                  key={penned.id}
                  className="name"
                  aria-label="Set name"
                  placeholder="Set name"
                  value={penned.name}
                  onChange={(e) =>
                    mine1(mySets.map((x) => (x === penned ? { ...x, name: e.target.value } : x)))
                  }
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter' && e.key !== 'Escape') return;
                    e.preventDefault();
                    e.stopPropagation();
                    if (e.key === 'Enter') quill.current?.focus();
                    else leaveWriter();
                  }}
                />
              ) : making ? (
                <span className="making">
                  {making.start ? (
                    'Edit card'
                  ) : (
                    <>
                      New card in{' '}
                      <select
                        aria-label="Lesson"
                        value={making.lesson}
                        onChange={(e) => openMaker({ lesson: e.target.value })}
                      >
                        {LESSONS[making.lesson.split(':')[0]!]!.filter((l) => !l.loose).map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.name || 'New lesson'}
                          </option>
                        ))}
                      </select>
                    </>
                  )}
                </span>
              ) : setting ? (
                <span className="name">Settings</span>
              ) : adding ? (
                <span className="name">Add course</span>
              ) : exam ? (
                <input
                  key={exam.id}
                  aria-label="Exam name"
                  value={exam.name}
                  onChange={(e) => change({ name: e.target.value })}
                  onBlur={() => {
                    if (!exam.name.trim()) change({ name: 'Exam' });
                  }}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter' && e.key !== 'Escape') return;
                    e.preventDefault();
                    e.stopPropagation();
                    e.currentTarget.blur();
                  }}
                />
              ) : reading ? (
                <input
                  key={reading.id}
                  className="name"
                  aria-label="Lesson name"
                  placeholder="Lesson name"
                  value={reading.name}
                  onChange={(e) => rename(reading, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter' && e.key !== 'Escape') return;
                    e.preventDefault();
                    e.stopPropagation();
                    e.currentTarget.blur();
                    if (e.key === 'Enter') pen.current?.write();
                  }}
                />
              ) : (
                <span className="name" key={`${id}${tab}${open}`}>
                  {asking?.name ?? course.name}
                </span>
              )}
            </h1>
            {penned ? (
              <span className="acts">
                {lost ? (
                  <Button variant="ghost" onClick={() => quill.current?.undo()}>
                    Restore question
                  </Button>
                ) : (
                  penned.lines.some((_, i) => !isEmpty(penned.lines, i)) && (
                    <Button variant="ghost" onClick={dropSet}>
                      Delete set
                    </Button>
                  )
                )}
                <Button variant="ghost" onClick={leaveWriter}>
                  Done
                </Button>
              </span>
            ) : making ? (
              <span className="acts">
                {making.start && (
                  <Button variant="ghost" onClick={dropCard}>
                    Delete
                  </Button>
                )}
                <Button variant="ghost" onClick={() => leaveMaker()}>
                  {making.start ? 'Cancel' : 'Done'}
                </Button>
              </span>
            ) : gone ? (
              <span className="acts">
                {tab === 'Study' && shown && !mark && !intro && (
                  <Button variant="ghost" onClick={editCard}>
                    Edit
                  </Button>
                )}
                {tab === 'Study' && mayPutBack ? (
                  <Button variant="ghost" onClick={putBack}>
                    Restore card
                  </Button>
                ) : (
                  past.length > 0 && (
                    <Button variant="ghost" onClick={undo}>
                      Undo
                    </Button>
                  )
                )}
                {reading && mayPutBack && (
                  <Button variant="ghost" onClick={putBack}>
                    Restore card
                  </Button>
                )}
                {reading && (
                  <Button variant="ghost" onClick={() => pen.current?.picture()}>
                    Add picture
                  </Button>
                )}
                {asking && (
                  <Button variant="ghost" onClick={editSet}>
                    Edit
                  </Button>
                )}
                <Button
                  variant="ghost"
                  onClick={() =>
                    intro
                      ? endIntro()
                      : open !== null
                        ? leave()
                        : own
                          ? turn(picked ? 'Progress' : 'Lessons')
                          : setAway(false)
                  }
                >
                  {intro
                    ? n
                      ? 'Skip'
                      : 'Close'
                    : open !== null
                      ? 'Back'
                      : picked
                        ? 'Progress'
                        : own
                          ? 'Lessons'
                          : 'Courses'}
                </Button>
              </span>
            ) : setting ? (
              <span className="acts">
                <SegmentedPills
                  label="Settings"
                  value={section}
                  options={SECTIONS.filter((t) => t !== 'Course' || !none).map((t) => ({
                    value: t,
                    label: t,
                  }))}
                  onChange={(to) => {
                    setSlip(undefined);
                    openSettings(to);
                  }}
                />
                <Button variant="ghost" onClick={closeSettings}>
                  Done
                </Button>
              </span>
            ) : adding ? (
              closeAdd && (
                <span className="acts">
                  <Button variant="ghost" onClick={closeAdd}>
                    Cancel
                  </Button>
                </span>
              )
            ) : exam ? (
              <span className="acts">
                <Button variant="ghost" onClick={removeExam}>
                  Remove
                </Button>
                <Button variant="ghost" onClick={closeExam}>
                  Exams
                </Button>
              </span>
            ) : (
              !everything && (
                <SegmentedPills
                  className="acts"
                  label="View"
                  value={tab as (typeof TABS)[number]}
                  options={TABS.map((t) => ({ value: t, label: t }))}
                  onChange={turn}
                />
              )
            )}
          </header>
        )}
        {making && makes && (
          <>
            <div className="chart">
              {making.deck === undefined ? (
                <Strip live course={makes.course} s={all[makes.id]!} own={makes} key={makes.id} />
              ) : (
                <Strip live course={home} s={all[home.id]!} />
              )}
            </div>
            <Maker
              key={`${making.lesson}${making.group ?? making.deck ?? 'new'}`}
              name={`${making.deck === undefined ? making.lesson : 'deck'}/${making.group ?? making.deck ?? 'new'}`}
              start={making.start}
              editing={!!making.start}
              from={making.from}
              m={m}
              twin={(d) => {
                const mine = cardsOf(d)[0]?.qa;
                return (
                  !!mine &&
                  (making.deck === undefined
                    ? makes.keys.some(
                        (k) =>
                          makes.asked[k]!.group !== making.group &&
                          makes.asked[k]!.qa[0] === mine[0] &&
                          makes.asked[k]!.qa[1] === mine[1],
                      )
                    : decks[home.id]!.some(
                        (c) => c.id !== making.deck && c.q === mine[0] && c.a === mine[1],
                      ))
                );
              }}
              onSave={saveCard}
              onLeave={leaveMaker}
            />
          </>
        )}
        {penned && (
          <>
            <div className="chart">
              <Scores live list={listOf(penned)} given={givenOf(listOf(penned))} />
            </div>
            <Writer
              key={penned.id}
              sets={mySets}
              at={penned.id}
              start={writing.key}
              m={m}
              api={quill}
              onSets={mine1}
              onDropped={setLost}
              onLeave={leaveWriter}
            />
          </>
        )}
        {!making && !penned && (
          <>
            {setting && (
              <>
                {(section === 'Course' || section === 'Look') && shownCourse && (
                  <div className="chart">
                    <Strip
                      live
                      course={shownCourse}
                      s={all[shownCourse.id]!}
                      key={shownCourse.id}
                    />
                  </div>
                )}
                <Settings
                  section={section}
                  prefs={prefs}
                  set={prefer}
                  course={shownCourse ?? ALL}
                  mine={mine}
                  setMine={setMine}
                  onCourse={reshape}
                  onTarget={setTarget}
                  due={shownCourse ? left(all[shownCourse.id]!) : 0}
                  minutes={shownCourse ? mins(shownCourse, all[shownCourse.id]!) : 0}
                  dark={dark}
                  m={m}
                  more={more}
                  setMore={setMore}
                  exams={
                    mineExams.length
                      ? inOrder(mineExams)
                          .map((e) => `${e.name}${e.date ? `, ${sayDate(e.date)}` : ''}`)
                          .join(' and ')
                      : 'Add an exam'
                  }
                  onExams={() => {
                    came.current = undefined;
                    showExams();
                  }}
                  copies={points}
                  onCopy={() =>
                    setCopies([{ id: ++ids, at: new Date(), held: freeze() }, ...copies])
                  }
                  shelf={shelf.map((x) => x.course)}
                  onShelf={(c) => bringBack.current(shelf.find((x) => x.course === c)!)}
                  onRemove={putAway}
                  slip={slip}
                  onSide={openSide}
                  shared={
                    home.id === 'hi' && changesIn
                      ? `Review ${CHANGES.length} changes`
                      : links[home.id]
                        ? 'Open course link'
                        : 'Share this course'
                  }
                />
              </>
            )}
            {sided && (
              <>
                {side === 'share' && (
                  <Share
                    key={subject.id}
                    course={subject}
                    courses={COURSES}
                    lessons={lessons}
                    link={links[subject.id]}
                    onCourse={setId}
                    onLink={(to) =>
                      setLinks((x) => {
                        const next = { ...x };
                        if (to) next[subject.id] = to;
                        else delete next[subject.id];
                        return next;
                      })
                    }
                    onClose={closeSide}
                    keys={pageKeys}
                    m={m}
                  />
                )}
                {side === 'shared' && (
                  <Shared
                    hue={nextHue}
                    onAdd={addShared}
                    onClose={closeSide}
                    keys={pageKeys}
                    m={m}
                  />
                )}
                {side === 'updates' && (
                  <Updates
                    course={home}
                    onClose={closeSide}
                    onDone={() => {
                      setChangesIn(false);
                      under.current = undefined;
                      go('hi');
                    }}
                    keys={pageKeys}
                    m={m}
                  />
                )}
                {side === 'merge' && (
                  <Merge
                    key={subject.id}
                    course={subject}
                    bars={barsOf(subject).map((b) => b.tall)}
                    others={COURSES.filter(
                      (c) => c !== subject && LESSONS[c.id]!.some((l) => !l.loose),
                    ).map((c) => {
                      const b: number[] = [];
                      for (const i of all[c.id]!.order)
                        b[i] = aim(`${c.id}:${i}`, all[c.id]!.recall[i]!);
                      return {
                        id: c.id,
                        name: c.name,
                        hue: c.hue,
                        bars: barsOf(c).map((x) => x.tall),
                        by: b,
                        lessons: LESSONS[c.id]!.filter((l) => !l.loose),
                      };
                    })}
                    onMerge={mergeIn}
                    onClose={closeSide}
                    keys={pageKeys}
                    m={m}
                  />
                )}
                {side === 'class' && (
                  <Classroom
                    key={`${!!joined}${codeIn}`}
                    joined={joined}
                    course={COURSES.find((c) => c.id === joined?.course) ?? subject}
                    bars={barsOf(COURSES.find((c) => c.id === joined?.course) ?? subject)}
                    start={codeIn}
                    onJoin={(to) => {
                      const c =
                        joined?.course ?? (COURSES.some((x) => x.id === 'bi') ? 'bi' : to.course);
                      setJoined({ ...to, course: c });
                      setId(c);
                    }}
                    onLeave={() => {
                      setJoined(undefined);
                      closeSide();
                    }}
                    onClose={closeSide}
                    keys={pageKeys}
                    m={m}
                  />
                )}
                {side === 'bring' &&
                  (() => {
                    const list = lessons.filter((l) => !l.loose),
                      to =
                        list.find((l) => l.id === into) ??
                        list.find((l) => l.id === recent.current[subject.id]) ??
                        list.at(-1);
                    return to ? (
                      <Bring
                        lesson={to}
                        lessons={list}
                        sample={anki}
                        bars={to.at.map((p) => ({
                          k: `${subject.id}:${p}`,
                          tall: aim(`${subject.id}:${p}`, all[subject.id]!.recall[p] ?? 0.06),
                        }))}
                        onLesson={setInto}
                        onAdd={(cards) => bringIn(to.id, cards)}
                        onClose={closeSide}
                        keys={pageKeys}
                        m={m}
                      />
                    ) : (
                      <>
                        <Head
                          acts={
                            <Button variant="ghost" onClick={closeSide}>
                              Cancel
                            </Button>
                          }
                        >
                          <span className="name">Import cards</span>
                        </Head>
                        <div className="words">
                          <h2>No lessons yet</h2>
                        </div>
                        <div className="last act two">
                          <Button variant="primary" size="lg" onClick={addLesson}>
                            New lesson
                          </Button>
                        </div>
                      </>
                    );
                  })()}
                {side === 'lines' &&
                  (script ? (
                    <Lines
                      key={script.id}
                      piece={script}
                      editing={!!pieceOf?.editing}
                      onChange={(to) => rescript(script.id, to)}
                      onEdit={(editing) => setPiece({ id: script.id, editing })}
                      onDelete={() => {
                        const held = pieces;
                        setPieces({ ...pieces, [subject.id]: scripts.filter((x) => x !== script) });
                        setPiece(undefined);
                        setMistake({
                          c: 'lines',
                          label: `Restore ${script.name || 'text'}`,
                          run: () => {
                            setPieces(held);
                            setMistake(undefined);
                          },
                        });
                      }}
                      onClose={leavePiece}
                      keys={pageKeys}
                      m={m}
                    />
                  ) : (
                    <>
                      <Head
                        acts={
                          <Button variant="ghost" onClick={closeSide}>
                            Done
                          </Button>
                        }
                      >
                        <span className="name">By heart</span>
                      </Head>
                      {!scripts.length && (
                        <div className="words">
                          <h2>No texts yet</h2>
                        </div>
                      )}
                      <div className="lessons">
                        {scripts.map((p) => (
                          <button
                            key={p.id}
                            className="row"
                            data-press="none"
                            onClick={() => setPiece({ id: p.id, editing: false })}
                          >
                            <span className="name">{p.name || 'Untitled'}</span>
                            <span className="strip" aria-hidden="true">
                              {sequence(p)
                                .items.filter((x) => !x.speaker || x.speaker === p.part)
                                .map((x) => (
                                  <i
                                    key={x.id}
                                    className={p.done.includes(x.id) ? 'fresh' : 'due'}
                                  />
                                ))}
                            </span>
                          </button>
                        ))}
                      </div>
                      <div className="last act two">
                        <Button
                          variant={scripts.length ? 'secondary' : 'primary'}
                          size="lg"
                          onClick={newPiece}
                        >
                          Add text
                        </Button>
                        {mistake?.c === 'lines' && (
                          <Button variant="ghost" onClick={mistake.run}>
                            {mistake.label}
                          </Button>
                        )}
                      </div>
                    </>
                  ))}
                {side === 'help' && <Help onGo={helped} onClose={closeSide} keys={pageKeys} />}
                {side === 'lost' && (
                  <Lost
                    bars={COURSES.flatMap((c) =>
                      barsOf(c)
                        .filter((_, i) => i % 7 === 0)
                        .map((b) => b.tall),
                    )
                      .slice(0, 60)
                      .sort((a, b) => b - a)}
                    onHome={() => go(ALL.id, 'Progress')}
                    onSearch={() => setSheet('commands')}
                    keys={pageKeys}
                    m={m}
                  />
                )}
              </>
            )}
            {adding && (
              <Add
                onLink={() => openSide('shared')}
                onCode={(code) => {
                  setCodeIn(code);
                  openSide('class');
                }}
                have={COURSES}
                shelf={shelf.map((x) => x.course)}
                slip={slip}
                onMake={makeCourse}
                onOpen={(c) => {
                  came.current = undefined;
                  go(c.id);
                }}
                onShelf={(c) => bringBack.current(shelf.find((x) => x.course === c)!)}
                onClose={closeAdd}
              />
            )}
            {tab === 'Study' && (
              <>
                <button
                  data-press="none"
                  className="chart"
                  aria-label={`${n} of ${s.order.length} cards due. Open Progress`}
                  onClick={() => {
                    if (!intro) turn('Progress');
                  }}
                >
                  <Strip
                    live
                    course={course}
                    s={
                      intro && shown && turnOf === 1
                        ? { ...s, recall: s.recall.map((r, i) => (i ? r : 0.25)) }
                        : s
                    }
                    own={own}
                    key={id}
                  />
                </button>
                {n === 0 || !card ? (
                  <div className="study">
                    <div className="words">
                      <h2>
                        {intro
                          ? 'Introduction complete'
                          : picked
                            ? 'Done'
                            : own
                              ? 'Lesson learnt'
                              : s.seen.length
                                ? 'Done for today'
                                : !last
                                  ? 'No lessons yet'
                                  : blank
                                    ? fresh >= 0
                                      ? 'Nothing to review yet'
                                      : 'No cards yet'
                                    : n
                                      ? 'No cards yet'
                                      : 'Nothing due'}
                      </h2>
                      {!intro &&
                        (own || !blank) &&
                        (!own || picked || learnt1 !== own.at.length) &&
                        s.seen.length > 0 &&
                        (!own || picked) &&
                        (picked || (dawn[id] ?? START[id])?.order.length) && (
                          <p>
                            {picked?.before ?? mean(dawn[id] ?? START[id]!)}% before, {mean(s)}% now
                          </p>
                        )}
                    </div>
                    <div className="last">
                      {follow && (
                        <Button
                          variant="primary"
                          size="lg"
                          className="w-full max-w-md"
                          onClick={follow.run}
                        >
                          {follow.label}
                        </Button>
                      )}
                      {!own && blank && last && fresh >= 0 && (
                        <Button
                          variant="ghost"
                          onClick={mineExams[0] ? () => openExam(mineExams[0]!) : addDate}
                        >
                          {mineExams[0]?.date
                            ? `Exam on ${sayDate(mineExams[0].date)}`
                            : 'Set exam date'}
                        </Button>
                      )}
                      {past.length > 0 && !gone && (
                        <Button variant="ghost" onClick={undo}>
                          Undo
                        </Button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="study">
                    <div className="words">
                      <div
                        key={`${id}${s.seen.length}`}
                        className={departing ? 'left' : past.length && !shown ? 'next' : ''}
                        style={{ '--m': m } as CSSProperties}
                      >
                        <h2>
                          <Rich text={card.q} />
                        </h2>
                        <Extra more={card.more} />
                        {card.pic && <Picture pic={card.pic} shown={shown && !judging} />}
                        {lifted && typing && typed.trim() && verdict?.kind !== 'right' && (
                          <p
                            className={`yours${judging ? ' reading' : verdict ? ` ${verdict.kind}` : ''}`}
                          >
                            <Words text={typed.trim()} />
                          </p>
                        )}
                        {shown &&
                          !judging &&
                          (verdict ? (
                            <Said text={card.a} missed={verdict.missed} />
                          ) : (
                            <div className="answer">
                              <Rich text={card.a} />
                            </div>
                          ))}
                        <span className="sr-only" role="status">
                          {judging
                            ? 'Marking'
                            : verdict
                              ? {
                                  right: 'Right',
                                  partly: 'Partly right',
                                  unsure: 'Partly right. Choose your grade',
                                  wrong: 'Not quite',
                                }[verdict.kind]
                              : ''}
                        </span>
                      </div>
                    </div>
                    {intro && COACH[turnOf]?.[shown ? 1 : 0] && !mark && (
                      <p className="coach">{COACH[turnOf]![shown ? 1 : 0]}</p>
                    )}
                    {asks ? (
                      <Permit
                        title="Have AI mark your answers?"
                        yes="Agree and mark"
                        no="Mark them myself"
                        from={field.current}
                        m={m}
                        onChoose={permit}
                      />
                    ) : (
                      <StudyControls
                        key={id}
                        phase={shown ? 'answer' : 'question'}
                        departing={departing}
                        feedback={feedback}
                        isTypingCard={typing}
                        isTouchMode={false}
                        gradingMode={prefs.grades}
                        autoMark={mark}
                        typedAnswer={typed}
                        typingInputRef={answer}
                        onTypedAnswer={setTyped}
                        onReveal={show}
                        onAnswer={(g) => (typeof g === 'boolean' ? answered(g) : grade(g - 1))}
                        m={m}
                      />
                    )}
                  </div>
                )}
              </>
            )}
            {tab === 'Lessons' && open === null && (
              <>
                {!last && (
                  <div className="words">
                    <h2>No lessons yet</h2>
                  </div>
                )}
                <LessonList
                  key={home.id}
                  rows={lessons.map((l) => {
                    const mine = all[home.id]!,
                      in1 = new Map(mine.order.map((p, n) => [p, n]));
                    return {
                      l,
                      known: learnt(l),
                      bars: [...l.at]
                        .sort((a, b) => (in1.get(a) ?? Infinity) - (in1.get(b) ?? Infinity) || 0)
                        .map((p) => ({
                          k: `${home.id}:${p}`,
                          kind: in1.has(p) ? shade(mine, p) : '',
                          tall: in1.has(p) ? aim(`${home.id}:${p}`, mine.recall[p]!) : 0.06,
                        })),
                    };
                  })}
                  next={lessons[fresh]?.id}
                  m={m}
                  api={outline}
                  onMove={moveLesson}
                  onDelete={dropLesson}
                  onOpen={(i, row) => {
                    if (lessons[i]!.loose) {
                      begins.current = lessons[i]!.id;
                      turn('Cards');
                    } else enter('Lessons', i, row);
                  }}
                />
                <div className="last act two">
                  <Button variant={bare ? 'primary' : 'secondary'} size="lg" onClick={addLesson}>
                    New lesson
                  </Button>
                  {mayReturn && (
                    <Button variant="ghost" onClick={giveBack}>
                      Restore {mayReturn.label}
                    </Button>
                  )}
                  {home.id === 'hi' && changesIn && (
                    <Button variant="ghost" onClick={() => openSide('updates')}>
                      Review {CHANGES.length} changes
                    </Button>
                  )}
                  {mistake?.c === home.id ? (
                    <Button variant="ghost" onClick={mistake.run}>
                      {mistake.label}
                    </Button>
                  ) : (
                    <Button variant="ghost" onClick={() => openSide('lines')}>
                      By heart
                    </Button>
                  )}
                </div>
              </>
            )}
            {reading && (
              <>
                <div
                  className="chart"
                  onPointerLeave={() => setBar(null)}
                  onPointerMove={(e) => {
                    const i = barAt(e);
                    setBar(
                      (i === null ? undefined : reading.keys[i - reading.rest.length]) ?? null,
                    );
                  }}
                  onMouseDown={(e) => {
                    if (bar !== null) {
                      e.preventDefault();
                      openLessonCard(reading, bar, rowOf(bar) ?? undefined);
                    }
                  }}
                >
                  <Strip live course={reading.course} s={all[reading.id]!} own={reading} />
                </div>
                <div className="study">
                  {!learnt1 && reading.keys.length > 0 && (
                    <p className="lead">Answers are underlined</p>
                  )}
                  <div className="page">
                    <Notes
                      key={`${reading.id}/${relinked}`}
                      lesson={reading}
                      pen={pen}
                      hover={bar ?? undefined}
                      onHover={(key) => setBar(key ?? null)}
                      onWrite={(notes) => write(reading.id, notes)}
                      onCard={() => newCard(undefined, true)}
                    />
                    {reading.keys.length > 0 && (
                      <Rows
                        cards={reading.keys.map((key) => ({
                          key,
                          q: reading.asked[key]!.qa[0],
                          a: reading.asked[key]!.qa[1],
                        }))}
                        on={bar ?? undefined}
                        onHover={(key) => setBar(key ?? null)}
                        onOpen={(key, row) => openLessonCard(reading, key, row)}
                      />
                    )}
                  </div>
                  <div className="last act two">
                    {reading.keys.length > 0 && (
                      <Button
                        variant="primary"
                        size="lg"
                        onClick={() => begin(LESSONS[home.id]!.find((l) => l.id === reading.id)!)}
                      >
                        Study lesson
                      </Button>
                    )}
                    <Button
                      variant={reading.keys.length ? 'secondary' : 'primary'}
                      size="lg"
                      onClick={(e) => newCard(e.currentTarget)}
                    >
                      New card
                    </Button>
                    {mistake?.c === home.id ? (
                      <Button variant="ghost" onClick={mistake.run}>
                        {mistake.label}
                      </Button>
                    ) : (
                      <Button variant="ghost" onClick={() => openSide('bring')}>
                        Import cards
                      </Button>
                    )}
                  </div>
                </div>
              </>
            )}
            {tab === 'Questions' && open === null && (
              <>
                {!mySets.length && (
                  <div className="words">
                    <h2>No exam questions yet</h2>
                  </div>
                )}
                <div className="lessons">
                  {mySets.map((x, i) => {
                    const list = listOf(x);
                    return (
                      <button
                        key={x.id}
                        className="row"
                        data-press="none"
                        onClick={(e) => openASet(i, e.currentTarget)}
                      >
                        <span className="name">{x.name}</span>
                        <Scores list={list} given={givenOf(list)} />
                      </button>
                    );
                  })}
                </div>
                <div className="last act two">
                  <Button
                    variant={mySets.length ? 'secondary' : 'primary'}
                    size="lg"
                    onClick={newQuestion}
                  >
                    New question
                  </Button>
                  {mySets.length > 0 && (
                    <Button variant="ghost" onClick={newSet}>
                      New set
                    </Button>
                  )}
                  {gone1?.c === home.id && (
                    <Button variant="ghost" onClick={setBack}>
                      Restore {gone1.set.name || 'set'}
                    </Button>
                  )}
                </div>
              </>
            )}
            {asking && (
              <>
                <div className="chart">
                  <Scores live list={asking.list} given={given} />
                </div>
                {nowQ?.options ? (
                  <ChoicePage
                    key={nowQ.key}
                    m={m}
                    keys={pageKeys}
                    question={nowQ}
                    onDone={(got) => setScores((was) => ({ ...was, [nowQ.key]: got }))}
                  />
                ) : nowQ ? (
                  <QuestionPage
                    key={nowQ.key}
                    m={m}
                    jev={prefs.jev}
                    onJev={(on) => prefer({ jev: on ? 'on' : 'off' })}
                    keys={pageKeys}
                    question={nowQ}
                    draft={drafts[nowQ.key] ?? ''}
                    onDraft={(text) => setDrafts({ ...drafts, [nowQ.key]: text })}
                    onDone={(got) => setScores((was) => ({ ...was, [nowQ.key]: got }))}
                  />
                ) : (
                  <div className="study">
                    <div className="words">
                      <h2>
                        {given.flat().filter(Boolean).length} of{' '}
                        {asking.list.reduce((a, q) => a + q.points.length, 0)} marks
                      </h2>
                    </div>
                    <div className="last">
                      {follow && (
                        <Button
                          variant="primary"
                          size="lg"
                          className="w-full max-w-md"
                          onClick={follow.run}
                        >
                          {follow.label}
                        </Button>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}
            {tab === 'Progress' && (
              <Progress
                view={shape}
                items={shape === 'weakest' ? covers : items}
                courses={shownCourses}
                lessons={everything ? undefined : lessons}
                engine={engine}
                dark={dark}
                pick={pick}
                onPick={setPick}
                onOpen={look}
                spots={places}
                desk={{
                  exams: shape === 'date' ? exams : mineExams,
                  exam,
                  page,
                  toggle,
                  openExam,
                  setDate: dated,
                }}
                onDate={() => showPart('date')}
              >
                {exam ? (
                  <SegmentedPills
                    key="exam"
                    className="views"
                    label="Arrange by"
                    value={part}
                    options={[
                      { value: 'cover', label: 'Lessons' },
                      { value: 'weakest', label: 'Weakest' },
                      { value: 'date', label: 'Date' },
                    ]}
                    onChange={showPart}
                  />
                ) : (
                  <SegmentedPills
                    key="all"
                    className="views"
                    label="Arrange by"
                    value={view}
                    options={[
                      { value: 'groups', label: everything ? 'Courses' : 'Lessons' },
                      { value: 'exams', label: 'Exams' },
                      { value: 'weakest', label: 'Weakest' },
                      { value: 'coming', label: 'Coming up' },
                      { value: 'month', label: 'Past month' },
                    ]}
                    onChange={(v) => {
                      setView(v);
                      setPick(null);
                    }}
                  />
                )}
                {shape === 'date' ? (
                  <div className="last act pages">
                    <Button
                      variant="ghost"
                      disabled={!page}
                      onClick={() => {
                        setPage(page - 3);
                        setPick(null);
                      }}
                    >
                      Earlier
                    </Button>
                    {exam?.date && (
                      <Button
                        variant="ghost"
                        onClick={() => {
                          change({ date: '' });
                          showPart('cover');
                        }}
                      >
                        No date
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      onClick={() => {
                        setPage(page + 3);
                        setPick(null);
                      }}
                    >
                      Later
                    </Button>
                  </div>
                ) : (
                  <div className="last act">
                    {act && (
                      <Button
                        variant={shape === 'exams' && mineExams.length ? 'secondary' : 'primary'}
                        size="lg"
                        className="w-full max-w-md"
                        onClick={act.run}
                      >
                        {act.label}
                      </Button>
                    )}
                    {!act && !items.length && shape !== 'exams' && follow && (
                      <Button
                        variant="primary"
                        size="lg"
                        className="w-full max-w-md"
                        onClick={follow.run}
                      >
                        {follow.label}
                      </Button>
                    )}
                    {shape === 'exams' && removed?.c === home.id && (
                      <Button variant="ghost" className="back" onClick={restore}>
                        Restore {removed.name}
                      </Button>
                    )}
                  </div>
                )}
              </Progress>
            )}
            {tab === 'Cards' && (
              <CardIndex
                key={home.id}
                parts={parts}
                find={find}
                onFind={() => setFinding((x) => x + 1)}
                m={m}
                keys={pageKeys}
                start={begins}
                onNew={newCard}
                onOpen={(id, row) => {
                  const l = lessons.find((x) => x.asked[id]);
                  if (l) openLessonCard(l, id, row);
                  else
                    openDeckCard(
                      decks[home.id]!.find((c) => c.id === -id)!,
                      row,
                    );
                }}
                onDelete={(ids) => takeCards(ids)}
                onMove={(ids, from, done) => {
                  sending.current = { ids, from, done };
                  setSheet('move');
                }}
                back={
                  mayPutBack
                    ? { label: 'Restore card', run: putBack }
                    : mayReturn && { label: `Restore ${mayReturn.label}`, run: giveBack }
                }
              />
            )}
          </>
        )}
      </main>
      <canvas ref={bars} className="bars" aria-hidden="true" />
      {sheet === 'commands' && <Palette commands={commands} onClose={() => setSheet(null)} m={m} />}
      {sheet === 'pages' && (
        <Palette
          label="Every page in the prototype"
          hint="Find a page"
          m={m}
          onClose={() => setSheet(null)}
          commands={(
            [
              ['Share a course', () => openSide('share')],
              ['Open a course someone sent', () => openSide('shared')],
              ['Changes to a shared course', () => openSide('updates')],
              ['Merge courses', () => openSide('merge')],
              ['Pupil: join a class, and what is shared', () => openSide('class')],
              ['Teacher: Gaps', '/gaps.html'],
              ['Import cards', () => openSide('bring')],
              [
                'Import cards from Anki (sample deck)',
                () => {
                  openSide('bring');
                  setAnki((x) => x + 1);
                },
              ],
              [
                'Learn by heart',
                () => {
                  openSide('lines');
                  setId('en');
                },
              ],
              ['Help', () => openSide('help')],
              ['Page not found', () => openSide('lost')],
              ['Music', '/music.html'],
              ['Library', '/library.html'],
              ['Download', '/library.html#download'],
              ['Privacy', '/library.html#privacy'],
              ['Terms', '/library.html#terms'],
              ['Landing page', '/landing.html'],
            ] as [string, string | (() => void)][]
          ).map(([name, to]) => ({
            name,
            run: typeof to === 'string' ? () => location.assign(to) : to,
          }))}
        />
      )}
      {sheet === 'move' && sending.current && (
        <Palette
          label="Move to a lesson"
          hint="Move to"
          out={sending.current.from}
          m={m}
          onClose={() => setSheet(null)}
          commands={lessons
            .filter((l) => !l.loose)
            .map((l) => ({
              name: l.name || 'New lesson',
              run: () => {
                const { ids, done } = sending.current!;
                done();
                takeCards(ids, l.id);
              },
            }))}
        />
      )}
      {sheet === 'keys' && (
        <dialog
          className="palette keys"
          aria-label="Keyboard shortcuts"
          ref={(d) => {
            if (d && !d.open) d.showModal();
          }}
          onClose={() => setSheet(null)}
          onClick={() => setSheet(null)}
        >
          {[
            [['Anywhere', keyList(prefs.keys, two)]],
            [
              ['Lists of lessons and cards', LIST_KEYS],
              ['Writing notes', NOTE_KEYS],
              ['Writing cards', EDITOR_KEYS],
              ['Writing exam questions', QUESTION_KEYS],
            ],
          ].map((side, i) => (
            <div key={i}>
              {(side as [string, string[][]][]).map(([title, group]) => (
                <section key={title}>
                  <h2>{title}</h2>
                  {group.map(([k, what]) => (
                    <div key={what}>
                      <span>{what}</span>
                      <kbd>{k}</kbd>
                    </div>
                  ))}
                </section>
              ))}
            </div>
          ))}
        </dialog>
      )}
      <div id="bar" onMouseDown={(e) => e.preventDefault()}>
        <button onClick={() => setSheet('pages')}>New pages</button>
        <button
          onClick={() => {
            document.documentElement.classList.toggle('dark', !dark);
            prefer({ theme: dark ? 'light' : 'dark' });
          }}
        >
          {dark ? 'Light' : 'Dark'}
        </button>
        {nowQ && !nowQ.options && (
          <button onClick={() => setDrafts({ ...drafts, [nowQ.key]: nowQ.sample })}>
            Fill in an answer
          </button>
        )}
        {!intro && !adding && <button onClick={nextDay}>Next day</button>}
        <button onClick={newUser}>New user</button>
        <button
          onClick={() => {
            COURSES.splice(0, Infinity, ...COURSES_WERE.map((c) => ({ ...c })));
            for (const l of EVERY) l.course.hue = HUE_OF[l.id]!;
            setPrefs({ ...PREFS, theme: dark ? 'dark' : 'light' });
            setSpeed('normal');
            setEach({});
            setShelf([]);
            setSlip(undefined);
            setMore(false);
            setSection('Look');
            setCopies(copies.slice(-1));
            came.current = undefined;
            clock.day = 0;
            setDay(0);
            setDawn(START);
            setScores({});
            setDrafts({});
            setSets(SETS);
            setWriting(undefined);
            setGone1(undefined);
            for (const c of Object.keys(WRITTEN)) LESSONS[c]!.splice(0, Infinity, ...WRITTEN[c]!);
            setTaken([]);
            setLinks(LINKS);
            setJoined(undefined);
            setPieces(PIECES);
            setPiece(undefined);
            setChangesIn(true);
            setMistake(undefined);
            relate();
            setWritten((x) => x + 1);
            setAll(START);
            setExams(EXAMS);
            setPaper(undefined);
            setDecks(DECKS);
            setDropped(undefined);
            forget();
            setPast([]);
            setWeak(undefined);
            setAway(false);
            go(COURSES[0]!.id);
          }}
        >
          Reset
        </button>
      </div>
    </Aim>
  );
}
installPressFeedback();
installTypingFeedback();
const features = () => import('../motionFeatures').then((x) => x.default);
createRoot(document.getElementById('root')!).render(
  <LazyMotion features={features}>
    <App />
  </LazyMotion>,
);
