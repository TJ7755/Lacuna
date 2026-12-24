import type { Card, Course, CourseAssessment, Lesson, LessonCardLink } from '@lacuna/core/db/types';
import type { Concept } from '@lacuna/core/questions/types';
import {
  isUpcomingExamDate,
  makeExamDateContext,
  resolveCardExamDates,
} from '@lacuna/core/fsrs/examDate';
import { availableCards, dueReviewPool } from '@lacuna/core/fsrs/eligibility';
import { rAtExam } from '@lacuna/core/fsrs/forwardSim';
import { modelOf } from '@lacuna/core/fsrs/fsrs';
import { cardReviewTimestamps, type ReviewActivity } from '@lacuna/core/fsrs/heatmap';
import { startOfDay } from '@lacuna/core/utils/datetime';

export type BarState = 'rest' | 'due' | 'done';

/** One card, drawn as one bar. */
export interface CourseBar {
  cardId: string;
  /** Predicted recall on the day it is needed: the exam, or now without one. */
  recall: number;
  state: BarState;
  /** Due, and picked out from choices but not yet recalled. */
  picked?: boolean;
}

export interface CourseBarSources {
  lessons: Lesson[];
  assessments: CourseAssessment[];
  links?: LessonCardLink[];
  concepts?: readonly Concept[];
  activity?: ReviewActivity;
}

/**
 * Cards already met, strongest first, with today's work at the end. Due cards sit weakest
 * last because the weakest is usually asked first, so finished ones gather from the right.
 */
export function courseBars(
  course: Course,
  courseCards: Card[],
  { lessons, assessments, links = [], concepts = [], activity }: CourseBarSources,
  now: number,
): CourseBar[] {
  const due = new Set(dueReviewPool(courseCards, course, now).map((card) => card.id));
  const met = availableCards(courseCards, now).filter(
    (card) => card.state !== 0 || due.has(card.id),
  );
  if (!met.length) return [];
  const model = modelOf(course.fsrsParameters);
  const context = makeExamDateContext(course, lessons, assessments, links, concepts);
  const dates = resolveCardExamDates(met, context, now);
  const today = startOfDay(now, course.timeZone);
  const rows = met.map((card, index) => {
    const date = dates[index];
    const needed = isUpcomingExamDate(date, now) ? date : now;
    const timestamps = cardReviewTimestamps(card, activity);
    let last = 0;
    for (let i = timestamps.length - 1; i >= 0; i -= 1) {
      const time = timestamps[i];
      if (time <= now && time > last) last = time;
    }
    const state: BarState = due.has(card.id) ? 'due' : last >= today ? 'done' : 'rest';
    return { cardId: card.id, recall: rAtExam(card, needed, now, model) ?? 0, state, last };
  });
  const place = { rest: 0, due: 1, done: 2 };
  return rows
    .sort(
      (a, b) =>
        place[a.state] - place[b.state] ||
        (a.state === 'done' ? b.last - a.last : b.recall - a.recall) ||
        (a.cardId < b.cardId ? -1 : 1),
    )
    .map(({ cardId, recall, state }) => ({ cardId, recall, state }));
}

/** Bars keep their places for the day, so an answer changes a bar without moving the rest. */
export function keepPlaces(previous: readonly string[], next: CourseBar[]): CourseBar[] {
  if (!previous.length) return next;
  const byId = new Map<string, CourseBar>();
  for (let i = 0; i < next.length; i += 1) byId.set(next[i].cardId, next[i]);
  const kept: CourseBar[] = [];
  for (let i = 0; i < previous.length; i += 1) {
    const id = previous[i];
    const bar = byId.get(id);
    if (bar) {
      byId.delete(id);
      kept.push(bar);
    }
  }
  for (const bar of byId.values()) kept.push(bar);
  return kept;
}

/** A drawn bar. Past the limit one bar stands for several neighbouring cards. */
export interface DrawnBar {
  cardIds: string[];
  recall: number;
  state: BarState;
  picked?: boolean;
}

function merge(bars: CourseBar[], count: number): DrawnBar[] {
  if (bars.length <= count) {
    return bars.map(({ cardId, ...bar }) => ({ cardIds: [cardId], ...bar }));
  }
  return Array.from({ length: count }, (_, index) => {
    const group = bars.slice(
      Math.floor((index * bars.length) / count),
      Math.floor(((index + 1) * bars.length) / count),
    );
    return {
      cardIds: group.map((bar) => bar.cardId),
      recall: group.reduce((sum, bar) => sum + bar.recall, 0) / group.length,
      state: group.some((bar) => bar.state === 'due')
        ? 'due'
        : group.some((bar) => bar.state === 'done')
          ? 'done'
          : 'rest',
      picked: group.every((bar) => bar.picked || bar.state !== 'due'),
    };
  });
}

/** Keep bars wide enough to see. Today's cards stay single for as long as they fit in half. */
export function fitBars(bars: CourseBar[], limit: number): DrawnBar[] {
  if (bars.length <= limit) return merge(bars, limit);
  const first = bars.findIndex((bar) => bar.state !== 'rest');
  const today = first === -1 ? [] : bars.slice(first);
  if (!today.length) return merge(bars, limit);
  const room = Math.min(today.length, Math.max(1, Math.floor(limit / 2)));
  return [...merge(bars.slice(0, first), limit - room), ...merge(today, room)];
}
