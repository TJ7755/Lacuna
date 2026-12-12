import { useId } from 'react';
import { scaledSpring } from '../ui/motion';
import { m as motion } from 'motion/react';
import { CardsIcon, CheckIcon, FlameIcon } from '../ui/icons';
import { CountUp } from '../ui/Celebration';
import type { WeekSummary } from '../../state/weekSummary';

const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** The weekly activity beside the forecast: the streak, recent review volume, and this week's study days. */
export function WeekPanel({
  week,
  streak,
  multiplier,
}: {
  week: WeekSummary;
  streak: number;
  multiplier: number;
}) {
  const titleId = useId();
  const studiedSoFar = week.studied.slice(0, week.todayIndex + 1);
  const missed = studiedSoFar
    .map((done, index) => (done ? null : DAY_NAMES[index]))
    .filter((day): day is string => day !== null && day !== DAY_NAMES[week.todayIndex]);
  const studiedLabel =
    `Studied on ${studiedSoFar.filter(Boolean).length} of ${studiedSoFar.length} days this week` +
    (missed.length > 0 ? `; missed ${missed.join(', ')}` : '');

  return (
    <section
      aria-labelledby={titleId}
      className="today-week min-w-0 rounded-3xl bg-surface p-5 card-surface"
    >
      <h2 id={titleId} className="font-display text-xl sm:text-2xl">
        This week
      </h2>
      <dl className="mt-5 grid grid-cols-2 gap-x-3 gap-y-5">
        <div className="flex items-start gap-2 text-ink-soft">
          <motion.span
            className={streak > 0 ? 'mt-0.5 shrink-0 text-accent-ink' : 'mt-0.5 shrink-0'}
            initial={multiplier > 0 && streak > 0 ? { scale: 0.6, rotate: -12 } : false}
            animate={
              multiplier > 0 && streak > 0
                ? { scale: [0.6, 1.18, 1], rotate: [-12, 8, 0] }
                : { scale: 1, rotate: 0 }
            }
            transition={{ duration: 0.7 * multiplier, delay: 0.35 * multiplier }}
          >
            <FlameIcon width={20} height={20} aria-hidden="true" />
          </motion.span>
          <div className="flex flex-col-reverse leading-tight">
            <dt className="text-sm text-ink-faint">
              {streak === 1 ? 'day in a row' : 'days in a row'}
            </dt>
            <dd className="font-display text-2xl font-semibold tracking-tight text-ink tabular-nums">
              <CountUp value={streak} multiplier={multiplier} />
            </dd>
          </div>
        </div>
        <div className="flex items-start gap-2 text-ink-soft">
          <CardsIcon className="mt-0.5 shrink-0" width={20} height={20} aria-hidden="true" />
          <div className="flex flex-col-reverse leading-tight">
            <dt className="text-sm text-ink-faint">reviews in the last 7 days</dt>
            <dd className="font-display text-2xl font-semibold tracking-tight text-ink tabular-nums">
              <CountUp value={week.reviewed} multiplier={multiplier} />
            </dd>
          </div>
        </div>
        <div className="order-first col-span-2 flex flex-col-reverse gap-2 leading-tight">
          <dt className="sr-only">studied this week</dt>
          <dd aria-label={studiedLabel} className="grid grid-cols-7 gap-1">
            {week.studied.map((done, index) => {
              const isToday = index === week.todayIndex;
              const future = index > week.todayIndex;
              return (
                <span key={index} aria-hidden="true" className="flex flex-col items-center gap-1.5">
                  <motion.span
                    className={
                      'grid h-7 w-7 place-items-center rounded-full border ' +
                      (done
                        ? 'border-positive/30 bg-positive/10 text-positive'
                        : future
                          ? 'border-line'
                          : 'border-line-strong') +
                      (isToday ? ' ring-1 ring-ink ring-offset-2 ring-offset-surface' : '')
                    }
                    initial={multiplier > 0 && done ? { scale: 0 } : false}
                    animate={{ scale: 1 }}
                    transition={{
                      ...scaledSpring(multiplier, 600, 16),
                      delay: (0.5 + index * 0.06) * multiplier,
                    }}
                  >
                    {done && <CheckIcon width={15} height={15} />}
                  </motion.span>
                  <span className="text-sm leading-none text-ink-faint">{DAY_LETTERS[index]}</span>
                </span>
              );
            })}
          </dd>
        </div>
      </dl>
    </section>
  );
}
