import { useLayoutEffect, useRef, type CSSProperties } from 'react';
import { speedMultiplier, useMotionSpeed } from '../../state/motionSpeed';
import type { BarState } from '../../state/courseBars';
import './CardStrip.css';
import './JoinedStrip.css';

export interface JoinedBar {
  id: string;
  /** From nothing to 1. */
  height: number;
  state: BarState;
  hue?: string;
  /** Starts the bars of another course, a little apart from the last. */
  first?: boolean;
}

const TRAVEL = 'cubic-bezier(.45, .02, .2, 1)';
const SETTLE = 'cubic-bezier(.3, 1.3, .4, 1)';

/**
 * Several courses standing in one chart. A bar that joins comes from wherever `place` says it was
 * drawn before, and goes back there when it leaves; the rest close up around it.
 */
export function JoinedStrip({
  bars,
  place,
}: {
  bars: JoinedBar[];
  place?: (id: string) => DOMRect | undefined;
}) {
  const [speed] = useMotionSpeed();
  const m = speedMultiplier(speed);
  const strip = useRef<HTMLSpanElement>(null);
  const leaving = useRef<HTMLSpanElement>(null);
  const was = useRef<Map<string, { x: number; width: number; bar: JoinedBar }>>(undefined);

  useLayoutEffect(() => {
    const root = strip.current;
    const under = leaving.current;
    if (!root || !under) return;
    const before = was.current;
    const now = new Map(
      [...root.children].map((element, index) => {
        const bar = element as HTMLElement;
        return [
          bars[index].id,
          { x: bar.offsetLeft, width: bar.offsetWidth, bar: bars[index], element: bar },
        ];
      }),
    );
    was.current = now;
    if (!before || !m || !root.animate) return;
    const home = root.getBoundingClientRect();
    const joining = [...now.values()].filter(({ bar }) => !before.has(bar.id));
    // Every step is added to what is already moving, so a second choice never makes one jump.
    const options = { composite: 'add', fill: 'backwards' } as const;
    for (const { bar, element, x, width } of now.values()) {
      const old = before.get(bar.id);
      if (!old) continue;
      const dx = old.x + old.width / 2 - x - width / 2;
      const sx = old.width / (width || 1);
      const sy = old.bar.height / (bar.height || 1);
      if (Math.abs(dx) > 0.5 || Math.abs(sx - 1) > 0.02)
        element.animate([{ translate: `${dx}px 0` }, { translate: '0 0' }], {
          ...options,
          duration: 420 * m,
          easing: TRAVEL,
        });
      if (Math.abs(sx - 1) > 0.02 || Math.abs(sy - 1) > 0.02)
        element.animate([{ scale: `${sx} ${sy}` }, { scale: '1 1' }], {
          ...options,
          duration: 420 * m,
          easing: sy === 1 ? TRAVEL : SETTLE,
        });
    }
    joining.forEach(({ bar, element, x, width }, index) => {
      const from = place?.(bar.id);
      const timing = {
        ...options,
        duration: (from ? 560 : 420) * m,
        delay: (110 * m * index) / joining.length,
      };
      if (!from) {
        element.animate([{ scale: '1 0' }, { scale: '1 1' }], { ...timing, easing: SETTLE });
        return;
      }
      const dx = from.left + from.width / 2 - home.left - x - width / 2;
      const dy = from.bottom - home.bottom;
      const size = `${from.width / (width || 1)} ${from.height / (home.height * bar.height || 1)}`;
      // Up first and across late, stretching on the way, so the bars pour rather than slide.
      element.animate(
        [
          { translate: `${dx}px ${dy}px`, easing: 'cubic-bezier(.5, 0, .6, .7)' },
          {
            translate: `${dx * 0.72}px ${dy * 0.3}px`,
            offset: 0.45,
            easing: 'cubic-bezier(.3, .5, .2, 1)',
          },
          { translate: '0 0' },
        ],
        timing,
      );
      element.animate(
        [{ scale: size }, { scale: '.7 1.12', offset: 0.6 }, { scale: '1 1' }],
        timing,
      );
    });
    const left = [...before.values()].filter(({ bar }) => !now.has(bar.id));
    left.forEach(({ bar, x, width }, index) => {
      const ghost = document.createElement('i');
      ghost.dataset.state = bar.state;
      ghost.style.cssText = `left:${x}px;width:${width}px;height:${home.height}px;transform:scaleY(${bar.height})`;
      if (bar.hue) ghost.style.setProperty('--strip-hue', bar.hue);
      under.append(ghost);
      const to = place?.(bar.id);
      const frames = to
        ? [
            { translate: '0 0', scale: '1 1' },
            {
              translate: `${to.left + to.width / 2 - home.left - x - width / 2}px ${to.bottom - home.bottom}px`,
              scale: `${to.width / (width || 1)} ${to.height / (home.height * bar.height || 1)}`,
            },
          ]
        : [{ scale: '1 1' }, { scale: '1 0' }];
      const flight = ghost.animate(frames, {
        duration: (to ? 420 : 240) * m,
        delay: (110 * m * index) / left.length,
        easing: TRAVEL,
        fill: 'both',
      });
      flight.onfinish = flight.oncancel = () => ghost.remove();
    });
  }, [bars, m, place]);

  return (
    <div className="joined-strip" aria-hidden="true">
      <span ref={leaving} className="card-strip joined-leaving" />
      <span
        ref={strip}
        className="card-strip"
        data-live=""
        data-dense={bars.length > 120 || undefined}
        style={{ '--strip-motion': m } as CSSProperties}
      >
        {bars.map((bar) => (
          <i
            key={bar.id}
            data-state={bar.state}
            data-first={bar.first || undefined}
            style={
              {
                '--strip-hue': bar.hue,
                transform: `scaleY(${bar.height.toFixed(3)})`,
              } as CSSProperties
            }
          />
        ))}
      </span>
    </div>
  );
}
