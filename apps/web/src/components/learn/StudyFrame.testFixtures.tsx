import type { ReactNode } from 'react';
import { StudyFrame } from './StudyFrame';

const started = () => {};

/** A running Study page for tests that render a card session on its own. */
export function InStudyFrame({ children }: { children: ReactNode }) {
  return (
    <StudyFrame courseId="course" started onStart={started} leaveLabel="Back">
      {children}
    </StudyFrame>
  );
}
