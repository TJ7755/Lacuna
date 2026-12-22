import { m as motion, type MotionValue } from 'motion/react';
import { cn } from '../../components/ui/cn';
import { CheckIcon, CloseIcon } from '../../components/ui/icons';

/** Names the answer a swipe is about to give. */
export function SwipeCue({
  hint,
  opacity,
}: {
  hint: 'left' | 'right' | null;
  opacity: MotionValue<number>;
}) {
  if (!hint) return null;
  const Icon = hint === 'right' ? CheckIcon : CloseIcon;
  return (
    <motion.div
      aria-hidden="true"
      className={cn(
        'pointer-events-none absolute top-3 flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium',
        hint === 'right'
          ? 'left-4 bg-positive/10 text-positive'
          : 'right-4 bg-negative/10 text-negative',
      )}
      style={{ opacity }}
    >
      <Icon width={14} height={14} />
      {hint === 'right' ? 'Yes' : 'No'}
    </motion.div>
  );
}
