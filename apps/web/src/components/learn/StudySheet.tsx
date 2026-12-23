import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCourseStudyFlow } from '../../state/useCourseStudyFlow';
import { Button } from '../ui/Button';
import { SimpleLearnOptions } from './SimpleLearnOptions';
import { StudyExpansion } from './StudyExpansion';

/** Ways to study a course besides the one Study picks. */
export function StudySheet({
  courseId,
  anchor,
  onClose,
}: {
  courseId: string;
  anchor: HTMLElement;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const flow = useCourseStudyFlow(courseId);
  const snapshot = flow?.snapshot;
  const go = (to: string) => {
    onClose();
    void navigate(to);
  };
  // The choice is part of the address, so the study page starts already knowing it.
  const start = (search: string) => go(`/course/${courseId}/study?${search}`);
  const step =
    flow?.decision.kind === 'step' || flow?.decision.kind === 'choice'
      ? flow.decision.step
      : undefined;
  const reviewsNext = step?.kind === 'practice' && step.mode === 'recurring';
  const due = snapshot?.recurringPracticeEligibleCount ?? 0;

  return (
    <StudyExpansion anchor={anchor} onClose={onClose}>
      <h2 tabIndex={-1} className="sr-only">
        Other ways to study
      </h2>
      {/* Held back until the list is whole, so nothing moves under a finger. */}
      {flow !== undefined && (
        <div className="flex flex-col">
          {(snapshot?.catchUpEligibleCount ?? 0) > 0 && (
            <Way onClick={() => start('review=earlier')}>Review earlier material</Way>
          )}
          {(snapshot?.examPracticeEligibleCount ?? 0) > 0 && (
            <Way onClick={() => start('review=exam')}>Practise for exam</Way>
          )}
          {due > 0 && !reviewsNext && (
            <Way onClick={() => start('review=due')}>
              Only review due cards
              <span className="ml-auto text-ink-soft tabular-nums">{due}</span>
            </Way>
          )}
          {snapshot?.assessmentOptions?.map(({ assessmentId, name }) => (
            <Way
              key={assessmentId}
              onClick={() => start(`assessmentId=${encodeURIComponent(assessmentId)}`)}
            >
              Revise for {name}
            </Way>
          ))}
          <Way onClick={() => go(`/course/${courseId}/questions`)}>Choose exam questions</Way>
          <SimpleLearnOptions courseId={courseId} onStart={onClose} />
        </div>
      )}
    </StudyExpansion>
  );
}

function Way({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <Button
      variant="ghost"
      className="h-auto min-h-11 w-full justify-start px-4 py-2.5 text-left text-base text-ink [overflow-wrap:anywhere]"
      onClick={onClick}
    >
      {children}
    </Button>
  );
}
