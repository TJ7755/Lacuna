import type { ReactNode } from 'react';

export function MergeVersions({
  current,
  incoming,
  incomingLabel,
  sourcePicker,
}: {
  current?: ReactNode;
  incoming: ReactNode;
  incomingLabel: string;
  sourcePicker?: ReactNode;
}) {
  return (
    <div className={current ? 'grid min-w-0 gap-4 md:grid-cols-2' : undefined}>
      {current && (
        <section className="min-w-0 py-4 md:pr-4">
          <h2 className="mb-3 text-sm font-medium text-ink-soft">Current</h2>
          {current}
        </section>
      )}
      <section className={current ? 'min-w-0 rounded-2xl bg-ink/[0.04] p-4' : 'min-w-0'}>
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-sm font-medium text-ink-soft">{incomingLabel}</h2>
          {sourcePicker}
        </div>
        {incoming}
      </section>
    </div>
  );
}
