// Silent-mode grading: binary pass/fail (Again / Good), with hints graded as Hard.

import type { Grade, UserPerformance } from '@lacuna/core/db/types';

/**
 * Map a "Yes/No" answer to an FSRS grade.
 *  - "No" always maps to g = 1 (Again).
 *  - "Yes" maps to g = 3 (Good), or g = 2 (Hard) when recalled with a hint.
 */
export function gradeFromResponse(correct: boolean, hintUsed = false): Grade {
  if (!correct) return 1;
  return hintUsed ? 2 : 3;
}

/**
 * Map machine-awarded marks to an FSRS grade.
 * Full marks are Good; a learner who repairs a partial response receives Hard.
 * Zero marks, uncorrected partial work, and invalid totals are Again.
 */
export function gradeFromMarks(
  marksEarned: number,
  marksAvailable: number,
  selfCorrected = false,
): Grade {
  if (
    !Number.isFinite(marksEarned) ||
    !Number.isFinite(marksAvailable) ||
    marksAvailable <= 0 ||
    marksEarned <= 0 ||
    marksEarned > marksAvailable
  ) {
    return 1;
  }

  if (marksEarned === marksAvailable) {
    return 3;
  }

  return selfCorrected ? 2 : 1;
}

/** An empty performance profile for a deck that has had no correct reviews yet. */
export function emptyPerformance(deckId: string): UserPerformance {
  return {
    deckId,
    runningMeanResponseTime: 0,
    runningStdDevResponseTime: 0,
    m2: 0,
    totalCorrectReviews: 0,
  };
}

/**
 * Update a deck's running mean and standard deviation of correct response times,
 * using Welford's online algorithm. Only correct reviews are folded in.
 * This is a biased sample on high-failure decks because slow failures are excluded;
 * the prediction-accuracy analytics use review outcomes to make that bias visible.
 */
export function updatePerformance(perf: UserPerformance, responseTimeSec: number): UserPerformance {
  const n = perf.totalCorrectReviews + 1;
  const delta = responseTimeSec - perf.runningMeanResponseTime;
  const mean = perf.runningMeanResponseTime + delta / n;
  const delta2 = responseTimeSec - mean;
  const m2 = perf.m2 + delta * delta2;
  const variance = m2 / n;
  return {
    deckId: perf.deckId,
    runningMeanResponseTime: mean,
    runningStdDevResponseTime: Math.sqrt(variance),
    m2,
    totalCorrectReviews: n,
  };
}
