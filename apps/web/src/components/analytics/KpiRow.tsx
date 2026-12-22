import { CountUp } from '../ui/Celebration';
import { cn } from '../ui/cn';

export interface Kpi {
  label: string;
  /** Null shows a dash, for a figure that does not exist yet. */
  value: number | null;
  unit?: string;
}

/** Columns that leave no figure alone on a line. */
const COLUMNS: Record<number, string> = {
  3: 'lg:grid-cols-3',
  5: 'lg:grid-cols-5',
  6: 'lg:grid-cols-3',
};

/** The headline row: a few big figures in the display face, each with a short label. */
export function KpiRow({
  items,
  multiplier,
  label,
}: {
  items: Kpi[];
  multiplier: number;
  label: string;
}) {
  return (
    <section
      aria-label={label}
      className={cn('grid grid-cols-2 gap-3 md:gap-4', COLUMNS[items.length] ?? 'lg:grid-cols-4')}
    >
      {items.map((item) => (
        <div
          key={item.label}
          className="flex flex-col gap-1.5 rounded-3xl bg-surface px-5 py-5 card-surface md:px-6"
        >
          <span className="text-sm text-ink-soft">{item.label}</span>
          <span className="font-display text-[34px] font-semibold leading-none tracking-tight text-ink tabular-nums md:text-[38px]">
            {item.value === null ? (
              '–'
            ) : (
              <>
                <CountUp value={item.value} multiplier={multiplier} />
                {item.unit && (
                  <span className="ml-1 text-lg font-semibold text-ink-soft">{item.unit}</span>
                )}
              </>
            )}
          </span>
        </div>
      ))}
    </section>
  );
}
