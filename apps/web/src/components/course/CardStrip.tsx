import { memo, useMemo, type CSSProperties } from 'react';
import { startOfDay } from '@lacuna/core/utils/datetime';
import { fitBars, keepPlaces, type CourseBar } from '../../state/courseBars';
import { speedMultiplier, useMotionSpeed } from '../../state/motionSpeed';
import { cn } from '../ui/cn';
import './CardStrip.css';

const LIST_LIMIT = 80;
const LIVE_LIMIT = 250;
const SMALLEST = 0.06;

// Every strip of a course shares one order for the day, so the sidebar and the page agree.
const places = new Map<string, { day: number; ids: string[] }>();

function placed(courseId: string, bars: CourseBar[]): CourseBar[] {
  const day = startOfDay(Date.now());
  const seen = places.get(courseId);
  const next = keepPlaces(seen?.day === day ? seen.ids : [], bars);
  places.set(courseId, { day, ids: next.map((bar) => bar.cardId) });
  return next;
}

/** A course drawn as its cards: height is recall when it is needed, colour is today's work. */
export const CardStrip = memo(function CardStrip({
  courseId,
  bars,
  hue,
  live = false,
  className,
}: {
  courseId: string;
  bars: CourseBar[];
  hue?: string;
  /** The large strip above the question being studied. */
  live?: boolean;
  className?: string;
}) {
  const [speed] = useMotionSpeed();
  const drawn = useMemo(
    () => fitBars(placed(courseId, bars), live ? LIVE_LIMIT : LIST_LIMIT),
    [courseId, bars, live],
  );
  return (
    <span
      className={cn('card-strip', className)}
      data-live={live || undefined}
      data-dense={drawn.length > 120 || undefined}
      aria-hidden="true"
      style={{ '--strip-hue': hue, '--strip-motion': speedMultiplier(speed) } as CSSProperties}
    >
      {drawn.map((bar) => (
        <i
          key={bar.cardIds[0]}
          data-cards={live ? bar.cardIds.join(' ') : undefined}
          data-state={bar.state}
          data-picked={(bar.state === 'due' && bar.picked) || undefined}
          style={{ transform: `scaleY(${Math.max(SMALLEST, bar.recall).toFixed(3)})` }}
        />
      ))}
    </span>
  );
});
