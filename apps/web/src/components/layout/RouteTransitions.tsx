import { forwardRef, useCallback, useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { AnimatePresence, m as motion, useIsPresent } from 'motion/react';
import { CourseSectionNavigation } from '../course/CourseSectionNavigation';
import { drawsOwnColumn, headedCourseId, ownsPageFrame } from '../course/courseSections';

/** How far a course tab drifts as it fades in: a nudge that says which way, not a full slide. */
const TAB_DRIFT_PX = 24;

/**
 * Ordinary destinations fade in over a page that leaves at once, so two pages never
 * overlap. Adjacent course tabs also drift a little in the direction of travel. Both
 * settle with no transform left behind, so fixed descendants stay viewport-bound.
 */
const ROUTE_VARIANTS = {
  enter: (direction: number) =>
    direction === 0 ? { opacity: 0 } : { opacity: 0, x: TAB_DRIFT_PX * direction },
  center: { opacity: 1, x: 0 },
  exit: (direction: number) => ({
    opacity: 0,
    x: -TAB_DRIFT_PX * direction * 0.5,
    transition: { duration: 0 },
  }),
};

export function RouteTransitions({
  pathname,
  direction,
  multiplier,
  children,
}: {
  pathname: string;
  direction: number;
  multiplier: number;
  children: ReactNode;
}) {
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
  }, []);
  const framed = ownsPageFrame(pathname);
  const headed = headedCourseId(pathname);
  const column = drawsOwnColumn(pathname);
  return (
    <div className={framed ? 'h-full' : column ? 'course-page' : 'min-h-full'}>
      {headed && <CourseSectionNavigation key={headed} courseId={headed} pathname={pathname} />}
      {/* The persistent chrome stays outside this clipped viewport. The departing page
          leaves at once, so popLayout never shows two pages at the same time.
          AnimatePresence supplies the latest direction to the departing page too. */}
      <div
        data-course-content={column ? '' : undefined}
        className={
          framed ? 'relative h-full' : column ? 'relative overflow-x-clip' : 'relative min-h-full'
        }
      >
        <AnimatePresence custom={direction} mode="popLayout">
          <RoutePage
            key={pathname}
            pathname={pathname}
            direction={direction}
            multiplier={multiplier}
            entering={mounted.current}
          >
            {children}
          </RoutePage>
        </AnimatePresence>
      </div>
    </div>
  );
}

const RoutePage = forwardRef<
  HTMLDivElement,
  {
    pathname: string;
    direction: number;
    multiplier: number;
    entering: boolean;
    children: ReactNode;
  }
>(function RoutePage({ pathname, direction, multiplier, entering, children }, ref) {
  const present = useIsPresent();
  const pageRef = useRef<HTMLDivElement | null>(null);
  const assignRef = useCallback(
    (node: HTMLDivElement | null) => {
      pageRef.current = node;
      if (typeof ref === 'function') ref(node);
      else if (ref) ref.current = node;
    },
    [ref],
  );

  useLayoutEffect(() => {
    const page = pageRef.current;
    if (!page) return;
    if (present) {
      page.removeAttribute('aria-hidden');
      return;
    }
    const focused = document.activeElement;
    if (focused instanceof HTMLElement && page.contains(focused)) focused.blur();
    page.setAttribute('aria-hidden', 'true');
  }, [present]);

  return (
    <motion.div
      ref={assignRef}
      inert={!present}
      data-route-content={pathname}
      custom={direction}
      variants={ROUTE_VARIANTS}
      initial={multiplier > 0 && entering ? 'enter' : 'center'}
      animate={multiplier > 0 ? 'center' : undefined}
      exit={multiplier > 0 ? 'exit' : undefined}
      transition={{
        duration: (direction === 0 ? 0.16 : 0.22) * multiplier,
        ease: [0.16, 1, 0.3, 1],
      }}
      // PopLayout can retain the departing page. Clip its box out of the
      // scroll range while keeping descendants rendered for animation cleanup.
      className={
        present
          ? ownsPageFrame(pathname)
            ? 'h-full w-full'
            : 'min-h-full w-full'
          : 'max-h-0 w-full overflow-clip'
      }
    >
      {children}
    </motion.div>
  );
});
