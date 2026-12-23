import { useCallback, useEffect, useRef, useState } from 'react';
import { m as motion } from 'motion/react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { recordUsageAction } from '../usage/actions';
import { questionSetReturn } from '../questions/questionSetNavigation';
import { QuestionSetAttemptRevisionConflictError } from '../questions/questionSetAttemptRepository';
import {
  QuestionAttemptNotes,
  QuestionAttemptNoteTools,
} from '../components/question-sets/QuestionAttemptNotes';
import { QuestionAttemptPart } from '../components/question-sets/QuestionAttemptPart';
import { QuestionAttemptStrip } from '../components/question-sets/QuestionAttemptStrip';
import { QuestionSetRelatedKnowledge } from '../components/question-sets/QuestionSetRelatedKnowledge';
import { QuestionSetReflection } from '../components/question-sets/QuestionSetReflection';
import {
  questionSetPrimaryKey,
  useQuestionSetBlankConfirmation,
  useQuestionSetPracticeFocus,
} from '../components/question-sets/useQuestionSetPracticeFocus';
import {
  useAttemptProgress,
  useQuestionSetAttempt,
} from '../components/question-sets/useQuestionSetAttempt';
import type { QuestionSetAttemptSession } from '../components/question-sets/questionSetAttemptSession';
import {
  QuestionSetLoading,
  QuestionSetUnavailable,
} from '../components/question-sets/QuestionSetRouteState';
import { JevPermit } from '../components/learn/JevPermit';
import { useJevPermission } from '../jev/permission';
import { pour } from '../components/question-sets/markMotion';
import { AppLink } from '../components/ui/AppLink';
import { Button, buttonClassName } from '../components/ui/Button';
import { ConfirmInline } from '../components/ui/ConfirmInline';
import { scaledSpring } from '../components/ui/motion';
import type { QuestionStudySummary } from '../course/sessionSummary';
import { StudyEntrance } from '../components/learn/StudyEntrance';
import { StudyFlowMessage } from '../components/learn/StudyFlowMessage';
import { useImmersive } from '../state/immersive';
import { speedMultiplier, useMotionSpeed } from '../state/motionSpeed';
import { useCourseColours } from '../state/ShellCourseData';
import '../components/course/CardStrip.css';
import '../components/learn/StudyFrame.css';
import '../components/question-sets/question-sets.css';
import '../components/question-sets/question-set-practice.css';

export function QuestionSetPractice({
  study,
}: {
  study?: {
    courseId: string;
    setId: string;
    attemptId: string;
    onComplete: (summary: QuestionStudySummary) => void;
    onExit: () => void;
  };
} = {}) {
  const params = useParams();
  const { courseId = '', setId = '', attemptId = '' } = study ?? params;
  const { session, error, missing, retryLoad } = useQuestionSetAttempt(courseId, setId, attemptId);
  const retryFocusOwner = useRef<Element | null | undefined>(undefined);
  const backTo = `/course/${courseId}/question-sets/${setId}`;
  if (study && (missing || error))
    return (
      <StudyFlowMessage
        title={missing ? 'Attempt not found' : 'Could not open this attempt'}
        detail={error ?? 'This saved attempt is no longer available.'}
        onExit={study.onExit}
      />
    );
  if (missing)
    return (
      <QuestionSetUnavailable
        title="Attempt not found"
        backTo={backTo}
        backLabel="Back to question set"
      >
        This attempt may have been removed or belong to another question set. Choose a saved attempt
        or start a new one from the set.
      </QuestionSetUnavailable>
    );
  if (error)
    return (
      <QuestionSetUnavailable
        title="Could not open this attempt"
        backTo={backTo}
        backLabel="Back to question set"
        detail={error}
        onRetry={() => {
          retryFocusOwner.current = document.activeElement;
          retryLoad();
        }}
      >
        The saved attempt could not be read. Try again; your saved answers have not been removed.
      </QuestionSetUnavailable>
    );
  if (!session) return <QuestionSetLoading />;
  const workspace = (
    <PracticeWorkspace
      key={attemptId}
      session={session}
      initialFocusOwner={retryFocusOwner.current}
      study={study}
    />
  );
  return study ? (
    <StudyEntrance className="h-full">
      <div className="h-full" data-study-main>
        {workspace}
      </div>
    </StudyEntrance>
  ) : (
    workspace
  );
}

function PracticeWorkspace({
  session,
  initialFocusOwner,
  study,
}: {
  session: QuestionSetAttemptSession;
  initialFocusOwner?: Element | null;
  study?: { onComplete: (summary: QuestionStudySummary) => void; onExit: () => void };
}) {
  useImmersive(true);
  const progress = useAttemptProgress(session);
  const { formDirty, reflectionDirty, acting, actionError } = progress;
  const { setFormDirty, setReflectionDirty, perform } = session;
  const {
    allNodes,
    nodes,
    index,
    active,
    marking,
    advancePart,
    partMarked,
    blocked,
    actionBlocked,
    summary,
    markingAction,
    studySummary,
  } = session.practice;
  const answer = active.node.answer!;
  const attempt = progress.record;
  const complete = attempt.status === 'complete';
  const [speed] = useMotionSpeed();
  const m = speedMultiplier(speed);
  const colours = useCourseColours();
  const started = useRef(false);
  useEffect(() => {
    if (started.current || attempt.status === 'complete') return;
    started.current = true;
    recordUsageAction('study-started');
  }, [attempt.status]);
  const completed = useRef<string | null>(null);
  useEffect(() => {
    if (study && attempt.status === 'complete' && completed.current !== attempt.id) {
      completed.current = attempt.id;
      study.onComplete(studySummary);
    }
  }, [attempt, study, studySummary]);
  const origin = questionSetReturn(useLocation().state, attempt.courseId);
  const navigate = useNavigate();
  const root = useRef<HTMLDivElement>(null);
  const script = useRef<HTMLDivElement>(null);
  const blankConfirmation = useQuestionSetBlankConfirmation(root);
  const busy = progress.pending > 0;
  const base = `/course/${attempt.courseId}/question-sets/${attempt.questionSetId}`;
  const [settled, setSettled] = useState(true);
  const onSettled = useCallback((next: boolean) => setSettled(next), []);
  useQuestionSetPracticeFocus(
    root,
    `${active.id}:${marking}:${attempt.status}`,
    marking,
    complete,
    busy || acting,
    initialFocusOwner,
  );

  // The open part's marks stay beside its points until the learner moves on.
  const [kept, setKept] = useState<ReadonlySet<string>>(
    () => new Set(nodes.filter(partMarked).map((node) => node.id)),
  );
  const banked = new Set(
    nodes.filter((node) => node !== active || complete || kept.has(node.id)).map(({ id }) => id),
  );
  function bank() {
    if (!marking || banked.has(active.id)) return;
    const bars = root.current!.querySelectorAll('.attempt-strip [aria-current] i');
    // A long scheme shows its marks as a number, and a choice as its right option.
    const sources = root.current!.querySelectorAll(
      '.attempt-scheme .mark-bead[data-state="won"], .attempt-choice [aria-pressed="true"], .attempt-picks .mark-bead[data-state="won"]',
    );
    const won = answer.allocations.reduce((sum, { id }) => {
      const decision = attempt.decisions.find((row) => row.allocationId === id);
      return sum + (decision?.status === 'awarded' ? decision.marks : 0);
    }, 0);
    for (let i = 0; i < won && sources.length; i += 1) {
      const bar = bars[i]?.getBoundingClientRect();
      if (!bar) break;
      pour(
        sources[Math.min(i, sources.length - 1)].getBoundingClientRect(),
        { left: bar.left, width: bar.width, top: bar.bottom - 4, height: 4 },
        m,
        i * 35,
        ['--positive', '--accent'],
      );
    }
    setKept((all) => new Set([...all, active.id]));
  }
  function move(nodeId: string) {
    if (session.unfinished) {
      void session.move(nodeId);
      return;
    }
    bank();
    void session.move(nodeId);
    blankConfirmation.close();
    setAsking(null);
  }
  // Handing in the first written answer is when AI marking is asked about.
  const permission = useJevPermission();
  const [asking, setAsking] = useState<DOMRect | null>(null);
  const handingIn = attempt.mode === 'paper' ? nodes : nodes.filter(sameQuestion);
  function handIn() {
    const written = handingIn.some((node) => {
      const value = progress.value(node.id);
      return value.kind === 'written' && value.text.trim() !== '';
    });
    if (written && permission.needed())
      setAsking(root.current!.querySelector('[data-attempt-submit]')!.getBoundingClientRect());
    else void perform(() => submit());
  }
  async function submit(confirmed = false) {
    if (!confirmed) blankConfirmation.prepare();
    if (await session.submit(confirmed)) blankConfirmation.close();
    else blankConfirmation.show();
  }
  function sameQuestion(node: (typeof nodes)[number]) {
    return (node.parentIds[0] ?? node.id) === (active.parentIds[0] ?? active.id);
  }
  const labels = new Map(
    nodes.map((node) => [
      node.id,
      [
        ...node.parentIds.map((id) => allNodes.find((row) => row.id === id)!.label),
        node.label,
      ].join(' '),
    ]),
  );
  const awardedAny = attempt.decisions.some((row) => row.status === 'awarded');
  const awarded = awardedAny ? String(summary.total.awarded) : '—';
  const remaining = summary.unmarkedCount + summary.unsureCount;
  const submitLabel = attempt.mode === 'paper' ? 'Submit paper' : 'Submit question';
  const wide = 'w-full max-w-md';
  return (
    <div
      className="qs-practice study-page"
      data-started
      ref={root}
      onKeyDown={questionSetPrimaryKey}
    >
      <header className="study-page-head">
        <h1>{attempt.receipt.title}</h1>
        <span className="study-acts">
          {marking && (
            <p className="qs-result" title="Self-marked">
              {/* The awarded total rises into place so a changed mark visibly lands in the score. */}
              <motion.strong
                key={awarded}
                initial={m > 0 ? { opacity: 0, y: 8 } : false}
                animate={{ opacity: 1, y: 0 }}
                transition={scaledSpring(m, 420, 32)}
              >
                {awarded}
              </motion.strong>{' '}
              <span>/ {summary.total.available}</span>
              <span className="sr-only">
                {' '}
                self-marked
                {summary.status === 'provisional' &&
                  `, provisional, ${remaining} ${remaining === 1 ? 'criterion' : 'criteria'} remaining`}
              </span>
            </p>
          )}
          <Button
            variant="ghost"
            className="h-11 px-4"
            disabled={formDirty || reflectionDirty}
            onClick={() =>
              void perform(async () => {
                await session.exit();
                if (study) study.onExit();
                else await navigate(origin?.questionSetReturnTo ?? base);
              })
            }
          >
            Exit
          </Button>
        </span>
      </header>
      <div className="study-chart">
        <QuestionAttemptStrip
          nodes={nodes}
          labels={labels}
          attempt={attempt}
          index={index}
          banked={banked}
          blocked={blocked}
          hue={colours.get(attempt.courseId)}
          motion={m}
          onMove={move}
        />
      </div>
      <span className="sr-only" aria-live="polite">
        {complete ? 'Complete' : `Part ${index + 1} of ${nodes.length}`}
      </span>
      {(progress.error || actionError) && (
        <div className="qs-error" role="alert">
          {progress.error?.message ?? actionError}
          {progress.error &&
            !(progress.error instanceof QuestionSetAttemptRevisionConflictError) && (
              <Button variant="ghost" onClick={() => void perform(progress.retry)}>
                Retry save
              </Button>
            )}
          {progress.error instanceof QuestionSetAttemptRevisionConflictError && (
            <p>Another tab changed this attempt. Copy any unsaved text before reloading.</p>
          )}
        </div>
      )}
      {progress.blocker.state === 'blocked' && (progress.error || formDirty || reflectionDirty) && (
        <div className="qs-error" role="alert">
          {progress.error
            ? 'Unsaved changes will be lost if you leave.'
            : 'Save or cancel your unfinished changes before leaving.'}
          <Button
            variant="ghost"
            onClick={() => progress.blocker.state === 'blocked' && progress.blocker.reset()}
          >
            Stay here
          </Button>
          {progress.error && (
            <Button
              variant="secondary"
              onClick={() => progress.blocker.state === 'blocked' && progress.blocker.proceed()}
            >
              Leave without saving
            </Button>
          )}
        </div>
      )}
      <QuestionAttemptPart
        key={active.id}
        attempt={attempt}
        node={active}
        parents={active.parentIds.map((id) => allNodes.find((row) => row.id === id)!)}
        label={labels.get(active.id)!}
        value={progress.value(active.id)}
        marking={marking}
        readOnly={marking ? Boolean(progress.error) : acting}
        m={m}
        script={script}
        onSettled={onSettled}
        onEdit={(value) => progress.edit(active.id, value)}
        onDecision={(decision) => void session.setDecision(decision.allocationId, decision)}
        tools={
          <>
            {marking && (
              <QuestionAttemptNoteTools
                attempt={attempt}
                nodeId={active.id}
                script={script}
                busy={busy || acting || Boolean(progress.error)}
                onDraftChange={setFormDirty}
                onAnnotation={session.addAnnotation}
                onCorrection={(content) => session.setCorrection(active.id, content)}
              />
            )}
            <QuestionSetRelatedKnowledge
              courseId={attempt.courseId}
              conceptIds={[
                ...answer.prerequisiteConceptIds,
                ...answer.allocations.flatMap((row) => row.targetConceptIds),
              ]}
              submitted={marking}
              beforeReveal={() => session.revealKnowledge(active.id)}
            />
            {marking && (
              <QuestionSetReflection
                value={attempt.reflection}
                busy={busy || Boolean(progress.error)}
                onDirty={setReflectionDirty}
                onChange={session.setReflection}
              />
            )}
          </>
        }
        notes={
          <QuestionAttemptNotes
            attempt={attempt}
            nodeId={active.id}
            busy={busy || acting || Boolean(progress.error)}
            onRemove={session.removeAnnotation}
          />
        }
      />
      <footer className="attempt-footer">
        {asking ? (
          <JevPermit
            title="Have AI mark your answers?"
            yes="Agree and mark"
            no="Mark them myself"
            from={asking}
            m={m}
            onChoose={(agreed) => {
              permission.choose(agreed);
              setAsking(null);
              void perform(() => submit());
            }}
          />
        ) : !marking ? (
          blankConfirmation.open ? (
            <div ref={blankConfirmation.ref}>
              <ConfirmInline
                message="Some parts are unanswered."
                confirmLabel="Submit unanswered"
                variant="default"
                focusOnMount={blankConfirmation.focusOnMount}
                onCancel={blankConfirmation.cancel}
                onConfirm={() => void perform(() => submit(true))}
              />
            </div>
          ) : (
            <>
              {advancePart && (
                <Button
                  variant="primary"
                  size="lg"
                  className={wide}
                  data-attempt-primary
                  disabled={actionBlocked}
                  onClick={() => void session.nextPart()}
                >
                  Next part
                </Button>
              )}
              <Button
                variant={advancePart ? 'ghost' : 'primary'}
                size="lg"
                className={advancePart ? undefined : wide}
                data-attempt-primary={!advancePart || undefined}
                data-attempt-submit
                disabled={actionBlocked}
                onClick={handIn}
              >
                {submitLabel}
              </Button>
            </>
          )
        ) : complete ? (
          <AppLink
            className={`${buttonClassName('primary', 'lg')} ${wide}`}
            data-attempt-complete
            to={origin?.questionSetReturnTo ?? base}
          >
            {origin?.questionSetReturnLabel ?? 'Back to set'}
          </AppLink>
        ) : (
          <>
            <Button
              variant="primary"
              size="lg"
              className={wide}
              data-attempt-primary
              disabled={markingAction.disabled || !settled}
              onClick={() => {
                bank();
                void session.advanceMarking();
              }}
            >
              {markingAction.label}
            </Button>
            {markingAction.showFinish && (
              <Button
                variant="ghost"
                size="lg"
                disabled={markingAction.finishDisabled || !settled}
                onClick={() => {
                  bank();
                  void session.complete();
                }}
              >
                Finish
              </Button>
            )}
          </>
        )}
      </footer>
    </div>
  );
}
