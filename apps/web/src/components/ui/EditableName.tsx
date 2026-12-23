import { useEffect, useId, useRef, useState } from 'react';
import { useToast } from './Toast';
import { cn } from './cn';
import './EditableName.css';

/** A field in place of a name: Enter or leaving saves it, Escape keeps the old one. */
export function NameInput({
  name,
  label,
  onSave,
  onDone,
  className,
}: {
  name: string;
  label: string;
  onSave: (name: string) => Promise<unknown>;
  /** `keyboard` when a key ended it, so focus should return to where it began. */
  onDone: (keyboard: boolean) => void;
  className?: string;
}) {
  const [draft, setDraft] = useState(name);
  const input = useRef<HTMLInputElement>(null);
  const finished = useRef(false);
  const { notify } = useToast();

  async function save(keyboard: boolean) {
    if (finished.current) return;
    finished.current = true;
    const next = draft.trim();
    if (next && next !== name) {
      try {
        await onSave(next);
      } catch (error) {
        notify(error instanceof Error ? error.message : 'Could not rename it.', 'negative');
        finished.current = false;
        input.current?.focus();
        return;
      }
    }
    onDone(keyboard);
  }

  return (
    <input
      ref={input}
      autoFocus
      value={draft}
      aria-label={label}
      autoComplete="off"
      className={cn('editable-name-input', className)}
      onFocus={(event) => event.currentTarget.select()}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => void save(false)}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.nativeEvent.isComposing) return;
        if (event.key === 'Enter') {
          event.preventDefault();
          void save(true);
        }
        if (event.key === 'Escape') {
          event.preventDefault();
          finished.current = true;
          onDone(true);
        }
      }}
    />
  );
}

/** A page's title. Where it can be renamed, pressing it edits it in place. */
export function EditableName({
  name,
  label,
  onRename,
  as: Tag = 'h1',
  className,
  startSignal = 0,
}: {
  name: string;
  /** What is being named, e.g. "Course name". */
  label: string;
  onRename?: (name: string) => Promise<unknown>;
  as?: 'h1' | 'p';
  className?: string;
  /** Changing this starts a rename from elsewhere, such as a menu. */
  startSignal?: number;
}) {
  const [editing, setEditing] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const refocus = useRef(false);
  const hint = useId();

  useEffect(() => {
    if (startSignal > 0) setEditing(true);
  }, [startSignal]);
  useEffect(() => {
    if (editing || !refocus.current) return;
    refocus.current = false;
    button.current?.focus();
  }, [editing]);

  if (editing && onRename)
    return (
      <NameInput
        name={name}
        label={label}
        className={className}
        onSave={onRename}
        onDone={(keyboard) => {
          refocus.current = keyboard;
          setEditing(false);
        }}
      />
    );
  return (
    <Tag className={cn('editable-name', className)}>
      {onRename ? (
        <button
          ref={button}
          type="button"
          data-press="none"
          title="Rename"
          aria-describedby={hint}
          onClick={() => setEditing(true)}
        >
          {name.length > 90 ? <span className="editable-name-long">{name}</span> : name}
          <span id={hint} hidden>
            Rename
          </span>
        </button>
      ) : (
        name
      )}
    </Tag>
  );
}
