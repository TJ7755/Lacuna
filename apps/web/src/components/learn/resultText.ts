import type { StudyStepSummary } from '../../course/sessionSummary';

/** How a finished step went, in a few words. */
export function resultText(summary: StudyStepSummary): string | undefined {
  if ('kind' in summary) {
    const { awarded, available } = summary.score.total;
    return available > 0
      ? `${awarded} of ${available} ${available === 1 ? 'mark' : 'marks'}`
      : undefined;
  }
  if (summary.revision) {
    const { cardsCovered, cardsImproved, cardsParked, workNotReached } = summary.revision;
    return [
      `${cardsCovered} covered`,
      `${cardsImproved} improved`,
      cardsParked > 0 && `${cardsParked} parked`,
      workNotReached > 0 && `${workNotReached} not reached`,
    ]
      .filter(Boolean)
      .join(', ');
  }
  const { masteryBefore, masteryAfter, events, simpleMode } = summary;
  if (!simpleMode && masteryBefore !== null && masteryAfter !== null) {
    const [before, now] = [masteryBefore, masteryAfter].map((value) => Math.round(value * 100));
    if (before !== now) return `${before}% before, ${now}% now`;
  }
  return events.length
    ? `${events.filter((event) => event.correct).length} of ${events.length} right`
    : undefined;
}
