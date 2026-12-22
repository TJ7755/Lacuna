import { cn } from '../ui/cn';
import type { CardScheduleTone } from './lessonCardRow';

const SCHEDULE_CHIP_CLASS: Record<CardScheduleTone, string> = {
  new: 'text-ink-faint',
  due: 'text-ink',
  scheduled: 'text-ink-faint',
  paused: 'text-ink-faint',
};

/** When a card next comes up, in the words shared by every card list. */
export function ScheduleChip({
  schedule,
}: {
  schedule: { label: string; tone: CardScheduleTone };
}) {
  return (
    <span
      className={cn(
        'shrink-0 whitespace-nowrap text-[13px] tabular-nums',
        SCHEDULE_CHIP_CLASS[schedule.tone],
      )}
    >
      {schedule.label}
    </span>
  );
}
