// Lightweight, dependency-free study statistics for the dashboard: a day streak, a
// "reviewed today" count, and a seven-day workload forecast expressed in *minutes* of
// study rather than a raw card count. All three are derived from data already stored
// (review history, card due dates, per-deck response-time calibration), so they need no
// new tables. Every function is pure and works in local time.

import type { Card, SchedulerConfig, UserPerformance } from '@lacuna/core/db/types';
import { startOfDay } from '@lacuna/core/utils/datetime';
import { cardReviewTimestamps, type ReviewActivity } from '@lacuna/core/fsrs/heatmap';
import { studyPool } from '@lacuna/core/fsrs/eligibility';

/** Fallback per-review time (seconds) for a deck with no calibration yet. */
export const DEFAULT_REVIEW_SECONDS = 8;

/** Number of days shown in the forecast, starting today. */
export const FORECAST_DAYS = 7;

interface DeckForecastSlice {
  /** The source ID used to group cards: courseId where set, otherwise deckId. */
  sourceId: string;
  dueCount: number;
  newCount: number;
  minutes: number;
}

interface DayForecast {
  /** Local midnight epoch for the day. */
  dayStart: number;
  /** How many cards come due that day (overdue cards fold into today). */
  dueCount: number;
  /** Estimated minutes of study, from each card's deck response-time mean. */
  minutes: number;
  /** How many new (never-reviewed) cards are available to study today. */
  newCount: number;
  /** Per-deck breakdown for stacked visualisations. */
  byDeck: DeckForecastSlice[];
}

export interface StudyStats {
  /** Consecutive days (ending today, or yesterday if today is not yet studied). */
  streak: number;
  /** Reviews recorded so far today. */
  reviewedToday: number;
  /** Per-day workload for the next FORECAST_DAYS days. */
  forecast: DayForecast[];
}

/**
 * Deck response-time calibration keyed by deckId, trusting a deck's mean only
 * once it has at least one correct review to learn from. Shared by
 * useCourseDashboardData and CoursePath, which otherwise duplicated this loop.
 */
export function buildDeckSecondsMap(perf: UserPerformance[]): Map<string, number> {
  const deckSeconds = new Map<string, number>();
  for (const p of perf) {
    if (p.totalCorrectReviews > 0 && p.runningMeanResponseTime > 0) {
      deckSeconds.set(p.deckId, p.runningMeanResponseTime);
    }
  }
  return deckSeconds;
}

/** Local midnight n days before the given local-midnight epoch (DST-safe). */
function addDays(dayStart: number, days: number): number {
  const d = new Date(dayStart);
  d.setDate(d.getDate() + days);
  return startOfDay(d.getTime());
}

/**
 * Consecutive-day streak from a set of studied local-midnight days. Counts back from
 * today; if today has no reviews yet the streak still stands provided yesterday does,
 * so a morning before studying does not read as a broken streak.
 */
function streakFrom(daySet: Set<number>, today: number): number {
  let day = today;
  if (!daySet.has(day)) {
    day = addDays(today, -1);
    if (!daySet.has(day)) return 0;
  }
  let streak = 0;
  while (daySet.has(day)) {
    streak += 1;
    day = addDays(day, -1);
  }
  return streak;
}

/** Study activity is independent of the response-time calibration used by the forecast. */
export function studyReviewStats(
  cards: Card[],
  now: number,
  activity?: ReviewActivity,
): Pick<StudyStats, 'streak' | 'reviewedToday'> {
  const today = startOfDay(now);
  const tomorrow = addDays(today, 1);
  // Bucket past timestamps by approximate local day using today's offset, verifying
  // each cached [start, end) interval so DST boundaries remain exact without
  // allocating a Date for every historical review.
  const baseOffsetMs = new Date(today).getTimezoneOffset() * 60_000;
  const dayBounds = new Map<number, { start: number; end: number }>();

  // Day streak and reviews-today come from each card's append-only review history.
  const studiedDays = new Set<number>();
  let reviewedToday = 0;
  for (const card of cards) {
    for (const timestamp of cardReviewTimestamps(card, activity)) {
      if (timestamp >= today && timestamp < tomorrow) {
        studiedDays.add(today);
        reviewedToday += 1;
      } else {
        const approxDay = Math.floor((timestamp - baseOffsetMs) / 86_400_000);
        const cached = dayBounds.get(approxDay);
        if (cached && timestamp >= cached.start && timestamp < cached.end) {
          studiedDays.add(cached.start);
        } else {
          const dayStart = startOfDay(timestamp);
          if (!cached) dayBounds.set(approxDay, { start: dayStart, end: addDays(dayStart, 1) });
          studiedDays.add(dayStart);
        }
      }
    }
  }
  return { streak: streakFrom(studiedDays, today), reviewedToday };
}

/** Forecast time from card due dates and per-source response-time calibration. */
export function studyWorkloadForecast(
  cards: Card[],
  deckSeconds: Map<string, number>,
  now: number,
  forecastSourceIds?: ReadonlySet<string>,
  activity?: ReviewActivity,
  schedulingBySource?: ReadonlyMap<string, SchedulerConfig>,
): DayForecast[] {
  const today = startOfDay(now);
  const newCardsAllowed = new Set<string>();
  if (schedulingBySource) {
    const cardsBySource = new Map<string | undefined, Card[]>();
    for (const card of cards) {
      const sourceId = card.courseId ?? card.schedulingUnitId;
      const sourceCards = cardsBySource.get(sourceId);
      if (sourceCards) sourceCards.push(card);
      else cardsBySource.set(sourceId, [card]);
    }
    for (const [sourceId, config] of schedulingBySource) {
      const sourceCards = cardsBySource.get(sourceId) ?? [];
      for (const card of studyPool(sourceCards, config, now, activity, sourceCards)) {
        if (card.state === 0) newCardsAllowed.add(card.id);
      }
    }
  }

  // Seven-day forecast: bucket each card by its effective due day, folding anything
  // already due (or buried) into the correct day, and weight by the deck's mean time.
  // New (never-reviewed) cards are folded into today so the forecast is immediately useful.
  const forecast: DayForecast[] = Array.from({ length: FORECAST_DAYS }, (_, i) => ({
    dayStart: addDays(today, i),
    dueCount: 0,
    minutes: 0,
    newCount: 0,
    byDeck: [],
  }));
  const dayEnd = addDays(today, FORECAST_DAYS);
  const dayStarts = forecast.map((slot) => slot.dayStart);

  // Build a Map per forecast day for O(1) deck slice lookups.
  const deckMaps = forecast.map(() => new Map<string, DeckForecastSlice>());

  function getDeckSlice(index: number, sourceId: string): DeckForecastSlice {
    const map = deckMaps[index];
    let slice = map.get(sourceId);
    if (!slice) {
      slice = { sourceId, dueCount: 0, newCount: 0, minutes: 0 };
      map.set(sourceId, slice);
      forecast[index].byDeck.push(slice);
    }
    return slice;
  }

  function processCard(card: Card): void {
    if (card.suspended) return;
    const sourceId = card.courseId ?? card.schedulingUnitId!;
    if (forecastSourceIds && !forecastSourceIds.has(sourceId)) return;
    const secondsPerReview =
      (card.courseId ? deckSeconds.get(card.courseId) : undefined) ??
      (card.schedulingUnitId ? deckSeconds.get(card.schedulingUnitId) : undefined) ??
      DEFAULT_REVIEW_SECONDS;
    const minutes = secondsPerReview / 60;
    const dailyLimit = Math.floor(schedulingBySource?.get(sourceId)?.maxReviewsPerDay ?? 0);

    if (card.due === null || card.due === undefined) {
      // Never-reviewed card: count as new today only if not buried.
      if (card.buriedUntil !== null && card.buriedUntil !== undefined && card.buriedUntil > now)
        return;
      if (schedulingBySource && !newCardsAllowed.has(card.id)) return;
      const existing = getDeckSlice(0, sourceId);
      if (dailyLimit > 0 && existing.dueCount + existing.newCount >= dailyLimit) return;
      const slot = forecast[0];
      slot.newCount += 1;
      slot.minutes += minutes;
      existing.newCount += 1;
      existing.minutes += minutes;
      return;
    }

    const effectiveDue = Math.max(card.due, card.buriedUntil ?? 0);
    // Cards beyond the forecast window are ignored without allocating Date objects.
    if (effectiveDue >= dayEnd) return;
    let index = 0;
    if (effectiveDue >= dayStarts[1]) {
      for (let i = FORECAST_DAYS - 1; i >= 1; i -= 1) {
        if (effectiveDue >= dayStarts[i]) {
          index = i;
          break;
        }
      }
    }
    const slot = forecast[index];
    const slice = getDeckSlice(index, sourceId);
    if (dailyLimit > 0 && slice.dueCount + slice.newCount >= dailyLimit) return;
    slot.dueCount += 1;
    slot.minutes += minutes;
    slice.dueCount += 1;
    slice.minutes += minutes;
  }

  // Reviews take precedence when a daily review limit is shared with new cards.
  for (let i = 0; i < cards.length; i += 1) {
    if (cards[i].state !== 0) processCard(cards[i]);
  }
  for (let i = 0; i < cards.length; i += 1) {
    if (cards[i].state === 0) processCard(cards[i]);
  }

  return forecast;
}

/** Compute both components when the caller only needs one forecast. */
export function computeStudyStats(
  cards: Card[],
  deckSeconds: Map<string, number>,
  now: number = Date.now(),
  forecastSourceIds?: ReadonlySet<string>,
  activity?: ReviewActivity,
  schedulingBySource?: ReadonlyMap<string, SchedulerConfig>,
): StudyStats {
  return {
    ...studyReviewStats(cards, now, activity),
    forecast: studyWorkloadForecast(
      cards,
      deckSeconds,
      now,
      forecastSourceIds,
      activity,
      schedulingBySource,
    ),
  };
}
