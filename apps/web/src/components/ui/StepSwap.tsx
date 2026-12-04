import { forwardRef, useLayoutEffect, useRef } from 'react';
import { AnimatePresence, m as motion, useIsPresent } from 'motion/react';
import { speedMultiplier, useMotionSpeed } from '../../state/motionSpeed';

const EASE = [0.16, 1, 0.3, 1] as const;

interface StepMotion {
  direction: number;
  departure?: 'left' | 'right';
}

const VARIANTS = {
  enter: ({ direction }: StepMotion) =>
    direction === 0 ? { opacity: 0 } : { opacity: 0, x: 18 * direction },
  center: ({ direction }: StepMotion) => (direction === 0 ? { opacity: 1 } : { opacity: 1, x: 0 }),
  exit: ({ direction, departure }: StepMotion) => {
    if (departure) {
      return { opacity: 0, x: departure === 'left' ? -72 : 72, scale: 0.97, zIndex: 1 };
    }
    return direction === 0 ? { opacity: 0 } : { opacity: 0, x: -18 * direction };
  },
};

export function stepSwapTiming(multiplier: number) {
  return {
    duration: 0.22 * multiplier,
    ease: EASE,
  };
}

function fadeLiftTiming(entering: boolean, multiplier: number) {
  return {
    duration: (entering ? 0.26 : 0.1) * multiplier,
    delay: (entering ? 0.16 : 0) * multiplier,
    ease: EASE,
  };
}

const StepSwapSurface = forwardRef<
  HTMLDivElement,
  {
    stepMotion: StepMotion;
    effect: 'crossfade' | 'fade-lift';
    multiplier: number;
    motionEnabled: boolean;
    transition: ReturnType<typeof stepSwapTiming>;
    className?: string;
    children: React.ReactNode;
  }
>(function StepSwapSurface(
  { stepMotion, effect, multiplier, motionEnabled, transition, className, children },
  ref,
) {
  const isPresent = useIsPresent();
  return (
    <motion.div
      ref={ref}
      custom={stepMotion}
      variants={
        effect === 'fade-lift'
          ? {
              enter: { opacity: 0, y: 14 },
              center: {
                opacity: 1,
                y: 0,
                transition: fadeLiftTiming(true, multiplier),
              },
              exit: {
                opacity: 0,
                transition: fadeLiftTiming(false, multiplier),
              },
            }
          : VARIANTS
      }
      initial={motionEnabled ? 'enter' : false}
      animate={motionEnabled ? 'center' : undefined}
      exit={motionEnabled ? 'exit' : undefined}
      transition={transition}
      style={{ pointerEvents: isPresent ? 'auto' : 'none' }}
      inert={!isPresent}
      aria-hidden={!isPresent || undefined}
      className={className}
    >
      {children}
    </motion.div>
  );
});

/**
 * Crossfades one step of a surface into the next without remounting the chrome.
 * Forward is a short slide from the right, back from the left; direction 0 fades
 * in place and must not write a transform, or `position: fixed` descendants
 * would pin to this wrapper. `popLayout` keeps the
 * incoming step in flow so the panel height changes to the new content rather
 * than stacking both steps. The opt-in fade-lift effect separates the outgoing
 * and incoming controls with a short pause, avoiding an overlapping crossfade.
 */
export function StepSwap({
  stepKey,
  direction = 0,
  departure,
  children,
  className,
  moveFocus = false,
  effect = 'crossfade',
}: {
  stepKey: string;
  /** 1 = forward, -1 = back, 0 = fade only. */
  direction?: number;
  /** An explicit outgoing swipe for an action that files away the current step. */
  departure?: StepMotion['departure'];
  children: React.ReactNode;
  className?: string;
  /** Focus the new step's heading or first control. For dialogs, not page scenes. */
  moveFocus?: boolean;
  /** Fade out completely before the incoming controls lift into place. */
  effect?: 'crossfade' | 'fade-lift';
}) {
  const [motionSpeed] = useMotionSpeed();
  const multiplier = speedMultiplier(motionSpeed);
  const motionEnabled = multiplier > 0;
  const stepMotion = { direction, departure };
  const rootRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!moveFocus) return;
    const root = rootRef.current;
    if (!root) return;
    const headings = root.querySelectorAll<HTMLElement>('h1, h2');
    const target =
      headings[headings.length - 1] ??
      root.querySelector<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), textarea:not([disabled]), select:not([disabled])',
      );
    if (target?.matches('h1, h2') && !target.hasAttribute('tabindex')) {
      target.tabIndex = -1;
    }
    target?.focus({ preventScroll: true });
  }, [stepKey, moveFocus]);

  return (
    <div ref={rootRef} className="relative">
      <AnimatePresence initial={false} mode="popLayout" custom={stepMotion}>
        <StepSwapSurface
          key={stepKey}
          stepMotion={stepMotion}
          effect={effect}
          multiplier={multiplier}
          motionEnabled={motionEnabled}
          transition={stepSwapTiming(multiplier)}
          className={className}
        >
          {children}
        </StepSwapSurface>
      </AnimatePresence>
    </div>
  );
}
