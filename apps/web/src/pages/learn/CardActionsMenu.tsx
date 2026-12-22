import { useEffect, useId, useRef } from 'react';
import { AnimatePresence, m as motion } from 'motion/react';
import type { Card } from '@lacuna/core/db/types';
import {
  ClockIcon,
  EditIcon,
  FlagIcon,
  FocusIcon,
  FullscreenIcon,
  KeyboardIcon,
  MoreIcon,
  PauseIcon,
  RestoreIcon,
} from '../../components/ui/icons';
import { ExpandingActionPanel } from '../../components/ui/ExpandingActionPanel';
import { useOptionalPomodoroContext } from '../../hooks/PomodoroContext';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { cn } from '../../components/ui/cn';
import { scaledSpring } from '../../components/ui/motion';
import { TouchMenuSheet } from './TouchMenu';

/** Everything that can be done to the card being studied. */
export function CardActionsMenu({
  open,
  setOpen,
  disabled = false,
  plain = false,
  current,
  forecast,
  isTouchMode,
  canEditCurrent,
  onEdit,
  onToggleFlag,
  onBury,
  onSuspend,
  onShowShortcuts,
  focusMode,
  onToggleFocus,
  isFullscreen,
  onToggleFullscreen,
  m,
}: {
  open: boolean;
  setOpen: (open: boolean) => void;
  disabled?: boolean;
  /** Without a frame, beside the other quiet actions of the Study page. */
  plain?: boolean;
  current: Card | null;
  forecast?: string;
  isTouchMode: boolean;
  canEditCurrent: boolean;
  onEdit: () => void;
  onToggleFlag: () => void;
  onBury: () => void;
  onSuspend: () => void;
  onShowShortcuts: () => void;
  focusMode: boolean;
  onToggleFocus: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  m: number;
}) {
  const pomodoro = useOptionalPomodoroContext();
  const startTimer =
    plain && pomodoro?.phase === 'idle'
      ? () => {
          pomodoro.startFocus();
          setOpen(false);
        }
      : undefined;
  const menuTrigger = useRef<HTMLButtonElement>(null);
  const menuPanel = useFocusTrap(open && !isTouchMode);
  useEffect(() => {
    if (!open || isTouchMode) return;
    const outside = (event: PointerEvent) => {
      if (!menuTrigger.current?.parentElement?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open, isTouchMode, setOpen]);
  return (
    <div className={cn('relative', open && 'z-30')}>
      <button
        ref={menuTrigger}
        disabled={disabled}
        type="button"
        onClick={() => setOpen(!open)}
        aria-label="Card actions"
        aria-expanded={open}
        title="Card actions"
        className={cn(
          'flex h-11 w-11 items-center justify-center rounded-full transition-colors',
          plain
            ? 'text-ink-soft hover:bg-ink/5 hover:text-ink active:bg-ink/10'
            : 'border border-line-strong bg-surface text-ink hover:border-ink/40',
        )}
      >
        <motion.span
          className="inline-flex"
          animate={{ rotate: open ? 90 : 0 }}
          transition={scaledSpring(m, 480, 2 * Math.sqrt(480))}
        >
          <MoreIcon width={18} height={18} />
        </motion.span>
      </button>
      <AnimatePresence>
        {!disabled &&
          open &&
          current &&
          (isTouchMode ? (
            <TouchMenuSheet
              current={current}
              forecast={forecast}
              canEditCurrent={canEditCurrent}
              onEdit={onEdit}
              onToggleFlag={onToggleFlag}
              onBury={onBury}
              onSuspend={onSuspend}
              onShowShortcuts={onShowShortcuts}
              onToggleFocus={onToggleFocus}
              focusMode={focusMode}
              onStartTimer={startTimer}
              onClose={() => setOpen(false)}
              m={m}
            />
          ) : (
            menuTrigger.current && (
              <ExpandingActionPanel
                anchor={menuTrigger.current}
                label="Card actions"
                width={260}
                multiplier={m}
                trapRef={menuPanel}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') {
                    event.preventDefault();
                    event.stopPropagation();
                    setOpen(false);
                    // The study body's overlay handoff runs after this event.
                    requestAnimationFrame(() =>
                      menuTrigger.current?.focus({ preventScroll: true }),
                    );
                  }
                }}
                className="p-1.5"
              >
                {forecast && <p className="px-3 py-2.5 text-sm text-ink-soft">{forecast}</p>}
                {canEditCurrent &&
                  current.sequenceItemId === undefined &&
                  current.occlusionRegionId === undefined && (
                    <MenuItem
                      icon={<EditIcon width={16} height={16} />}
                      label="Edit card"
                      onClick={onEdit}
                    />
                  )}
                <MenuItem
                  icon={<FlagIcon width={16} height={16} />}
                  label={current.flagged ? 'Remove flag' : 'Flag card'}
                  description={
                    current.flagged ? undefined : 'Find it later; its schedule is unchanged.'
                  }
                  onClick={onToggleFlag}
                />
                <MenuItem
                  icon={<ClockIcon width={16} height={16} />}
                  label="Bury until tomorrow"
                  description="Back tomorrow."
                  onClick={onBury}
                />
                <MenuItem
                  icon={<PauseIcon width={16} height={16} />}
                  label="Suspend card"
                  description="Out of study until you resume it."
                  onClick={onSuspend}
                />
                <div className="mx-2 my-1.5 h-px bg-line" />
                {startTimer && (
                  <MenuItem
                    icon={<ClockIcon width={16} height={16} />}
                    label="Start focus timer"
                    onClick={startTimer}
                  />
                )}
                <MenuItem
                  icon={<FocusIcon width={16} height={16} />}
                  label={focusMode ? 'Leave focus mode' : 'Focus mode'}
                  onClick={onToggleFocus}
                />
                <MenuItem
                  icon={
                    isFullscreen ? (
                      <RestoreIcon width={16} height={16} />
                    ) : (
                      <FullscreenIcon width={16} height={16} />
                    )
                  }
                  label={isFullscreen ? 'Leave full screen' : 'Full screen'}
                  onClick={onToggleFullscreen}
                />
                <MenuItem
                  icon={<KeyboardIcon width={16} height={16} />}
                  label="Keyboard shortcuts"
                  onClick={onShowShortcuts}
                />
              </ExpandingActionPanel>
            )
          ))}
      </AnimatePresence>
    </div>
  );
}

function MenuItem({
  icon,
  label,
  description,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  description?: string;
  onClick: () => void;
}) {
  const descriptionId = useId();
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={description ? label : undefined}
      aria-describedby={description ? descriptionId : undefined}
      className="flex w-full min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[15px] text-ink transition-colors hover:bg-ink/5 active:bg-ink/10"
    >
      <span className="shrink-0 text-ink-faint">{icon}</span>
      {description ? (
        <span className="flex flex-col">
          <strong className="font-bold">{label}</strong>
          <span id={descriptionId} className="text-[13px] text-ink-faint">
            {description}
          </span>
        </span>
      ) : (
        label
      )}
    </button>
  );
}
