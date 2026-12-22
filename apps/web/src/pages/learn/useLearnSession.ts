import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import type { NavigateFunction } from 'react-router-dom';
import type { DistractionTracker } from '../../components/learn/useDistraction';
import type { useToast } from '../../components/ui/Toast';
import { pauseAssetGc } from '../../db/assets';
import { useAnswerInput } from '../../state/answerInput';
import { useLeaveFlowWith } from '../../utils/editorOrigin';
import { SessionRuntime } from './sessionRuntime';
import type { SessionRuntimeOptions, SessionRuntimeParams } from './sessionRuntimeOptions';

export interface UseLearnSessionParams extends SessionRuntimeParams {
  navigate: NavigateFunction;
  notify: ReturnType<typeof useToast>['notify'];
  distraction: DistractionTracker;
}

/** React owns subscription and browser adapters; the runtime owns the session. */
export function useLearnSession(params: UseLearnSessionParams) {
  const [answerInputPreference] = useAnswerInput();
  const leave = useRef<(fallback: string) => void>(() => {});
  const options: SessionRuntimeOptions = {
    ...params,
    answerInputPreference,
    leaveFlow: (fallback) => leave.current(fallback),
  };
  const identity = JSON.stringify([
    params.enabled ?? true,
    params.stepSerial ?? 0,
    params.courseId,
    params.lessonId,
    params.sessionId,
    params.tagFilter,
    params.filterParams,
    params.requestScopeLessonIds,
    params.requestSpecificationPointId,
    params.requestCardIds,
    params.requestMilestoneLessonIds,
    params.requestReviewLimit,
    params.practiceNodeKeyParam,
    params.requestAssessmentId,
    params.requestPlanId,
    params.requestWindowId,
    params.plannedRevision,
    params.reviewSessionKind,
    params.isSimpleMode,
    params.introduceNewCards,
    params.standaloneSimple,
    params.examPractice,
    params.catchUpPractice,
    params.mode,
  ]);
  const ownerKey =
    params.quietCardPractice && !params.isSimpleMode && !params.lessonId && params.courseId
      ? JSON.stringify([
          'quiet-practice',
          params.courseId,
          params.sessionId,
          params.enabled ?? true,
        ])
      : identity;
  // Identity changes replace the owner, except contiguous quiet Card practice which
  // continues in place so the card departure animation and Undo survive step boundaries.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const runtime = useMemo(() => new SessionRuntime(options), [ownerKey]);
  runtime.updateAdapters(options);
  const startedIdentityRef = useRef<{ runtime: SessionRuntime; identity: string } | null>(null);
  const snapshot = useSyncExternalStore(
    runtime.subscribe,
    runtime.getSnapshot,
    runtime.getSnapshot,
  );
  const leaveFlow = useLeaveFlowWith(params.navigate, snapshot.exitTo);
  leave.current = () => leaveFlow();
  useEffect(() => {
    startedIdentityRef.current = { runtime, identity };
    runtime.start();
    return runtime.dispose;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runtime]);
  useEffect(() => {
    if (
      startedIdentityRef.current?.runtime === runtime &&
      startedIdentityRef.current.identity !== identity
    ) {
      startedIdentityRef.current.identity = identity;
      runtime.continuePractice(options);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runtime, identity]);
  useEffect(() => (params.enabled !== false ? pauseAssetGc() : undefined), [params.enabled]);
  const currentCard = snapshot.current;
  useEffect(() => runtime.preload(), [runtime, currentCard, snapshot.phase]);
  return snapshot;
}
