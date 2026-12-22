// PROTOTYPE, throwaway. Progress: one bar per card, and each question about them is only another way of arranging the bars.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { COURSES, type Course } from './data';
import {
  ahead,
  clock,
  daysTo,
  inOrder,
  lessonOf,
  months,
  nearest,
  recallIn,
  say,
  today,
  type Exam,
} from './exams';
import { noise, type Lesson } from './lessons';

export type View = 'groups' | 'exams' | 'weakest' | 'coming' | 'month' | 'cover' | 'date';
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** One bar. `k` is the card it stands for, so it is the same bar on every page. */
export interface Mark extends Box {
  k: string;
  tone: string;
  hue?: string;
  dim?: boolean;
  /** Lies behind another bar, so it must not show through when dimmed. */ under?: boolean;
}
export interface Item {
  k: string;
  c: Course;
  i: number;
  /** Recall at the exam it aims at, or today without one. */ r: number;
  /** As stored. */ raw: number;
  /** Days until it next comes round. */ next: number;
  due: boolean;
  seen: boolean;
  q: string;
}
export interface Spot extends Box {
  id?: string;
  name: string;
  detail: string;
  keys: Set<string>;
  open?: (upTo?: boolean) => void;
}
interface Label {
  id?: string;
  /** A lesson that can be put in or taken out. */ on?: boolean;
  tint?: string;
  text: string;
  x: number;
  y: number;
  w: number;
  align?: 'center' | 'right';
  strong?: boolean;
}
/** What the exam arrangements need: every exam, and the one that is open. */
export interface Desk {
  exams: Exam[];
  exam?: Exam;
  page: number;
  toggle: (lesson: string, upTo?: boolean) => void;
  setDate: (iso: string) => void;
  openExam: (e: Exam) => void;
}
export interface Plan {
  marks: Mark[];
  spots: Spot[];
  labels: Label[];
  name: string;
  detail: string;
}

const DAY = 864e5;
const HUE = 'var(--c)',
  REST = 'hsl(var(--line-strong))',
  DONE = 'hsl(var(--accent))';
const pct = (n: number) => `${Math.round(n * 100)}%`;
const mean = (list: Item[]) => list.reduce((a, x) => a + x.r, 0) / Math.max(1, list.length);
const many = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`;
const on = (days: number, how: Intl.DateTimeFormatOptions) =>
  new Date(Date.now() + (days + clock.day) * DAY).toLocaleDateString('en-GB', how);
const when = (e?: Exam) => (e?.date ? `in ${e.name} on ${say(e.date)}` : 'today');
/** One figure can cover several dates. Name the date only if there is one. */
const whenAll = (list: Item[], exams: Exam[]) => {
  const dates = new Set(list.map((x) => nearest(exams, lessonOf(x.k))?.date ?? '')),
    [one] = dates;
  return dates.size > 1 ? 'by exam day' : one ? `on ${say(one)}` : 'today';
};
/** Every card an exam covers, on the day of that exam. The overview places a shared card with its nearer exam only. */
const covered = (e: Exam, items: Item[]) =>
  items
    .filter((x) => e.lessons.includes(lessonOf(x.k)))
    .map((x) => ({ ...x, r: recallIn(e.c, x.raw, daysTo(e.date)) }));
const toneOf = (x: Item) => (x.seen ? DONE : x.due ? HUE : REST);
/** The space between bars closes as they thin, so that a large course keeps its colour. */
const apart = (pitch: number) => (pitch > 5 ? 2 : pitch > 2.5 ? 1 : 0);
/** A name with less room than this says nothing. The line below names whatever is pointed at. */
const ROOM = 48;
/** More lessons than this are chosen from a grid. */
const FEW = 10,
  ROWS = 7;
export const WEAK = 10;
export const weakest = (items: Item[]) => [...items].sort((a, b) => a.r - b.r);
/** Days until a card comes round again: longer the better it is known. */
export const gapOf = (k: string, r: number) => 1 + Math.floor((0.25 + noise(k) * 0.85) * r * 14);
const dayOf = (x: Item) => (x.due ? 0 : Math.max(1, x.next));
/** Recall over the past four weeks, relative to today: up after a day's reviews, down a little without. */
function past(c: Course) {
  // A course added here has no history before today.
  if (!c.cards)
    return Array.from({ length: 28 }, (_, d) => ({ reviews: 0, below: d === 27 ? 0 : 1 }));
  const days = Array.from({ length: 28 }, (_, d) =>
    noise(`${c.id}day${d}`) < 0.7 ? 6 + Math.floor(noise(`${c.id}n${d}`) * 14) : 0,
  );
  let at = 0;
  const level = days.map((n) => (at += n ? 0.006 + n * 0.0003 : -0.009));
  return days.map((reviews, d) => ({ reviews, below: level.at(-1)! - level[d]! }));
}

export function plan(
  view: View,
  items: Item[],
  courses: Course[],
  lessons: Lesson[] | undefined,
  w: number,
  h: number,
  open: (key: string) => void,
  desk: Desk,
): Plan {
  const one = lessons ? courses[0]! : undefined,
    foot = h - 30,
    { exams, exam } = desk;
  if (view === 'cover' && exam && lessons) return cover(items, lessons, w, h, exam, desk);
  if (view === 'date' && exam) return calendar(items, w, h, exam, desk);
  if (view === 'exams')
    return one && lessons
      ? papers(items, lessons, w, foot, desk)
      : everyPaper(items, courses, w, h, desk);
  if (!items.length)
    return {
      marks: [],
      spots: [],
      labels: [],
      name: 'No cards learnt yet',
      detail: 'Each bar represents a card you’ve learnt.',
    };
  if (view === 'weakest') {
    // Only as many as can be told apart; the stronger cards step aside.
    const list = weakest(items).slice(0, Math.floor(w / 6)),
      pitch = Math.min(26, w / list.length),
      gap = apart(pitch);
    return {
      marks: list.map((x, n) => ({
        k: x.k,
        x: n * pitch,
        y: foot * (1 - x.r),
        w: pitch - gap,
        h: foot * x.r,
        tone: n < WEAK ? HUE : REST,
        hue: x.c.hue,
      })),
      spots: list.map((x, n) => ({
        x: n * pitch,
        y: 0,
        w: pitch,
        h,
        name: x.q,
        detail: `${pct(x.r)}${one ? '' : `, ${x.c.name}`}`,
        keys: new Set([x.k]),
      })),
      labels: [],
      name: `${pct(mean(list.slice(0, WEAK)))} for the weakest ${WEAK}`,
      detail: `${pct(mean(items))} for all ${items.length}`,
    };
  }
  if (view === 'coming') {
    const gap = 6,
      col = (w - gap * 13) / 14,
      days = Array.from({ length: 14 }, () => [] as Item[]);
    for (const x of items) days[Math.min(13, dayOf(x))]!.push(x);
    const pitch = Math.min(16, foot / Math.max(...days.map((d) => d.length))),
      space = pitch > 7 ? 2 : pitch > 3 ? 1 : 0;
    const week = days.slice(0, 7).flat().length,
      time = (n: number) => {
        const min = Math.max(1, Math.round(n * 0.35));
        return !n
          ? 'Nothing due'
          : min < 90
            ? `About ${min} min`
            : `About ${Math.round(min / 60)} hours`;
      };
    return {
      marks: days.flatMap((d, n) =>
        d.map((x, j) => ({
          k: x.k,
          x: n * (col + gap),
          y: foot - (j + 1) * pitch,
          w: col,
          h: pitch - space,
          tone: n ? REST : HUE,
          hue: x.c.hue,
        })),
      ),
      spots: days.map((d, n) => ({
        x: n * (col + gap) - gap / 2,
        y: 0,
        w: col + gap,
        h,
        name:
          n === 0
            ? 'Today'
            : n === 13
              ? 'Later'
              : on(n, { weekday: 'long', day: 'numeric', month: 'long' }),
        detail: d.length ? `${many(d.length, 'card')}. ${time(d.length)}` : 'Nothing due',
        keys: new Set(d.map((x) => x.k)),
      })),
      labels: days.map((_, n) => ({
        text: n === 0 ? 'Today' : n === 13 ? 'Later' : on(n, { weekday: 'short' }),
        x: n * (col + gap) - gap / 2,
        y: foot + 8,
        w: col + gap,
        align: 'center' as const,
        strong: n === 0,
      })),
      name: `${many(week, 'card')} this week`,
      detail: time(week),
    };
  }
  if (view === 'month') {
    const pitch = w / 28,
      now = mean(items),
      each = courses.map((c) => ({ c, days: past(c) })),
      weigh = (c: Course) => c.cards || 1,
      total = courses.reduce((a, c) => a + weigh(c), 0);
    const days = Array.from({ length: 28 }, (_, d) => ({
      r: Math.max(0.04, now - each.reduce((a, x) => a + x.days[d]!.below * weigh(x.c), 0) / total),
      n: each.reduce((a, x) => a + x.days[d]!.reviews, 0),
    }));
    // Every card folds into a day, so the days are made of the same bars. A short deck is topped up.
    const count = Math.max(items.length, 28),
      keysOf = (d: number) =>
        new Set(
          Array.from({ length: count }, (_, i) => i)
            .filter((i) => i % 28 === d)
            .map((i) => items[i]?.k ?? `extra${i}`),
        );
    return {
      marks: Array.from({ length: count }, (_, i) => {
        const d = i % 28,
          { r, n } = days[d]!;
        return {
          k: items[i]?.k ?? `extra${i}`,
          x: d * pitch,
          y: foot * (1 - r),
          w: pitch - 3,
          h: foot * r,
          tone: n ? DONE : REST,
          under: i >= 28,
        };
      }),
      spots: days.map((x, d) => ({
        x: d * pitch,
        y: 0,
        w: pitch,
        h,
        name: pct(x.r),
        detail: `${d === 27 ? 'Today' : on(d - 27, { weekday: 'long', day: 'numeric', month: 'long' })}. ${x.n ? many(x.n, 'review') : 'No reviews'}`,
        keys: keysOf(d),
      })),
      labels: [
        { text: on(-27, { day: 'numeric', month: 'short' }), x: 0, y: foot + 8, w: 100 },
        { text: 'Today', x: w - 100, y: foot + 8, w: 97, align: 'right', strong: true },
      ],
      name: `${pct(days[0]!.r > 0.04 ? days[0]!.r : 0)} to ${pct(now)}`,
      detail: 'In four weeks',
    };
  }
  if (one && lessons) {
    const groups = lessons
      .map((l) => ({ l, list: items.filter((x) => l.at.includes(x.i)) }))
      .filter((g) => g.list.length);
    const space = Math.min(18, (w * 0.25) / Math.max(1, groups.length - 1)),
      pitch = Math.min(26, (w - space * (groups.length - 1)) / items.length),
      gap = apart(pitch);
    let x = 0;
    const marks: Mark[] = [],
      spots: Spot[] = [],
      labels: Label[] = [];
    for (const { l, list } of groups) {
      list.forEach((it, n) =>
        marks.push({
          k: it.k,
          x: x + n * pitch,
          y: foot * (1 - it.r),
          w: pitch - gap,
          h: foot * it.r,
          tone: toneOf(it),
          hue: it.c.hue,
        }),
      );
      const wide = list.length * pitch;
      spots.push({
        x: x - space / 2,
        y: 0,
        w: wide + space,
        h,
        name: l.name,
        detail: `${pct(mean(list))} ${when(nearest(exams, l.id))}`,
        keys: new Set(list.map((it) => it.k)),
        open: () => open(l.id),
      });
      if (wide >= ROOM || groups.length <= FEW)
        labels.push({ text: l.name, x, y: foot + 8, w: wide });
      x += wide + space;
    }
    return {
      marks,
      spots,
      labels,
      name: `${pct(mean(items))} ${whenAll(items, exams)}`,
      detail: exams.some((e) => e.date) ? 'If you stopped today' : 'What you remember now',
    };
  }
  // Every course, nearest exam first.
  const next = (c: Course) =>
      inOrder(exams.filter((e) => ahead(e) && e.c === c.id))[0]?.date || '9',
    order = [...courses].sort((a, b) => next(a).localeCompare(next(b))),
    row = h / order.length,
    from = 176,
    wide = w - from - 56,
    tall = Math.min(row - 10, 44);
  const marks: Mark[] = [],
    spots: Spot[] = [],
    labels: Label[] = [];
  order.forEach((c, n) => {
    const list = items.filter((x) => x.c === c),
      pitch = wide / Math.max(1, list.length),
      gap = apart(pitch),
      base = (n + 1) * row - (row - tall) / 2,
      r = mean(list);
    list.forEach((x, j) =>
      marks.push({
        k: x.k,
        x: from + j * pitch,
        y: base - tall * x.r,
        w: pitch - gap,
        h: tall * x.r,
        tone: toneOf(x),
        hue: c.hue,
      }),
    );
    spots.push({
      x: 0,
      y: n * row,
      w,
      h: row,
      name: c.name,
      detail: list.length ? `${pct(r)} ${whenAll(list, exams)}` : 'No cards learnt yet',
      keys: new Set(list.map((x) => x.k)),
      open: () => open(c.id),
    });
    labels.push(
      { text: c.name, x: 0, y: base - 21, w: from - 14, strong: true },
      { text: list.length ? pct(r) : '', x: w - 48, y: base - 21, w: 48, align: 'right' },
    );
  });
  return {
    marks,
    spots,
    labels,
    name: `${pct(mean(items))} by exam day`,
    detail: 'If you stopped today',
  };
}

const names = (list: string[]) =>
  new Intl.ListFormat('en-GB').format(
    list.length > 4 ? [...list.slice(0, 3), `${list.length - 3} more`] : list,
  );
/** A course's cards gathered under the exam each will meet first. */
function papers(
  items: Item[],
  lessons: Lesson[],
  w: number,
  foot: number,
  { exams, openExam }: Desk,
): Plan {
  const list = inOrder(exams),
    spare = items.filter((x) => !nearest(list, lessonOf(x.k)));
  const groups: { e?: Exam; list: Item[] }[] = list.map((e) => ({
    e,
    list: items.filter((x) => nearest(list, lessonOf(x.k)) === e),
  }));
  if (spare.length) groups.push({ list: spare });
  // An exam whose cards all sit with an earlier one still needs room for its name.
  const space = 28,
    least = 120,
    bare = groups.filter((g) => !g.list.length).length,
    pitch = Math.min(
      26,
      (w - space * (groups.length - 1) - least * bare) / Math.max(1, items.length),
    ),
    gap = apart(pitch);
  const marks: Mark[] = [],
    spots: Spot[] = [],
    labels: Label[] = [];
  let x = 0;
  for (const { e, list: mine } of groups) {
    const wide = mine.length ? mine.length * pitch : least;
    mine.forEach((it, n) =>
      marks.push({
        k: it.k,
        x: x + n * pitch,
        y: foot * (1 - it.r),
        w: pitch - gap,
        h: foot * it.r,
        tone: toneOf(it),
        hue: it.c.hue,
      }),
    );
    labels.push({
      text: e ? `${e.name}${e.date ? `, ${say(e.date)}` : ''}` : 'No exam',
      x,
      y: foot + 8,
      w: wide + (mine.length * pitch < least ? space - 6 : 0),
      strong: !!e,
    });
    if (e) {
      const all = covered(e, items),
        shared = lessons.filter((l) => e.lessons.includes(l.id) && nearest(list, l.id) !== e);
      spots.push({
        x: x - space / 2,
        y: 0,
        w: wide + space,
        h: foot + 30,
        name: all.length ? `${pct(mean(all))} in ${e.name}` : e.name,
        detail: `${e.date ? say(e.date, { weekday: 'long', day: 'numeric', month: 'long' }) : 'No date yet'}${shared.length ? `. Includes ${names(shared.map((l) => l.name))}` : ''}`,
        keys: new Set(all.map((it) => it.k)),
        open: () => openExam(e),
      });
    } else
      spots.push({
        x: x - space / 2,
        y: 0,
        w: wide + space,
        h: foot + 30,
        name: `${pct(mean(mine))} today`,
        detail: `${names(lessons.filter((l) => l.at.some((i) => mine.some((it) => it.i === i))).map((l) => l.name))}. Not in an exam`,
        keys: new Set(mine.map((it) => it.k)),
      });
    x += wide + space;
  }
  const first = list.find(ahead),
    all = first ? covered(first, items) : [];
  return {
    marks,
    spots,
    labels,
    name: !first
      ? 'No exams yet'
      : all.length
        ? `${pct(mean(all))} ${first.date ? when(first) : `in ${first.name}`}`
        : first.name,
    detail:
      first && !all.length
        ? 'No cards learnt for this exam'
        : first?.date
          ? 'If you stopped today'
          : items.length
            ? `You remember ${pct(mean(items))} now`
            : 'Add an exam and lessons',
  };
}

/** Every exam in every course, in the order they come. Cards that no exam covers step aside. */
function everyPaper(
  items: Item[],
  courses: Course[],
  w: number,
  h: number,
  { exams, openExam }: Desk,
): Plan {
  const list = inOrder(exams.filter((e) => ahead(e) && e.lessons.length)),
    row = Math.min(76, h / Math.max(1, list.length)),
    from = 176,
    wide = w - from - 56,
    tall = Math.min(row - 10, 44),
    two = row >= 44;
  const marks: Mark[] = [],
    spots: Spot[] = [],
    labels: Label[] = [];
  list.forEach((e, n) => {
    const c = courses.find((x) => x.id === e.c)!,
      own = exams.filter((x) => x.c === e.c),
      all = covered(e, items),
      mine = all.filter((x) => nearest(own, lessonOf(x.k)) === e),
      pitch = Math.min(12, wide / Math.max(1, mine.length)),
      gap = apart(pitch),
      base = (n + 1) * row - (row - tall) / 2,
      title = `${c.name}, ${e.name}`;
    mine.forEach((x, j) =>
      marks.push({
        k: x.k,
        x: from + j * pitch,
        y: base - tall * x.r,
        w: pitch - gap,
        h: tall * x.r,
        tone: toneOf(x),
        hue: c.hue,
      }),
    );
    spots.push({
      x: 0,
      y: n * row,
      w,
      h: row,
      name: title,
      detail: `${pct(mean(all))} ${e.date ? `on ${say(e.date, { weekday: 'long', day: 'numeric', month: 'long' })}` : 'today, with no date yet'}`,
      keys: new Set(all.map((x) => x.k)),
      open: () => openExam(e),
    });
    labels.push(
      { id: `${e.id}a`, text: c.name, x: 0, y: base - (two ? 40 : 21), w: from - 14, strong: true },
      { id: `${e.id}c`, text: pct(mean(all)), x: w - 48, y: base - 21, w: 48, align: 'right' },
    );
    if (two)
      labels.push({
        id: `${e.id}b`,
        text: `${e.name}${e.date ? `, ${say(e.date)}` : ''}`,
        x: 0,
        y: base - 20,
        w: from - 14,
      });
  });
  const dated = list.filter((e) => e.date);
  return {
    marks,
    spots,
    labels,
    name: dated.length
      ? `${many(dated.length, 'exam')} from ${say(dated[0]!.date)}`
      : 'No exams yet',
    detail: dated.length ? 'If you stopped today' : 'Open a course to add one',
  };
}

/** One exam. Its lessons stand in the chart and the rest wait on a shelf below; choosing one moves it across. */
function cover(
  items: Item[],
  every: Lesson[],
  w: number,
  h: number,
  exam: Exam,
  { exams, toggle }: Desk,
): Plan {
  const lessons = every.filter((l) => !l.loose);
  const groups = lessons.map((l) => ({ l, list: items.filter((x) => lessonOf(x.k) === l.id) })),
    inside = groups.filter((g) => exam.lessons.includes(g.l.id)),
    outside = groups.filter((g) => !inside.includes(g));
  const foot = h - 34 - (outside.length ? 84 : 0),
    space = 18,
    least = 90,
    bare = inside.filter((g) => !g.list.length).length,
    total = inside.reduce((a, g) => a + g.list.length, 0);
  const pitch = Math.min(
      26,
      (w - space * Math.max(0, inside.length - 1) - least * bare) / Math.max(1, total),
    ),
    col = w / Math.max(1, outside.length),
    marks: Mark[] = [],
    labels: Label[] = [],
    all = items.filter((x) => exam.lessons.includes(lessonOf(x.k)));
  const name = all.length
    ? `${pct(mean(all))} ${exam.date ? `on ${say(exam.date)}` : 'today'}`
    : !exam.lessons.length
      ? 'Choose its lessons'
      : exam.date
        ? `Exam on ${say(exam.date)}`
        : 'No date yet';
  const about = (l: Lesson, list: Item[], isIn: boolean) => {
    const also = exams
      .filter((e) => e !== exam && e.c === exam.c && e.lessons.includes(l.id))
      .map((e) => e.name);
    return `${l.name}${!list.length ? ', not learnt yet' : isIn ? `, ${pct(mean(list))}` : ''}.${also.length ? ` Also in ${names(also)}.` : ''} Space to ${isIn ? 'remove' : 'add'}`;
  };
  const detail = !all.length
    ? exam.lessons.length
      ? 'No cards learnt for this exam'
      : 'Click or use arrows and Space'
    : exam.date
      ? 'If you stopped today'
      : 'What you remember now';
  if (lessons.length > FEW) {
    // Too many to stand side by side. Each keeps its place in a grid, and its bars stand up when it is in.
    const rows = Math.max(
        1,
        Math.min(Math.floor(h / 34), Math.max(ROWS, Math.ceil(lessons.length / 5))),
      ),
      cols = Math.ceil(lessons.length / rows),
      between = 24,
      cw = (w - between * (cols - 1)) / cols,
      ch = Math.min(64, h / rows),
      tall = Math.max(6, ch - 32),
      most = Math.max(1, ...groups.map((g) => g.list.length)),
      step = Math.min(10, cw / most),
      gap = apart(step);
    const spots = groups.map(({ l, list }, n): Spot => {
      const isIn = exam.lessons.includes(l.id),
        left = Math.floor(n / rows) * (cw + between),
        top = (n % rows) * ch,
        base = top + tall;
      list.forEach((it, i) => {
        const high = isIn ? tall * it.r : 2;
        marks.push({
          k: it.k,
          x: left + i * step,
          y: base - high,
          w: step - gap,
          h: high,
          tone: isIn ? toneOf(it) : REST,
          hue: it.c.hue,
        });
      });
      labels.push({ id: l.id, on: isIn, text: l.name, x: left, y: base + 2, w: cw });
      return {
        id: l.id,
        x: left - between / 2,
        y: top,
        w: cw + between,
        h: ch,
        name,
        detail: about(l, list, isIn),
        keys: new Set(list.map((it) => it.k)),
        open: (upTo) => toggle(l.id, upTo),
      };
    });
    return { marks, spots, labels, name, detail };
  }
  let x = 0,
    shelf = 0;
  // Spots stay in lesson order, so the one you are on keeps its place when it moves.
  const spots = groups.map(({ l, list }): Spot => {
    const isIn = exam.lessons.includes(l.id),
      wide = isIn ? (list.length ? list.length * pitch : least) : col - space,
      left = isIn ? x : shelf,
      step = isIn ? pitch : Math.min(9, wide / Math.max(1, list.length)),
      gap = apart(step),
      base = isIn ? foot : h - 34,
      tall = isIn ? foot : 32;
    list.forEach((it, n) =>
      marks.push({
        k: it.k,
        x: left + n * step,
        y: base - tall * it.r,
        w: step - gap,
        h: tall * it.r,
        tone: isIn ? toneOf(it) : REST,
        hue: it.c.hue,
      }),
    );
    labels.push({ id: l.id, on: isIn, text: l.name, x: left, y: base + 6, w: wide });
    if (isIn) x += wide + space;
    else shelf += col;
    return {
      id: l.id,
      x: left - space / 2,
      y: isIn ? 0 : foot + 34,
      w: wide + space,
      h: isIn ? foot + 32 : 84,
      name,
      detail: about(l, list, isIn),
      keys: new Set(list.map((it) => it.k)),
      open: (upTo) => toggle(l.id, upTo),
    };
  });
  return { marks, spots, labels, name, detail };
}

/** The same bars as days, to choose a date from. */
function calendar(
  items: Item[],
  w: number,
  h: number,
  exam: Exam,
  { exams, page, setDate }: Desk,
): Plan {
  const shown = months(page, h),
    rows = shown.length / 3,
    space = 32,
    col = (w - space * 2) / 3,
    cw = col / 7,
    head = 26,
    block = (h - 14 * (rows - 1)) / rows,
    ch = (block - head) / 6,
    gap = 3,
    now = today(),
    dated = items.filter((x) => exam.lessons.includes(lessonOf(x.k)));
  const marks: Mark[] = [],
    spots: Spot[] = [],
    labels: Label[] = [];
  const onDay = (d: string) => {
    const r =
        dated.reduce((a, x) => a + recallIn(exam.c, x.raw, daysTo(d)), 0) /
        Math.max(1, dated.length),
      day = say(d, { weekday: 'long', day: 'numeric', month: 'long' });
    return dated.length ? `${pct(r)} on ${day}` : day;
  };
  let n = 0;
  shown.forEach((month, i) => {
    const left = (i % 3) * (col + space),
      top = Math.floor(i / 3) * (block + 14);
    labels.push({ id: `m${i}`, text: month.name, x: left + 2, y: top, w: col, strong: true });
    month.days.forEach((d, j) => {
      const at = month.shift + j,
        x = left + (at % 7) * cw,
        y = top + head + Math.floor(at / 7) * ch,
        gone = d < now,
        here = exams.filter((e) => e.date === d && e.id !== exam.id),
        mine = exam.date === d,
        k = gone ? '' : (items[n]?.k ?? `extra${n}`);
      labels.push({
        text: String(j + 1),
        x,
        y: y + (ch - gap) / 2 - 10,
        w: cw - gap,
        align: 'center',
        tint: mine ? 'var(--on)' : gone ? 'hsl(var(--ink-faint))' : 'var(--text)',
      });
      if (gone) return;
      n++;
      marks.push({
        k,
        x,
        y,
        w: cw - gap,
        h: ch - gap,
        tone: mine
          ? HUE
          : here.length
            ? 'color-mix(in oklab, var(--c) 45%, hsl(var(--line)))'
            : at % 7 > 4
              ? 'color-mix(in oklab, hsl(var(--line)) 50%, var(--bg))'
              : 'hsl(var(--line))',
        hue: mine || !here.length ? HUES.get(exam.c) : HUES.get(here[0]!.c),
      });
      const far = daysTo(d);
      spots.push({
        x,
        y,
        w: cw,
        h: ch,
        name: onDay(d),
        detail: `${far === 0 ? 'Today' : far === 1 ? 'Tomorrow' : `${far} days away`}${here.length ? `. Same day as ${names(here.map((e) => (e.c === exam.c ? e.name : `${NAMES.get(e.c)}, ${e.name}`)))}` : ''}`,
        keys: new Set([k]),
        open: () => setDate(d),
      });
    });
  });
  return {
    marks,
    spots,
    labels,
    name: exam.date ? onDay(exam.date) : 'Choose a date',
    detail: exam.date
      ? 'If you stopped today'
      : dated.length
        ? `You remember ${pct(mean(dated))} now`
        : '',
  };
}
/** Looked up each time, since a course can be renamed or recoloured. */
const HUES = { get: (id: string) => COURSES.find((c) => c.id === id)?.hue },
  NAMES = { get: (id: string) => COURSES.find((c) => c.id === id)?.name };

type RGB = [number, number, number];
interface Live {
  at: number[];
  v: number[];
  to: number[];
  rgb: RGB;
  want: RGB;
  wait: number;
  gone?: boolean;
}
const rects = (root: string) => {
  const all = new Map<string, Box>();
  document.querySelectorAll<HTMLElement>(`${root} [data-k]`).forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.right > 0 && r.width)
      all.set(el.dataset.k!, { x: r.left, y: r.top, w: r.width, h: r.height });
  });
  return all;
};

/**
 * Draws every bar on one sheet above the page, each on its own spring, so a new arrangement can
 * interrupt the last and the bars simply change course. The sheet is empty except on Progress.
 */
export function useBars(m: number) {
  const sheet = useRef<HTMLCanvasElement>(null),
    pace = useRef(m);
  pace.current = m;
  const engine = useRef<{
    set: (marks: Mark[], jump?: boolean) => void;
    lift: () => void;
    land: () => void;
  }>(undefined);
  useEffect(() => {
    const canvas = sheet.current!,
      ink = canvas.getContext('2d')!,
      probe = document.createElement('i'),
      dot = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
    probe.hidden = true;
    document.body.append(probe);
    const live = new Map<string, Live>(),
      tones = new Map<string, RGB>();
    let raf = 0,
      last = 0,
      held: Map<string, Box> | undefined,
      hidden: HTMLElement | null = null,
      dark: string | undefined;
    const tone = (css: string, hue = '#888'): RGB => {
      const root = document.documentElement,
        now = `${root.classList.contains('dark')}${root.dataset.palette}${root.dataset.accent}`,
        id = css + hue;
      if (now !== dark) {
        tones.clear();
        dark = now;
      }
      if (!tones.has(id)) {
        probe.style.cssText = `--hue:${hue};color:${css}`;
        dot.clearRect(0, 0, 1, 1);
        dot.fillStyle = getComputedStyle(probe).color;
        dot.fillRect(0, 0, 1, 1);
        const d = dot.getImageData(0, 0, 1, 1).data;
        tones.set(id, [d[0]!, d[1]!, d[2]!]);
      }
      return tones.get(id)!;
    };
    const show = () => {
      if (hidden) hidden.style.visibility = '';
      hidden = null;
    };
    const draw = (still: boolean) => {
      const dpr = devicePixelRatio,
        W = Math.round(innerWidth * dpr),
        H = Math.round(innerHeight * dpr);
      if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W;
        canvas.height = H;
      }
      ink.clearRect(0, 0, W, H);
      for (const { at, rgb } of live.values()) {
        ink.fillStyle = `rgb(${rgb.map(Math.round).join(' ')} / ${at[4]})`;
        const [x, y, w, h] = at.map((n) => n * dpr) as [number, number, number, number];
        if (still) {
          const l = Math.round(x),
            t = Math.round(y);
          ink.fillRect(l, t, Math.max(1, Math.round(x + w) - l), Math.round(y + h) - t);
        } else ink.fillRect(x, y, Math.max(0.5, w), Math.max(0, h));
      }
    };
    const rest = () => {
      if (hidden) {
        show();
        live.clear();
      }
    };
    const frame = (now: number) => {
      const step = Math.min(0.034, (now - last) / 1000) / (pace.current || 1);
      last = now;
      let moving = false;
      for (const [k, b] of live) {
        if (b.wait > 0) {
          b.wait -= step;
          moving = true;
          continue;
        }
        let far = 0;
        for (let part = 0; part < 4; part++) {
          const dt = step / 4;
          for (let i = 0; i < 5; i++) {
            b.v[i]! += ((b.to[i]! - b.at[i]!) * 230 - b.v[i]! * (i === 4 ? 30 : 25.5)) * dt;
            b.at[i]! += b.v[i]! * dt;
          }
        }
        for (let i = 0; i < 5; i++)
          far = Math.max(
            far,
            (Math.abs(b.to[i]! - b.at[i]!) + Math.abs(b.v[i]!) * 0.03) * (i === 4 ? 60 : 1),
          );
        b.at[4] = Math.max(0, Math.min(1, b.at[4]!));
        const near = 1 - Math.exp(-step * 12);
        b.rgb = b.rgb.map((c, i) => c + (b.want[i]! - c) * near) as RGB;
        if (far > 0.3) moving = true;
        else if (b.gone) live.delete(k);
        else {
          b.at = [...b.to];
          b.v = [0, 0, 0, 0, 0];
          b.rgb = b.want;
        }
      }
      if (!moving) rest();
      draw(!moving);
      raf = moving ? requestAnimationFrame(frame) : 0;
    };
    const aim = (marks: Mark[], jump: boolean) => {
      const from = held ?? new Map<string, Box>(),
        side = rects('nav'),
        seen = new Set<string>(),
        still = jump || pace.current === 0;
      held = undefined;
      const left = Math.min(...marks.map((x) => x.x)),
        span = Math.max(1, Math.max(...marks.map((x) => x.x)) - left);
      for (const x of marks) {
        seen.add(x.k);
        const to = [x.x, x.y, x.w, x.h, x.dim ? (x.under ? 0 : 0.28) : 1],
          want = tone(x.tone, x.hue),
          now = live.get(x.k),
          o = from.get(x.k) ?? side.get(x.k);
        if (still) {
          live.set(x.k, { at: to, v: [0, 0, 0, 0, 0], to, rgb: want, want, wait: 0 });
          continue;
        }
        if (now) {
          const moved = now.to.some((n, i) => i < 4 && Math.abs(n - to[i]!) > 1);
          Object.assign(now, {
            to,
            want,
            gone: false,
            wait: moved ? 0.11 * ((x.x - left) / span) : 0,
          });
        } else
          live.set(x.k, {
            at: o ? [o.x, o.y, o.w, o.h, 1] : [x.x, x.y + x.h, x.w, 0, 1],
            v: [0, 0, 0, 0, 0],
            to,
            rgb: want,
            want,
            wait: 0.11 * ((x.x - left) / span),
          });
      }
      for (const [k, b] of live)
        if (!seen.has(k) && !b.gone) {
          if (still) live.delete(k);
          else
            Object.assign(b, {
              gone: true,
              wait: 0,
              to: [b.to[0], b.to[1]! + b.to[3]!, b.to[2], 0, 0],
            });
        }
      if (still) {
        rest();
        cancelAnimationFrame(raf);
        raf = 0;
        draw(true);
      } else if (!raf) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };
    engine.current = {
      set: (marks, jump = false) => {
        show();
        aim(marks, jump);
      },
      lift: () => {
        held = rects('main');
      },
      // Back to whatever strip the next page has. It stays hidden until the bars have arrived.
      land: () => {
        if (!live.size) return;
        const strip = document.querySelector<HTMLElement>('main .strip.live'),
          to = rects('main');
        show();
        if (strip && to.size) {
          hidden = strip;
          strip.style.visibility = 'hidden';
        }
        aim(
          strip
            ? [...strip.querySelectorAll<HTMLElement>('[data-k]')].flatMap((el) => {
                const r = to.get(el.dataset.k!);
                return r
                  ? [
                      {
                        k: el.dataset.k!,
                        ...r,
                        tone: el.classList.contains('fresh')
                          ? DONE
                          : el.classList.contains('due')
                            ? HUE
                            : REST,
                        hue: getComputedStyle(el).getPropertyValue('--hue'),
                      },
                    ]
                  : [];
              })
            : [],
          false,
        );
      },
    };
    return () => {
      cancelAnimationFrame(raf);
      show();
      probe.remove();
    };
  }, []);
  return { sheet, engine };
}
export type Engine = ReturnType<typeof useBars>['engine'];

/** The chart, and one line that says what it shows or what you are pointing at. */
export function Progress({
  view,
  items,
  courses,
  lessons,
  engine,
  dark,
  pick,
  onPick,
  onOpen,
  spots,
  desk,
  onDate,
  children,
}: {
  view: View;
  items: Item[];
  courses: Course[];
  lessons?: Lesson[];
  engine: Engine;
  dark: boolean;
  pick: number | null;
  onPick: (n: number | null) => void;
  onOpen: (key: string) => void;
  spots: RefObject<Spot[]>;
  desk: Desk;
  onDate: () => void;
  children: React.ReactNode;
}) {
  const field = useRef<HTMLDivElement>(null),
    [box, setBox] = useState<Box>(),
    sized = useRef<Box>(undefined),
    shade = useRef(dark);
  const measure = useCallback(() => {
    const r = field.current!.getBoundingClientRect();
    setBox((b) =>
      b && b.x === r.x && b.y === r.y && b.w === r.width && b.h === r.height
        ? b
        : { x: r.x, y: r.y, w: r.width, h: r.height },
    );
  }, []);
  useLayoutEffect(() => {
    measure();
    const o = new ResizeObserver(measure);
    o.observe(field.current!);
    addEventListener('resize', measure);
    return () => {
      o.disconnect();
      removeEventListener('resize', measure);
    };
  }, [measure]);
  const p = box && plan(view, items, courses, lessons, box.w, box.h, onOpen, desk),
    at = pick === null ? undefined : p?.spots[pick];
  spots.current = p?.spots ?? [];
  useLayoutEffect(() => {
    if (!p || !box) return;
    const jump = (!!sized.current && sized.current !== box) || shade.current !== dark;
    sized.current = box;
    shade.current = dark;
    engine.current?.set(
      p.marks.map((k) => ({
        ...k,
        x: k.x + box.x,
        y: k.y + box.y,
        dim: !!at && view !== 'date' && view !== 'cover' && !at.keys.has(k.k),
      })),
      jump,
    );
  });
  const hit = (e: { clientX: number; clientY: number }) => {
    const x = e.clientX - box!.x,
      y = e.clientY - box!.y,
      i = p!.spots.findIndex((s) => x >= s.x && x < s.x + s.w && y >= s.y && y < s.y + s.h);
    return i < 0 ? null : i;
  };
  return (
    <>
      <div
        ref={field}
        className="field"
        data-open={at?.open ? '' : undefined}
        onPointerMove={(e) => {
          const n = hit(e);
          if (n !== pick) onPick(n);
        }}
        onPointerLeave={() => onPick(null)}
        onClick={(e) => {
          const n = hit(e);
          if (n !== null) p!.spots[n]!.open?.(e.shiftKey);
        }}
      >
        {view === 'date' && at && (
          <i
            className="ring"
            style={{ left: at.x, top: at.y, width: at.w - 3, height: at.h - 3 }}
          />
        )}
        {p?.labels.map((l) => {
          const style = {
              left: l.x,
              top: l.y,
              width: l.w,
              textAlign: l.align,
              color: l.tint ?? (l.strong ? 'var(--text)' : undefined),
            },
            key = l.id ?? `${view}${l.text}${l.x}${l.y}`;
          return l.on === undefined ? (
            <span key={key} style={style}>
              {l.text}
            </span>
          ) : (
            <button
              key={key}
              data-press="none"
              aria-pressed={l.on}
              data-on={at?.id === l.id || undefined}
              style={style}
              onFocus={(e) => {
                if (e.currentTarget.matches(':focus-visible'))
                  onPick(p.spots.findIndex((x) => x.id === l.id));
              }}
              onClick={(e) => {
                e.stopPropagation();
                desk.toggle(l.id!, e.shiftKey);
              }}
            >
              {l.text}
            </button>
          );
        })}
      </div>
      <div className="say" role="status">
        <h2>
          {view === 'cover' &&
          desk.exam &&
          items.some((x) => desk.exam!.lessons.includes(lessonOf(x.k))) ? (
            <>
              {p?.name.split(' ')[0]} {desk.exam.date ? 'on' : 'with'}{' '}
              <button className="when" onClick={onDate}>
                {desk.exam.date ? say(desk.exam.date) : 'no date'}
              </button>
            </>
          ) : (
            (at?.name ?? p?.name)
          )}
        </h2>
        <p>{at?.detail ?? p?.detail}</p>
      </div>
      {children}
    </>
  );
}
