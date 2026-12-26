import { useEffect, useRef } from 'react';
import type { Phase } from './types';

function availableControl(main: HTMLElement, selector: string): HTMLElement | undefined {
  return Array.from(main.querySelectorAll<HTMLElement>(selector)).find(
    (control) => !control.closest('[inert]'),
  );
}

function deferredPrimaryControl(main: HTMLElement): HTMLElement | undefined {
  return (
    availableControl(main, '#study-typed-answer, #working-answer') ??
    availableControl(main, '[data-study-choices] input[type="radio"]:checked:not(:disabled)') ??
    availableControl(main, '[data-study-choices] input[type="radio"]:not(:disabled)')
  );
}

/** A stable return point when grading or editing removes the focused control. */
export function useStudyFocus(cardId: string | undefined, phase: Phase, overlayOpen: boolean) {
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
    if (!before.overlayOpen && focused !== document.body && !main.contains(focused)) return;
    if (phase === 'answer' && changedFace && focused?.closest('[data-study-card-id]')) return;
    const primary = deferredPrimaryControl(main);
    const initialTarget =
      primary ??
      availableControl(main, '[data-flow-reveal] button:not(:disabled)') ??
      availableControl(main, '[data-study-reveal-only]') ??
      main;
    initialTarget.focus({ preventScroll: true });
    if (primary || phase !== 'question' || typeof MutationObserver === 'undefined') return;
    // Lazy-loaded study faces and choice controls can mount after initial card entry.
    const observer = new MutationObserver(() => {
      const deferred = deferredPrimaryControl(main);
      if (!deferred) return;
      observer.disconnect();
      const active = document.activeElement;
      if (active === document.body || active === main || active === initialTarget) {
        deferred.focus({ preventScroll: true });
      }
    });
    observer.observe(main, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [cardId, phase, overlayOpen]);
  return mainRef;
}
