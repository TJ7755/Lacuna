import type { KeyboardEvent } from 'react';

const TYPED = 'input:not([type="range"], [type="checkbox"], [type="radio"]), textarea, select';
const CONTROL =
  '[role="radio"][aria-checked="true"], input:not([hidden], .hidden, :disabled), button:not(:disabled), a[href]';

/** Up and down walk the rows of a settings page; left and right move along a row's buttons. */
export function walkSettingRows(event: KeyboardEvent<HTMLElement>) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const target = event.target as HTMLElement;
  const row = target.closest<HTMLElement>('[data-setting-row]');
  if (!row || target.closest('[role="dialog"], [role="alertdialog"]') || target.matches(TYPED))
    return;

  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    if (!target.matches('button:not([role="radio"]), a[href]')) return;
    const along = [
      ...row.querySelectorAll<HTMLElement>('button:not(:disabled, [role="radio"]), a[href]'),
    ];
    const next = along[along.indexOf(target) + (event.key === 'ArrowRight' ? 1 : -1)];
    if (!next) return;
    event.preventDefault();
    next.focus();
    return;
  }

  if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
  // Every row takes these, so a slider or a set of pills never changes by accident on the way past.
  event.preventDefault();
  event.stopPropagation();
  const step = event.key === 'ArrowDown' ? 1 : -1;
  const rows = [...event.currentTarget.querySelectorAll<HTMLElement>('[data-setting-row]')];
  for (let index = rows.indexOf(row) + step; rows[index]; index += step) {
    const candidate = rows[index];
    if (candidate.closest('[hidden], [inert]')) continue;
    const control =
      candidate.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]') ??
      candidate.querySelector<HTMLElement>(CONTROL);
    if (!control) continue;
    control.focus({ preventScroll: true });
    candidate.scrollIntoView({ block: 'nearest' });
    return;
  }
}
