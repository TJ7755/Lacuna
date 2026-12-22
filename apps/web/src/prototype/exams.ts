// PROTOTYPE, throwaway. A course can have several exams, each covering some of its lessons. A card aims at the nearest one that covers it.
import { COURSES } from './data';
import { LESSONS, type Lesson } from './lessons';

/** `date` is empty until one is chosen. */
export interface Exam {
  id: string;
  c: string;
  name: string;
  date: string;
  lessons: string[];
}
const noon = (iso: string) => new Date(`${iso}T12:00`);
export const isoOf = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const after = (iso: string, days: number) => {
  const d = noon(iso);
  d.setDate(d.getDate() + days);
  return isoOf(d);
};
/** How many days on from the real one the prototype is pretending to be. */
export const clock = { day: 0 };
export const today = () => after(isoOf(new Date()), clock.day);
export const daysTo = (iso: string) =>
  iso ? Math.max(0, Math.round((noon(iso).getTime() - noon(today()).getTime()) / 864e5)) : 0;
export const say = (
  iso: string,
  how: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' },
) => noon(iso).toLocaleDateString('en-GB', how);
/** Sample exams fall on the same number of days from now whenever this is opened, but never at a weekend. */
const soon = (n: number) => {
  let d = after(today(), n);
  while ([0, 6].includes(noon(d).getDay())) d = after(d, 1);
  return d;
};
const some = (c: string, name: string, n: number, which?: number[]): Exam => ({
  id: `${c}${name}`,
  c,
  name,
  date: soon(n),
  lessons: LESSONS[c]!.filter((_, i) => !which || which.includes(i)).map((l) => l.id),
});
export const EXAMS: Exam[] = [
  some('rs', 'Paper 1', 23, [0, 1, 2]),
  some('rs', 'Paper 2', 34, [2, 3, 4, 5]),
  some('hi', 'Paper 1', 28, [0, 1, 2]),
  some('ch', 'Paper 1', 30),
  some('ma', 'Paper 1', 35),
];

/** Nearest first, and undated last. */
export const inOrder = (list: Exam[]) =>
  [...list].sort((a, b) => (a.date || '9').localeCompare(b.date || '9'));
/** An exam that has been sat no longer counts, so its cards move on to the next. */
export const ahead = (e: Exam) => !e.date || e.date >= today();
export const nearest = (exams: Exam[], lesson: string) =>
  inOrder(exams.filter((e) => ahead(e) && e.lessons.includes(lesson)))[0];
let found: Map<string, Lesson> | undefined;
/** Lessons are rewritten in place, and cards move between them, so this is worked out again after each change. */
export const relate = () => {
  found = undefined;
};
export const holder = (k: string) =>
  (found ??= new Map(
    Object.entries(LESSONS).flatMap(([c, list]) =>
      list.flatMap((l) => l.at.map((i) => [`${c}:${i}`, l] as const)),
    ),
  )).get(k);
export const lessonOf = (k: string) => holder(k)?.id ?? '';

/** The sample's recall was written for one day per course, and people have not reviewed for a while before today. */
const WRITTEN = Object.fromEntries(
    COURSES.map((c) => [c.id, daysTo(inOrder(EXAMS.filter((e) => e.c === c.id))[0]?.date ?? '')]),
  ),
  SINCE = 10;
/** Recall after some more days without a review, along the scheduler's own forgetting curve. */
export const recallIn = (c: string, raw: number, days: number) =>
  (1 + ((raw ** -2 - 1) * (days + SINCE + clock.day)) / ((WRITTEN[c] ?? 0) + SINCE)) ** -0.5;

/** The days on show when choosing a date: six months, or three in a short window. */
export function months(page: number, height: number) {
  const now = noon(today());
  return Array.from({ length: height < 330 ? 3 : 6 }, (_, i) => {
    const first = new Date(now.getFullYear(), now.getMonth() + page + i, 1, 12),
      size = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    return {
      name: first.toLocaleDateString('en-GB', { month: 'long' }),
      shift: (first.getDay() + 6) % 7,
      days: Array.from({ length: size }, (_, d) => after(isoOf(first), d)),
    };
  });
}
export const daysShown = (page: number, height: number) =>
  months(page, height)
    .flatMap((x) => x.days)
    .filter((d) => d >= today());
