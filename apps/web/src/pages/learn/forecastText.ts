import type { LearnModeType, StudyUnit } from './types';

/** Predicted recall at the exam while one is ahead, otherwise current recall. */
export function forecastText(
  mode: LearnModeType,
  plannedRevision: boolean,
  predictedRecall: number | null,
  unit: StudyUnit | null,
  now: number = Date.now(),
): string | undefined {
  if (mode === 'simple' || plannedRevision || predictedRecall === null) return undefined;
  const label = !unit
    ? 'predicted readiness'
    : unit.examObjective === 'securedTopics'
      ? 'secured'
      : unit.examDate !== undefined && unit.examDate > now
        ? 'forecast recall at the exam'
        : 'current recall';
  return `${Math.round(predictedRecall * 100)}% ${label}`;
}
