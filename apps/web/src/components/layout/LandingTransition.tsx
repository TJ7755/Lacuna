import { useEffect, useRef, useState } from 'react';
import { m as motion } from 'motion/react';
import { getMotionMultiplier } from '../../state/motionSpeed';

// The overlay survives route navigation. Grow from the clicked link, navigate
// once covered, then lift a single accent surface to reveal the dashboard.
const BEGIN_EVENT = 'lacuna:landing-transition';
export const COVERED_EVENT = 'lacuna:landing-covered';
const ARRIVAL_KEY = 'lacuna.landingArrival';

const SWEEP_EASE = [0.16, 1, 0.3, 1] as const;
const REVEAL_EASE = [0.22, 1, 0.36, 1] as const;

interface Appearance {
  colour: string;
  radius: string;
}

export function beginLandingTransition(rect: DOMRect, appearance: Appearance): void {
  sessionStorage.setItem(ARRIVAL_KEY, '1');
  window.dispatchEvent(new CustomEvent(BEGIN_EVENT, { detail: { rect, ...appearance } }));
}

/** The route boundary can skip its fade while the solid launch cover is present. */
export function hasLandingArrival(): boolean {
  return sessionStorage.getItem(ARRIVAL_KEY) !== null;
}

/** One-shot check for the arrival flag set by beginLandingTransition. */
export function consumeLandingArrival(): boolean {
  const arrived = hasLandingArrival();
  if (arrived) sessionStorage.removeItem(ARRIVAL_KEY);
  return arrived;
}

interface Transition extends Appearance {
  id: number;
  rect: DOMRect;
  covered: boolean;
}

export function LandingTransition() {
  const [transition, setTransition] = useState<Transition | null>(null);
  const generation = useRef(0);

  useEffect(() => {
    const onBegin = (event: Event) => {
      setTransition({
        ...(event as CustomEvent<Omit<Transition, 'covered' | 'id'>>).detail,
        covered: false,
        id: ++generation.current,
      });
    };
    window.addEventListener(BEGIN_EVENT, onBegin);
    return () => window.removeEventListener(BEGIN_EVENT, onBegin);
  }, []);

  if (!transition) return null;
  const { rect, covered, colour, radius, id } = transition;
  const multiplier = getMotionMultiplier();

  return (
    <div className="fixed inset-0 z-[100]" data-landing-transition role="presentation">
      <motion.div
        key={covered ? 'reveal' : 'cover'}
        className={covered ? 'absolute inset-0' : 'absolute'}
        style={{
          backgroundColor: colour,
          willChange: 'transform',
          ...(!covered && {
            transformOrigin: '0 0',
            borderRadius: radius,
            height: rect.height,
            left: rect.left,
            top: rect.top,
            width: rect.width,
          }),
        }}
        initial={
          covered
            ? { transform: 'translateY(0%)' }
            : { transform: 'translate3d(0, 0, 0) scale(1, 1)', borderRadius: radius }
        }
        animate={
          covered
            ? { transform: 'translateY(-100%)' }
            : {
                transform: `translate3d(${-rect.left}px, ${-rect.top}px, 0) scale(${innerWidth / rect.width}, ${innerHeight / rect.height})`,
                borderRadius: '0px',
              }
        }
        transition={
          covered
            ? { duration: 0.24 * multiplier, ease: REVEAL_EASE }
            : {
                transform: { duration: 0.24 * multiplier, ease: SWEEP_EASE },
                borderRadius: { duration: 0.08 * multiplier, ease: SWEEP_EASE },
              }
        }
        onAnimationComplete={() => {
          if (id !== generation.current) return;
          if (covered) {
            setTransition(null);
            return;
          }
          window.dispatchEvent(new CustomEvent(COVERED_EVENT));
          setTransition((current) => (current ? { ...current, covered: true } : null));
        }}
      />
    </div>
  );
}
