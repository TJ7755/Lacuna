import { useMemo } from 'react';
import { urgencyOrder } from '../../state/dashboardForecasts';
import { useOptionalSidebarData } from '../../state/ShellCourseData';
import { usePendingUpdateCourseIds } from '../../state/useCourseData';
import type { CourseBar } from '../../state/courseBars';
import { queueState, type QueueState } from './queueState';

interface TodayRow {
  id: string;
  name: string;
  examDate?: number;
  state: QueueState;
  due: number;
  minutes: number;
  bars: CourseBar[];
  hasPendingUpdate: boolean;
}

export interface Today {
  rows: TodayRow[];
  /** Whole minutes of due work, never zero while something is due. */
  minutes: number;
  /** Something was studied today, so an empty list means finished. */
  studied: boolean;
}

/** Today's courses, most urgent first. Undefined while the library is loading. */
export function useToday(): Today | undefined {
  const data = useOptionalSidebarData();
  const pending = usePendingUpdateCourseIds();
  return useMemo(() => {
    if (!data) return undefined;
    const slices = data.stats.forecast[0]?.byDeck ?? [];
    const rows = data.courses
      .filter((course) => !course.archived)
      .map((course): TodayRow => {
        const summary = data.summaries[course.id];
        const due = summary?.eligible ?? 0;
        const slice = slices.find((entry) => entry.sourceId === course.id);
        return {
          id: course.id,
          name: course.name,
          examDate: course.examDate,
          state: queueState(summary),
          due,
          minutes: slice ? (slice.minutes / Math.max(1, slice.dueCount + slice.newCount)) * due : 0,
          bars: data.bars[course.id] ?? [],
          hasPendingUpdate: pending?.has(course.id) ?? false,
        };
      });
    const due = rows.reduce((sum, row) => sum + row.due, 0);
    return {
      rows: urgencyOrder(rows, Date.now()),
      minutes: due ? Math.max(1, Math.round(rows.reduce((sum, row) => sum + row.minutes, 0))) : 0,
      studied: data.stats.reviewedToday > 0,
    };
  }, [data, pending]);
}
