import { createContext, useContext, useLayoutEffect } from 'react';
import type { CourseBar } from '../../state/courseBars';

export interface StudyFrameView {
  title: string;
  bars: CourseBar[];
}

/** What a study session can ask of the page around it. */
export interface StudyFrameControls {
  courseId: string;
  /** False while the page rests on its first question. */
  started: boolean;
  start: () => void;
  /** Where the running session puts its actions, in the page header. */
  actions: HTMLElement | null;
  leaveLabel: string;
  /** Draws an answer at once, before the saved result arrives. Null takes it back. */
  predict: (cardId: string, correct: boolean | null) => void;
  /** Shows a session's own cards in place of the whole course. */
  show: (view: StudyFrameView | null) => void;
  setBare: (bare: boolean) => void;
}

/** Null when a session runs outside the Study page. */
export const StudyFrameContext = createContext<StudyFrameControls | null>(null);

export function useStudyFrame(): StudyFrameControls | null {
  return useContext(StudyFrameContext);
}

/** Gives a full page of work the whole Study page, without its title and strip. */
export function useBareFrame(bare = true): void {
  const setBare = useContext(StudyFrameContext)?.setBare;
  useLayoutEffect(() => {
    if (!bare || !setBare) return;
    setBare(true);
    return () => setBare(false);
  }, [bare, setBare]);
}
