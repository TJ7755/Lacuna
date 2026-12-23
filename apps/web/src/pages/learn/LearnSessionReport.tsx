import type { RefObject } from 'react';
import { StudyNote } from '../../components/learn/StudyNote';
import { StudyLeaveActions } from '../../components/learn/StudyLeave';
import { resultText } from '../../components/learn/resultText';
import type { SessionSummary } from '../../components/learn/types';
import { Button } from '../../components/ui/Button';
import type { useLearnSession } from './useLearnSession';
import type { useLearnAnswerFeedback } from './useLearnAnswerFeedback';

/** The end of a session that no larger flow is waiting for. */
export function LearnSessionReport({
  session,
  summary,
  onStepFinished,
  confirmingCompletion,
  undoWithTransitionCancel,
  completionDeliveriesRef,
  confirmReport,
  stepFinished,
}: {
  session: ReturnType<typeof useLearnSession>;
  summary: SessionSummary;
  onStepFinished?: (summary: SessionSummary) => void;
  confirmingCompletion: boolean;
  undoWithTransitionCancel: () => Promise<void>;
  completionDeliveriesRef: RefObject<number>;
  confirmReport: ReturnType<typeof useLearnAnswerFeedback>['confirmReport'];
  stepFinished: (summary: SessionSummary) => void;
}) {
  const { canUndo, backOut, continueStudying } = session;
  const { reachedGoal, limitReached, timeLimitReached, simpleMode } = summary;
  const finish = () => {
    const deliveriesBefore = completionDeliveriesRef.current;
    void confirmReport(() => {
      if (!onStepFinished) backOut();
      // A new confirmation delivers automatically. An already-confirmed
      // report still needs an explicit request to advance its parent.
      else if (completionDeliveriesRef.current === deliveriesBefore) stepFinished(summary);
    }, !onStepFinished);
  };
  const goesOn =
    !onStepFinished &&
    (limitReached ||
      timeLimitReached ||
      (summary.events.length > 0 && (!reachedGoal || simpleMode)));

  return (
    <>
      <StudyLeaveActions onLeave={finish} />
      <StudyNote
        title={
          reachedGoal
            ? 'Practice complete'
            : timeLimitReached
              ? 'Time’s up'
              : limitReached
                ? 'Daily limit reached'
                : summary.events.length
                  ? 'Practice complete'
                  : 'No cards to practise'
        }
        detail={resultText(summary) ?? summary.emptyReason}
        more={
          <>
            {goesOn && (
              <Button
                variant="ghost"
                disabled={confirmingCompletion}
                onClick={() => void confirmReport(continueStudying)}
              >
                {limitReached || timeLimitReached ? 'Keep going' : 'Practise again'}
              </Button>
            )}
            {canUndo && (
              <Button
                variant="ghost"
                disabled={confirmingCompletion}
                onClick={() => void undoWithTransitionCancel()}
              >
                Undo
              </Button>
            )}
          </>
        }
      >
        <Button
          variant="primary"
          size="lg"
          className="w-full max-w-md"
          disabled={confirmingCompletion}
          onClick={finish}
        >
          {onStepFinished ? 'Continue' : 'Done'}
        </Button>
      </StudyNote>
    </>
  );
}
