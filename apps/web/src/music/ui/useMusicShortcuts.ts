import { useIsPresent } from 'motion/react';
import { useEffect, useRef } from 'react';

export function useMusicShortcuts(
  handler: (event: KeyboardEvent) => void,
  { enabled = true }: { enabled?: boolean } = {},
): void {
  const present = useIsPresent();
  const ref = useRef(handler);
  ref.current = handler;

  useEffect(() => {
    if (!enabled || !present) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.isComposing
      )
        return;
      if (event.repeat && !event.key.startsWith('Arrow')) return;
      const target = event.target;
      if (target instanceof HTMLElement) {
        if (target.closest('[role="dialog"]')) return;
        if (target.closest('summary') && (event.key === 'Enter' || event.key === ' ')) return;
        if (target.matches('input, textarea, select, [contenteditable]') && event.key !== 'Escape')
          return;
        if (
          target.matches('button, a') &&
          (event.key === 'Enter' || event.key === ' ') &&
          target.matches(':focus-visible')
        )
          return;
      }
      ref.current(event);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled, present]);
}
