import type { Ref } from 'react';

/** The first thing written on a sheet that has a name of its own. */
export function SheetName({
  id,
  label,
  value,
  onChange,
  placeholder,
  aside,
  error,
  autoFocus = true,
  inputRef,
}: {
  id: string;
  /** Full accessible name, when "Name" alone would not say of what. */
  label?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  aside?: string;
  error?: string | null;
  autoFocus?: boolean;
  inputRef?: Ref<HTMLInputElement>;
}) {
  return (
    <div>
      <div className="sheet-line">
        <label htmlFor={id}>Name</label>
        {aside && <span className="sheet-count">{aside}</span>}
      </div>
      <input
        id={id}
        ref={inputRef}
        type="text"
        aria-label={label}
        autoFocus={autoFocus}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className="sheet-text"
      />
      {error && (
        <p id={`${id}-error`} role="alert" className="sheet-fault">
          {error}
        </p>
      )}
    </div>
  );
}
