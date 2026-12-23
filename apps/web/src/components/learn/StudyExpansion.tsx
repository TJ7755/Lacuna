import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { m as motion, useIsPresent } from 'motion/react';
import { createPortal } from 'react-dom';
import { speedMultiplier, useMotionSpeed } from '../../state/motionSpeed';
import { expandingActionSpring } from '../ui/motion';
import { FlowExpansionSurface } from '../ui/FlowExpansionSurface';
import { StudyCloseIcon } from './StudyCloseIcon';

/** The panel's own top row. It grows this far past the trigger on every side but its open one. */
const HEADER = 48;
const OUTSET = 8;

/** Where the trigger draws its label and chevron, so the panel can take over from them exactly. */
function faceOf(anchor: HTMLElement) {
  const from = anchor.getBoundingClientRect();
  const text = document.createTreeWalker(anchor, NodeFilter.SHOW_TEXT).nextNode();
  const range = document.createRange();
  range.selectNodeContents(text ?? anchor);
  const label = range.getBoundingClientRect();
  const chevron = anchor.querySelector('svg')?.getBoundingClientRect();
  const drawn = Boolean(chevron?.width);
  const style = getComputedStyle(text?.parentElement ?? anchor);
  return {
    text: anchor.textContent,
    // A tab's background is the pill behind it, not its own.
    fill: getComputedStyle(
      anchor.parentElement?.querySelector('[data-course-tab-indicator]') ?? anchor,
    ).backgroundColor,
    font: {
      fontSize: style.fontSize,
      fontWeight: style.fontWeight,
      letterSpacing: style.letterSpacing,
      lineHeight: `${label.height}px`,
    },
    label: { left: label.left - from.left, top: label.top - from.top },
    drawn,
    chevron:
      chevron && drawn
        ? { left: chevron.left - from.left, top: chevron.top - from.top, size: chevron.width }
        : { left: label.right - from.left + 4, top: from.height / 2 - 6, size: 12 },
  };
}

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
  const [face] = useState(() => faceOf(anchor));
  const rise = Math.max(0, (HEADER - origin.height) / 2);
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
      const height = Math.min(element.scrollHeight + HEADER, window.innerHeight - 32);
      setBounds({
        left: Math.max(
          16,
          Math.min(
            edge === 'left-0' ? rect.left - OUTSET : rect.right + OUTSET - panelWidth,
            window.innerWidth - panelWidth - 16,
          ),
        ),
        top: Math.max(
          16,
          Math.min(
            rect.top - Math.max(0, (HEADER - rect.height) / 2),
            window.innerHeight - height - 16,
          ),
        ),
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
      // The outline is painted, so a border would only push the label off its place.
      style={{ zIndex: present ? 50 : 20, borderWidth: 0 }}
      className="flow-expansion fixed z-50 overflow-hidden bg-surface-raised text-ink card-surface"
    >
      <FlowExpansionSurface
        triggerWidth={origin.width}
        triggerHeight={origin.height}
        restFill={face.fill}
      />
      <motion.button
        type="button"
        aria-label="Close other ways to study"
        onClick={onClose}
        onPointerDown={() => {
          returnFocus.current = false;
        }}
        data-press="none"
        data-flow-feedback
        // The surface grows outwards while its label holds still on the page.
        initial={multiplier > 0 ? { ...originColours, x: 0, y: 0 } : false}
        animate={{
          x: edge === 'left-0' ? OUTSET : -OUTSET,
          y: rise,
          backgroundColor: 'rgba(0, 0, 0, 0)',
          color: headerInk,
        }}
        exit={{ ...originColours, x: 0, y: 0 }}
        transition={{
          ...expandingActionSpring(multiplier),
          backgroundColor: { duration: 0.18 * multiplier, ease: 'linear' },
          color: { duration: 0.18 * multiplier, ease: 'linear' },
        }}
        className={`${edge} absolute top-0 z-10 select-none whitespace-nowrap before:absolute before:-inset-1 before:content-['']`}
        style={{
          width: origin.width,
          height: origin.height,
          borderRadius: origin.height / 2,
          ...face.font,
        }}
      >
        <span className="absolute" style={face.label}>
          {face.text}
        </span>
        <StudyCloseIcon
          open={present}
          multiplier={multiplier}
          box={face.chevron}
          drawn={face.drawn}
        />
      </motion.button>
      {/* Keep the final-width body still while the shell reveals it. */}
      <div
        data-flow-expansion-content
        className={`${edge} absolute top-0 pt-12 text-ink`}
        style={{ width }}
      >
        <div className="max-h-[calc(100dvh-80px)] overflow-y-auto">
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
