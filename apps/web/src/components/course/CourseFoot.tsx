import type { ReactNode } from 'react';

/** What to do next on a course page: one main action, then quieter ones beneath it. */
export function CourseFoot({
  children,
  more,
  hidden = false,
}: {
  children?: ReactNode;
  more?: ReactNode;
  /** Gives way to a bar of its own, keeping the space. */
  hidden?: boolean;
}) {
  return (
    <footer className="course-foot" data-hidden={hidden || undefined}>
      {children}
      {more && <div className="course-foot-more">{more}</div>}
    </footer>
  );
}
