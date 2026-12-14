import { m } from 'motion/react';
import { expandingActionSpring } from '../../components/ui/motion';
import { speedMultiplier, useMotionSpeed } from '../../state/motionSpeed';

export function ModuleSurface({ desk = false }: { desk?: boolean }) {
  const [speed] = useMotionSpeed();
  const multiplier = speedMultiplier(speed);
  return (
    <m.span
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 -z-10"
      layoutId={multiplier ? 'music-launch' : undefined}
      transition={expandingActionSpring(multiplier)}
      style={{
        border: desk ? 'var(--rule)' : undefined,
        borderRadius: desk ? 28 : 24,
        backgroundColor: desk ? 'hsl(var(--surface))' : 'hsl(var(--accent))',
      }}
    />
  );
}
