import { useEffect, useRef } from 'react';
import { recordUsageAction } from '../usage/actions';

/** Single-key page shortcuts, keyed by lower-case key. Missing or undefined entries are inert. */
export type PageShortcuts = Record<string, (() => void) | undefined>;

function ownsKeyboardInput(target: EventTarget | null) {
  if (!(target instanceof Element)) return false;
  return Boolean(
    target.closest(
      'input,textarea,select,[role=radiogroup],[role=textbox],[role=searchbox],[role=combobox],[role=listbox]',
    ) ||
    (target instanceof HTMLElement && target.isContentEditable) ||
    target.closest('[contenteditable]')?.matches(':not([contenteditable="false" i])'),
  );
}

/**
 * Capture before the shell so the page can claim shared keys such as "/". The shell's own keys
 * use `fallback`, so any page or control that wants one gets it first.
 */
export function usePageShortcuts(shortcuts: PageShortcuts, { fallback = false } = {}) {
  const ref = useRef(shortcuts);
  ref.current = shortcuts;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.defaultPrevented) return;
      if (e.isComposing || e.keyCode === 229 || ownsKeyboardInput(e.target)) return;
      const action = ref.current[e.key.toLowerCase()];
      if (!action) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.isTrusted) recordUsageAction('shortcut', 'shortcut');
      action();
    };
    window.addEventListener('keydown', onKey, !fallback);
    return () => window.removeEventListener('keydown', onKey, !fallback);
  }, [fallback]);
}
