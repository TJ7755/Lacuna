// PROTOTYPE, throwaway. On a phone the list is a page of its own. The three bars at the top open it, and choosing anything closes it.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import './phone.css';

export function PhoneList() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    document.documentElement.toggleAttribute('data-list-open', open);
    const nav = document.querySelector('nav'),
      pick = (e: Event) => {
        if ((e.target as Element).closest('button')) setOpen(false);
      },
      key = (e: KeyboardEvent) => {
        if (open && e.key === 'Escape') {
          e.stopPropagation();
          setOpen(false);
        }
      };
    nav?.addEventListener('click', pick);
    addEventListener('keydown', key, true);
    return () => {
      nav?.removeEventListener('click', pick);
      removeEventListener('keydown', key, true);
    };
  }, [open]);
  return createPortal(
    <button
      data-press="none"
      className="to-list"
      aria-label={open ? 'Close the list' : 'Open the list'}
      aria-expanded={open}
      onClick={() => setOpen(!open)}
    >
      <i />
      <i />
      <i />
    </button>,
    document.body,
  );
}
