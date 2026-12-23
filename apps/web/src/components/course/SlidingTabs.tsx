import type { ReactNode } from 'react';
import { m as motion } from 'motion/react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AppLink as Link } from '../ui/AppLink';
import { speedMultiplier, useMotionSpeed } from '../../state/motionSpeed';
import { cn } from '../ui/cn';
import { ChevronDownIcon } from '../ui/icons';
import { scaledSpring } from '../ui/motion';
import { useCourseTabSlider } from './useCourseTabSlider';

export interface SlidingTab {
  label: string;
  to: string;
  /** Drawn in place of the label, which still names the tab. */
  icon?: ReactNode;
  /** Opens more of the section when its tab is pressed again. */
  more?: (anchor: HTMLElement) => void;
}

/** Links to the sections of a page, with a pill that slides or can be dragged to the current one. */
export function SlidingTabs({
  label,
  tabs,
  activeIndex,
}: {
  label: string;
  tabs: readonly SlidingTab[];
  activeIndex: number;
}) {
  const { key } = useLocation();
  const navigate = useNavigate();
  const [motionSpeed] = useMotionSpeed();
  const multiplier = speedMultiplier(motionSpeed);
  const slider = useCourseTabSlider(
    activeIndex,
    key,
    (index) => navigate(tabs[index].to),
    multiplier,
  );

  return (
    <nav
      ref={slider.track}
      aria-label={label}
      {...slider.handlers}
      // Scrolling is the last resort at large font scales: the bar slides rather than
      // wrapping its labels inside their tabs.
      className="section-tabs scrollbar-none relative flex h-11 max-w-full shrink-0 select-none items-center gap-0.5 overflow-x-auto rounded-full bg-ink/[0.06] p-1 text-sm max-sm:w-full"
    >
      {activeIndex >= 0 && (
        <motion.span
          initial={false}
          animate={{ scale: slider.pressed && multiplier > 0 ? 1.06 : 1 }}
          style={{ x: slider.x, width: slider.width }}
          data-course-tab-indicator=""
          aria-hidden="true"
          transition={scaledSpring(multiplier, 320, 36)}
          className="pointer-events-none absolute inset-y-1 left-0 -translate-x-1/2 rounded-full bg-surface shadow-[0_1px_2px_hsl(var(--ink)/0.08)]"
        />
      )}
      {tabs.map((tab, index) => {
        const active = index === activeIndex;
        return (
          <Link
            key={tab.label}
            to={tab.to}
            draggable={false}
            onDragStart={(event) => event.preventDefault()}
            // The held indicator is this control's own press feedback.
            data-press=""
            aria-current={active ? 'page' : undefined}
            aria-label={tab.label}
            aria-haspopup={active && tab.more ? 'dialog' : undefined}
            onClick={(event) => {
              if (!active || !tab.more || event.metaKey || event.ctrlKey || event.shiftKey) return;
              event.preventDefault();
              tab.more(event.currentTarget);
            }}
            onKeyDown={(event) => {
              if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
              const next =
                event.key === 'ArrowRight'
                  ? Math.min(index + 1, tabs.length - 1)
                  : event.key === 'ArrowLeft'
                    ? Math.max(index - 1, 0)
                    : event.key === 'Home'
                      ? 0
                      : event.key === 'End'
                        ? tabs.length - 1
                        : null;
              if (next === null) return;
              event.preventDefault();
              event.currentTarget.closest('nav')?.querySelectorAll('a')[next]?.focus();
              void navigate(tabs[next].to);
            }}
            className={cn(
              // The pseudo-element lifts the 36px pill to a 44px target, as PillToggleGroup's sm size does.
              "relative flex h-full items-center whitespace-nowrap rounded-full font-semibold transition-colors before:absolute before:-inset-y-1 before:inset-x-0 before:content-['']",
              tab.icon
                ? 'px-2.5 max-sm:px-1.5'
                : 'px-4 max-sm:flex-auto max-sm:justify-center max-sm:px-1.5 max-sm:text-[13px]',
              active ? 'text-ink' : 'text-ink-soft hover:text-ink',
            )}
          >
            <span className="relative z-10">{tab.icon ?? tab.label}</span>
            {active && tab.more && (
              <ChevronDownIcon
                width={11}
                height={11}
                aria-hidden="true"
                className="relative z-10 -mr-1 ml-1 max-sm:ml-0.5"
              />
            )}
          </Link>
        );
      })}
    </nav>
  );
}
