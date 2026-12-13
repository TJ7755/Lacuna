// Forward simulation changes predicted recall, never exam allocation policy.
import { Rating, State, type Grade as TsGrade } from 'ts-fsrs';
import type { FSRS7ModelCore, FSRS7State } from 'ts-fsrs/models/fsrs-7';
import { memoryState, type FsrsEngine, type SchedulingMemory } from '@lacuna/core/fsrs/fsrs';
import { MASTERY_R, MS_PER_DAY } from '@lacuna/core/fsrs/params';
import type { SchedulerConfig, Grade } from '@lacuna/core/db/types';

/** Both traces and difficulty are required by FSRS-7's mixture curve. */
export function forgettingCurve(
  days: number,
  state: Pick<SchedulingMemory, 'stability' | 'stabilityFast' | 'difficulty'>,
  model: FSRS7ModelCore,
): number | null {
  if (state.stabilityFast === null || state.stabilityFast === undefined) return null;
  if (!Number.isFinite(days)) return 0;
  return model.forgettingCurve(memoryState(state), Math.max(days, 0));
}

export interface SimContext {
  fsrs: FsrsEngine;
  model: FSRS7ModelCore;
  expectedGrade: Grade;
}

export function simContext(_deck: SchedulerConfig, engine: FsrsEngine): SimContext {
  return { fsrs: engine, model: engine.model, expectedGrade: Rating.Good as Grade };
}

/** Unintroduced cards contribute no predicted recall. */
export function rAtExam(
  card: SchedulingMemory,
  examDate: number,
  _now: number,
  model: FSRS7ModelCore,
): number | null {
  if (card.state === 0) return 0;
  if (card.lastReviewed === null) return null;
  return forgettingCurve((examDate - card.lastReviewed) / MS_PER_DAY, card, model);
}

export function rAtExamIfReviewedNow(
  card: SchedulingMemory,
  grade: Grade,
  examDate: number,
  now: number,
  ctx: SimContext,
): number {
  const fresh = card.state === State.New;
  const opaque = !fresh && (card.stabilityFast === null || card.stabilityFast === undefined);
  const prev: FSRS7State =
    fresh || opaque ? { stability: 0, stabilityFast: 0, difficulty: 0 } : memoryState(card);
  const elapsedDays = fresh ? 0 : Math.max(now - (card.lastReviewed ?? now), 0) / MS_PER_DAY;
  const retrievability = ctx.model.forgettingCurve(prev, elapsedDays);
  const next = ctx.model.step({
    memoryState: prev,
    rating: grade as TsGrade,
    elapsedDays,
    retrievability,
  });
  return ctx.model.forgettingCurve(next, Math.max(examDate - now, 0) / MS_PER_DAY);
}

export function probabilityOfMastery(
  outcomes: readonly { probability: number; assessmentRecall: { probability: number } }[],
): number {
  return outcomes.reduce(
    (sum, outcome) =>
      sum + (outcome.assessmentRecall.probability >= MASTERY_R ? outcome.probability : 0),
    0,
  );
}

export function reviewForecast(
  card: SchedulingMemory,
  examDate: number,
  now: number,
  ctx: SimContext,
): { expectedRecall: number; secureProbability: number | null } {
  const rNow = card.state === State.New ? null : rAtExam(card, now, now, ctx.model);
  const rPass = rAtExamIfReviewedNow(card, ctx.expectedGrade, examDate, now, ctx);
  // A Good projection for unknown memory is not evidence of a guaranteed pass.
  if (rNow === null) return { expectedRecall: rPass, secureProbability: null };
  const rFail = rAtExamIfReviewedNow(card, Rating.Again as Grade, examDate, now, ctx);
  return {
    expectedRecall: rNow * rPass + (1 - rNow) * rFail,
    secureProbability: probabilityOfMastery([
      { probability: rNow, assessmentRecall: { probability: rPass } },
      { probability: 1 - rNow, assessmentRecall: { probability: rFail } },
    ]),
  };
}

export function deltaR(
  card: SchedulingMemory,
  examDate: number,
  now: number,
  ctx: SimContext,
  grade?: Grade,
): number {
  const baseline = rAtExam(card, examDate, now, ctx.model) ?? 0;
  const reviewed =
    grade === undefined
      ? reviewForecast(card, examDate, now, ctx).expectedRecall
      : rAtExamIfReviewedNow(card, grade, examDate, now, ctx);
  return reviewed - baseline;
}
