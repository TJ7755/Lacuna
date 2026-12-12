// Shared "course cockpit" header: schedule metadata, display title, and caller
// content beneath — typically a line of course facts. Used by CoursePath;
// LessonHeader carries the lesson-specific header.

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { m as motion } from 'motion/react';
import { speedMultiplier, useMotionSpeed } from '../../state/motionSpeed';
import { cn } from '../ui/cn';
import { CalendarIcon, EditIcon } from '../ui/icons';
import { motionTransition } from '../ui/motion';

interface CourseHeaderProps {
  /** e.g. "Exam 12 July 2026". */
  eyebrow?: string;
  /** Emphasises the schedule row for an imminent exam. */
  examUrgent?: boolean;
  title: string;
  /** Enables inline title editing. Omit for read-only/shared content. */
  onRename?: (name: string) => void | Promise<void>;
  /** Entity noun used by the rename control and input label. */
  renameLabel?: 'course' | 'lesson';
  /** Content under the title — typically a line of course facts. */
  children?: ReactNode;
  className?: string;
}

/**
 * Frame for a course/lesson header: display title, schedule row, and
 * caller-supplied content beneath (a line of course facts), so the same frame serves
 * both the CoursePath header and LessonView's leaner adoption.
 */
export function CourseHeader({
  eyebrow,
  examUrgent = false,
  title,
  onRename,
  renameLabel = 'course',
  children,
  className,
}: CourseHeaderProps) {
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(title);
  const [savingTitle, setSavingTitle] = useState(false);
  const [motionSpeed] = useMotionSpeed();
  const motionMultiplier = speedMultiplier(motionSpeed);
  const titleInput = useRef<HTMLInputElement>(null);
  const renameButton = useRef<HTMLButtonElement>(null);
  const wasEditingTitle = useRef(false);

  useEffect(() => {
    if (!editingTitle) setTitleDraft(title);
    if (wasEditingTitle.current && !editingTitle && document.activeElement === document.body) {
      renameButton.current?.focus();
    }
    wasEditingTitle.current = editingTitle;
  }, [editingTitle, title]);

  function startRename() {
    if (!onRename || savingTitle) return;
    setTitleDraft(title);
    setEditingTitle(true);
  }

  function cancelRename() {
    setTitleDraft(title);
    setEditingTitle(false);
  }

  async function commitRename() {
    if (!onRename || savingTitle) return;
    const name = titleDraft.trim();
    if (!name || name === title) {
      cancelRename();
      return;
    }
    setSavingTitle(true);
    try {
      await onRename(name);
      setEditingTitle(false);
    } catch {
      requestAnimationFrame(() => titleInput.current?.focus());
    } finally {
      setSavingTitle(false);
    }
  }

  return (
    <header
      data-course-title={renameLabel === 'course' ? '' : undefined}
      className={cn('relative', className)}
    >
      <div className="relative">
        {/* Align the rename control to the first line when a course title wraps across lines. */}
        <div
          className={cn('mb-2.5 flex min-w-0 gap-2', editingTitle ? 'items-center' : 'items-start')}
        >
          {editingTitle ? (
            <motion.input
              key="title-input"
              autoFocus
              onFocus={(event) => event.currentTarget.select()}
              ref={titleInput}
              value={titleDraft}
              onChange={(event) => setTitleDraft(event.target.value)}
              onBlur={() => void commitRename()}
              onKeyDown={(event) => {
                if (event.key === 'Enter') void commitRename();
                if (event.key === 'Escape') {
                  event.preventDefault();
                  cancelRename();
                }
              }}
              aria-label={renameLabel === 'course' ? 'Course name' : 'Lesson name'}
              disabled={savingTitle}
              layout={motionMultiplier > 0 ? 'position' : undefined}
              initial={motionMultiplier > 0 ? { opacity: 0, y: 3 } : false}
              animate={{ opacity: 1, y: 0 }}
              transition={motionTransition('feedback', motionMultiplier)}
              className="min-w-0 flex-1 rounded-lg border border-accent bg-paper/70 px-2 py-1 font-display text-4xl tracking-tight text-ink outline-none md:text-5xl"
            />
          ) : (
            <motion.h1
              key="display-title"
              data-course-title-text={renameLabel === 'course' ? '' : undefined}
              onDoubleClick={startRename}
              title={title}
              layout={motionMultiplier > 0 ? 'position' : undefined}
              initial={
                renameLabel !== 'course' && motionMultiplier > 0 ? { opacity: 0, y: 3 } : false
              }
              animate={{ opacity: 1, y: 0 }}
              transition={motionTransition('feedback', motionMultiplier)}
              className={cn(
                'line-clamp-3 min-w-0 break-words font-display text-4xl leading-[1.02] tracking-[-0.04em] md:text-[44px]',
                onRename && 'cursor-text',
              )}
            >
              {title}
            </motion.h1>
          )}
          {onRename && !editingTitle && (
            <button
              ref={renameButton}
              type="button"
              onClick={startRename}
              aria-label={`Rename ${renameLabel}`}
              title={`Rename ${renameLabel}`}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-faint transition-colors hover:bg-ink/5 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ink"
            >
              <EditIcon width={17} height={17} />
            </button>
          )}
        </div>
        {children && <div className="flex flex-wrap gap-x-8 gap-y-4">{children}</div>}
        {eyebrow && (
          <div
            role="group"
            aria-label="Study schedule"
            className={cn(
              'mt-6 flex items-center gap-2 border-t border-line pt-4 text-sm',
              examUrgent ? 'text-accent-ink' : 'text-ink-soft',
            )}
          >
            <CalendarIcon width={16} height={16} aria-hidden="true" />
            {eyebrow}
          </div>
        )}
      </div>
    </header>
  );
}
