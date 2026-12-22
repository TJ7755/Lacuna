import { useId, type Ref } from 'react';
import type { CourseProgressReport } from '../../course/courseProgress';
import type { Course, CourseAssessment } from '@lacuna/core/db/types';
import { progressHeading } from '../../fsrs/progressHeading';
import { formatDate } from '../../utils/datetime';
import { countOf } from '../../utils/plural';
import { cn } from '../ui/cn';
import { BookIcon, CalendarIcon, CheckIcon, SparklesIcon } from '../ui/icons';
import { Select } from '../ui/Select';
import { speedMultiplier, useMotionSpeed } from '../../state/motionSpeed';
import { InfoPopover } from './InfoPopover';
import { KpiRow, type Kpi } from './KpiRow';

// The report's calendar-day count, phrased as `relativeExam` would. Importing that helper
// here moves it into a shared first-load chunk.
const daysPhrase = (days: number) =>
  days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`;

function assessmentOption(assessment: CourseAssessment, now: number): string {
  if (assessment.examDate === undefined) return `${assessment.name} (no date)`;
  // Passed by the same test as the forecast, so a paper earlier today is labelled passed too.
  return `${assessment.name}, ${formatDate(assessment.examDate, assessment.timeZone)}${
    assessment.examDate < now ? ' (passed)' : ''
  }`;
}

/** Chooses the whole course or one assessment; the page keeps the choice in its URL. */
export function ProgressScopeSelect({
  report,
  assessments,
  now,
  onScopeChange,
  selectRef,
}: {
  report: CourseProgressReport;
  /** Selectable assessments, in display order. */
  assessments: CourseAssessment[];
  now: number;
  onScopeChange: (assessmentId: string | undefined) => void;
  selectRef?: Ref<HTMLSelectElement>;
}) {
  const selectId = useId();
  if (assessments.length === 0) return null;
  return (
    <div className="flex min-w-0 items-center gap-2">
      <label htmlFor={selectId} title="Show" className="text-ink-soft">
        <CalendarIcon width={18} height={18} aria-hidden="true" />
        <span className="sr-only">Show</span>
      </label>
      <Select
        ref={selectRef}
        id={selectId}
        value={report.assessment?.id ?? ''}
        onChange={(event) => onScopeChange(event.target.value || undefined)}
        className="min-w-0 sm:w-72"
      >
        <option value="">Whole course</option>
        {assessments.map((option) => (
          <option key={option.id} value={option.id}>
            {assessmentOption(option, now)}
          </option>
        ))}
      </Select>
    </div>
  );
}

/** Reviewed, taught-not-reviewed and not-started as one segmented bar with icon counts. */
function StudyBar({ study, cardCount }: Pick<CourseProgressReport, 'study' | 'cardCount'>) {
  const parts = [
    {
      count: study.reviewed,
      label: 'Reviewed at least once',
      bar: 'bg-accent',
      badge: 'bg-accent text-accent-fg',
      icon: <CheckIcon width={12} height={12} strokeWidth={2.4} />,
    },
    {
      count: study.taughtNotReviewed,
      label: 'Taught or introduced, not yet reviewed',
      bar: 'bg-accent/40',
      badge: 'bg-ink/5 text-ink-soft',
      icon: <BookIcon width={12} height={12} />,
    },
    {
      count: study.notStarted,
      label: 'Not started',
      bar: '',
      badge: 'bg-ink/5 text-ink-soft',
      icon: <SparklesIcon width={12} height={12} />,
    },
  ];
  return (
    <div className="flex flex-col gap-2">
      {cardCount > 0 && (
        <div aria-hidden="true" className="flex h-2 overflow-hidden rounded-full bg-ink/10">
          {parts.map((part) => (
            <span
              key={part.label}
              className={part.bar}
              style={{ width: `${(part.count / cardCount) * 100}%` }}
            />
          ))}
        </div>
      )}
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm tabular-nums text-ink-soft">
        {parts.map((part) => (
          <li key={part.label} title={part.label} className="flex items-center gap-1.5">
            <span className={cn('grid size-5 place-items-center rounded-full', part.badge)}>
              {part.icon}
            </span>
            <span className="sr-only">{part.label}:</span>
            {part.count}
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * The default Progress answers: predicted recall for this scope's date, what is due, how much
 * is studied and where to go next. Every figure reads one report, so they share its card pool
 * and date. Explanations sit behind the info button rather than on the face.
 */
export function ProgressOverview({
  course,
  report,
  activity,
}: {
  course: Course;
  report: CourseProgressReport;
  /** Reviews and minutes over the last 30 days, once review history has loaded. */
  activity: { reviews: number; minutes: number } | null;
}) {
  const titleId = useId();
  const [speed] = useMotionSpeed();
  const { assessment, forecast, study, cardCount, excluded } = report;
  const notReviewed = study.taughtNotReviewed + study.notStarted;

  const excludedNote = [
    excluded.extension > 0 && countOf(excluded.extension, 'extension card'),
    excluded.unavailable > 0 && `${excluded.unavailable} suspended or buried`,
  ].filter(Boolean);

  let recall: { figure: number | null; detail: string; days?: number };
  switch (forecast.kind) {
    case 'assessment':
      recall = {
        figure: forecast.value,
        days: forecast.daysRemaining,
        detail: `On ${formatDate(forecast.date, report.timeZone)} (${daysPhrase(
          forecast.daysRemaining,
        )}) if you stop reviewing now. ${forecast.securedCards} of ${countOf(
          cardCount,
          'card',
        )} at 90% or above.`,
      };
      break;
    case 'applicable':
      recall = {
        figure: forecast.value,
        detail:
          forecast.sharedDate !== undefined
            ? `On ${formatDate(forecast.sharedDate, report.timeZone)} if you stop reviewing now.`
            : forecast.undatedCards === cardCount
              ? 'No upcoming test or paper, so cards are measured at current recall.'
              : `Each card is measured at its next test or paper${
                  forecast.undatedCards > 0
                    ? `; ${countOf(forecast.undatedCards, 'card')} with no upcoming date ${
                        forecast.undatedCards === 1 ? 'is' : 'are'
                      } measured at current recall`
                    : ''
                }.`,
      };
      break;
    case 'past':
      recall = {
        figure: null,
        detail: `This assessment was on ${formatDate(forecast.date, report.timeZone)}. Choose an upcoming one to see a forecast.`,
      };
      break;
    case 'undated':
      recall = { figure: null, detail: 'Add a date to this assessment to see a forecast.' };
      break;
    case 'empty':
      recall = { figure: null, detail: 'There are no cards to forecast yet.' };
      break;
  }

  const next =
    cardCount === 0
      ? 'No cards to review here yet.'
      : report.dueCards === 0 && notReviewed === 0
        ? course.archived
          ? 'Nothing is due.'
          : 'Nothing is due. Study can still offer exam questions or the next lesson.'
        : [
            report.dueCards > 0 && `${report.dueCards} due for review`,
            notReviewed > 0 && `${notReviewed} not yet reviewed`,
          ]
            .filter(Boolean)
            .join(', ') + '.';

  const items: Kpi[] = [
    {
      label: progressHeading(course),
      value: recall.figure === null ? null : Math.round(recall.figure * 100),
      unit: '%',
    },
    { label: 'Due', value: report.dueCards },
    { label: 'Cards', value: cardCount },
    ...(recall.days === undefined ? [] : [{ label: 'Days left', value: recall.days }]),
    ...(activity
      ? [
          { label: 'Reviews, 30 days', value: activity.reviews },
          { label: 'Study time, 30 days', value: activity.minutes, unit: 'min' },
        ]
      : []),
  ];

  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-8">
      <div className="flex items-center gap-2">
        <h2 id={titleId}>{assessment?.name ?? 'Whole course'}</h2>
        <InfoPopover label="About recall">
          <p className="text-sm text-ink">{recall.detail}</p>
          {recall.figure !== null && (
            <p>
              Cards not yet reviewed count as forgotten. This is predicted recall, not a mark or
              grade.
            </p>
          )}
          <p>{next}</p>
          {excludedNote.length > 0 && <p>Not counted: {excludedNote.join(', ')}.</p>}
        </InfoPopover>
      </div>
      <KpiRow label="Summary" items={items} multiplier={speedMultiplier(speed)} />
      <StudyBar study={study} cardCount={cardCount} />
    </section>
  );
}
