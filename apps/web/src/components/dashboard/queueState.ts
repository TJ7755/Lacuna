import type { CourseSummary } from '../../state/courseSummaries';

/**
 * What a row can offer today: work to study, today's work finished, nothing due
 * without anything studied today, no cards at all, or a summary still loading.
 */
export type QueueState = 'study' | 'done' | 'clear' | 'empty' | 'loading';

export function queueState(
  summary:
    | Pick<
        CourseSummary,
        | 'cardCount'
        | 'eligible'
        | 'reviewedTodayCount'
        | 'examPracticeEligible'
        | 'unreviewed'
        | 'completedLessonCount'
        | 'lessonCount'
      >
    | undefined,
): QueueState {
  if (!summary) return 'loading';
  if (summary.eligible > 0) return 'study';
  if (summary.examPracticeEligible) return 'study';
  if (summary.unreviewed && summary.completedLessonCount < summary.lessonCount) return 'study';
  if (summary.cardCount === 0) return 'empty';
  return summary.reviewedTodayCount > 0 ? 'done' : 'clear';
}

/** Where the day starts: the most urgent course with work in it, or failing that the first. */
export function leadRow<T extends { state: QueueState }>(rows: readonly T[]): T | undefined {
  return rows.find((row) => row.state === 'study') ?? rows[0];
}
