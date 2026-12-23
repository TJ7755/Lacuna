import type { Grade, UserPerformance } from '@lacuna/core/db/types';
import { gradeFromMarks, gradeFromResponse } from '@lacuna/core/fsrs/grading';
import type { MachineMarkedAnswer } from './types';
export type AnswerInput = boolean | Grade | MachineMarkedAnswer;
export interface AnswerResult {
  undoAvailable: boolean;
}
/** Whether an answer was correct: a machine mark, a manual grade above Again, or Yes. */
export function answerCorrect(input: AnswerInput): boolean {
  if (typeof input === 'object') return input.correct;
  if (typeof input === 'number') return input > 1;
  return input;
}

/**
 * The FSRS grade for an answer. Machine-marked answers are graded from their marks,
 * a manual grade is taken as given, and otherwise silent mode uses pass/fail (Good/Again)
 * with hinted correct answers graded Hard.
 */
export function answerGrade({
  machineMarked,
  manualGrade,
  correct,
  hintUsed,
}: {
  machineMarked: MachineMarkedAnswer | null;
  manualGrade: Grade | null;
  correct: boolean;
  responseTimeSec?: number;
  hintUsed: boolean;
  performance?: UserPerformance | undefined;
}): Grade {
  if (machineMarked) {
    return gradeFromMarks(
      machineMarked.marksEarned,
      machineMarked.marksAvailable,
      machineMarked.selfCorrected ?? false,
    );
  }
  return manualGrade ?? gradeFromResponse(correct, hintUsed);
}

/** Arguments for `finish`: goal reached, daily limit, time limit, daily review goal. */
export type SessionStop = [
  reachedGoal: boolean,
  limitReached?: boolean,
  timeLimitReached?: boolean,
  dailyGoalReached?: boolean,
];

/**
 * Whether a scheduled session stops after this answer, checked in order: the daily
 * review limit, the daily review goal, the revision window's budget and the session
 * time limit. "Continue anyway" overrides skip the limit and goal, or the time limit.
 */
export function sessionStopAfterAnswer({
  deckReviews,
  maxReviewsPerDay,
  dailyReviewGoal,
  sessionTimeLimitMinutes,
  limitOverride,
  timeLimitOverride,
  revisionWindowEndsAt,
  sessionStartMs,
  now,
}: {
  deckReviews: number;
  maxReviewsPerDay: number | undefined;
  dailyReviewGoal: number | undefined;
  sessionTimeLimitMinutes: number | undefined;
  limitOverride: boolean;
  timeLimitOverride: boolean;
  /** When the active revision window's budget runs out, if there is one. */
  revisionWindowEndsAt: number | undefined;
  sessionStartMs: number;
  now: number;
}): SessionStop | null {
  if (!limitOverride && maxReviewsPerDay && maxReviewsPerDay > 0) {
    if (deckReviews >= maxReviewsPerDay) return [false, true];
  }
  if (!limitOverride && dailyReviewGoal && dailyReviewGoal > 0) {
    if (deckReviews >= dailyReviewGoal) return [true, false, false, true];
  }
  if (revisionWindowEndsAt !== undefined && now >= revisionWindowEndsAt) {
    return [false, false, true];
  }
  if (
    !timeLimitOverride &&
    sessionTimeLimitMinutes &&
    sessionTimeLimitMinutes > 0 &&
    sessionStartMs > 0 &&
    (now - sessionStartMs) / 60000 >= sessionTimeLimitMinutes
  ) {
    return [false, false, true];
  }
  return null;
}
