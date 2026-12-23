// Two more arrangements of the bars on Progress, for setting up an exam: its lessons standing apart
// from the rest, and a calendar made of the same bars.
import {
  apart,
  dateText,
  FEW,
  LONG,
  percent,
  recallOf,
  SHORT,
  strongest,
  toneOf,
  type Item,
  type Label,
  type Mark,
  type Plan,
  type PlanInput,
  type ProgressCourse,
  type Spot,
} from './chart';
import { dayText, daysBetween, monthsFrom } from './days';

/** The gap between lessons, and the least width of one with no bars yet. */
const SPACE = 18;
const LEAST = 90;
/** Where the lessons left out wait, under those in the exam. */
const SHELF = 84;
/** A lesson's name needs this much width to be read in the grid. */
const READABLE = 110;
const CELL = 34;

interface Group {
  id: string;
  name: string;
  items: Item[];
  inside: boolean;
}

/** An exam's lessons stand in the chart and the rest wait below. Choosing one moves it across. */
export function coverPlan(course: ProgressCourse, input: PlanInput): Plan {
  const exam = input.exam!;

  const byLesson = new Map<string, Item[]>(course.lessons.map((lesson) => [lesson.id, []]));
  const linked: Item[] = [];
  for (const card of exam.measured) {
    const item = { ...card, hue: course.hue, course: course.name };
    const home = byLesson.get(card.lessonId ?? '');
    if (home && exam.lessons.has(card.lessonId!)) {
      if (exam.cards.has(card.id)) home.push(item);
    } else if (exam.cards.has(card.id)) linked.push(item);
    else home?.push(item);
  }
  const groups: Group[] = course.lessons.map((lesson) => ({
    ...lesson,
    items: byLesson.get(lesson.id)!,
    inside: exam.lessons.has(lesson.id),
  }));
  // A card can also be in the exam through a lesson that borrows it.
  if (linked.length) groups.push({ id: '', name: 'Other cards', items: linked, inside: true });
  const mine = groups.flatMap((group) => (group.inside ? group.items : []));
  const says = {
    name: mine.length
      ? `${percent(recallOf(mine))} ${exam.date === undefined ? 'now' : `on ${dateText(exam.date, SHORT, exam.timeZone)}`}`
      : exam.date === undefined
        ? 'No date yet'
        : dateText(exam.date, LONG, exam.timeZone),
    detail: !mine.length
      ? 'No cards learnt for this exam'
      : exam.date === undefined
        ? 'What you remember'
        : 'If you stopped revising today',
  };
  const place = course.lessons.length > FEW ? inGrid(groups, input) : inRows(groups, input);
  const last = groups.filter((group) => group.inside && group.id).length === 1;
  const spots = place.spots.map((spot, index): Spot => {
    const { id, name, items, inside } = groups[index];
    const recall = items.length ? percent(recallOf(items)) : 'not learnt yet';
    return {
      ...spot,
      // The figure stays while pointing, so choosing a lesson shows what it does to it.
      name: says.name,
      detail: `${name}, ${recall}${
        !id
          ? ''
          : inside && last
            ? '. Add at least one lesson'
            : `. ${inside ? 'Remove' : 'Add'} lesson`
      }`,
      ...(id ? { lesson: id } : {}),
    };
  });
  const labels = place.labels.map((label, index): Label => {
    const { id, name, inside } = groups[index];
    return { ...label, text: name, ...(id ? { lesson: id, on: inside } : {}) };
  });
  return { ...says, ...place, spots, labels };
}

interface Placed {
  marks: Mark[];
  /** One for each group, in the same order. */
  spots: Pick<Spot, 'x' | 'y' | 'w' | 'h'>[];
  labels: Pick<Label, 'x' | 'y' | 'w'>[];
  tall?: number;
}

function bars(
  { items, inside }: Group,
  { x, base, step, tall }: { x: number; base: number; step: number; tall: number },
  flat = false,
): Mark[] {
  return strongest(items).map((item, index) => {
    const h = flat && !inside ? 2 : Math.max(2, tall * item.recall);
    return {
      key: item.id,
      x: x + index * step,
      y: base - h,
      w: step - apart(step),
      h,
      tone: inside ? toneOf(item) : 'rest',
      hue: item.hue,
    };
  });
}

function inRows(groups: Group[], { w, h }: PlanInput): Placed {
  const inside = groups.filter((group) => group.inside);
  const outside = groups.length - inside.length;
  const foot = h - 34 - (outside ? SHELF : 0);
  const count = inside.reduce((sum, group) => sum + group.items.length, 0);
  const bare = inside.filter((group) => !group.items.length).length;
  const space = Math.min(SPACE, (w * 0.25) / Math.max(1, inside.length - 1));
  const least = bare ? Math.min(LEAST, (w * 0.5) / bare) : 0;
  const pitch = Math.min(
    26,
    (w - space * Math.max(0, inside.length - 1) - least * bare) / Math.max(1, count),
  );
  const column = w / Math.max(1, outside);
  const placed: Placed = { marks: [], spots: [], labels: [] };
  let x = 0;
  let shelf = 0;
  // Spots stay in lesson order, so the one being pointed at keeps its place when it moves.
  for (const group of groups) {
    const { items } = group;
    if (group.inside) {
      const wide = items.length ? items.length * pitch : least;
      placed.marks.push(...bars(group, { x, base: foot, step: pitch, tall: foot }));
      placed.labels.push({ x, y: foot + 6, w: wide });
      placed.spots.push({ x: x - space / 2, y: 0, w: wide + space, h: foot + 32 });
      x += wide + space;
    } else {
      const wide = column - Math.min(SPACE, column * 0.2);
      const step = Math.min(9, wide / Math.max(1, items.length));
      placed.marks.push(...bars(group, { x: shelf, base: h - 34, step, tall: 32 }));
      placed.labels.push({ x: shelf, y: h - 28, w: wide });
      placed.spots.push({ x: shelf - 6, y: foot + 34, w: column, h: SHELF });
      shelf += column;
    }
  }
  return placed;
}

/** Too many to stand side by side. Each keeps its place, and its bars stand up when it is in. */
function inGrid(groups: Group[], { w, h: given }: PlanInput): Placed {
  const between = 24;
  const most = Math.max(1, Math.floor((w + between) / (READABLE + between)));
  const tallest = Math.ceil(groups.length / most) * CELL;
  const h = Math.max(given, tallest);
  const rows = Math.min(
    Math.floor(h / CELL),
    Math.max(7, Math.ceil(groups.length / Math.min(5, most))),
  );
  const columns = Math.ceil(groups.length / rows);
  const wide = (w - between * (columns - 1)) / columns;
  const cell = Math.min(64, h / rows);
  const tall = Math.max(6, cell - 32);
  const step = Math.min(10, wide / Math.max(1, ...groups.map((group) => group.items.length)));
  const placed: Placed = { marks: [], spots: [], labels: [], tall: tallest };
  groups.forEach((group, index) => {
    const x = Math.floor(index / rows) * (wide + between);
    const top = (index % rows) * cell;
    const base = top + tall;
    placed.marks.push(...bars(group, { x, base, step, tall }, true));
    placed.labels.push({ x, y: base + 2, w: wide });
    placed.spots.push({ x: x - between / 2, y: top, w: wide + between, h: cell });
  });
  return placed;
}

/** How many months fit side by side, and one above another. */
const monthsAcross = (w: number) => (w < 520 ? 1 : 3);
const monthsDown = (w: number, h: number) => (monthsAcross(w) === 3 && h >= 330 ? 2 : 1);
/** Months to move on by, so a row of them is new each time. */
export const monthStep = monthsAcross;

/** The same bars as days, to choose a date from. */
export function calendarPlan(items: readonly Item[], { dates, courses, w, h }: PlanInput): Plan {
  if (!dates) return { marks: [], spots: [], labels: [], name: '', detail: '' };
  const across = monthsAcross(w);
  const down = monthsDown(w, h);
  const { today, chosen, taken, recallOn } = dates;
  const between = 32;
  const column = (w - between * (across - 1)) / across;
  const cellWide = column / 7;
  const head = 26;
  const block = (h - 14 * (down - 1)) / down;
  const cellTall = (block - head) / 6;
  const plan: Pick<Plan, 'marks' | 'spots' | 'labels'> = { marks: [], spots: [], labels: [] };
  const says = (day: string) => {
    const recall = recallOn(day);
    const date = dayText(day, LONG);
    return recall === undefined ? date : `${percent(recall)} on ${date}`;
  };
  let next = 0;
  monthsFrom(today, dates.from, across * down).forEach((month, index) => {
    const left = (index % across) * (column + between);
    const top = Math.floor(index / across) * (block + 14);
    plan.labels.push({ text: month.name, x: left, y: top, w: column, strong: true });
    month.days.forEach((day, position) => {
      const at = month.shift + position;
      const x = left + (at % 7) * cellWide;
      const y = top + head + Math.floor(at / 7) * cellTall;
      const gone = day < today;
      const others = taken.get(day);
      plan.labels.push({
        text: String(position + 1),
        x,
        y: y + (cellTall - 3) / 2 - 10,
        w: cellWide - 3,
        align: 'center',
        ...(day === chosen
          ? { tint: 'chosen' as const }
          : gone
            ? { tint: 'gone' as const }
            : { strong: true }),
      });
      if (gone) return;
      const key = items[next]?.id ?? `spare-${next}`;
      next++;
      plan.marks.push({
        key,
        x,
        y,
        w: cellWide - 3,
        h: cellTall - 3,
        tone: day === chosen ? 'due' : others ? 'busy' : at % 7 > 4 ? 'weekend' : 'day',
        hue: day === chosen || !others ? courses[0].hue : others[0].hue,
      });
      const away = daysBetween(today, day);
      plan.spots.push({
        x,
        y,
        w: cellWide,
        h: cellTall,
        // Worked out only for the day being pointed at: it asks every card.
        get name() {
          return says(day);
        },
        detail: `${away === 0 ? 'Today' : away === 1 ? 'Tomorrow' : `${away} days away`}${
          others ? `. Same day as ${others.map((other) => other.name).join(', ')}` : ''
        }`,
        day,
      });
    });
  });
  return {
    ...plan,
    name: chosen ? says(chosen) : 'Choose a date',
    detail: chosen && recallOn(chosen) !== undefined ? 'If you stopped revising today' : '',
  };
}
