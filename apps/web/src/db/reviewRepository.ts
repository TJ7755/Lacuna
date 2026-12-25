// High-level data operations that combine the FSRS engine with persistence.
// Components call these rather than touching Dexie tables directly.

import { applyReview, makeEngine } from '@lacuna/core/fsrs/fsrs';
import { isLeech } from '@lacuna/core/fsrs/leech';
import { fsrsWeightsFingerprint } from '@lacuna/core/fsrs/weightProvenance';
import {
  nextCoursePerformanceRow,
  nextSchedulingPerformanceRow,
  restoreReviewUnitPerformance,
} from './backingDecks';
import { friendlyDbError } from './dbErrors';
import { stampUpdatedAt } from './mutationStamp';
import {
  projectCardForStorage,
  reviewHistoryEntryForCard,
  reviewHistoryEntryIdForEvent,
} from '@lacuna/core/db/reviewHistory';
import { hydrateCardFromCanonicalHistory, hydrateCardsWithHistory } from './reviewHistoryRead';
import { isPrimedReview } from '@lacuna/core/fsrs/primedReview';
import { db } from './schema';
import { scheduleReviewTrajectorySample, type ReviewUnitKind } from './reviewTrajectory';
import type {
  Card,
  CheckerDisputeReport,
  Course,
  CoursePerformance,
  Grade,
  LineVerdict,
  ReviewLog,
  ReviewSessionKind,
  SchedulerConfig,
  SchedulingPerformance,
  SchedulingUnitRecord,
  UserPerformance,
} from '@lacuna/core/db/types';

export { sampleReviewTrajectory } from './reviewTrajectory';

// ---------------------------------------------------------------------------
// Reviews
// ---------------------------------------------------------------------------

export interface RecordReviewArgs {
  input?: ReviewLog['input'];
  markedBy?: ReviewLog['markedBy'];
  card: Card;
  /** Stable caller-owned identity reused if the same submission is retried. */
  eventId: string;
  /** Stable identity shared by attempts in the same study session. */
  sessionId: string;
  sessionKind: ReviewSessionKind;
  /** Optional revision provenance for task-planned review windows. */
  revisionPlanId?: string;
  revisionWindowId?: string;
  /**
   * The scheduling unit (global-Today scope) or Course (course/lesson scope) this
   * review is scheduled and calibrated against. Both satisfy SchedulerConfig, so the
   * FSRS maths is identical either way; only the bookkeeping below (lastInteractedAt
   * table, and the card set the retrievability snapshot spans) differs by `kind`.
   */
  deck: SchedulerConfig;
  /** Defaults to the explicit scheduling-unit projection used by global sessions. */
  kind?: ReviewUnitKind;
  grade: Grade;
  responseTimeSec: number;
  distracted: boolean;
  /** Whether a lines-mode hint was used before this review (see ReviewLog.hintUsed). */
  hintUsed?: boolean;
  /** Whether the answer was correct (grade > 1); drives per-deck calibration stats. */
  correct: boolean;
  /** Machine-awarded marks for structured numeric/working items. */
  marksEarned?: number;
  marksAvailable?: number;
  lineVerdicts?: LineVerdict[];
  checkerDisputes?: CheckerDisputeReport[];
  now?: number;
}

/** The result of recording a review: the updated card plus undo bookkeeping. */
export interface RecordReviewResult {
  card: Card;
  /** The exact hydrated state before this transition, used by undo. */
  cardBefore: Card;
  /** False when this eventId had already been committed and no state changed. */
  recorded: boolean;
  /** Id of the SessionHistory row if the post-commit trajectory sample has completed. */
  sessionHistoryId?: number;
  /** The review kind this was recorded against (see {@link RecordReviewArgs.kind}), so
   * the caller can carry it straight into {@link ReviewUndo} without re-deriving it. */
  kind: ReviewUnitKind;
  /**
   * The unit's `lastInteractedAt` immediately before this review overwrote it (undefined
   * if the unit had none yet), so the caller can carry it into {@link ReviewUndo} and
   * restore it on undo.
   */
  lastInteractedAtBefore: number | undefined;
  /**
   * The unit's `updatedAt` immediately before this review overwrote it, so undo
   * can rewind the stamp as well as `lastInteractedAt`.
   */
  updatedAtBefore: number | undefined;
  /** Transaction snapshot used to reject undo after intervening writes. */
  undoStateAfter: string | undefined;
}

/**
 * Record a single review: apply the FSRS update to the card, append a review log,
 * update the deck's calibration profile (correct reviews only), and schedule a
 * once-daily SessionHistory trajectory sample after the transaction commits.
 * Returns the updated card (for immediate re-scoring); the optional SessionHistory
 * id is retained for compatibility with older callers and is not available on the
 * immediate review path.
 */
export async function recordReview(args: RecordReviewArgs): Promise<RecordReviewResult> {
  if (!Number.isFinite(args.responseTimeSec) || args.responseTimeSec < 0) {
    throw new Error('Review response time must be a non-negative finite number.');
  }
  try {
    const {
      card,
      deck,
      eventId,
      sessionId,
      sessionKind,
      revisionPlanId,
      revisionWindowId,
      grade,
      responseTimeSec,
      distracted,
      hintUsed,
      correct,
      marksEarned,
      marksAvailable,
      lineVerdicts,
      checkerDisputes,
      markedBy,
      input,
    } = args;
    const kind: ReviewUnitKind = args.kind ?? 'scheduling-unit';
    const now = args.now ?? Date.now();

    if (!eventId.trim() || !sessionId.trim()) {
      throw new Error('Review eventId and sessionId must be non-empty.');
    }

    const transactionTables =
      kind === 'course'
        ? [db.cards, db.courses, db.sessionHistory, db.coursePerformance, db.reviewHistory]
        : [
            db.cards,
            db.schedulingUnits,
            db.sessionHistory,
            db.schedulingPerformance,
            db.reviewHistory,
          ];

    const result = await db.transaction('rw', transactionTables, async () => {
      const [
        existingReview,
        existingSession,
        persistedCardBefore,
        cardReviewHistory,
        unitBefore,
        performanceBefore,
      ] = await Promise.all([
        db.reviewHistory.get(reviewHistoryEntryIdForEvent(eventId)),
        db.sessionHistory.where('eventId').equals(eventId).first(),
        db.cards.get(card.id),
        db.reviewHistory.where('cardId').equals(card.id).toArray(),
        kind === 'course' ? db.courses.get(deck.id) : db.schedulingUnits.get(deck.id),
        kind === 'course'
          ? db.coursePerformance.get(deck.id)
          : db.schedulingPerformance.get(deck.id),
      ]);
      if (existingReview || existingSession) {
        if (!persistedCardBefore || existingReview?.cardId !== card.id) {
          throw new Error(`Review event ${eventId} belongs to another attempt.`);
        }
        const hydratedCard = hydrateCardFromCanonicalHistory(
          persistedCardBefore,
          cardReviewHistory,
        );
        return {
          card: hydratedCard,
          cardBefore: hydratedCard,
          recorded: false,
          sessionHistoryId: existingSession?.id,
          kind,
          lastInteractedAtBefore: undefined,
          updatedAtBefore: undefined,
          undoStateAfter: undefined,
        };
      }

      if (!persistedCardBefore) throw new Error('The reviewed card no longer exists.');
      const cardBefore = hydrateCardFromCanonicalHistory(persistedCardBefore, cardReviewHistory);

      // Compute from the transaction's current card, not the caller's potentially
      // stale snapshot. Duplicate detection and the one FSRS transition are atomic.
      const engine = makeEngine(deck.fsrsParameters);
      const { memory, retrievabilityAtReview } = applyReview(engine, cardBefore, grade, now);
      const log: ReviewLog = {
        ...(input ? { input } : {}),
        ...(markedBy ? { markedBy } : {}),
        eventId,
        sessionId,
        sessionKind,
        revisionPlanId,
        revisionWindowId,
        timestamp: now,
        grade,
        correct,
        responseTimeSec,
        distracted,
        hintUsed: hintUsed ?? false,
        ...(isPrimedReview(cardBefore.history, sessionId, now) ? { primed: true } : {}),
        marksEarned,
        marksAvailable,
        lineVerdicts,
        checkerDisputes,
        ...((cardBefore.state !== 0 || cardBefore.reps > 0) &&
        (cardBefore.stabilityFast === null || cardBefore.stabilityFast === undefined)
          ? {
              memoryOrigin: {
                stability: cardBefore.stability,
                stabilityFast: null,
                difficulty: cardBefore.difficulty,
                lastReviewed: cardBefore.lastReviewed,
                reps: cardBefore.reps,
                lapses: cardBefore.lapses,
                state: cardBefore.state,
                due: cardBefore.due,
                scheduledDays: cardBefore.scheduledDays,
                learningSteps: cardBefore.learningSteps,
                scheduleEdits: cardBefore.scheduleEdits,
              },
            }
          : {}),
        stabilityFastBefore: cardBefore.stabilityFast ?? null,
        stabilityFastAfter: memory.stabilityFast,
        stabilityBefore: cardBefore.stability,
        stabilityAfter: memory.stability,
        difficultyBefore: cardBefore.difficulty,
        difficultyAfter: memory.difficulty,
        retrievabilityAtReview,
        fsrsWeightsFingerprint: fsrsWeightsFingerprint(deck.fsrsParameters),
      };
      const updatedCard: Card = {
        ...cardBefore,
        stability: memory.stability,
        stabilityFast: memory.stabilityFast,
        difficulty: memory.difficulty,
        lastReviewed: memory.lastReviewed,
        due: memory.due,
        scheduledDays: memory.scheduledDays,
        learningSteps: memory.learningSteps,
        reps: memory.reps,
        lapses: memory.lapses,
        state: memory.state,
        history: [...cardBefore.history, log],
      };

      const action = deck.leechAction ?? 'suspend';
      const threshold = deck.leechThreshold;
      if (action !== 'none' && isLeech(updatedCard, threshold) && !isLeech(cardBefore, threshold)) {
        if (action === 'suspend') {
          updatedCard.suspended = true;
        } else if (action === 'tag') {
          const tags = updatedCard.tags ?? [];
          if (!tags.includes('leech')) updatedCard.tags = [...tags, 'leech'];
        }
      }

      const stampedCard = stampUpdatedAt(updatedCard, now);
      const storedCard = projectCardForStorage(stampedCard);
      const lastInteractedAtBefore = unitBefore?.lastInteractedAt;
      const updatedAtBefore = unitBefore?.updatedAt;
      const unitAfter = unitBefore
        ? { ...unitBefore, ...stampUpdatedAt({ lastInteractedAt: now }, now) }
        : undefined;

      const writes: Promise<unknown>[] = [
        db.cards.put(storedCard),
        db.reviewHistory.add(reviewHistoryEntryForCard(stampedCard, log)),
      ];

      let performanceAfter: CoursePerformance | SchedulingPerformance | undefined =
        performanceBefore;
      if (kind === 'course') {
        if (unitAfter) writes.push(db.courses.put(unitAfter as Course));
        if (correct) {
          const nextRow = nextCoursePerformanceRow(
            deck.id,
            responseTimeSec,
            performanceBefore as CoursePerformance | undefined,
          );
          performanceAfter = nextRow;
          writes.push(db.coursePerformance.put(nextRow));
        }
      } else {
        if (unitAfter) writes.push(db.schedulingUnits.put(unitAfter as SchedulingUnitRecord));
        if (correct) {
          const nextRow = nextSchedulingPerformanceRow(
            deck.id,
            responseTimeSec,
            performanceBefore as SchedulingPerformance | undefined,
            unitBefore as SchedulingUnitRecord | undefined,
          );
          performanceAfter = nextRow;
          writes.push(db.schedulingPerformance.put(nextRow));
        }
      }

      await Promise.all(writes);

      return {
        card: stampedCard,
        cardBefore,
        recorded: true,
        kind,
        lastInteractedAtBefore,
        updatedAtBefore,
        undoStateAfter: serializeReviewUndoState(storedCard, unitAfter, performanceAfter),
      };
    });
    if (result.recorded) {
      scheduleReviewTrajectorySample({
        eventId,
        sessionId,
        revisionPlanId,
        revisionWindowId,
        timestamp: now,
        deck,
        kind,
        cardId: result.card.id,
      });
    }
    return result;
  } catch (err) {
    // A transaction in another tab can win the unique eventId race after this
    // transaction's initial lookup. Resolve that replay as the same no-op result.
    const existingReview = await db.reviewHistory.get(reviewHistoryEntryIdForEvent(args.eventId));
    const existingSession = await db.sessionHistory.where('eventId').equals(args.eventId).first();
    if (existingReview || existingSession) {
      const persistedCard = await db.cards.get(args.card.id);
      if (persistedCard && existingReview?.cardId === args.card.id) {
        const hydratedCard = (await hydrateCardsWithHistory([persistedCard]))[0];
        return {
          card: hydratedCard,
          cardBefore: hydratedCard,
          recorded: false,
          sessionHistoryId: existingSession?.id,
          kind: args.kind ?? 'scheduling-unit',
          lastInteractedAtBefore: undefined,
          updatedAtBefore: undefined,
          undoStateAfter: undefined,
        };
      }
    }
    throw friendlyDbError(err);
  }
}

/** Snapshot needed to reverse a single review (see undoReview). */
export interface ReviewUndo {
  /** Stable review identity; makes repeated or stale undo requests harmless. */
  eventId: string;
  /** The card exactly as it was before the review. */
  cardBefore: Card;
  /** The deck's calibration profile before the review (null if none existed). */
  perfBefore: UserPerformance | null;
  /** The optional SessionHistory row id written by the daily post-commit sample. */
  sessionHistoryId?: number;
  /**
   * The UserPerformance-shaped key of the scheduling unit or Course reviewed.
   */
  deckId: string;
  /**
   * Which target table `deckId` belongs to: a scheduling unit or Course.
   * Recorded by `recordReview` (see {@link RecordReviewResult.kind}) so the
   * `lastInteractedAt` restore on undo knows which table to look the id up in.
   */
  kind: ReviewUnitKind;
  /**
   * The unit's `lastInteractedAt` immediately before the review (see
   * {@link RecordReviewResult.lastInteractedAtBefore}), restored on undo. Undefined if
   * the unit had no prior interaction.
   */
  lastInteractedAtBefore: number | undefined;
  /**
   * The unit's `updatedAt` immediately before the review (see
   * {@link RecordReviewResult.updatedAtBefore}), restored on undo.
   */
  updatedAtBefore: number | undefined;
  /** Transaction snapshot used to reject undo after intervening writes. */
  undoStateAfter: string | undefined;
}

// Serialise the post-review state. Timestamps alone cannot distinguish writes
// in the same millisecond, and calibration is shared by several cards.
function serializeReviewUndoState(
  card: Card | undefined,
  unit: Course | SchedulingUnitRecord | undefined,
  performance: CoursePerformance | SchedulingPerformance | undefined,
): string {
  return JSON.stringify([card, unit, performance]);
}

function restoreUnitTimestamps<T extends Course | SchedulingUnitRecord>(
  unit: T,
  lastInteractedAtBefore: number | undefined,
  updatedAtBefore: number | undefined,
): T {
  const restored = { ...unit };
  if (lastInteractedAtBefore === undefined) delete restored.lastInteractedAt;
  else restored.lastInteractedAt = lastInteractedAtBefore;
  if (updatedAtBefore === undefined) Reflect.deleteProperty(restored, 'updatedAt');
  else restored.updatedAt = updatedAtBefore;
  return restored;
}

/**
 * Reverse the most recent review: restore the card and the deck's calibration
 * profile wholesale (no Welford inverse maths) and delete its review event and
 * any post-commit SessionHistory sample. Single-step, used by the in-session Undo
 * affordance.
 */
export async function undoReview(undo: ReviewUndo): Promise<void> {
  try {
    const transactionTables =
      undo.kind === 'course'
        ? [db.cards, db.courses, db.sessionHistory, db.coursePerformance, db.reviewHistory]
        : [
            db.cards,
            db.schedulingUnits,
            db.sessionHistory,
            db.schedulingPerformance,
            db.reviewHistory,
          ];
    await db.transaction('rw', transactionTables, async () => {
      const [initialSession, reviewEvent, card, unit, performance] = await Promise.all([
        undo.sessionHistoryId === undefined
          ? db.sessionHistory.where('eventId').equals(undo.eventId).first()
          : db.sessionHistory.get(undo.sessionHistoryId),
        db.reviewHistory.get(reviewHistoryEntryIdForEvent(undo.eventId)),
        db.cards.get(undo.cardBefore.id),
        undo.kind === 'course' ? db.courses.get(undo.deckId) : db.schedulingUnits.get(undo.deckId),
        undo.kind === 'course'
          ? db.coursePerformance.get(undo.deckId)
          : db.schedulingPerformance.get(undo.deckId),
      ]);
      const session =
        initialSession ??
        (undo.sessionHistoryId !== undefined
          ? await db.sessionHistory.where('eventId').equals(undo.eventId).first()
          : undefined);
      if (!session && !reviewEvent) return;
      if (session && session.eventId !== undo.eventId) {
        throw new Error('The review event no longer matches its session history entry.');
      }
      if (
        !undo.undoStateAfter ||
        undo.undoStateAfter !== serializeReviewUndoState(card, unit, performance)
      ) {
        throw new Error(
          'The card or scheduling unit changed after this review, so undo is no longer available.',
        );
      }

      const writes: Promise<unknown>[] = [
        db.cards.put(projectCardForStorage(undo.cardBefore)),
        restoreReviewUnitPerformance(
          undo.deckId,
          undo.perfBefore,
          undo.kind,
          undo.kind === 'scheduling-unit'
            ? ((unit as SchedulingUnitRecord | undefined) ?? null)
            : undefined,
        ),
        db.reviewHistory.delete(reviewHistoryEntryIdForEvent(undo.eventId)),
      ];
      if (unit) {
        const restoredUnit = restoreUnitTimestamps(
          unit,
          undo.lastInteractedAtBefore,
          undo.updatedAtBefore,
        );
        writes.push(
          undo.kind === 'course'
            ? db.courses.put(restoredUnit as Course)
            : db.schedulingUnits.put(restoredUnit as SchedulingUnitRecord),
        );
      }
      if (session?.id !== undefined) writes.push(db.sessionHistory.delete(session.id));
      await Promise.all(writes);
    });
  } catch (err) {
    throw friendlyDbError(err);
  }
}
