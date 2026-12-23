import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { m as motion, useIsPresent } from 'motion/react';
import { createPortal } from 'react-dom';
import { speedMultiplier, useMotionSpeed } from '../../state/motionSpeed';
import { expandingActionSpring } from '../ui/motion';
import { FlowExpansionSurface } from '../ui/FlowExpansionSurface';
import { StudyActionIcon } from './StudyActionIcon';

/** The Study surface grows from its trigger without obscuring the surrounding course. */
export function StudyExpansion({
  anchor,
  onClose,
  children,
}: {
  anchor: HTMLElement;
  onClose: () => void;
  children: ReactNode;
}) {
  // Presence updates during retained exits, so the portal can yield to Other ways' z-30 wrapper.
  const present = useIsPresent();
  const surface = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const [origin, setOrigin] = useState(() => anchor.getBoundingClientRect());
  const [originColours] = useState(() => {
    const style = getComputedStyle(anchor);
    return { backgroundColor: style.backgroundColor, color: style.color };
  });
  // The panel opens towards the side with more room, so its label stays where it was pressed.
  const [edge] = useState(() =>
    origin.left < window.innerWidth - origin.right ? 'left-0' : 'right-0',
  );
  const [label] = useState(() => anchor.textContent);
  const [triggerFontSize] = useState(() => getComputedStyle(anchor).fontSize);
  const [headerInk, setHeaderInk] = useState(originColours.color);
  const [bounds, setBounds] = useState(() => ({
    left: origin.left,
    top: origin.top,
    width: origin.width,
    height: origin.height,
  }));
  const [speed] = useMotionSpeed();
  const multiplier = speedMultiplier(speed);
  const width = Math.min(448, window.innerWidth - 32);
  const returnFocus = useRef(true);
  const [anchorVisibility] = useState(() => anchor.style.visibility);

  useLayoutEffect(() => {
    if (surface.current) setHeaderInk(getComputedStyle(surface.current).color);
    const element = content.current;
    if (!element) return;
    const measure = () => {
      const rect = anchor.getBoundingClientRect();
      setOrigin(rect);
      const panelWidth = Math.min(448, window.innerWidth - 32);
      const height = Math.min(element.scrollHeight + 44, window.innerHeight - 32);
      setBounds({
        left: Math.max(
          16,
          Math.min(
            edge === 'left-0' ? rect.left : rect.right - panelWidth,
            window.innerWidth - panelWidth - 16,
          ),
        ),
        top: Math.max(16, Math.min(rect.top, window.innerHeight - height - 16)),
        width: panelWidth,
        height,
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [anchor, edge]);

  useLayoutEffect(() => {
    const opacity = anchor.style.opacity;
    anchor.style.opacity = '0';
    return () => {
      anchor.style.opacity = opacity;
      anchor.style.visibility = anchorVisibility;
    };
  }, [anchor, anchorVisibility]);

  useLayoutEffect(() => {
    if (!present) return;
    returnFocus.current = true;
    anchor.style.visibility = 'hidden';
    anchor.setAttribute('aria-expanded', 'true');
    content.current?.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
    const outside = (event: PointerEvent) => {
      if (!surface.current?.contains(event.target as Node)) {
        returnFocus.current = false;
        onClose();
      }
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        event.preventDefault();
        returnFocus.current = true;
        onClose();
      }
    };
    const focusOutside = (event: FocusEvent) => {
      if (!surface.current?.contains(event.target as Node)) {
        returnFocus.current = false;
        onClose();
      }
    };
    document.addEventListener('focusin', focusOutside);
    document.addEventListener('pointerdown', outside);
    window.addEventListener('keydown', escape);
    return () => {
      anchor.style.visibility = anchorVisibility;
      anchor.setAttribute('aria-expanded', 'false');
      document.removeEventListener('focusin', focusOutside);
      document.removeEventListener('pointerdown', outside);
      window.removeEventListener('keydown', escape);
      if (returnFocus.current && anchor.isConnected) anchor.focus();
    };
  }, [anchor, anchorVisibility, onClose, present]);

  return createPortal(
    <motion.div
      ref={surface}
      data-expanding-action="study"
      role="region"
      aria-label="Other ways to study"
      inert={!present}
      aria-hidden={!present || undefined}
      initial={
        multiplier > 0
          ? {
              left: origin.left,
              top: origin.top,
              width: origin.width,
              height: origin.height,
              borderRadius: origin.height / 2,
            }
          : false
      }
      animate={{
        ...bounds,
        borderRadius: 36,
      }}
      exit={{
        left: origin.left,
        top: origin.top,
        width: origin.width,
        height: origin.height,
        borderRadius: origin.height / 2,
      }}
      transition={expandingActionSpring(multiplier)}
      style={{ zIndex: present ? 50 : 20 }}
      className="flow-expansion fixed z-50 overflow-hidden bg-surface-raised text-ink card-surface"
    >
      <FlowExpansionSurface triggerWidth={origin.width} triggerHeight={origin.height} />
      <motion.button
        type="button"
        aria-label="Close other ways to study"
        onClick={onClose}
        onPointerDown={() => {
          returnFocus.current = false;
        }}
        data-press="none"
        data-flow-feedback
        initial={multiplier > 0 ? originColours : false}
        animate={{
          backgroundColor: 'rgba(0, 0, 0, 0)',
          color: headerInk,
        }}
        exit={originColours}
        transition={{
          ...expandingActionSpring(multiplier),
          backgroundColor: { duration: 0.18 * multiplier, ease: 'linear' },
          color: { duration: 0.18 * multiplier, ease: 'linear' },
        }}
        className={`${edge} absolute top-0 z-10 flex select-none min-h-11 items-center justify-center gap-2 px-3 text-sm font-semibold focus-visible:outline-offset-[-3px]`}
        style={{
          minWidth: origin.width,
          height: origin.height,
          borderRadius: origin.height / 2,
          fontSize: triggerFontSize,
        }}
      >
        <span className="inline-flex items-center gap-2">
          <span>{label}</span>
          <StudyActionIcon open={present} multiplier={multiplier} />
        </span>
      </motion.button>
      {/* Keep the final-width body still while the shell reveals it. */}
      <div
        data-flow-expansion-content
        className={`${edge} absolute top-0 pt-11 text-ink`}
        style={{ width }}
      >
        <div className="max-h-[calc(100dvh-76px)] overflow-y-auto">
          <motion.div
            ref={content}
            className="p-3 pt-2"
            initial={{ opacity: 0 }}
            animate={{ opacity: present ? 1 : 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.12 * multiplier }}
          >
            {children}
          </motion.div>
        </div>
      </div>
    </motion.div>,
    document.body,
  );
}
