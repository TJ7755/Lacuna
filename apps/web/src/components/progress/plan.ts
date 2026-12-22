// Progress has one bar per learnt card. Each question about them is another way of arranging the
// same bars, so the bars can move from one answer to the next. Nothing here touches the page.
import type { ProgressCard, ProgressDay, ProgressExam } from '../../course/progressCards';
import { countOf } from '../../utils/plural';

export type ProgressView = 'groups' | 'exams' | 'weakest' | 'coming' | 'month';

export interface ProgressCourse {
  id: string;
  name: string;
  hue: string;
  lessons: { id: string; name: string }[];
  cards: ProgressCard[];
  exams: ProgressExam[];
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** One bar. `key` is the card it stands for, so it is the same bar in every arrangement. */
export interface Mark extends Box {
  key: string;
  tone: 'due' | 'done' | 'rest';
  hue: string;
  /** Lies behind another bar, so it must not show through when dimmed. */
  under?: boolean;
}
/** Somewhere to point: what it says, the bars it is about and where it leads. */
interface Spot extends Box {
  name: string;
  detail: string;
  keys: ReadonlySet<string>;
  to?: string;
}
interface Label {
  text: string;
  x: number;
  y: number;
  w: number;
  align?: 'center' | 'right';
  strong?: boolean;
}
export interface Plan {
  marks: Mark[];
  spots: Spot[];
  labels: Label[];
  name: string;
  detail: string;
}
export interface PlanInput {
  view: ProgressView;
  courses: ProgressCourse[];
  /** One course fills the chart; otherwise each course is a row. */
  single: boolean;
  /** Only read by the past-month view. */
  past?: ProgressDay[];
  secondsPerCard: number;
  now: number;
  w: number;
  h: number;
}

type Item = ProgressCard & { hue: string; course: string };

const DAY = 86_400_000;
export const WEAK = 10;
/** A name with less room than this says nothing; the line below names what is pointed at. */
const ROOM = 48;
/** Up to this many lessons are always named. */
const FEW = 10;
/** The height under the bars that their labels take. */
const LABELS = 30;

const percent = (value: number) => `${Math.round(value * 100)}%`;
const mean = (values: readonly number[]) =>
  values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);
const recallOf = (items: readonly ProgressCard[]) => mean(items.map((item) => item.recall));
const keysOf = (items: readonly ProgressCard[]) => new Set(items.map((item) => item.id));
const dateText = (ms: number, options: Intl.DateTimeFormatOptions, timeZone?: string) =>
  new Date(ms).toLocaleDateString('en-GB', { ...options, ...(timeZone ? { timeZone } : {}) });
const SHORT = { day: 'numeric', month: 'short' } as const;
const LONG = { weekday: 'long', day: 'numeric', month: 'long' } as const;

/** Several dates can sit behind one figure, so a date is named only when there is one. */
function when(items: readonly ProgressCard[]): string {
  // Writing out a date is slow, and thousands of cards share a handful of them.
  const targets = new Set(items.map((item) => item.target));
  const days = new Set([...targets].map((target) => (target ? dateText(target, SHORT) : '')));
  const [only] = days;
  return days.size > 1 ? 'by exam day' : only ? `on ${only}` : 'now';
}

const toneOf = (item: ProgressCard) => (item.due ? 'due' : item.done ? 'done' : 'rest');
/** The space between bars closes as they thin, so a large course keeps its colour. */
const apart = (pitch: number) => (pitch > 5 ? 2 : pitch > 2.5 ? 1 : 0);

export const weakest = <T extends ProgressCard>(cards: readonly T[]): T[] =>
  [...cards].sort((a, b) => a.recall - b.recall || (a.id < b.id ? -1 : 1));

/** Bars side by side, rising from `base`. */
function row(
  items: readonly Item[],
  { x, base, pitch, tall }: { x: number; base: number; pitch: number; tall: number },
  recall = (item: Item) => item.recall,
  tone: (item: Item, index: number) => Mark['tone'] = toneOf,
): Mark[] {
  return items.map((item, index) => {
    const h = tall * recall(item);
    return {
      key: item.id,
      x: x + index * pitch,
      y: base - h,
      w: pitch - apart(pitch),
      h,
      tone: tone(item, index),
      hue: item.hue,
    };
  });
}

/** Where a row of the every-course chart keeps its name, bars and figure. */
function rowFrame(w: number, h: number, count: number, most: number) {
  const from = w < 520 ? 118 : 176;
  const height = Math.min(most, h / Math.max(1, count));
  return { from, wide: w - from - 56, height, tall: Math.max(6, Math.min(height - 10, 44)) };
}

function weakestPlan(items: Item[], { single, w, h }: PlanInput): Plan {
  // Only as many as can be told apart; the stronger cards step aside.
  const list = weakest(items).slice(0, Math.max(1, Math.floor(w / 6)));
  const pitch = Math.min(26, w / list.length);
  return {
    marks: row(list, { x: 0, base: h - LABELS, pitch, tall: h - LABELS }, undefined, (_, index) =>
      index < WEAK ? 'due' : 'rest',
    ),
    spots: list.map((item, index) => ({
      x: index * pitch,
      y: 0,
      w: pitch,
      h,
      name: item.front,
      detail: `${percent(item.recall)}${single ? '' : `, ${item.course}`}`,
      keys: new Set([item.id]),
    })),
    labels: [],
    name: `${percent(recallOf(list.slice(0, WEAK)))} for the weakest ${Math.min(WEAK, list.length)}`,
    detail: `${percent(recallOf(items))} for all ${items.length.toLocaleString('en-GB')}`,
  };
}

function comingPlan(items: Item[], { secondsPerCard, now, w, h }: PlanInput): Plan {
  const foot = h - LABELS;
  const gap = w < 520 ? 3 : 6;
  const col = (w - gap * 13) / 14;
  const days = Array.from({ length: 14 }, () => [] as Item[]);
  for (const item of items) days[Math.min(13, item.days)].push(item);
  const pitch = Math.min(16, foot / Math.max(1, ...days.map((day) => day.length)));
  const space = pitch > 7 ? 2 : pitch > 3 ? 1 : 0;
  const week = days.slice(0, 7).reduce((sum, day) => sum + day.length, 0);
  const time = (count: number) => {
    const minutes = Math.max(1, Math.round((count * secondsPerCard) / 60));
    return !count
      ? 'Nothing due'
      : minutes < 90
        ? `About ${minutes} min`
        : `About ${Math.round(minutes / 60)} hours`;
  };
  const on = (index: number, options: Intl.DateTimeFormatOptions) =>
    dateText(now + index * DAY, options);
  return {
    marks: days.flatMap((day, column) =>
      day.map((item, index) => ({
        key: item.id,
        x: column * (col + gap),
        y: foot - (index + 1) * pitch,
        w: col,
        h: pitch - space,
        tone: column ? ('rest' as const) : ('due' as const),
        hue: item.hue,
      })),
    ),
    spots: days.map((day, index) => ({
      x: index * (col + gap) - gap / 2,
      y: 0,
      w: col + gap,
      h,
      name: index === 0 ? 'Today' : index === 13 ? 'Later' : on(index, LONG),
      detail: day.length ? `${countOf(day.length, 'card')}. ${time(day.length)}` : 'Nothing due',
      keys: keysOf(day),
    })),
    // Fourteen names need a wide chart; a narrow one names its two ends.
    labels:
      col < 34
        ? [
            { text: 'Today', x: 0, y: foot + 8, w: 80, strong: true },
            { text: 'Later', x: w - 80, y: foot + 8, w: 80, align: 'right' },
          ]
        : days.map((_, index) => ({
            text: index === 0 ? 'Today' : index === 13 ? 'Later' : on(index, { weekday: 'short' }),
            x: index * (col + gap) - gap / 2,
            y: foot + 8,
            w: col + gap,
            align: 'center' as const,
            strong: index === 0,
          })),
    name: `${countOf(week, 'card')} this week`,
    detail: time(week),
  };
}

function monthPlan(items: Item[], { past = [], w, h }: PlanInput): Plan {
  const foot = h - LABELS;
  const count = past.length;
  if (!count) return { marks: [], spots: [], labels: [], name: '', detail: '' };
  const pitch = w / count;
  // Every card folds into a day, so the days are made of the same bars. A few are topped up.
  const total = Math.max(items.length, count);
  const keyAt = (index: number) => items[index]?.id ?? `spare-${index}`;
  const last = past.length - 1;
  return {
    marks: Array.from({ length: total }, (_, index) => {
      const day = index % count;
      const { recall, reviews } = past[day];
      const tall = Math.max(2, foot * recall);
      return {
        key: keyAt(index),
        x: day * pitch,
        y: foot - tall,
        w: pitch - (pitch > 14 ? 3 : 2),
        h: tall,
        tone: reviews ? 'done' : 'rest',
        hue: '',
        under: index >= count,
      };
    }),
    spots: past.map((day, index) => ({
      x: index * pitch,
      y: 0,
      w: pitch,
      h,
      name: percent(day.recall),
      detail: `${index === last ? 'Today' : dateText(day.day, LONG)}. ${
        day.reviews ? countOf(day.reviews, 'review') : 'No reviews'
      }`,
      keys: new Set(
        Array.from({ length: Math.ceil((total - index) / count) }, (_, n) =>
          keyAt(index + n * count),
        ),
      ),
    })),
    labels: [
      { text: dateText(past[0].day, SHORT), x: 0, y: foot + 8, w: 100 },
      { text: 'Today', x: w - 100, y: foot + 8, w: 97, align: 'right', strong: true },
    ],
    name: `${percent(past[0].recall)} to ${percent(past[last].recall)}`,
    detail: 'Over four weeks',
  };
}

interface Group {
  name: string;
  items: Item[];
  /** Named darker than the rest. */
  strong?: boolean;
  spot: Pick<Spot, 'name' | 'detail' | 'keys' | 'to'>;
}

/** One course's cards in groups, left to right, sharing one scale. */
function groupsPlan(
  groups: Group[],
  { w, h }: PlanInput,
  { widest, least }: { widest: number; least: number },
): Pick<Plan, 'marks' | 'spots' | 'labels'> {
  const foot = h - LABELS;
  const count = groups.reduce((sum, group) => sum + group.items.length, 0);
  const bare = groups.filter((group) => !group.items.length).length;
  const space = Math.min(widest, (w * 0.25) / Math.max(1, groups.length - 1));
  // A group with no bars of its own still needs room for its name.
  const empty = bare ? Math.min(least, (w * 0.5) / bare) : 0;
  const pitch = Math.min(26, (w - space * (groups.length - 1) - empty * bare) / Math.max(1, count));
  const marks: Mark[] = [];
  const spots: Spot[] = [];
  const labels: Label[] = [];
  let x = 0;
  for (const group of groups) {
    const wide = group.items.length ? group.items.length * pitch : empty;
    marks.push(...row(group.items, { x, base: foot, pitch, tall: foot }));
    spots.push({ x: x - space / 2, y: 0, w: wide + space, h, ...group.spot });
    if (wide >= ROOM || groups.length <= FEW)
      labels.push({
        text: group.name,
        x,
        y: foot + 8,
        w: wide + (wide < ROOM ? space - 4 : 0),
        strong: group.strong,
      });
    x += wide + space;
  }
  return { marks, spots, labels };
}

const examPath = (exam: ProgressExam) =>
  `/course/${exam.courseId}/analytics?assessment=${encodeURIComponent(exam.id)}`;

function lessonsPlan(items: Item[], course: ProgressCourse, input: PlanInput): Plan {
  const byLesson = new Map<string, Item[]>();
  const known = new Set(course.lessons.map((lesson) => lesson.id));
  for (const item of items) {
    const id = item.lessonId && known.has(item.lessonId) ? item.lessonId : '';
    const list = byLesson.get(id);
    if (list) list.push(item);
    else byLesson.set(id, [item]);
  }
  const groups = [...course.lessons, { id: '', name: 'Other cards' }].flatMap((lesson) => {
    const list = byLesson.get(lesson.id);
    if (!list) return [];
    return {
      name: lesson.name,
      items: list,
      spot: {
        name: lesson.name,
        detail: `${percent(recallOf(list))} ${when(list)}`,
        keys: keysOf(list),
        to: lesson.id ? `/course/${course.id}/lesson/${lesson.id}` : `/course/${course.id}/cards`,
      },
    };
  });
  return {
    ...groupsPlan(groups, input, { widest: 18, least: 0 }),
    name: `${percent(recallOf(items))} ${when(items)}`,
    detail: items.some((item) => item.target)
      ? 'If you stopped revising today'
      : 'What you remember',
  };
}

const NO_EXAMS = { marks: [], spots: [], labels: [], name: 'No exams yet' };

/** A course's exams side by side. A card in several sits with its nearest. */
function papersPlan(items: Item[], course: ProgressCourse, input: PlanInput): Plan {
  if (!course.exams.length)
    return {
      ...NO_EXAMS,
      detail: items.length ? `You remember ${percent(recallOf(items))} now` : '',
    };
  const taken = new Set<string>();
  const groups: Group[] = course.exams.map((exam) => {
    const mine = items.filter((item) => exam.recall.has(item.id) && !taken.has(item.id));
    for (const item of mine) taken.add(item.id);
    const recall = [...exam.recall.values()];
    return {
      name: exam.date ? `${exam.name}, ${dateText(exam.date, SHORT, exam.timeZone)}` : exam.name,
      strong: true,
      items: mine.map((item) => ({ ...item, recall: exam.recall.get(item.id) ?? item.recall })),
      spot: {
        name: recall.length ? `${percent(mean(recall))} in ${exam.name}` : exam.name,
        detail: exam.date ? dateText(exam.date, LONG, exam.timeZone) : 'No date yet',
        keys: new Set(exam.recall.keys()),
        to: examPath(exam),
      },
    };
  });
  const spare = items.filter((item) => !taken.has(item.id));
  if (spare.length)
    groups.push({
      name: 'No exam',
      items: spare,
      spot: {
        name: `${percent(recallOf(spare))} ${when(spare)}`,
        detail: `${countOf(spare.length, 'card')} not in an exam`,
        keys: keysOf(spare),
      },
    });
  const first = course.exams[0];
  const recall = [...first.recall.values()];
  return {
    ...groupsPlan(groups, input, { widest: 28, least: 120 }),
    name: recall.length
      ? `${percent(mean(recall))} for ${first.name}${
          first.date ? ` on ${dateText(first.date, SHORT, first.timeZone)}` : ''
        }`
      : first.name,
    detail: !recall.length
      ? 'No cards learnt for this exam'
      : first.date
        ? 'If you stopped revising today'
        : 'What you remember',
  };
}

/** Every course, nearest exam first. */
function coursesPlan(byCourse: Map<string, Item[]>, input: PlanInput): Plan {
  const next = (course: ProgressCourse) => course.exams[0]?.date ?? Number.MAX_VALUE;
  const { w, h } = input;
  const order = [...input.courses].sort(
    (a, b) => next(a) - next(b) || a.name.localeCompare(b.name),
  );
  const { from, wide, height, tall } = rowFrame(w, h, order.length, 96);
  const plan: Pick<Plan, 'marks' | 'spots' | 'labels'> = { marks: [], spots: [], labels: [] };
  // One scale for every row would leave a small course invisible beside a large one.
  order.forEach((course, index) => {
    const list = byCourse.get(course.id) ?? [];
    const base = (index + 1) * height - (height - tall) / 2;
    const pitch = Math.min(12, wide / Math.max(1, list.length));
    plan.marks.push(...row(list, { x: from, base, pitch, tall }));
    plan.spots.push({
      x: 0,
      y: index * height,
      w,
      h: height,
      name: course.name,
      detail: list.length ? `${percent(recallOf(list))} ${when(list)}` : 'No cards learnt yet',
      keys: keysOf(list),
      to: `/course/${course.id}/analytics`,
    });
    if (height < 20) return;
    plan.labels.push({ text: course.name, x: 0, y: base - 21, w: from - 14, strong: true });
    if (list.length)
      plan.labels.push({
        text: percent(recallOf(list)),
        x: w - 48,
        y: base - 21,
        w: 48,
        align: 'right',
      });
  });
  const items = [...byCourse.values()].flat();
  return {
    ...plan,
    name: `${percent(recallOf(items))} ${when(items)}`,
    detail: items.some((item) => item.target)
      ? 'If you stopped revising today'
      : 'What you remember',
  };
}

function everyExamPlan(byCourse: Map<string, Item[]>, input: PlanInput): Plan {
  const { w, h } = input;
  const all = input.courses
    .flatMap((course) => course.exams.map((exam) => ({ course, exam })))
    .sort((a, b) => (a.exam.date ?? Number.MAX_VALUE) - (b.exam.date ?? Number.MAX_VALUE));
  if (!all.length) return { ...NO_EXAMS, detail: 'Open a course to add one' };
  const list = all.slice(0, Math.max(1, Math.floor(h / 22)));
  const { from, wide, height, tall } = rowFrame(w, h, list.length, 76);
  const two = height >= 44;
  const taken = new Set<string>();
  const plan: Pick<Plan, 'marks' | 'spots' | 'labels'> = { marks: [], spots: [], labels: [] };
  list.forEach(({ course, exam }, index) => {
    const mine = (byCourse.get(course.id) ?? []).filter(
      (item) => exam.recall.has(item.id) && !taken.has(item.id),
    );
    for (const item of mine) taken.add(item.id);
    const recall = [...exam.recall.values()];
    const base = (index + 1) * height - (height - tall) / 2;
    const pitch = Math.min(12, wide / Math.max(1, mine.length));
    plan.marks.push(
      ...row(mine, { x: from, base, pitch, tall }, (item) => exam.recall.get(item.id) ?? 0),
    );
    plan.spots.push({
      x: 0,
      y: index * height,
      w,
      h: height,
      name: `${course.name}, ${exam.name}`,
      detail: `${recall.length ? percent(mean(recall)) : 'No cards learnt'}${
        exam.date ? ` on ${dateText(exam.date, LONG, exam.timeZone)}` : ', no date yet'
      }`,
      keys: new Set(exam.recall.keys()),
      to: examPath(exam),
    });
    plan.labels.push({
      text: course.name,
      x: 0,
      y: base - (two ? 40 : 21),
      w: from - 14,
      strong: true,
    });
    if (recall.length)
      plan.labels.push({
        text: percent(mean(recall)),
        x: w - 48,
        y: base - 21,
        w: 48,
        align: 'right',
      });
    if (two)
      plan.labels.push({
        text: `${exam.name}${exam.date ? `, ${dateText(exam.date, SHORT, exam.timeZone)}` : ''}`,
        x: 0,
        y: base - 20,
        w: from - 14,
      });
  });
  const dated = all.filter(({ exam }) => exam.date);
  return {
    ...plan,
    name: dated.length
      ? `${countOf(dated.length, 'exam')} from ${dateText(dated[0].exam.date!, SHORT, dated[0].exam.timeZone)}`
      : countOf(all.length, 'exam'),
    detail: dated.length ? 'If you stopped revising today' : 'No dates yet',
  };
}

export function planProgress(input: PlanInput): Plan {
  const byCourse = new Map<string, Item[]>(
    input.courses.map((course) => [
      course.id,
      course.cards.map((card) => ({ ...card, hue: course.hue, course: course.name })),
    ]),
  );
  const items = [...byCourse.values()].flat();
  const [course] = input.courses;
  if (input.view === 'exams')
    return input.single && course
      ? papersPlan(items, course, input)
      : everyExamPlan(byCourse, input);
  if (!items.length)
    return { marks: [], spots: [], labels: [], name: 'No cards learnt yet', detail: '' };
  if (input.view === 'weakest') return weakestPlan(items, input);
  if (input.view === 'coming') return comingPlan(items, input);
  if (input.view === 'month') return monthPlan(items, input);
  return input.single && course ? lessonsPlan(items, course, input) : coursesPlan(byCourse, input);
}
