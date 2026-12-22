import { forwardRef } from 'react';
import { countOf } from '../../utils/plural';
import {
  NavigationGuard,
  type NavigationGuardHandle,
  type NavigationGuardProps,
} from '../ui/NavigationGuard';

interface SessionExitGuardProps extends Pick<
  NavigationGuardProps,
  'active' | 'onAttempt' | 'onConfirm' | 'onExplicitLeave' | 'onOpenChange'
> {
  itemName: 'Card' | 'Question';
  answeredCount: number;
  totalCount: number;
  /** The session is saved on leaving and resumes next time (Simple Learn). */
  resumable?: boolean;
  answerSaveStatus?: 'saving' | 'failed';
}

export const SessionExitGuard = forwardRef<NavigationGuardHandle, SessionExitGuardProps>(
  function SessionExitGuard(
    { itemName, answeredCount, totalCount, resumable, answerSaveStatus, ...guardProps },
    ref,
  ) {
    const itemLabel = countOf(totalCount, itemName.toLowerCase());
    const consequence = resumable
      ? 'You can continue later.'
      : itemName === 'Question'
        ? 'You’ll lose only your current answer.'
        : 'Your answers are saved, but this session will end.';
    const message =
      answerSaveStatus === 'saving'
        ? 'Wait until your answer is saved.'
        : answerSaveStatus === 'failed'
          ? 'Your last answer wasn’t saved. Stay to retry or leave without it.'
          : `${answeredCount} of ${itemLabel} answered. ${consequence}`;
    return (
      <NavigationGuard
        ref={ref}
        {...guardProps}
        title="Leave this session?"
        message={message}
        stayLabel="Stay"
        leaveLabel="Leave"
      />
    );
  },
);
