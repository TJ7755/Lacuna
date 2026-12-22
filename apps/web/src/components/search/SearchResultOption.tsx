import { m as motion } from 'motion/react';
import { speedMultiplier, useMotionSpeed } from '../../state/motionSpeed';
import { motionTransition, scaledSpring } from '../ui/motion';
import { SearchResultContent } from './SearchResultContent';
import type { SearchHit } from './searchPresentation';

/** Shared selection and pointer feedback for full-page and quick-search results. */
export function SearchResultOption({
  hit,
  query,
  id,
  selected,
  index,
  onSelect,
  onOpen,
}: {
  hit: SearchHit;
  query: string;
  id: string;
  selected: boolean;
  index: number;
  onSelect: () => void;
  onOpen: () => void;
}) {
  const [speed] = useMotionSpeed();
  const multiplier = speedMultiplier(speed);
  const delay = Math.min(index * 0.018, 0.09) * multiplier;
  return (
    <motion.button
      initial={multiplier > 0 ? { opacity: 0, y: 6 } : false}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        y: { ...scaledSpring(multiplier, 420, 36), delay },
        opacity: { ...motionTransition('local', multiplier), delay },
      }}
      type="button"
      role="option"
      id={id}
      aria-selected={selected}
      onMouseMove={selected ? undefined : onSelect}
      onFocus={onSelect}
      onClick={onOpen}
      className={
        'flex min-h-11 w-full items-center gap-2.5 rounded-[18px] px-3.5 py-2 text-left active:bg-ink/10 ' +
        (selected ? 'bg-ink/[0.07]' : 'hover:bg-ink/5')
      }
    >
      <SearchResultContent hit={hit} query={query} compact />
    </motion.button>
  );
}
