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
  type ExamDateContext,
} from '@lacuna/core/fsrs/examDate';
import type { Card, SchedulerConfig } from '@lacuna/core/db/types';

/**
 * The upcoming exam deadline for one card, or null when no upcoming exam applies
 * (steady retention or passed exam). Callers use null to switch from exam-horizon
 * optimisation to steady due-based scheduling.
 */
export function cardExamHorizon(
  card: Card,
  deck: SchedulerConfig,
  examDateContext?: ExamDateContext,
  now: number = Date.now(),
): number | null {
  const examDate = examDateContext
    ? resolveCardExamDate(card, examDateContext, now)
    : deck.examDate;
  return isUpcomingExamDate(examDate, now) ? examDate : null;
}

/**
 * The date readiness and analytics should evaluate this deck at: the future exam
 * date while it is ahead of us, or `now` (current retention) for steady retention
 * and passed exams.
 */
export function schedulingHorizon(deck: SchedulerConfig, now: number = Date.now()): number {
  if (isUpcomingExamDate(deck.examDate, now)) return deck.examDate;
  return now;
}

/**
 * The date readiness and analytics should evaluate one card at. Course callers
 * may provide an exam-date context so lesson overrides and applicable checkpoints
 * determine the target; legacy deck callers omit it and retain the deck-wide date.
 */
export function cardSchedulingHorizon(
  card: Card,
  deck: SchedulerConfig,
  examDateContext?: ExamDateContext,
  now: number = Date.now(),
): number {
  return cardExamHorizon(card, deck, examDateContext, now) ?? now;
}
