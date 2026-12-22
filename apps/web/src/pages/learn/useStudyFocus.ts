import { useEffect, useRef } from 'react';
import type { Phase } from './types';

function availableControl(main: HTMLElement, selector: string): HTMLElement | undefined {
  return Array.from(main.querySelectorAll<HTMLElement>(selector)).find(
    (control) => !control.closest('[inert]'),
  );
}

/** A stable return point when grading or editing removes the focused control. */
export function useStudyFocus(
  cardId: string | undefined,
  phase: Phase,
  overlayOpen: boolean,
  /** Take the keyboard from the link that opened this page, so its keys work at once. */
  claimOnArrival = false,
) {
  const mainRef = useRef<HTMLElement>(null);
  const previous = useRef<{
    cardId?: string;
    phase?: Phase;
    overlayOpen?: boolean;
  }>({});
  useEffect(() => {
    const before = previous.current;
    previous.current = { cardId, phase, overlayOpen };
    const changedFace = before.phase !== phase && (phase === 'question' || phase === 'answer');
    const changedCard = before.cardId !== cardId;
    if (overlayOpen || !cardId || (!changedCard && !changedFace && !before.overlayOpen)) return;
    const main = mainRef.current;
    if (!main) return;
    const focused = document.activeElement;
    const arriving = claimOnArrival && before.cardId === undefined;
    if (!arriving && !before.overlayOpen && focused !== document.body && !main.contains(focused))
      return;
    if (phase === 'answer' && changedFace && focused?.closest('[data-study-card-id]')) return;
    const next =
      availableControl(main, '#study-typed-answer, #working-answer') ??
      availableControl(main, '[data-study-choices] input[type="radio"]:checked:not(:disabled)') ??
      availableControl(main, '[data-study-choices] input[type="radio"]:not(:disabled)') ??
      availableControl(main, '[data-flow-reveal] button:not(:disabled)') ??
      availableControl(main, '[data-study-reveal-only]');
    (next ?? main).focus({ preventScroll: true });
  }, [cardId, phase, overlayOpen, claimOnArrival]);
  return mainRef;
}
