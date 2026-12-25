import { addDays } from '@lacuna/core/fsrs/heatmap';
import { startOfDay } from '@lacuna/core/utils/datetime';

export interface WeekSummary {
  /** Review attempts in the last seven local days, including today. */
  reviewed: number;
  /** Monday to Sunday of the current week: whether anything was reviewed that day. */
  studied: boolean[];
  /** Index of today within `studied` (0 = Monday). */
  todayIndex: number;
}

function mondayIndex(ms: number): number {
  return (new Date(ms).getDay() + 6) % 7;
}

/** Summarise compact review timestamps; full review records are never needed. */
export function weekSummary(timestamps: Iterable<number>, now: number): WeekSummary {
  const today = startOfDay(now);
  const todayIndex = mondayIndex(now);
  const monday = addDays(today, -todayIndex);
  const sevenDaysAgo = addDays(today, -6);
  // Precompute the 7 local day boundaries once (DST-safe) instead of calling startOfDay per review.
  const dayStarts = Array.from({ length: 8 }, (_, index) => addDays(monday, index));
  const weekEnd = dayStarts[7];
  const studied = Array.from({ length: 7 }, () => false);
  let reviewed = 0;
  for (const timestamp of timestamps) {
    if (timestamp > now) continue;
    if (timestamp >= sevenDaysAgo) reviewed++;
    if (timestamp >= monday && timestamp < weekEnd) {
      let index = Math.min(6, Math.floor((timestamp - monday) / 86_400_000));
      while (index > 0 && timestamp < dayStarts[index]) index--;
      while (index < 6 && timestamp >= dayStarts[index + 1]) index++;
      studied[index] = true;
    }
  }
  return { reviewed, studied, todayIndex };
}

/** Iterate review activity buckets without allocating a flattened array. */
export function weekSummaryFromActivity(
  activity: ReadonlyMap<string, readonly number[]>,
  now: number,
): WeekSummary {
  function* allTimestamps(): Generator<number> {
    for (const bucket of activity.values()) {
      for (let i = 0; i < bucket.length; i += 1) yield bucket[i];
    }
  }
  return weekSummary(allTimestamps(), now);
}
