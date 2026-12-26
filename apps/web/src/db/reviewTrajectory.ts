import Dexie from 'dexie';
import { addDays } from '@lacuna/core/fsrs/heatmap';
import { modelOf } from '@lacuna/core/fsrs/fsrs';
import { predictedRetrievabilityAtHorizon } from '@lacuna/core/fsrs/progress';
import { startOfDay } from '@lacuna/core/utils/datetime';
import { reviewHistoryEntryIdForEvent } from '@lacuna/core/db/reviewHistory';
import { db } from './schema';
import { replacementLifecycle } from './replacementLifecycle';
import type { SchedulerConfig, SessionHistoryEntry } from '@lacuna/core/db/types';

/** Which target table owns the reviewed unit. */
export type ReviewUnitKind = 'scheduling-unit' | 'course';

export interface ReviewTrajectorySampleArgs {
  eventId: string;
  sessionId: string;
  revisionPlanId?: string;
  revisionWindowId?: string;
  timestamp: number;
  deck: SchedulerConfig;
  kind: ReviewUnitKind;
  cardId: string;
}

interface UnavailableTrajectorySession {
  sessionId: string;
  day: number;
  units: Map<string, Set<string>>;
}

let unavailableTrajectorySession: UnavailableTrajectorySession | undefined;
const sampledTodayCache = new Set<string>();

function sampledTodayKey(kind: ReviewUnitKind, unitId: string, now: number): string {
  return `${startOfDay(now)}|${kind}|${unitId}`;
}

// Keep only the active session's blockers, never an accumulating history of attempts.
function trajectoryBlockers(args: ReviewTrajectorySampleArgs) {
  const day = startOfDay(args.timestamp);
  if (
    unavailableTrajectorySession?.sessionId !== args.sessionId ||
    unavailableTrajectorySession.day !== day
  ) {
    unavailableTrajectorySession = { sessionId: args.sessionId, day, units: new Map() };
  }
  const key = JSON.stringify([
    args.kind,
    args.deck.id,
    args.deck.examDate,
    args.deck.fsrsParameters,
  ]);
  return { session: unavailableTrajectorySession, key };
}

function clearUnavailableTrajectory(): void {
  unavailableTrajectorySession = undefined;
  sampledTodayCache.clear();
}

db.on('close', clearUnavailableTrajectory);
replacementLifecycle.register({
  invalidate: clearUnavailableTrajectory,
  quiesce() {},
  clear: clearUnavailableTrajectory,
});
Dexie.on('storagemutated', (changedParts) => {
  if (changedParts[`idb://${db.name}/sessionHistory/:dels`]) {
    sampledTodayCache.clear();
  }
});

const TRAJECTORY_BATCH_SIZE = 64;
const TRAJECTORY_BATCH_BUDGET_MS = 8;

function yieldToEventLoop(): Promise<void> {
  return new Promise((resolve) => globalThis.setTimeout(resolve, 0));
}

function trajectoryUnitMatches(
  entry: SessionHistoryEntry,
  kind: ReviewUnitKind,
  unitId: string,
): boolean {
  return kind === 'course'
    ? entry.courseId === unitId
    : entry.schedulingUnitId === unitId && !entry.courseId;
}

async function hasTrajectorySampleForToday(
  kind: ReviewUnitKind,
  unitId: string,
  now: number,
): Promise<boolean> {
  const dayStart = startOfDay(now);
  const nextDay = addDays(dayStart, 1);
  return Boolean(
    await db.sessionHistory
      .where('timestamp')
      .between(dayStart, nextDay, true, false)
      .filter((entry) => trajectoryUnitMatches(entry, kind, unitId))
      .first(),
  );
}

/** Write one historical trajectory sample after a review has committed. */
type TrajectorySampleResult =
  'sampled' | 'already-sampled' | 'missing-event' | 'unavailable-memory';

export async function sampleReviewTrajectory(
  args: ReviewTrajectorySampleArgs,
): Promise<TrajectorySampleResult> {
  const todayKey = sampledTodayKey(args.kind, args.deck.id, args.timestamp);
  if (sampledTodayCache.has(todayKey)) {
    return 'already-sampled';
  }
  const { session, key } = trajectoryBlockers(args);
  const existingBlockers = session.units.get(key);
  if (existingBlockers) {
    if (!existingBlockers.has(args.cardId)) {
      return 'unavailable-memory';
    }
    if (existingBlockers.size > 1) {
      // Other cards in this unit still have unknown recall, so even if this review
      // resolved args.cardId the unit cannot be sampled yet.
      existingBlockers.delete(args.cardId);
      return 'unavailable-memory';
    }
  }
  if (await hasTrajectorySampleForToday(args.kind, args.deck.id, args.timestamp)) {
    sampledTodayCache.add(todayKey);
    return 'already-sampled';
  }
  const candidate = await db.reviewHistory.get(reviewHistoryEntryIdForEvent(args.eventId));
  if (!candidate || candidate.cardId !== args.cardId) return 'missing-event';

  const blockers = session.units.get(key);
  if (blockers) {
    if (blockers.has(args.cardId)) {
      const reviewed = await db.cards.get(args.cardId);
      if (
        !reviewed ||
        predictedRetrievabilityAtHorizon(reviewed, args.deck, args.timestamp) !== null
      ) {
        blockers.delete(args.cardId);
      }
    }
    if (blockers.size > 0) return 'unavailable-memory';
  }

  const cards =
    args.kind === 'course'
      ? await db.cards.where('courseId').equals(args.deck.id).toArray()
      : await db.cards.where('schedulingUnitId').equals(args.deck.id).toArray();
  const unavailable = new Set<string>();
  const model = modelOf(args.deck.fsrsParameters);
  let total = 0;
  let batchStartedAt = performance.now();
  for (let index = 0; index < cards.length; index += 1) {
    const recall = predictedRetrievabilityAtHorizon(
      cards[index],
      args.deck,
      args.timestamp,
      undefined,
      model,
    );
    if (recall === null) unavailable.add(cards[index].id);
    else total += recall;
    if (
      index + 1 < cards.length &&
      (index + 1) % TRAJECTORY_BATCH_SIZE === 0 &&
      performance.now() - batchStartedAt >= TRAJECTORY_BATCH_BUDGET_MS
    ) {
      await yieldToEventLoop();
      batchStartedAt = performance.now();
    }
  }
  if (unavailable.size > 0) {
    // Unknown recall remains absent from analytics. Retry only when its known
    // blockers recover, or when a new session/day/configuration starts.
    if (unavailableTrajectorySession === session) session.units.set(key, unavailable);
    return 'unavailable-memory';
  }
  session.units.delete(key);
  const averagePredictedRetrievability = cards.length > 0 ? total / cards.length : 1;

  // Re-check inside the write transaction so concurrent reviews cannot create
  // two same-day samples, and undo cannot resurrect a deleted review.
  return db.transaction('rw', [db.reviewHistory, db.sessionHistory], async () => {
    const event = await db.reviewHistory.get(reviewHistoryEntryIdForEvent(args.eventId));
    if (!event || event.cardId !== args.cardId) return 'missing-event';
    if (await hasTrajectorySampleForToday(args.kind, args.deck.id, args.timestamp)) {
      sampledTodayCache.add(todayKey);
      return 'already-sampled';
    }
    await db.sessionHistory.add({
      eventId: args.eventId,
      sessionId: args.sessionId,
      revisionPlanId: args.revisionPlanId,
      revisionWindowId: args.revisionWindowId,
      timestamp: args.timestamp,
      deckId: event.deckId ?? args.deck.id,
      ...(args.kind === 'course' ? { courseId: args.deck.id } : { schedulingUnitId: args.deck.id }),
      averagePredictedRetrievability,
    });
    sampledTodayCache.add(todayKey);
    return 'sampled';
  });
}

interface ScheduledTrajectorySample {
  candidates: ReviewTrajectorySampleArgs[];
}

const scheduledTrajectorySamples = new Map<string, ScheduledTrajectorySample>();

function trajectoryScheduleKey(args: ReviewTrajectorySampleArgs): string {
  return `${args.kind}:${args.deck.id}:${startOfDay(args.timestamp)}`;
}

function afterNextPaint(callback: () => void): void {
  let started = false;
  const start = () => {
    if (started) return;
    started = true;
    callback();
  };
  const fallback = globalThis.setTimeout(start, 250);
  if (typeof globalThis.requestAnimationFrame === 'function') {
    globalThis.requestAnimationFrame(() => {
      globalThis.clearTimeout(fallback);
      globalThis.setTimeout(start, 0);
    });
    return;
  }
  globalThis.clearTimeout(fallback);
  globalThis.setTimeout(start, 0);
}

export function scheduleReviewTrajectorySample(args: ReviewTrajectorySampleArgs): void {
  const key = trajectoryScheduleKey(args);
  const scheduled = scheduledTrajectorySamples.get(key);
  if (scheduled) {
    if (!scheduled.candidates.some((candidate) => candidate.eventId === args.eventId)) {
      scheduled.candidates.push(args);
    }
    return;
  }

  const pending = { candidates: [args] };
  scheduledTrajectorySamples.set(key, pending);
  afterNextPaint(() => {
    void (async () => {
      try {
        for (;;) {
          const candidates = pending.candidates.slice();
          let foundCanonicalEvent = false;
          for (let index = candidates.length - 1; index >= 0; index -= 1) {
            const result = await sampleReviewTrajectory(candidates[index]);
            // Reviews committed while the scan yielded may have recovered more blockers.
            if (result === 'unavailable-memory') continue;
            if (result !== 'missing-event') {
              foundCanonicalEvent = true;
              break;
            }
          }
          if (foundCanonicalEvent || pending.candidates.length === candidates.length) break;
        }
      } catch {
        // A missing analytics point must not reject a committed review.
      } finally {
        if (scheduledTrajectorySamples.get(key) === pending) {
          scheduledTrajectorySamples.delete(key);
        }
      }
    })();
  });
}
