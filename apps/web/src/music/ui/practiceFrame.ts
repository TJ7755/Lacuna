import { createContext, useContext } from 'react';

export interface SprintView {
  phase: 'ready' | 'active' | 'summary';
  score: number;
  /** The best score before this round. */
  best: number;
  secondsLeft: number;
}

/** What a drill shares with the page around it: the chart above and the corner beside the title. */
export interface PracticeFrame {
  acts: HTMLElement | null;
  report: (sprint: SprintView | null) => void;
  /** Sends the right answer to its bar: the skill's own, or the next one of the round. */
  fly: (target: { skill: string } | { score: number }, from: Element | null) => void;
}

export const PracticeFrameContext = createContext<PracticeFrame>({
  acts: null,
  report: () => {},
  fly: () => {},
});

export const usePracticeFrame = () => useContext(PracticeFrameContext);
