// Pure logic for the `semi-linear` unlock mode's dual gate. No database access;
// every function takes already-loaded data so it can be tested and composed
// without a live Dexie instance, following the same convention as path.ts and
// the FSRS modules.
//
// This module only computes whether the gate is satisfied. The one-way
// `Lesson.unlockedAt` ratchet lives in `db/lessonRepository.ts` and is invoked
// at session completion by `pages/learn/sessionUnlocks.ts`.

import type { Card, LessonCardExposure, LessonCompletion } from '@lacuna/core/db/types';

/**
 * Whether a lesson has been taught: every primary or linked member card has a
 * successful exposure in this lesson. Cardless lessons require an explicit
 * completion record from their Continue action.
 *
 * A lesson with zero cards is taught only after its Continue action has written
 * a completion record.
 *
 * `lessonCards` must contain primary and explicitly linked membership for the
 * specific lesson. The caller is responsible for constructing that set.
 */
export function lessonTaught(
  lessonId: string,
  lessonCards: Card[],
  exposures: LessonCardExposure[],
  completions: LessonCompletion[],
): boolean {
  if (lessonCards.length === 0) {
    return completions.some((completion) => completion.lessonId === lessonId);
  }
  const exposedIds = new Set(
    exposures
      .filter((exposure) => exposure.lessonId === lessonId)
      .map((exposure) => exposure.cardId),
  );
  return lessonCards.every((card) => exposedIds.has(card.id));
}

/**
 * Evaluates the semi-linear dual gate for unlocking the lesson that follows
 * Lesson N on the path:
 *
 *  1. Lesson N is taught (see `lessonTaught`) — AND
 *  2. if a Practice node gates the path slot immediately after
 *     Lesson N, that practice session has been completed by reaching its
 *     objective (the SessionReport's goal-reached state, e.g.
 *     `isObjectiveComplete` in `@lacuna/core/fsrs/objective`). A manual exit
 *     does NOT satisfy the gate. If no Practice node exists in that slot,
 *     condition 1 alone is sufficient.
 *
 * `practiceGoalReached` encodes the presence/outcome of that practice node
 * directly, rather than this module reaching into session/objective internals:
 *   - `undefined` — no Practice node was in the slot immediately after Lesson N
 *     at the time it mattered; condition 1 alone gates.
 *   - `true`/`false` — a Practice node was present; whether its session reached
 *     its objective (goal-reached), per the caller's own determination.
 *
 * This signature is deliberately callable from two places at session
 * completion time:
 *   - After a **lesson** session: `lessonCards` is Lesson N's cards, and the
 *     caller has already determined (from the path) whether a Practice node
 *     sits immediately after Lesson N — pass its current goal-reached state,
 *     or `undefined` if the slot is empty.
 *   - After a **practice** session that just reached its objective: the caller
 *     re-evaluates with `practiceGoalReached: true` to trigger the ratchet for
 *     any lesson whose gate was blocked only on this practice node.
 *
 * When this returns `true` for Lesson N+1 whose `unlockedAt` is not yet set,
 * `pages/learn/sessionUnlocks.ts` invokes the one-way ratchet in
 * `db/lessonRepository.ts` to write `unlockedAt` once.
 */
export function nextLessonUnlockCondition(
  lessonId: string,
  lessonCards: Card[],
  exposures: LessonCardExposure[],
  completions: LessonCompletion[],
  practiceGoalReached: boolean | undefined,
): boolean {
  if (!lessonTaught(lessonId, lessonCards, exposures, completions)) return false;
  // No practice node in the slot: condition 1 alone is sufficient.
  if (practiceGoalReached === undefined) return true;
  // A practice node is present: it must have reached its objective.
  return practiceGoalReached;
}
