// The single source of truth for a deck's exam objective.
//
// The whole point of this module is that the scheduler's sort metric and the
// predicted readiness are *both* derived from `deck.examObjective`, so they never
// disagree. Anything that ranks cards or reports progress must go through here.
//
//  - "expectedMarks" (default): maximise the sum of predicted exam-day
//    retrievability. Greedily, that means reviewing the card with the largest
//    Delta-R, so the scheduler sorts by Delta-R and the bar shows the *mean*
//    predicted R across the deck.
//  - "securedTopics": maximise how many cards are at or above 0.90 on exam day.
//    The scheduler prioritises cards a review would push across the 0.90 line,
//    most likely first; the bar shows the fraction of cards
//    already at or above 0.90.

import { makeEngine } from '@lacuna/core/fsrs/fsrs';
import {
  deltaR,
  rAtExam,
  reviewForecast,
  simContext,
  type SimContext,
} from '@lacuna/core/fsrs/forwardSim';
import { averagePredictedRetrievability, masteryFraction } from '@lacuna/core/fsrs/progress';
import { cardSchedulingHorizon, cardSchedulingHorizons } from '@lacuna/core/fsrs/horizon';
import { availableCards } from '@lacuna/core/fsrs/eligibility';
import { MASTERY_R } from '@lacuna/core/fsrs/params';
import type { ExamDateContext } from '@lacuna/core/fsrs/examDate';
import type { Card, SchedulerConfig, ExamObjective } from '@lacuna/core/db/types';

/**
 * Below this Delta-R, a further review is deemed to add no meaningful marks, so
 * an "expectedMarks" session is considered complete.
 */
const EXPECTED_MARKS_EPSILON = 5e-3;

/** Pre-built scoring context for a deck (engine + model + objective). */
export interface ObjectiveContext {
  objective: ExamObjective;
  // Any SchedulerConfig (a Deck or a Course).
  deck: SchedulerConfig;
  ctx: SimContext;
  /** Per-card course exam dates. Omitted for legacy Deck scheduling. */
  examDateContext?: ExamDateContext;
}

/** Build a scoring context once per session/render (one FSRS engine per deck).
 *  Accepts any SchedulerConfig (a Deck or a Course). */
export function makeObjectiveContext(
  deck: SchedulerConfig,
  examDateContext?: ExamDateContext,
): ObjectiveContext {
  return {
    objective: deck.examObjective,
    deck,
    ctx: simContext(deck, makeEngine(deck.fsrsParameters)),
    examDateContext,
  };
}

/**
 * Predicted-readiness value (0..1) for the deck's objective, used by dashboard
 * bars and session reports. Active-session completion is measured separately.
 */
export function progressValue(
  cards: Card[],
  deck: SchedulerConfig,
  now: number = Date.now(),
  examDateContext?: ExamDateContext,
): number | null {
  const available = availableCards(cards, now);
  return deck.examObjective === 'securedTopics'
    ? masteryFraction(available, deck, now, examDateContext)
    : averagePredictedRetrievability(available, deck, now, examDateContext);
}

/**
 * Scheduler sort key for a card under the deck's objective. Higher = serve sooner.
 * Without an upcoming exam date (steady retention or passed exam), due reviews
 * precede new cards and are ordered by lowest current retrievability R(now) first.
 */
export function scoreCard(
  card: Card,
  oc: ObjectiveContext,
  now: number = Date.now(),
  resolvedHorizon?: number,
): number {
  const { deck, ctx } = oc;
  const horizon = resolvedHorizon ?? cardSchedulingHorizon(card, deck, oc.examDateContext, now);

  if (horizon <= now) {
    return card.state === 0 ? 0 : 2 - (rAtExam(card, now, now, ctx.model) ?? 0);
  }

  if (oc.objective === 'expectedMarks') {
    // Greedy maximisation of Sigma R: serve the largest expected lift first.
    return deltaR(card, horizon, now, ctx);
  }

  const baseline = rAtExam(card, horizon, now, ctx.model) ?? 0;
  if (baseline >= MASTERY_R) return -1;
  const { expectedRecall, secureProbability } = reviewForecast(card, horizon, now, ctx);
  // Preserve the Good-only fallback below known chances of crossing mastery.
  if (secureProbability === null) return expectedRecall >= MASTERY_R ? 1 : expectedRecall;
  return secureProbability > 0 ? 1 + secureProbability : expectedRecall;
}

export interface ScoredCard {
  card: Card;
  score: number;
}

/** Score descending by objective; an optional session policy breaks exact ties only. */
export function sortByObjective(
  cards: Card[],
  oc: ObjectiveContext,
  now: number = Date.now(),
  tieBreak?: (a: Card, b: Card) => number,
): ScoredCard[] {
  const horizons = cardSchedulingHorizons(cards, oc.deck, oc.examDateContext, now);
  return cards
    .map((card, index) => ({ card, score: scoreCard(card, oc, now, horizons[index]) }))
    .sort((a, b) => b.score - a.score || (tieBreak?.(a.card, b.card) ?? 0));
}

/**
 * Whether the session goal for the deck's objective has been reached.
 *  - steady retention / passed exam: no card is new or due.
 *  - securedTopics: every exam-bound card is at or above 0.90 on exam day.
 *  - expectedMarks: no exam-bound card offers a meaningful further gain in Sigma R.
 */
export function isObjectiveComplete(
  cards: Card[],
  oc: ObjectiveContext,
  now: number = Date.now(),
): boolean {
  const horizons = cardSchedulingHorizons(cards, oc.deck, oc.examDateContext, now);
  for (let i = 0; i < cards.length; i += 1) {
    const card = cards[i];
    const horizon = horizons[i];
    if (horizon <= now) {
      if (card.state === 0 || card.due === null || card.due <= now) return false;
    } else if (oc.objective === 'securedTopics') {
      const r = rAtExam(card, horizon, now, oc.ctx.model);
      if (r === null || r < MASTERY_R) return false;
    } else if (deltaR(card, horizon, now, oc.ctx) >= EXPECTED_MARKS_EPSILON) {
      return false;
    }
  }
  return true;
}
