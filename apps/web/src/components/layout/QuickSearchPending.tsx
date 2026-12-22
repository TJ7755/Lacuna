import type { RefObject } from 'react';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { ModalBackdrop } from '../ui/ModalBackdrop';
import '../search/CommandPalette.css';

/** Search's own empty field, in its own place, until its code arrives. */
export function QuickSearchPending({
  onClose,
  returnFocusTarget,
}: {
  onClose: () => void;
  returnFocusTarget: RefObject<HTMLElement | null>;
}) {
  const trapRef = useFocusTrap(true, { returnFocus: false });

  function close() {
    onClose();
    requestAnimationFrame(() => returnFocusTarget.current?.focus());
  }

  return (
    <div
      ref={trapRef}
      role="dialog"
      aria-modal="true"
      aria-label="Quick search"
      className="fixed inset-0 z-50 flex items-start justify-center pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-[max(16dvh,env(safe-area-inset-top))]"
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        close();
      }}
    >
      <ModalBackdrop shade={30} onClick={close} />
      <div className="relative w-full max-w-[520px]">
        <div aria-hidden="true" className="palette-skin" />
        <div
          role="status"
          aria-label="Loading quick search"
          className="relative rounded-[26px] p-2 text-[1.1875rem] text-ink-faint"
        >
          <p className="px-3.5 pb-3.5 pt-2.5">Search…</p>
        </div>
        <button type="button" className="sr-only" onClick={close}>
          Close quick search
        </button>
      </div>
    </div>
  );
}
