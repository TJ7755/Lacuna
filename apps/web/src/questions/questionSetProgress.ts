// A question set's standing for the Questions list: the latest score, a short history and
// the attempt to resume, drawn from the learner's own attempts.

import type { QuestionSetAttemptRecord } from '@lacuna/core/questions/questionSetAttempts';
import {
  summariseSelfMarking,
  type QuestionSet,
  type QuestionSetQuestion,
} from '@lacuna/core/questions/questionSets';

/** The history shows this many of the most recent completed attempts. */
const SCORE_HISTORY_LENGTH = 5;

export interface QuestionSetProgress {
  /** Completed attempts' scores as whole percentages, oldest first, at most five. */
  history: number[];
  /** The most recent completed attempt's score. */
  latest?: number;
  /** When the learner last worked on the set, completed or not. */
  lastTriedAt?: number;
  /** The newest attempt still open (in progress or awaiting marking), to continue. */
  open?: QuestionSetAttemptRecord;
}

export function questionSetProgress(
  attempts: readonly QuestionSetAttemptRecord[],
): QuestionSetProgress {
  const newestFirst = [...attempts].sort((a, b) => b.updatedAt - a.updatedAt);
  const scores: number[] = [];
  for (const attempt of newestFirst) {
    if (attempt.status !== 'complete' || scores.length === SCORE_HISTORY_LENGTH) continue;
    const { awarded, available } = summariseSelfMarking(attempt.receipt, attempt.decisions).total;
    if (available > 0) scores.push(Math.round((awarded / available) * 100));
  }
  const history = scores.reverse();
  return {
    history,
    latest: history.at(-1),
    lastTriedAt: newestFirst[0]?.updatedAt,
    open: newestFirst.find((attempt) => attempt.status !== 'complete'),
  };
}

function allocationsOf(question: QuestionSetQuestion) {
  const parts = question.parts.flatMap((part) => [part, ...part.subparts]);
  return [question, ...parts].flatMap((node) => node.answer?.allocations ?? []);
}

/**
 * The share of each question's marks won when it was last marked, in the set's order.
 * Practising one question on its own leaves the others as they were.
 */
export function questionShares(
  set: QuestionSet,
  attempts: readonly QuestionSetAttemptRecord[] = [],
): (number | undefined)[] {
  const shares = new Map<string, number>();
  const finished = attempts
    .filter((attempt) => attempt.status === 'complete' && attempt.undoneAt === undefined)
    .sort((a, b) => a.updatedAt - b.updatedAt);
  for (const { receipt, decisions } of finished) {
    const awarded = new Map(
      decisions.map((decision) => [
        decision.allocationId,
        decision.status === 'awarded' ? decision.marks : 0,
      ]),
    );
    for (const question of receipt.questions) {
      const allocations = allocationsOf(question);
      const available = allocations.reduce((sum, { maxMarks }) => sum + maxMarks, 0);
      if (available === 0) continue;
      const won = allocations.reduce((sum, { id }) => sum + (awarded.get(id) ?? 0), 0);
      shares.set(question.id, won / available);
    }
  }
  return set.questions.map((question) => shares.get(question.id));
}
