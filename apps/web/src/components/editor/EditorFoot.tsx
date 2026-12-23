import type { ReactNode, Ref } from 'react';
import '../course/coursePage.css';
import './editor.css';

/** An editor's save buttons, main one first, with what they will make or what stopped them. */
export function EditorFoot({
  label,
  children,
  tally,
  error,
  ref,
}: {
  label: string;
  children: ReactNode;
  tally?: ReactNode;
  error?: ReactNode;
  ref?: Ref<HTMLElement>;
}) {
  return (
    <footer ref={ref} role="region" aria-label={label} className="course-foot">
      <div className="editor-actions">{children}</div>
      {error ? (
        <p role="alert" className="editor-tally text-negative">
          {error}
        </p>
      ) : (
        tally !== undefined && (
          <p aria-live="polite" className="editor-tally">
            {tally}
          </p>
        )
      )}
    </footer>
  );
}
