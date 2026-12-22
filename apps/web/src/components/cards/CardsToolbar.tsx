// Search field, filter chips and the shown count for the course Cards page. The filters
// are the structured ones the app already supports (see CardFilter in src/db/search.ts);
// chips combine with AND, as everywhere else those filters are used. Chips spring
// when pressed, scaled by the motion multiplier.

import type { Ref } from 'react';
import { m as motion } from 'motion/react';
import { SearchIcon } from '../ui/icons';
import { cn } from '../ui/cn';
import { scaledSpring } from '../ui/motion';
import { speedMultiplier, useMotionSpeed } from '../../state/motionSpeed';
import type { CardFilter } from '@lacuna/core/db/search';
import '../course/courseRows.css';

export const CARD_FILTER_CHIPS: readonly { value: CardFilter; label: string }[] = [
  { value: 'new', label: 'New' },
  { value: 'due', label: 'Due' },
  { value: 'leech', label: 'Leech' },
  { value: 'flagged', label: 'Flagged' },
  { value: 'suspended', label: 'Suspended' },
];

export function CardsToolbar({
  search,
  searchRef,
  onSearch,
  filters,
  onToggleFilter,
  counts,
  shown,
  pending,
}: {
  search: string;
  searchRef?: Ref<HTMLInputElement>;
  onSearch: (value: string) => void;
  filters: ReadonlySet<CardFilter>;
  onToggleFilter: (filter: CardFilter) => void;
  /** How many of the course's cards each chip would show on its own. */
  counts: Record<CardFilter, number>;
  shown?: number;
  pending: boolean;
}) {
  const [motionSpeed] = useMotionSpeed();
  const multiplier = speedMultiplier(motionSpeed);

  return (
    <div className="grid gap-1">
      <label className="course-find">
        <SearchIcon width={18} height={18} />
        <input
          ref={searchRef}
          data-scoped-find
          title="Find cards (Ctrl+F or Command+F)"
          type="search"
          aria-label="Search all cards"
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          placeholder="Find a card"
        />
        <span
          aria-live="polite"
          aria-busy={pending}
          className="flex-none text-[15px] text-ink-soft tabular-nums"
        >
          {shown !== undefined && `${shown} ${shown === 1 ? 'card' : 'cards'}`}
        </span>
      </label>
      <div role="group" aria-label="Filter cards" className="-ml-4 flex flex-wrap">
        {CARD_FILTER_CHIPS.map((chip) => {
          const active = filters.has(chip.value);
          return (
            <motion.button
              key={chip.value}
              type="button"
              aria-pressed={active}
              onClick={() => onToggleFilter(chip.value)}
              data-press=""
              whileTap={multiplier > 0 ? { scale: 0.94 } : undefined}
              transition={scaledSpring(multiplier, 520, 24)}
              className={cn(
                'inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-[15px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ink',
                active ? 'bg-ink/[0.09] text-ink' : 'text-ink-soft hover:text-ink',
              )}
            >
              {chip.label}
              <span className="font-normal tabular-nums opacity-70">{counts[chip.value]}</span>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}
