import type { Ref } from 'react';
import type { useVirtualList } from '../../hooks/useVirtualList';
import { speedMultiplier, useMotionSpeed } from '../../state/motionSpeed';
import { CheckIcon, SearchIcon } from '../ui/icons';
import { cn } from '../ui/cn';
import { MOTION_DURATION } from '../ui/motion';
import '../course/courseRows.css';

export const MERGE_REVIEW_GRID =
  // On a narrow screen the change being decided comes before the list of them.
  '@container grid grid-cols-[minmax(0,1fr)] items-start gap-7 lg:grid-cols-[minmax(12rem,0.85fr)_minmax(0,2.65fr)] max-lg:[&>:last-child]:order-first';

type Change = { id: string; title: string; context: string; status: string };

export type MergeChangeListSelection = {
  active: boolean;
  selected: ReadonlySet<string>;
  onToggle: (id: string, shiftKey: boolean) => void;
};

export function MergeChangeList<T>({
  items,
  describe,
  list,
  activeIndex,
  activeRow,
  query,
  onQuery,
  onSelect,
  selection,
}: {
  items: T[];
  describe: (item: T) => Change;
  list: ReturnType<typeof useVirtualList>;
  activeIndex: number;
  activeRow: Ref<HTMLButtonElement>;
  query: string;
  onQuery: (query: string) => void;
  onSelect: (index: number) => void;
  selection?: MergeChangeListSelection;
}) {
  const [motionSpeed] = useMotionSpeed();
  const feedbackDuration = `${MOTION_DURATION.feedback * speedMultiplier(motionSpeed)}s`;
  const selecting = selection?.active === true;

  return (
    <div className="min-w-0 space-y-2">
      <label className="course-find px-3">
        <SearchIcon width={18} height={18} aria-hidden="true" />
        <input
          type="search"
          aria-label="Find a change"
          placeholder="Search"
          value={query}
          onChange={(event) => onQuery(event.target.value)}
        />
      </label>
      <div className="max-h-[min(34rem,52vh)] overflow-y-auto" aria-label="Merge changes">
        <div ref={list.containerRef} className="relative" style={{ height: list.totalHeight }}>
          {list.virtualItems.map(({ index, start }) => {
            const { id, title, status, context } = describe(items[index]);
            const active = index === activeIndex;
            const isSelected = selecting && selection.selected.has(id);
            const label = [title, context, status].filter(Boolean).join(', ');
            return (
              <button
                key={id}
                type="button"
                data-merge-row
                ref={active ? activeRow : undefined}
                tabIndex={active ? 0 : -1}
                aria-current={!selecting && active ? true : undefined}
                aria-pressed={selecting ? isSelected : undefined}
                aria-label={label}
                title={context ? `${title} (${context})` : title}
                className={cn(
                  'absolute inset-x-0 flex h-[44px] items-center gap-2.5 rounded-2xl px-3 text-left text-sm transition-[color,background-color,transform]',
                  selecting
                    ? isSelected
                      ? 'bg-accent-soft font-semibold text-ink'
                      : active
                        ? 'bg-ink/5 text-ink'
                        : 'text-ink-soft hover:bg-ink/5'
                    : active
                      ? 'bg-ink/10 font-semibold text-ink'
                      : 'text-ink-soft hover:bg-ink/5',
                )}
                style={{
                  transform: `translateY(${start}px)`,
                  transitionDuration: feedbackDuration,
                }}
                onClick={(event) => {
                  if (selecting) selection.onToggle(id, event.shiftKey);
                  onSelect(index);
                }}
              >
                {selecting && (
                  <span
                    aria-hidden="true"
                    style={{ transitionDuration: feedbackDuration }}
                    className={cn(
                      'grid size-5 shrink-0 place-items-center rounded-full border transition-colors',
                      isSelected ? 'border-accent bg-accent text-accent-fg' : 'border-line-strong',
                    )}
                  >
                    <CheckIcon
                      width={12}
                      height={12}
                      className={cn('transition-opacity', !isSelected && 'opacity-0')}
                      style={{ transitionDuration: feedbackDuration }}
                    />
                  </span>
                )}
                <span className="min-w-0 truncate">{title}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
