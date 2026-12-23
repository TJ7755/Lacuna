import { useNavigate } from 'react-router-dom';
import type { StudyStepSummary } from '../../course/sessionSummary';
import type { StudyFlowStep } from '../../course/studyFlowPlanner';
import { useToday } from '../dashboard/useTodayRows';
import { Button } from '../ui/Button';
import { StudyLeaveActions } from './StudyLeave';
import { StudyNote } from './StudyNote';
import { resultText } from './resultText';

const PILL = 'w-full max-w-md';

function formatPlanDay(day: string): string {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

/** The end of a step: what happened, and the one thing to do next. */
export function StudyDone({
  courseId,
  completedStep,
  nextStep,
  summary,
  breakPending,
  planning,
  canReviewDueCards,
  canReviewEarlierMaterial,
  onContinue,
  onTakeBreak,
  onReviewDueCards,
  onReviewEarlierMaterial,
  onFinish,
}: {
  courseId: string;
  completedStep: StudyFlowStep;
  nextStep?: StudyFlowStep;
  summary: StudyStepSummary;
  breakPending: boolean;
  /** The next step is still being worked out. */
  planning: boolean;
  canReviewDueCards: boolean;
  canReviewEarlierMaterial: boolean;
  onContinue: () => void;
  onTakeBreak: () => void;
  onReviewDueCards: () => void;
  onReviewEarlierMaterial: () => void;
  onFinish: () => void;
}) {
  const navigate = useNavigate();
  const cards = 'events' in summary ? summary : undefined;
  const limitReached = cards?.limitReached === true;
  const paused = cards !== undefined && !cards.reachedGoal && !cards.blockComplete && !limitReached;
  const nextWindow = cards?.revision?.nextWindowDay;
  const title = paused
    ? 'Paused'
    : limitReached
      ? 'Daily limit reached'
      : nextWindow
        ? `Next session: ${formatPlanDay(nextWindow)}`
        : completedStep.kind === 'practice'
          ? completedStep.mode === 'recurring'
            ? 'Done for today'
            : 'Practice complete'
          : completedStep.kind === 'lesson'
            ? `${completedStep.label} done`
            : 'Question complete';
  const detail = [
    resultText(summary),
    cards?.revision?.replanExplanation && `Plan updated: ${cards.revision.replanExplanation}.`,
    !planning && nextStep?.kind === 'exam-questions' ? nextStep.reason : undefined,
  ].filter(Boolean);
  const nextLabel =
    nextStep?.kind === 'lesson'
      ? `Next lesson: ${nextStep.label}`
      : nextStep?.kind === 'exam-questions'
        ? nextStep.label
        : nextStep
          ? 'More cards'
          : undefined;
  const goesOn = paused || planning || nextLabel !== undefined;

  return (
    <>
      <StudyLeaveActions onLeave={onFinish} />
      <StudyNote
        title={title}
        detail={detail.length ? detail.join('. ').replace(/\.\./g, '.') : undefined}
        ready={!planning}
        more={
          <>
            {breakPending && goesOn && (
              <Button variant="ghost" onClick={onContinue} disabled={planning}>
                Skip break
              </Button>
            )}
            {canReviewDueCards && !limitReached && (
              <Button variant="ghost" onClick={onReviewDueCards}>
                Review due cards
              </Button>
            )}
            {canReviewEarlierMaterial && !limitReached && (
              <Button variant="ghost" onClick={onReviewEarlierMaterial}>
                Review earlier cards
              </Button>
            )}
          </>
        }
      >
        {breakPending ? (
          <Button variant="primary" size="lg" className={PILL} onClick={onTakeBreak}>
            Take a break
          </Button>
        ) : goesOn ? (
          <Button
            variant="primary"
            size="lg"
            className={PILL}
            onClick={onContinue}
            disabled={planning}
            aria-busy={planning || undefined}
          >
            {paused ? 'Resume' : (nextLabel ?? 'Continue')}
          </Button>
        ) : (
          <StudyOnwards
            courseId={courseId}
            onLeave={(to) => {
              onFinish();
              void navigate(to);
            }}
          />
        )}
      </StudyNote>
    </>
  );
}

/** With this course finished: the next course that has cards due, or Progress. */
export function StudyOnwards({
  courseId,
  onLeave,
}: {
  courseId: string;
  onLeave: (to: string) => void;
}) {
  const next = useToday()?.rows.find((row) => row.id !== courseId && row.due > 0);
  return (
    <Button
      variant="primary"
      size="lg"
      className={PILL}
      onClick={() => onLeave(next ? `/course/${next.id}/study` : `/course/${courseId}/analytics`)}
    >
      <span className="truncate">{next ? next.name : 'View progress'}</span>
    </Button>
  );
}
