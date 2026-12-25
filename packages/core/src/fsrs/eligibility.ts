// Which cards are eligible to be studied (and counted) right now.
//
// This is the single source of truth that keeps the scheduler and the progress
// bar in agreement when cards are suspended, buried, or held back by a per-deck
// new-card-per-day cap.
//
//  - Suspended/buried cards are excluded *entirely*: they drop out of the study
//    pool AND of the progress/objective denominator while excluded.
//  - The new-card cap only rations *today's* study pool (which new cards a session
//    will introduce). It deliberately does not change the dashboard denominator, so
//    the deck's exam-day trajectory stays honest while a session paces new material.

import { startOfDay } from '@lacuna/core/utils/datetime';
import { resolveCardExamDates, type ExamDateContext } from '@lacuna/core/fsrs/examDate';
import { cardSchedulingHorizons, schedulingHorizon } from '@lacuna/core/fsrs/horizon';
import { simContext } from '@lacuna/core/fsrs/forwardSim';
import { worthwhileAssessmentPractice } from '@lacuna/core/fsrs/assessmentTiming';
import { makeEngine } from '@lacuna/core/fsrs/fsrs';
import type { Card, Course, SchedulerConfig } from '@lacuna/core/db/types';
import { cardReviewTimestamps, type ReviewActivity } from '@lacuna/core/fsrs/heatmap';

/** Whether a card may be studied or counted at `now` (not suspended, not buried). */
export function isAvailable(card: Card, now: number = Date.now()): boolean {
  return (
    !card.suspended &&
    !(card.buriedUntil !== null && card.buriedUntil !== undefined && card.buriedUntil > now)
  );
}

/** All cards that are available (not suspended/buried) at `now`. */
export function availableCards(cards: Card[], now: number = Date.now()): Card[] {
  return cards.filter((c) => isAvailable(c, now));
}

/** Whether a card is due for review at `now` (has a due date that has passed). */
function isDue(card: Card, now: number = Date.now()): boolean {
  return card.due !== null && card.due !== undefined && card.due <= now;
}

/** All available cards that are due for review at `now`. */
export function dueCards(cards: Card[], now: number = Date.now()): Card[] {
  return availableCards(cards, now).filter((c) => isDue(c, now));
}

/** Unique first reviews in the user's local calendar day, matching daily review limits. */
function newCardsIntroducedToday(
  cards: Card[],
  now: number = Date.now(),
  activity?: ReviewActivity,
): number {
  const cutoff = startOfDay(now);
  return cards.filter((c) => {
    const firstReview = cardReviewTimestamps(c, activity).reduce(
      (min, timestamp) => Math.min(min, timestamp),
      Infinity,
    );
    return firstReview >= cutoff && firstReview <= now;
  }).length;
}

/**
 * The set of cards a study session may serve right now for a deck: available cards,
 * with brand-new (state 0) cards rationed by the deck's `newCardsPerDay` cap. An
 * undefined/zero cap means unlimited. New cards are admitted oldest-first so the
 * deck's authored order is respected. Reviewed cards without an upcoming exam date
 * (steady retention or passed exam) enter only when due. Accepts any SchedulerConfig
 * (a Deck or a Course).
 */
export function studyPool(
  cards: Card[],
  deck: SchedulerConfig,
  now: number = Date.now(),
  activity?: ReviewActivity,
  budgetCards: Card[] = cards,
  examDateContext?: ExamDateContext,
): Card[] {
  // Archived decks are withdrawn from all study, but their cards are retained and
  // still counted in progress/objective denominators (which use availableCards).
  if (deck.archived) return [];
  const eligible: Card[] = [];
  if (!examDateContext) {
    const hasFutureHorizon = schedulingHorizon(deck, now) > now;
    for (let i = 0; i < cards.length; i += 1) {
      const c = cards[i];
      if (!isAvailable(c, now)) continue;
      if (hasFutureHorizon || c.state === 0 || isDue(c, now)) {
        eligible.push(c);
      }
    }
  } else {
    const available = availableCards(cards, now);
    const horizons = cardSchedulingHorizons(available, deck, examDateContext, now);
    for (let i = 0; i < available.length; i += 1) {
      const c = available[i];
      if (c.state === 0 || isDue(c, now) || horizons[i] > now) {
        eligible.push(c);
      }
    }
  }
  const cap = Math.floor(deck.newCardsPerDay ?? 0);
  if (cap <= 0) return eligible; // unlimited

  const budget = Math.max(cap - newCardsIntroducedToday(budgetCards, now, activity), 0);
  const newAllowed = new Set(
    eligible
      .filter((c) => c.state === 0)
      .sort((a, b) => a.createdAt - b.createdAt)
      .slice(0, budget)
      .map((c) => c.id),
  );
  return eligible.filter((c) => c.state !== 0 || newAllowed.has(c.id));
}

function practicePool(
  cards: Card[],
  course: Course,
  examDateContext: ExamDateContext,
  now: number,
  includeSteady: boolean,
): Card[] {
  if (course.archived) return [];
  const ctx = simContext(course, makeEngine(course.fsrsParameters));
  const available = availableCards(cards, now);
  const dates = resolveCardExamDates(available, examDateContext, now);
  return available.filter((card, index) => {
    const examDate = dates[index];
    if (examDate === undefined || examDate < now) {
      return includeSteady && (card.state === 0 || isDue(card, now));
    }
    return card.state === 0 || worthwhileAssessmentPractice(card, examDate, now, ctx);
  });
}

/** Exam-target practice, or scheduled work and new cards without a future exam. */
export function eligiblePracticePool(
  scope: Card[],
  course: Course,
  examDateContext: ExamDateContext,
  now: number = Date.now(),
): Card[] {
  return practicePool(scope, course, examDateContext, now, true);
}

/** Scheduled reviews due now, independent of lessons and exam readiness. */
export function dueReviewPool(cards: Card[], course: Course, now: number = Date.now()): Card[] {
  return course.archived ? [] : dueCards(cards, now);
}

/** Optional early revision for cards below their own future exam target. */
export function examPracticePool(
  cards: Card[],
  course: Course,
  examDateContext: ExamDateContext,
  now: number = Date.now(),
): Card[] {
  return practicePool(cards, course, examDateContext, now, false);
}
