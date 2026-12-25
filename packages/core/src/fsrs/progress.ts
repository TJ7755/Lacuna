// Deck-level retrievability metrics used by the progress bar and analytics.
// These read exam-day retrievability from the forward-simulation layer so they
// always agree with the scheduler (see src/fsrs/objective.ts).

import type { FSRS7ModelCore } from 'ts-fsrs/models/fsrs-7';
import { rAtExam } from '@lacuna/core/fsrs/forwardSim';
import { modelOf } from '@lacuna/core/fsrs/fsrs';
import { cardSchedulingHorizon, cardSchedulingHorizons } from '@lacuna/core/fsrs/horizon';
import { MASTERY_R } from '@lacuna/core/fsrs/params';
import type { ExamDateContext } from '@lacuna/core/fsrs/examDate';
import type { Card, SchedulerConfig } from '@lacuna/core/db/types';

/** Predicted retrievability for one card at its applicable scheduling horizon. */
export function predictedRetrievabilityAtHorizon(
  card: Card,
  deck: SchedulerConfig,
  now: number = Date.now(),
  examDateContext?: ExamDateContext,
  model: FSRS7ModelCore = modelOf(deck.fsrsParameters),
): number | null {
  return rAtExam(card, cardSchedulingHorizon(card, deck, examDateContext, now), now, model);
}

/** Fraction (0..1) of cards predicted to be at or above the mastery threshold on exam day. */
export function masteryFraction(
  cards: Card[],
  deck: SchedulerConfig,
  now: number = Date.now(),
  examDateContext?: ExamDateContext,
): number | null {
  if (cards.length === 0) return 1;
  const model = modelOf(deck.fsrsParameters);
  const horizons = cardSchedulingHorizons(cards, deck, examDateContext, now);
  let secured = 0;
  for (let i = 0; i < cards.length; i += 1) {
    const value = rAtExam(cards[i], horizons[i], now, model);
    if (value === null) return null;
    if (value >= MASTERY_R) secured += 1;
  }
  return secured / cards.length;
}

/** Average predicted exam-day retrievability across a deck (0..1). */
export function averagePredictedRetrievability(
  cards: Card[],
  deck: SchedulerConfig,
  now: number = Date.now(),
  examDateContext?: ExamDateContext,
): number | null {
  if (cards.length === 0) return 1;
  const model = modelOf(deck.fsrsParameters);
  const horizons = cardSchedulingHorizons(cards, deck, examDateContext, now);
  let total = 0;
  for (let i = 0; i < cards.length; i += 1) {
    const value = rAtExam(cards[i], horizons[i], now, model);
    if (value === null) return null;
    total += value;
  }
  return total / cards.length;
}
