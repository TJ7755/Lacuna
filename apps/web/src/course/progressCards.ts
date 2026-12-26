import type { ReviewHistoryEntry } from '@lacuna/core/db/reviewHistory';
import type { Card, Course, CourseAssessment, Lesson, LessonCardLink } from '@lacuna/core/db/types';
import { resolveAssessmentCoverage } from '@lacuna/core/course/assessmentCoverage';
import { courseLessonOrderPreference } from '@lacuna/core/course/lessonOrder';
import { examDayHistory } from '@lacuna/core/fsrs/courseForecast';
import { availableCards, dueReviewPool, examPracticePool } from '@lacuna/core/fsrs/eligibility';
import {
  isUpcomingExamDate,
  makeExamDateContext,
  resolveCardExamDates,
} from '@lacuna/core/fsrs/examDate';
import { clampResponseTimeSec } from '@lacuna/core/fsrs/grading';
import { rAtExam } from '@lacuna/core/fsrs/forwardSim';
import { modelOf } from '@lacuna/core/fsrs/fsrs';
import type { Concept } from '@lacuna/core/questions/types';
import { addDays, cardReviewTimestamps, type ReviewActivity } from '@lacuna/core/fsrs/heatmap';
import { startOfDay } from '@lacuna/core/utils/datetime';

const DAY = 86_400_000;
const PAST_DAYS = 28;

export interface ProgressSource {
  course: Course;
  lessons: Lesson[];
  cards: Card[];
  assessments: CourseAssessment[];
  links: LessonCardLink[];
  concepts: readonly Concept[];
  activity?: ReviewActivity;
}

/** A learnt card, drawn as one bar on the Progress chart. */
export interface ProgressCard {
  id: string;
  courseId: string;
  lessonId: string | null;
  front: string;
  /** Predicted recall on `target`, or now without one. */
  recall: number;
  /** The upcoming exam this card is measured at. */
  target?: number;
  due: boolean;
  /** Answered today. */
  done: boolean;
  /** Below its target for the upcoming exam, so it can be practised early. */
  practise: boolean;
  /** Whole days until it comes round again, from 0 for today. */
  days: number;
}

export interface ProgressExam {
  id: string;
  courseId: string;
  name: string;
  date?: number;
  timeZone?: string;
  /** Recall of every learnt card it covers, on its own date. */
  recall: Map<string, number>;
}

/** Learnt cards in teaching order. A chosen exam measures every card at its own date. */
export function progressCards(
  { course, lessons, cards, assessments, links, concepts, activity }: ProgressSource,
  now: number,
  target?: number,
): ProgressCard[] {
  const extensions = new Set(lessons.filter((row) => row.isExtension).map((row) => row.id));
  const counted = availableCards(cards, now).filter(
    (card) => !extensions.has(card.primaryLessonId ?? ''),
  );
  const due = new Set(dueReviewPool(counted, course, now).map((card) => card.id));
  const place = new Map(
    [...lessons].sort((a, b) => a.orderIndex - b.orderIndex).map((row, index) => [row.id, index]),
  );
  const at = (card: Card) => place.get(card.primaryLessonId ?? '') ?? place.size;
  const learnt = counted
    .filter((card) => card.state !== 0)
    .sort((a, b) => at(a) - at(b) || a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
  const context = makeExamDateContext(course, lessons, assessments, links, concepts);
  const practise = new Set(examPracticePool(learnt, course, context, now).map((card) => card.id));
  const dates = isUpcomingExamDate(target, now)
    ? learnt.map(() => target)
    : resolveCardExamDates(learnt, context, now);
  const model = modelOf(course.fsrsParameters);
  const today = startOfDay(now, course.timeZone);
  const dayCache = new Map<number, number>();
  const dayStartOf = (timestamp: number): number => {
    const bucket = Math.floor(timestamp / 900_000);
    const cached = dayCache.get(bucket);
    if (cached !== undefined) return cached;
    const value = startOfDay(timestamp, course.timeZone);
    dayCache.set(bucket, value);
    return value;
  };
  return learnt.map((card, index) => {
    const date = dates[index];
    const upcoming = isUpcomingExamDate(date, now) ? date : undefined;
    const isDue = due.has(card.id);
    const timestamps = cardReviewTimestamps(card, activity);
    let done = false;
    for (let i = timestamps.length - 1; i >= 0; i -= 1) {
      const time = timestamps[i];
      if (time >= today && time <= now) {
        done = true;
        break;
      }
    }
    return {
      id: card.id,
      courseId: course.id,
      lessonId: card.primaryLessonId ?? null,
      front: card.front,
      recall: rAtExam(card, upcoming ?? now, now, model) ?? 0,
      ...(upcoming === undefined ? {} : { target: upcoming }),
      due: isDue,
      done,
      practise: practise.has(card.id),
      days: isDue ? 0 : Math.max(0, Math.round((dayStartOf(card.due ?? now) - today) / DAY)),
    };
  });
}

/** Exams still to come, nearest first, then those without a date. */
export function progressExams(
  { course, lessons, cards, assessments, links, concepts }: ProgressSource,
  learnt: readonly ProgressCard[],
  now: number,
): ProgressExam[] {
  const ids = new Set(learnt.map((card) => card.id));
  const records = cards.filter((card) => ids.has(card.id));
  const model = modelOf(course.fsrsParameters);
  return assessments
    .filter(
      (exam) =>
        exam.courseId === course.id &&
        exam.schedulingMode !== 'steady' &&
        (exam.examDate === undefined || isUpcomingExamDate(exam.examDate, now)),
    )
    .sort(
      (a, b) =>
        (a.examDate ?? Number.MAX_VALUE) - (b.examDate ?? Number.MAX_VALUE) ||
        a.createdAt - b.createdAt,
    )
    .map((exam) => {
      const covered = resolveAssessmentCoverage(
        exam,
        lessons,
        records,
        links,
        courseLessonOrderPreference(course),
        { course, concepts },
      ).cards;
      const zone = exam.timeZone ?? course.timeZone;
      return {
        id: exam.id,
        courseId: course.id,
        name: exam.name,
        ...(exam.examDate === undefined ? {} : { date: exam.examDate }),
        ...(zone ? { timeZone: zone } : {}),
        recall: new Map(
          covered.map((card) => [card.id, rAtExam(card, exam.examDate ?? now, now, model) ?? 0]),
        ),
      };
    });
}

export interface ProgressDay {
  /** Local midnight. */
  day: number;
  /** Average recall of today's learnt cards as it stood that day; a card not yet learnt counts as 0. */
  recall: number;
  reviews: number;
  /** Time spent on them. */
  seconds: number;
}

/** The past four weeks, oldest first, across one course or several. */
export function progressPast(
  sources: readonly { source: ProgressSource; learnt: readonly ProgressCard[] }[],
  history: readonly ReviewHistoryEntry[],
  now: number,
): ProgressDay[] {
  const today = startOfDay(now);
  const days = Array.from({ length: PAST_DAYS }, (_, index) =>
    addDays(today, index - PAST_DAYS + 1),
  );
  const sums = days.map(() => 0);
  const counted = new Set<string>();
  let total = 0;
  let entriesByCard: Map<string, ReviewHistoryEntry[]> | undefined;
  const getEntriesByCard = () => {
    if (!entriesByCard) {
      entriesByCard = new Map<string, ReviewHistoryEntry[]>();
      for (const entry of history) {
        const list = entriesByCard.get(entry.cardId);
        if (list) list.push(entry);
        else entriesByCard.set(entry.cardId, [entry]);
      }
    }
    return entriesByCard;
  };
  for (const { source, learnt } of sources) {
    const byId = new Map(source.cards.map((card) => [card.id, card]));
    const byTarget = new Map<number | undefined, Card[]>();
    for (const { id, target } of learnt) {
      const card = byId.get(id);
      if (!card) continue;
      counted.add(id);
      const group = byTarget.get(target);
      if (group) group.push(card);
      else byTarget.set(target, [card]);
    }
    const singleGroup = sources.length === 1 && byTarget.size === 1;
    for (const [target, cards] of byTarget) {
      total += cards.length;
      const { examDate: _unused, ...course } = source.course;
      const groupHistory = singleGroup
        ? history
        : (() => {
            const entries = getEntriesByCard();
            const out: ReviewHistoryEntry[] = [];
            for (const card of cards) {
              const list = entries.get(card.id);
              if (list) for (const item of list) out.push(item);
            }
            return out;
          })();
      examDayHistory(
        cards,
        groupHistory,
        target === undefined ? course : { ...course, examDate: target },
        target ?? now,
        now - (PAST_DAYS - 1) * DAY,
        now,
        PAST_DAYS,
      ).forEach((point, index) => {
        sums[index] += (point.recall ?? 0) * cards.length;
      });
    }
  }
  const windowStart = days[0];
  const windowEnd = addDays(today, 1);
  const reviewCounts = new Array<number>(PAST_DAYS).fill(0);
  const reviewSeconds = new Array<number>(PAST_DAYS).fill(0);
  for (const entry of history) {
    const ts = entry.timestamp;
    if (ts < windowStart || ts >= windowEnd || !counted.has(entry.cardId)) continue;
    // Binary search the 28 exact local-midnight boundaries instead of constructing Date objects.
    let lo = 0;
    let hi = PAST_DAYS - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (days[mid] <= ts) lo = mid;
      else hi = mid - 1;
    }
    reviewCounts[lo] += 1;
    reviewSeconds[lo] += clampResponseTimeSec(entry.responseTimeSec);
  }
  return days.map((day, index) => ({
    day,
    recall: total ? sums[index] / total : 0,
    reviews: reviewCounts[index],
    seconds: reviewSeconds[index],
  }));
}
