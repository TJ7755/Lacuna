import type { Ref } from 'react';
import type { useVirtualList } from '../../hooks/useVirtualList';
import { speedMultiplier, useMotionSpeed } from '../../state/motionSpeed';
import { Input } from '../ui/Field';
import { cn } from '../ui/cn';
import { MOTION_DURATION } from '../ui/motion';

export const MERGE_REVIEW_GRID =
  '@container grid items-start gap-7 lg:grid-cols-[minmax(12rem,0.85fr)_minmax(0,2.65fr)]';

type Change = { id: string; title: string; context: string; status: string };

export function MergeChangeList<T>({
  items,
  describe,
  list,
  activeIndex,
  activeRow,
  query,
  onQuery,
  onSelect,
}: {
  items: T[];
  describe: (item: T) => Change;
  list: ReturnType<typeof useVirtualList>;
  activeIndex: number;
  activeRow: Ref<HTMLButtonElement>;
  query: string;
  onQuery: (query: string) => void;
  onSelect: (index: number) => void;
}) {
  const [motionSpeed] = useMotionSpeed();
  const feedbackDuration = `${MOTION_DURATION.feedback * speedMultiplier(motionSpeed)}s`;

  return (
    <div className="min-w-0 space-y-4">
      <Input
        type="search"
        aria-label="Find a change"
        placeholder="Search"
        className="mt-0! rounded-2xl! border-line! focus:border-ink-soft! focus-visible:shadow-none"
        value={query}
        onChange={(event) => onQuery(event.target.value)}
      />
      <div className="max-h-[min(34rem,52vh)] overflow-y-auto" aria-label="Merge changes">
        <div ref={list.containerRef} className="relative" style={{ height: list.totalHeight }}>
          {list.virtualItems.map(({ index, start }) => {
            const { id, title, status, context } = describe(items[index]);
            const active = index === activeIndex;
            const label = [title, context, status].filter(Boolean).join(', ');
            return (
              <button
                key={id}
                type="button"
                data-merge-row
                ref={active ? activeRow : undefined}
                tabIndex={active ? 0 : -1}
                aria-current={active || undefined}
                aria-label={label}
                title={context ? `${title} (${context})` : title}
                className={cn(
                  'absolute inset-x-0 flex h-[44px] items-center rounded-2xl px-3 text-left text-sm transition-[color,background-color,transform]',
                  active ? 'bg-ink/10 font-semibold text-ink' : 'text-ink-soft hover:bg-ink/5',
                )}
                style={{
                  transform: `translateY(${start}px)`,
                  transitionDuration: feedbackDuration,
                }}
                onClick={() => onSelect(index)}
              >
                <span className="min-w-0 truncate">{title}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
