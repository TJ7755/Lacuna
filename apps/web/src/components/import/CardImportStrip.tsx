import { useLayoutEffect, useRef, type CSSProperties } from 'react';
import { speedMultiplier, useMotionSpeed } from '../../state/motionSpeed';
import '../course/CardStrip.css';

const MOST_BARS = 250;

/** A bar for each card. Only the new ones stand up, so typing never disturbs the rest. */
export function CardImportStrip({ count, hue }: { count: number; hue?: string }) {
  const [speed] = useMotionSpeed();
  const m = speedMultiplier(speed);
  const strip = useRef<HTMLSpanElement>(null);
  const had = useRef(0);
  const drawn = Math.min(count, MOST_BARS);
  useLayoutEffect(() => {
    const fresh = [...(strip.current?.children ?? [])].slice(had.current);
    had.current = drawn;
    if (!m) return;
    fresh.forEach((bar, index) =>
      bar.animate?.([{ transform: 'scaleY(0)' }, { transform: 'none' }], {
        duration: 420 * m,
        delay: (110 * m * index) / fresh.length,
        easing: 'cubic-bezier(.3, 1.3, .4, 1)',
        fill: 'backwards',
      }),
    );
  }, [drawn, m]);
  return (
    <div className="card-import-strip" aria-hidden="true">
      <span
        ref={strip}
        className="card-strip"
        data-live=""
        data-dense={drawn > 120 || undefined}
        style={{ '--strip-hue': hue } as CSSProperties}
      >
        {Array.from({ length: drawn }, (_, index) => (
          <i key={index} data-state="due" />
        ))}
      </span>
    </div>
  );
}
