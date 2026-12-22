import { useRef, type ReactNode } from 'react';
import { useIsPresent } from 'motion/react';
import { createPortal } from 'react-dom';
import { Button } from '../ui/Button';
import { useOptionalPomodoroContext } from '../../hooks/PomodoroContext';
import { PomodoroTimer } from './PomodoroTimer';
import { useStudyFrame } from './studyFrameContext';

/** The way back to the resting page. */
export function StudyLeaveButton({
  label,
  onLeave,
}: {
  label: string;
  onLeave: (anchor: HTMLDivElement) => void;
}) {
  const anchor = useRef<HTMLDivElement>(null);
  return (
    <div ref={anchor} className="relative shrink-0">
      <Button
        variant="ghost"
        size="sm"
        className="h-11 px-4"
        onClick={() => {
          if (anchor.current) onLeave(anchor.current);
        }}
      >
        {label}
      </Button>
    </div>
  );
}

/** The focus timer, once it is running. The card menu starts it. */
export function RunningFocusTimer() {
  const pomodoro = useOptionalPomodoroContext();
  return pomodoro && pomodoro.phase !== 'idle' ? <PomodoroTimer /> : null;
}

/** Page actions for a moment with no card on show. */
export function StudyLeaveActions({ onLeave }: { onLeave: () => void }) {
  const frame = useStudyFrame();
  if (!frame) return null;
  return (
    <FrameActions>
      <StudyLeaveButton label={frame.leaveLabel} onLeave={onLeave} />
      <RunningFocusTimer />
    </FrameActions>
  );
}

/** Puts a session's actions in the page header, until the session starts to leave. */
export function FrameActions({ children }: { children: ReactNode }) {
  const actions = useStudyFrame()?.actions;
  const present = useIsPresent();
  return actions && present ? createPortal(children, actions) : null;
}
