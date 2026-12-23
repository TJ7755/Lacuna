import type { ReactNode } from 'react';

/** What to do next on a course page: one main action, with quieter ones beside it. */
export function CourseFoot({
  children,
  more,
  form,
  hidden = false,
}: {
  children?: ReactNode;
  more?: ReactNode;
  /** Opens above the actions. */
  form?: ReactNode;
  /** Gives way to a bar of its own, keeping the space. */
  hidden?: boolean;
}) {
  return (
    <footer className="course-foot" data-hidden={hidden || undefined}>
      {form}
      {(children || more) && (
        <div className="course-foot-row">
          {children}
          {more}
        </div>
      )}
    </footer>
  );
}
