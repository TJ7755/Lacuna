// The scheduling horizon: the date an exam-bound deck's cards aim at, or `now`
// for steady retention and passed exams (current retrievability).
//
// While an exam is still in the future this is the applicable exam date. Once a
// course has no upcoming exam (either steady retention or a passed exam date),
// scheduling switches to due-based SRS and readiness reports current retention
// R(now) rather than projecting against an artificial rolling deadline.
// Archived decks are removed from study entirely and never reach here.

import {
  isUpcomingExamDate,
  resolveCardExamDate,
  resolveCardExamDates,
  type ExamDateContext,
} from '@lacuna/core/fsrs/examDate';
import type { Card, SchedulerConfig } from '@lacuna/core/db/types';

/**
 * The date readiness and analytics should evaluate this deck at: the future exam
 * date while it is ahead of us, or `now` (current retention) for steady retention
 * and passed exams.
 */
export function schedulingHorizon(deck: SchedulerConfig, now: number = Date.now()): number {
  return isUpcomingExamDate(deck.examDate, now) ? deck.examDate : now;
}

/**
 * The date readiness and analytics should evaluate one card at: the future exam
 * date while one applies, or `now` for steady retention and passed exams. Callers
 * checking `horizon > now` distinguish exam-horizon scheduling from steady SRS.
 */
export function cardSchedulingHorizon(
  card: Card,
  deck: SchedulerConfig,
  examDateContext?: ExamDateContext,
  now: number = Date.now(),
): number {
  if (!examDateContext) return schedulingHorizon(deck, now);
  const examDate = resolveCardExamDate(card, examDateContext, now);
  return isUpcomingExamDate(examDate, now) ? examDate : now;
}

/** Batch counterpart of {@link cardSchedulingHorizon}, sharing assessment coverage across cards. */
export function cardSchedulingHorizons(
  cards: Card[],
  deck: SchedulerConfig,
  examDateContext?: ExamDateContext,
  now: number = Date.now(),
): number[] {
  if (!examDateContext) {
    const horizon = schedulingHorizon(deck, now);
    return new Array<number>(cards.length).fill(horizon);
  }
  const dates = resolveCardExamDates(cards, examDateContext, now);
  return dates.map((examDate) => (isUpcomingExamDate(examDate, now) ? examDate : now));
}
