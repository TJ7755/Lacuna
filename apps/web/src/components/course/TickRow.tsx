import type { ReactNode } from 'react';
import { CheckIcon } from '../ui/icons';
import './tickRow.css';

/** One line that is either in or out. The whole line is the target. */
export function TickRow({
  checked,
  onChange,
  label,
  autoFocus,
  disabled,
  children,
}: {
  checked: boolean;
  onChange: () => void;
  label?: string;
  autoFocus?: boolean;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <label className="tick-row">
      <input
        type="checkbox"
        checked={checked}
        aria-label={label}
        autoFocus={autoFocus}
        disabled={disabled}
        onChange={onChange}
      />
      <span className="tick" aria-hidden="true">
        <CheckIcon width={13} height={13} />
      </span>
      <span>{children}</span>
    </label>
  );
}
