import { m as motion } from 'motion/react';
import { expandingActionSpring } from '../ui/motion';

// The strokes of the tab's own chevron: its two legs grow through their shared point into a cross.
const CHEVRON = ['M6 9L12 15', 'M18 9L12 15'];
const CROSS = ['M6 6L18 18', 'M18 6L6 18'];

/** The chevron that opened the panel becomes its close mark, and goes back the same way. */
export function StudyCloseIcon({
  open,
  multiplier,
  box,
  drawn,
}: {
  open: boolean;
  multiplier: number;
  /** Where the trigger's chevron sits, measured from the trigger. */
  box: { left: number; top: number; size: number };
  /** Whether the trigger has a chevron at all. */
  drawn: boolean;
}) {
  const transition = expandingActionSpring(multiplier);
  const closed = { scale: 1, x: 0, opacity: drawn ? 1 : 0 };
  return (
    <motion.svg
      width={box.size}
      height={box.size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="absolute"
      style={{ left: box.left, top: box.top }}
      initial={multiplier > 0 ? closed : false}
      animate={open ? { scale: 16 / box.size, x: 4, opacity: 1 } : closed}
      exit={closed}
      transition={transition}
    >
      {CHEVRON.map((leg, index) => (
        <motion.path
          key={leg}
          initial={multiplier > 0 ? { d: leg } : false}
          animate={{ d: open ? CROSS[index] : leg }}
          exit={{ d: leg }}
          transition={transition}
        />
      ))}
    </motion.svg>
  );
}
