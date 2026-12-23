// What a Progress chart is made of, and the few sums every arrangement of it shares.
import type { ProgressCard, ProgressDay, ProgressExam } from '../../course/progressCards';

export type ProgressView = 'groups' | 'topics' | 'exams' | 'weakest' | 'coming' | 'month' | 'date';

export interface ProgressCourse {
  id: string;
  name: string;
  hue: string;
  lessons: { id: string; name: string }[];
  cards: ProgressCard[];
  exams: ProgressExam[];
}

/** Part of a course's specification. */
export interface ProgressTopic {
  id: string;
  name: string;
  /** Every card on it or on any of its parts, learnt or not. */
  cards: ReadonlySet<string>;
  /** Its latest exam questions lost marks. */
  dropped: boolean;
  children: ProgressTopic[];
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
  /** The last three are the days of a calendar: another exam that day, a free one, a weekend. */
  tone: 'due' | 'done' | 'rest' | 'busy' | 'day' | 'weekend';
  hue: string;
  /** Lies behind another bar, so it must not show through when dimmed. */
  under?: boolean;
}
/** Somewhere to point: what it says, the bars it is about and where it leads. */
export interface Spot extends Box {
  name: string;
  detail: string;
  /** Left out where pointing dims nothing. */
  keys?: ReadonlySet<string>;
  to?: string;
  /** A lesson that choosing this puts in the exam or takes out. */
  lesson?: string;
  /** A topic whose parts this shows. */
  topic?: string;
  /** A day that choosing this makes the exam's date. */
  day?: string;
}
export interface Label {
  text: string;
  x: number;
  y: number;
  w: number;
  align?: 'center' | 'right';
  strong?: boolean;
  /** Makes the label a switch for this lesson, on while it is in the exam. */
  lesson?: string;
  on?: boolean;
  /** A number on the chosen day's bar, or on a day that has gone. */
  tint?: 'chosen' | 'gone';
}
export interface Plan {
  marks: Mark[];
  spots: Spot[];
  labels: Label[];
  name: string;
  detail: string;
  /** The least height this needs, where that is more than it was given. */
  tall?: number;
}
/** The exam the chart is about. */
export interface PlanExam {
  /** Its lessons can be chosen here. */
  editable: boolean;
  lessons: ReadonlySet<string>;
  /** The cards those lessons put in it, less any left out. */
  cards: ReadonlySet<string>;
  date?: number;
  timeZone?: string;
  /** Every learnt card of the course, measured on the exam's date. */
  measured: ProgressCard[];
}
/** Topics side by side, or the parts of one. */
interface PlanTopics {
  parts: readonly ProgressTopic[];
  of?: ProgressTopic;
  /** Where a topic without parts is studied. */
  study?: (topic: ProgressTopic) => string;
}
/** A calendar to choose the exam's date from. Days are written YYYY-MM-DD in the exam's zone. */
export interface PlanDates {
  /** Months after this one at which the calendar opens. */
  from: number;
  today: string;
  chosen?: string;
  /** Exams already on a day. */
  taken: ReadonlyMap<string, readonly { name: string; hue: string }[]>;
  /** Predicted recall of the exam's cards on a day, once it has any. */
  recallOn: (day: string) => number | undefined;
}
export interface PlanInput {
  view: ProgressView;
  courses: ProgressCourse[];
  /** One course fills the chart; otherwise each course is a row. */
  single: boolean;
  /** Only read by the past-month view. */
  past?: ProgressDay[];
  exam?: PlanExam;
  topics?: PlanTopics;
  dates?: PlanDates;
  secondsPerCard: number;
  now: number;
  w: number;
  h: number;
}

export type Item = ProgressCard & { hue: string; course: string };

export const DAY = 86_400_000;
/** Up to this many lessons are always named. */
export const FEW = 10;
/** The height under the bars that their labels take. */
export const LABELS = 30;

export const percent = (value: number) => `${Math.round(value * 100)}%`;
export const mean = (values: readonly number[]) =>
  values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);
export const recallOf = (items: readonly ProgressCard[]) => mean(items.map((item) => item.recall));
export const keysOf = (items: readonly ProgressCard[]) => new Set(items.map((item) => item.id));
export const dateText = (ms: number, options: Intl.DateTimeFormatOptions, timeZone?: string) =>
  new Date(ms).toLocaleDateString('en-GB', { ...options, ...(timeZone ? { timeZone } : {}) });
export const SHORT = { day: 'numeric', month: 'short' } as const;
export const LONG = { weekday: 'long', day: 'numeric', month: 'long' } as const;

export const toneOf = (item: ProgressCard) => (item.due ? 'due' : item.done ? 'done' : 'rest');
/** Bars slope from the best remembered down to the least, as they do everywhere else. */
export const strongest = (items: readonly Item[]) =>
  [...items].sort((a, b) => b.recall - a.recall || (a.id < b.id ? -1 : 1));
/** The space between bars closes as they thin, so a large course keeps its colour. */
export const apart = (pitch: number) => (pitch > 5 ? 2 : pitch > 2.5 ? 1 : 0);
