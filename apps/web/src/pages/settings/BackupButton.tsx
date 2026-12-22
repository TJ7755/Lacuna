import { forwardRef, useEffect, useRef, useState } from 'react';
import { m as motion } from 'motion/react';
import { Burst } from '../../components/ui/Celebration';
import { Button } from '../../components/ui/Button';
import { ArchiveIcon, CheckIcon } from '../../components/ui/icons';
import { scaledSpring } from '../../components/ui/motion';
import { speedMultiplier, useMotionSpeed } from '../../state/motionSpeed';
import { backupStatus } from './backupStatus';

type Phase = 'idle' | 'busy' | 'done';

/** How long the busy state shows at least, so a fast save still registers. */
const MIN_BUSY_MS = 450;
const DONE_MS = 2400;

/** Saves a restore point, showing that it has. */
export const BackupButton = forwardRef<
  HTMLButtonElement,
  {
    /** Time of the newest restore point, if there is one. */
    lastAt: number | null;
    /** Saves a restore point; resolves true when it was saved. */
    onBackUp: () => Promise<boolean>;
  }
>(function BackupButton({ lastAt, onBackUp }, ref) {
  const [motionSpeed] = useMotionSpeed();
  const multiplier = speedMultiplier(motionSpeed);
  const [phase, setPhase] = useState<Phase>('idle');
  const [bursts, setBursts] = useState(0);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  async function handleClick() {
    if (phase === 'busy') return;
    setPhase('busy');
    const hold = new Promise((resolve) => window.setTimeout(resolve, MIN_BUSY_MS * multiplier));
    const [saved] = await Promise.all([onBackUp(), hold]);
    if (!saved) {
      setPhase('idle');
      return;
    }
    setPhase('done');
    setBursts((count) => count + 1);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setPhase('idle'), DONE_MS);
  }

  return (
    <div className="relative w-full max-w-md">
      <p aria-live="polite" className="sr-only">
        {phase === 'done' ? 'Restore point saved just now' : backupStatus(lastAt).label}
      </p>
      <Button
        ref={ref}
        variant="primary"
        size="lg"
        onClick={() => void handleClick()}
        disabled={phase === 'busy'}
        aria-busy={phase === 'busy'}
        className="w-full"
      >
        <span className="inline-flex h-5 w-5 items-center justify-center">
          {phase === 'done' ? (
            <motion.span
              key={bursts}
              initial={multiplier > 0 ? { scale: 0, rotate: -30 } : false}
              animate={{ scale: 1, rotate: 0 }}
              transition={scaledSpring(multiplier, 520, 16)}
              className="inline-flex"
            >
              <CheckIcon width={20} height={20} />
            </motion.span>
          ) : (
            <ArchiveIcon
              width={20}
              height={20}
              className={phase === 'busy' && multiplier > 0 ? 'animate-pulse' : undefined}
            />
          )}
        </span>
        Back up now
      </Button>
      {bursts > 0 && phase === 'done' && (
        <Burst trigger={bursts} multiplier={multiplier} count={14} spread={70} />
      )}
    </div>
  );
});
