import type { ReactNode } from 'react';
import { cn } from '../ui/cn';
import { CheckIcon, HelpIcon } from '../ui/icons';

/** The title row shared by the course's surface cards: Lessons, Assessments, Question sets. */
export function CourseCardHeading({
  id,
  title,
  className,
  children,
}: {
  id: string;
  title: string;
  className?: string;
  /** Actions aligned to the heading's trailing edge. */
  children?: ReactNode;
}) {
  return (
    <div className={cn('flex flex-wrap items-center justify-between gap-3', className)}>
      <h2 id={id} className="font-display text-[22px]">
        {title}
      </h2>
      {children && <div className="flex items-center gap-2">{children}</div>}
    </div>
  );
}

/** The round check that marks a row in a list's select mode. */
export function SelectionMark({ selected }: { selected: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid h-5 w-5 shrink-0 place-items-center rounded-full border transition-colors',
        selected ? 'border-accent bg-accent text-accent-fg' : 'border-line-strong',
      )}
    >
      {selected && <CheckIcon width={12} height={12} />}
    </span>
  );
}

/** The leading mark of a question-set row, on the path and in the Questions library. */
export function QuestionSetBadge() {
  return (
    <span
      aria-hidden="true"
      className="grid h-9 w-9 shrink-0 place-items-center rounded-full border-2 border-ink bg-surface text-ink"
    >
      <HelpIcon width={16} height={16} />
    </span>
  );
}
