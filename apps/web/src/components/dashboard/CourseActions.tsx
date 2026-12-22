import { scaledSpring } from '../ui/motion';
// The Today queue's course actions: a pointer-positioned context menu and the
// archive confirmation. Loaded on demand from the dashboard.

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { m as motion, useIsPresent } from 'motion/react';
import { ModalBackdrop } from '../ui/ModalBackdrop';
import { Button } from '../ui/Button';
import { updateCourse } from '../../db/courseRepository';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { speedMultiplier, useMotionSpeed } from '../../state/motionSpeed';
import type { Course } from '@lacuna/core/db/types';

export interface CourseMenuState {
  course: Course;
  position: { x: number; y: number };
  trigger: HTMLElement;
}

export function CourseContextMenu({
  course,
  position,
  trigger,
  onClose,
  onRename,
  onSettings,
  onArchive,
}: CourseMenuState & {
  onClose: (restoreFocus?: boolean) => void;
  /** Left out for a shared copy, whose name belongs to its author. */
  onRename?: () => void;
  onSettings: () => void;
  onArchive: () => void;
}) {
  const actions = [
    ...(onRename ? [{ label: 'Rename', run: onRename }] : []),
    { label: 'Course settings', run: onSettings },
    { label: 'Archive', run: onArchive },
  ];
  const menuRef = useRef<HTMLDivElement>(null);
  const [clampedPosition, setClampedPosition] = useState(position);

  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (!menu) return;
    const gutter = 8;
    const origin = trigger.getBoundingClientRect();
    const place = () => {
      const current = trigger.getBoundingClientRect();
      setClampedPosition({
        x: Math.max(
          gutter,
          Math.min(
            position.x + current.left - origin.left,
            window.innerWidth - menu.offsetWidth - gutter,
          ),
        ),
        y: Math.max(
          gutter,
          Math.min(
            position.y + current.top - origin.top,
            window.innerHeight - menu.offsetHeight - gutter,
          ),
        ),
      });
    };
    place();
    menu.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [position, trigger]);

  useEffect(() => {
    const closeOutside = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) onClose(false);
    };
    window.addEventListener('pointerdown', closeOutside);
    return () => window.removeEventListener('pointerdown', closeOutside);
  }, [onClose]);

  return createPortal(
    <div
      ref={menuRef}
      id="dashboard-course-actions"
      role="menu"
      aria-label={`Actions for ${course.name}`}
      className="flow-surface fixed z-[70] min-w-40 rounded-[18px] bg-surface-raised p-1.5 card-surface"
      style={{ left: clampedPosition.x, top: clampedPosition.y }}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Escape') {
          event.preventDefault();
          onClose();
        }
        if (event.key === 'Tab') onClose();
        const items = [
          ...event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'),
        ];
        const at = items.indexOf(document.activeElement as HTMLButtonElement);
        const next =
          event.key === 'ArrowDown'
            ? (at + 1) % items.length
            : event.key === 'ArrowUp'
              ? (at - 1 + items.length) % items.length
              : event.key === 'Home'
                ? 0
                : event.key === 'End'
                  ? items.length - 1
                  : null;
        if (next === null) return;
        event.preventDefault();
        items[next].focus();
      }}
    >
      {actions.map(({ label, run }) => (
        <button
          key={label}
          type="button"
          role="menuitem"
          className="flex min-h-11 w-full items-center rounded-xl px-3 py-2 text-left text-sm text-ink transition-colors hover:bg-ink/5 focus-visible:bg-ink/5 focus-visible:outline-none"
          onClick={run}
        >
          {label}
        </button>
      ))}
    </div>,
    document.body,
  );
}

export function ArchiveCourseDialog({
  course,
  onClose,
  onArchived,
}: {
  course: Course;
  onClose: () => void;
  onArchived: () => void;
}) {
  const present = useIsPresent();
  const trapRef = useFocusTrap(present, {
    autoFocusSelector: '[data-confirm-archive]',
    returnFocus: false,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [motionSpeed] = useMotionSpeed();
  const m = speedMultiplier(motionSpeed);

  async function confirmArchive() {
    setBusy(true);
    setError(null);
    try {
      await updateCourse(course.id, { archived: true });
      onArchived();
    } catch {
      setError('The course could not be archived. Nothing was changed.');
      setBusy(false);
    }
  }

  return createPortal(
    <motion.div
      ref={trapRef}
      data-course-archive-dialog
      inert={!present}
      aria-hidden={!present || undefined}
      className="fixed inset-0 z-[70] flex items-center justify-center p-4"
      initial={m > 0 ? { opacity: 0 } : false}
      animate={{ opacity: 1 }}
      exit={m > 0 ? { opacity: 0 } : undefined}
      transition={{ duration: 0.16 * m, ease: [0.16, 1, 0.3, 1] }}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Escape' && !busy) {
          event.preventDefault();
          onClose();
        }
      }}
    >
      <ModalBackdrop onClick={() => !busy && onClose()} />
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="archive-course-title"
        aria-describedby="archive-course-description"
        initial={m > 0 ? { opacity: 0, y: 12, scale: 0.98 } : false}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={m > 0 ? { opacity: 0, y: 12, scale: 0.98 } : undefined}
        transition={scaledSpring(m, 320, 30)}
        className="flow-surface relative z-10 w-full max-w-md rounded-3xl bg-surface p-6 card-surface"
      >
        <h2 id="archive-course-title" className="font-display text-2xl">
          Archive {course.name}?
        </h2>
        <p id="archive-course-description" className="mt-2 text-sm leading-relaxed text-ink-soft">
          This removes the course from active study and Today. Its lessons, cards and review history
          are preserved.
        </p>
        {error && (
          <p role="alert" className="mt-4 text-sm text-negative">
            {error}
          </p>
        )}
        <div className="mt-6 flex justify-end gap-3">
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            variant="primary"
            data-confirm-archive
            onClick={() => void confirmArchive()}
            disabled={busy}
          >
            Archive course
          </Button>
        </div>
      </motion.div>
    </motion.div>,
    document.body,
  );
}
