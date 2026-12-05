import { forwardRef, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, m as motion, useIsPresent, usePresenceData } from 'motion/react';
import { speedMultiplier, useMotionSpeed } from '../../state/motionSpeed';
import { cardExitTransition } from './cardExitTransition';
import { cardArrivalSpring } from './motion';

const EASE = [0.16, 1, 0.3, 1] as const;

export interface StepDeparture {
  from: string;
  side: 'left' | 'right';
}

interface StepMotion {
  direction: number;
  departure?: StepDeparture;
}

// The exit travels one pane width, measured in percentages. Decisions start at rest.
const CARD_EXIT_DISTANCE = 100;

/** Maximum time the outgoing card can retain resources used by its content. */
export function stepCardExitDuration(multiplier: number) {
  return cardExitTransition(multiplier, 0, CARD_EXIT_DISTANCE, 0).duration;
}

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
    stepKey: string;
    stepMotion: StepMotion;
    effect: 'crossfade' | 'fade-lift';
    multiplier: number;
    motionEnabled: boolean;
    transition: ReturnType<typeof stepSwapTiming>;
    className?: string;
    children: React.ReactNode;
  }
>(function StepSwapSurface(
  { stepKey, stepMotion, effect, multiplier, motionEnabled, transition, className, children },
  ref,
) {
  const isPresent = useIsPresent();
  const presenceMotion: StepMotion | undefined = usePresenceData();
  const [retainedDeparture, setRetainedDeparture] = useState<StepDeparture['side']>();
  const side =
    presenceMotion?.departure?.from === stepKey ? presenceMotion.departure.side : undefined;
  const departure = isPresent ? undefined : (retainedDeparture ?? side);
  // Presence shares the latest custom value across overlapping exits.
  if (departure !== retainedDeparture) setRetainedDeparture(departure);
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
          : {
              enter: ({ direction, departure }: StepMotion) =>
                departure
                  ? { opacity: 1, y: 12 }
                  : direction === 0
                    ? { opacity: 0 }
                    : { opacity: 0, x: 18 * direction },
              center: ({ direction, departure }: StepMotion) =>
                departure
                  ? { opacity: 1, x: 0, y: 0, transition: { y: cardArrivalSpring(multiplier) } }
                  : direction === 0
                    ? { opacity: 1 }
                    : { opacity: 1, x: 0 },
              exit: ({ direction, departure }: StepMotion) => {
                if (departure?.from === stepKey) {
                  const right = departure.side === 'right';
                  const x = right ? CARD_EXIT_DISTANCE : -CARD_EXIT_DISTANCE;
                  const flight = cardExitTransition(multiplier, 0, CARD_EXIT_DISTANCE, 0);
                  return {
                    opacity: 1,
                    x: `${x}%`,
                    // Clip only the moving card at the pane edge. The next card and
                    // any controls it opens keep their normal bounds.
                    clipPath: [
                      'inset(0% 0% 0% 0%)',
                      right ? 'inset(0% 100% 0% 0%)' : 'inset(0% 0% 0% 100%)',
                    ],
                    transition: {
                      x: flight,
                      clipPath: flight,
                      opacity: { duration: 0 },
                    },
                  };
                }
                return direction === 0 ? { opacity: 0 } : { opacity: 0, x: -18 * direction };
              },
            }
      }
      initial={motionEnabled ? 'enter' : false}
      animate={motionEnabled ? 'center' : undefined}
      exit={motionEnabled ? 'exit' : undefined}
      transition={transition}
      style={{ pointerEvents: isPresent ? 'auto' : 'none', zIndex: departure ? 1 : undefined }}
      data-step-departure={motionEnabled ? departure : undefined}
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
  /** An explicit swipe for the step that received a decision. */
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
        'button:not([disabled]), [href], [role="link"][tabindex="0"], input:not([disabled]), textarea:not([disabled]), select:not([disabled])',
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
          stepKey={stepKey}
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
