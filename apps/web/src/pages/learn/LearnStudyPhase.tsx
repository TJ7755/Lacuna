import { useCallback, useId, useState, type RefObject } from 'react';
import { AnimatePresence, m as motion } from 'motion/react';
import type { Card, ItemPayload } from '@lacuna/core/db/types';
import { LessonChoiceControls } from './LessonChoiceControls';
import type { LessonChoiceCard } from './simpleLearnQuestions';
import { CardEditOverlay } from '../../components/cards/CardEditOverlay';
import { KeyHints } from '../../components/ui/KeyHints';
import { NumericStudyFace } from '../../components/items/NumericStudyFace';
import { WorkingStudyFace } from '../../components/items/WorkingStudyFace';
import { UnknownItemFace } from '../../components/items/UnknownItemFace';
import type { NavigationGuardHandle } from '../../components/ui/NavigationGuard';
import type { useGradingMode } from '../../state/gradingMode';
import type { useAnswerStrictness } from '../../state/answerStrictness';
import type { useMotionSpeed } from '../../state/motionSpeed';
import type { CardFilter } from '@lacuna/core/db/search';
import { LearnHeader } from './LearnHeader';
import { forecastText } from './forecastText';
import { FlipCard } from './FlipCard';
import { StudyCardTransition } from './StudyCardTransition';
import { StudyControls } from './StudyControls';
import { StudyWords } from './StudyWords';
import { StudyWordsTransition } from './StudyWordsTransition';
import { CardActionsMenu } from './CardActionsMenu';
import { useStudyFrame } from '../../components/learn/studyFrameContext';
import {
  FrameActions,
  RunningFocusTimer,
  StudyLeaveButton,
} from '../../components/learn/StudyLeave';
import { StudyNote } from '../../components/learn/StudyNote';
import { Button } from '../../components/ui/Button';
import { FocusIcon } from '../../components/ui/icons';
import { cn } from '../../components/ui/cn';
import { StreakCelebration } from './StreakCelebration';
import { SequenceRecitation } from './recitation/SequenceRecitation';
import type { LearnModeType, SessionCardOutcome } from './types';
import type { useLearnSession } from './useLearnSession';
import type { useLearnView } from './useLearnView';
import type { useLearnAnswerFeedback } from './useLearnAnswerFeedback';
import type { useMarkingPermission } from './useMarkingPermission';
import { JevPermit } from '../../components/learn/JevPermit';
import type { typedAnswerJudgement, useTypedAutoMark } from './useTypedAutoMark';
import type { useStudyFocus } from './useStudyFocus';

export function LearnStudyPhase({
  session,
  quietCardPractice,
  studyHeading,
  view,
  feedback,
  mode,
  motionSpeed,
  isSimpleMode,
  isTouchMode,
  suppressClassicGrading,
  isTypingCard,
  choiceQuestion,
  choiceCandidates,
  rankedChoices,
  gradingMode,
  answerStrictness,
  lessonRequiresCorrectSpelling,
  permission,
  typedAutoMark,
  typedJudgement,
  studyFocusRef,
  exitGuardRef,
  lessonId,
  courseId,
  plannedRevision,
  filterParams,
  tagFilter,
  cardDeparting,
  leaveConfirmationOpen,
  setCardDeparting,
  onLeave,
  m,
}: {
  session: ReturnType<typeof useLearnSession>;
  quietCardPractice?: boolean;
  studyHeading?: string;
  view: ReturnType<typeof useLearnView>;
  feedback: ReturnType<typeof useLearnAnswerFeedback>;
  mode: LearnModeType;
  motionSpeed: ReturnType<typeof useMotionSpeed>[0];
  isSimpleMode: boolean;
  isTouchMode: boolean;
  suppressClassicGrading: boolean;
  isTypingCard: boolean;
  choiceQuestion?: LessonChoiceCard;
  choiceCandidates: readonly LessonChoiceCard[];
  rankedChoices?: readonly string[];
  gradingMode: ReturnType<typeof useGradingMode>[0];
  lessonRequiresCorrectSpelling?: boolean;
  answerStrictness: ReturnType<typeof useAnswerStrictness>[0];
  permission: ReturnType<typeof useMarkingPermission>;
  typedAutoMark: ReturnType<typeof useTypedAutoMark>;
  typedJudgement: ReturnType<typeof typedAnswerJudgement>;
  studyFocusRef: ReturnType<typeof useStudyFocus>;
  exitGuardRef: RefObject<NavigationGuardHandle | null>;
  lessonId?: string;
  courseId?: string;
  plannedRevision: boolean;
  filterParams: CardFilter[];
  tagFilter: string | null;
  cardDeparting: boolean;
  leaveConfirmationOpen: boolean;
  setCardDeparting: (departing: boolean) => void;
  onLeave: () => void;
  m: number;
}) {
  const {
    editing,
    current,
    introductionPresentation,
    cardCompletion,
    checkIntroduction,
    continueIntroduction,
    editTagSuggestions,
    handleEdited,
    cancelEdit,
    phase,
    canUndo,
    revisionSecondsRemaining,
    revisionWindowBudgetSeconds,
    revisionNextWindowDay,
    singleDeck,
    unitDisplayName,
    simpleProgress,
    schedulerProgress,
    predictedRecall,
    sessionCardIds,
    sessionCardOutcomes,
    reviewBlockSize,
    reviewEvents,
    previousReviewOutcomes,
    currentCardIds,
    canEditCurrent,
    openEdit,
    toggleFlagCurrent,
    buryCurrent,
    suspendCurrent,
    recitationSequence,
    recitationMasteredItemIds,
    answerRecitation,
    setRecitationFocus,
    savedRecitationStep,
    saveRecitationStep,
    revealRecitation,
    isMachineMarkedCard,
    hasUnrenderableItemPayload,
    reveal,
    hide,
    isLinesModeCard,
    hintStep,
    setHintStep,
    occlusion,
    occlusionAnswerText,
  } = session;
  const {
    hintsOpen,
    setHintsOpen,
    focusMode,
    focusChromeVisible,
    menuOpen,
    setFocusChromeVisible,
    setFocusMode,
    toggleFullscreen,
    isFullscreen,
    setMenuOpen,
    closingMenu,
    typedAnswer,
    typingInputRef,
    setTypedAnswer,
  } = view;
  const {
    confirmingCompletion,
    undoWithTransitionCancel,
    streakMoment,
    clearStreakMoment,
    cardTransitionRef,
    answerWithUndo,
    gradeFeedback,
    confirmReport,
  } = feedback;
  const frame = useStudyFrame();
  const serial = introductionPresentation.serial;
  const promptId = `${useId()}-${serial}`;
  const checkChoice = useCallback(
    (correct: boolean) => {
      if (!checkIntroduction(serial, correct)) return false;
      // The answer is revealed on the card above the choices in short windows.
      if (studyFocusRef.current) studyFocusRef.current.scrollTop = 0;
      reveal();
      return true;
    },
    [checkIntroduction, reveal, serial, studyFocusRef],
  );
  const advanceChoice = useCallback(
    (correct: boolean) => {
      const commit = () => continueIntroduction(serial);
      const transition = cardTransitionRef.current;
      if (transition) transition.dismiss(correct, commit);
      else commit();
    },
    [cardTransitionRef, continueIntroduction, serial],
  );
  const [initialReviewCount] = useState(reviewBlockSize);
  const reviewBlock =
    quietCardPractice && !isSimpleMode
      ? {
          outcomes: [
            ...previousReviewOutcomes,
            ...reviewEvents.map<SessionCardOutcome>((review) =>
              review.correct ? 'correct' : 'wrong',
            ),
          ],
          initialCount: initialReviewCount,
          total: previousReviewOutcomes.length + reviewBlockSize,
          active: phase !== 'finished' && reviewEvents.length < reviewBlockSize,
        }
      : undefined;
  const awaitingUndo =
    (quietCardPractice === true || frame !== null) && phase === 'finished' && canUndo;

  const toggleFocus = () => {
    setFocusMode((value) => !value);
    setFocusChromeVisible(false);
  };
  const showShortcuts = () => {
    setMenuOpen(false);
    setHintsOpen(true);
  };
  const editable =
    canEditCurrent &&
    current !== null &&
    current.sequenceItemId === undefined &&
    current.occlusionRegionId === undefined;
  const face = {
    promptId: choiceQuestion ? promptId : undefined,
    revealed: phase === 'answer' || awaitingUndo,
    phase,
    menuOpen,
    editing,
    hintsOpen,
    onReveal: permission.reveal,
    onHide: hide,
    allowGradingGestures: !choiceQuestion,
    onAnswer: answerWithUndo,
    typedAnswer,
    typedJudgement,
    isTypingCard,
    isLinesModeCard,
    hintStep,
    onRevealHint: () => setHintStep((s) => (s < 2 ? ((s + 1) as 1 | 2) : s)),
    hintAffectsScheduling: !isSimpleMode && gradingMode === 'silent',
    answerStrictness,
    lessonRequiresCorrectSpelling,
    occlusion,
    occlusionAnswerText,
  };
  const Main = frame ? motion.section : motion.main;
  const Transition = frame ? StudyWordsTransition : StudyCardTransition;

  return (
    <>
      {frame && (
        <FrameActions>
          {phase === 'answer' && editable && (
            <Button variant="ghost" size="sm" className="h-11 px-4" onClick={openEdit}>
              Edit
            </Button>
          )}
          {canUndo && (
            <Button
              variant="ghost"
              size="sm"
              className="h-11 px-4"
              disabled={confirmingCompletion}
              onClick={() => void undoWithTransitionCancel()}
            >
              Undo
            </Button>
          )}
          <StudyLeaveButton
            label={frame.leaveLabel}
            onLeave={(anchor) =>
              awaitingUndo
                ? void confirmReport(onLeave, true)
                : exitGuardRef.current?.requestLeave(anchor)
            }
          />
          <RunningFocusTimer />
          {focusMode && (
            <button
              type="button"
              onClick={toggleFocus}
              aria-label="Leave focus mode"
              title="Leave focus mode (F)"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-accent-ink transition-colors hover:bg-ink/5 active:bg-ink/10"
            >
              <FocusIcon width={19} height={19} />
            </button>
          )}
          {phase !== 'finished' && (
            <CardActionsMenu
              plain
              open={menuOpen}
              setOpen={setMenuOpen}
              current={current}
              forecast={forecastText(mode, plannedRevision, predictedRecall, singleDeck)}
              isTouchMode={isTouchMode}
              canEditCurrent={canEditCurrent}
              onEdit={closingMenu(openEdit)}
              onToggleFlag={closingMenu(toggleFlagCurrent)}
              onBury={closingMenu(buryCurrent)}
              onSuspend={closingMenu(suspendCurrent)}
              onShowShortcuts={showShortcuts}
              focusMode={focusMode}
              onToggleFocus={toggleFocus}
              isFullscreen={isFullscreen}
              onToggleFullscreen={() => void toggleFullscreen()}
              m={m}
            />
          )}
        </FrameActions>
      )}
      {/* In-session card editor: fixes a card without leaving the session (timer paused). */}
      <AnimatePresence>
        {editing && current && (
          <CardEditOverlay
            card={current}
            draftScope={lessonId ?? (courseId ? `bank:${courseId}` : undefined)}
            tagSuggestions={editTagSuggestions}
            onSaved={handleEdited}
            onCancel={cancelEdit}
          />
        )}
      </AnimatePresence>
      {/* Help overlay (opened with ?) */}
      <KeyHints open={hintsOpen} onClose={() => setHintsOpen(false)} />
      {focusMode && !focusChromeVisible && !menuOpen && !awaitingUndo && (
        <button
          type="button"
          aria-label="Show study controls"
          onPointerEnter={() => setFocusChromeVisible(true)}
          onClick={() => setFocusChromeVisible(true)}
          className="fixed inset-x-0 top-0 z-20 h-[max(0.75rem,env(safe-area-inset-top))] text-transparent focus:h-11 focus:text-ink-faint"
        >
          Show study controls
        </button>
      )}
      {/* Shared top bar: hidden in Focus Mode until the top edge is reached. */}
      <AnimatePresence>
        {!frame &&
          (!focusMode ||
            focusChromeVisible ||
            menuOpen ||
            awaitingUndo ||
            leaveConfirmationOpen) && (
            <LearnHeader
              quietCardPractice={quietCardPractice}
              studyHeading={studyHeading}
              reviewBlock={reviewBlock}
              canUndo={canUndo && !confirmingCompletion}
              cardActions={!quietCardPractice || phase !== 'finished'}
              onUndo={() => void undoWithTransitionCancel()}
              key="learn-header"
              mode={mode}
              plannedRevision={plannedRevision}
              revisionSecondsRemaining={revisionSecondsRemaining}
              revisionWindowBudgetSeconds={revisionWindowBudgetSeconds}
              revisionNextWindowDay={revisionNextWindowDay}
              singleDeck={singleDeck}
              unitDisplayName={unitDisplayName}
              sessionProgress={isSimpleMode ? simpleProgress : schedulerProgress}
              cardCompletion={cardCompletion}
              predictedRecall={predictedRecall}
              sessionCardIds={sessionCardIds}
              sessionCardOutcomes={sessionCardOutcomes}
              filterParams={filterParams}
              tagFilter={tagFilter}
              onExit={(anchor) => exitGuardRef.current?.requestLeave(anchor)}
              focusMode={focusMode}
              onToggleFocus={toggleFocus}
              onToggleFullscreen={() => void toggleFullscreen()}
              isFullscreen={isFullscreen}
              onPointerLeave={() => {
                if (focusMode && !menuOpen && !leaveConfirmationOpen) setFocusChromeVisible(false);
              }}
              menuOpen={menuOpen}
              setMenuOpen={setMenuOpen}
              current={phase === 'finished' ? null : current}
              isTouchMode={isTouchMode}
              canEditCurrent={canEditCurrent}
              onEdit={closingMenu(openEdit)}
              onToggleFlag={closingMenu(toggleFlagCurrent)}
              onBury={closingMenu(buryCurrent)}
              onSuspend={closingMenu(suspendCurrent)}
              onShowShortcuts={showShortcuts}
              m={m}
              currentCardIds={currentCardIds}
            />
          )}
      </AnimatePresence>
      {/* Reserve the controls first; only the card body may scroll. */}
      <Main
        ref={studyFocusRef}
        data-study-main={frame ? '' : undefined}
        inert={leaveConfirmationOpen}
        layoutScroll={Boolean(choiceQuestion)}
        tabIndex={-1}
        aria-label="Study card"
        className={
          frame
            ? 'flex min-h-0 w-full flex-1 flex-col outline-none focus-visible:shadow-none'
            : 'mx-auto flex min-h-0 w-full flex-1 flex-col outline-none focus-visible:shadow-none ' +
              (choiceQuestion ? 'max-w-7xl overflow-y-auto ' : 'max-w-4xl ') +
              'pl-[max(1.5rem,env(safe-area-inset-left))] pr-[max(1.5rem,env(safe-area-inset-right))] ' +
              'pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] md:pt-6 md:pb-[max(1.5rem,env(safe-area-inset-bottom))]'
        }
      >
        <StreakCelebration moment={streakMoment} multiplier={m} onDone={clearStreakMoment} />
        {current && recitationSequence ? (
          <SequenceRecitation
            key={isSimpleMode ? recitationSequence.id : current.id}
            sequence={recitationSequence}
            masteredItemIds={recitationMasteredItemIds(recitationSequence.id)}
            onCheck={({ results, responseTimeSec, masteredItemIds, done }) =>
              answerRecitation(results, responseTimeSec, done ? 'all' : masteredItemIds)
            }
            onFocusLines={setRecitationFocus}
            savedState={savedRecitationStep(recitationSequence.id)}
            onStateChange={(state) => saveRecitationStep(recitationSequence.id, state)}
            review={
              isSimpleMode || !current.sequenceItemId
                ? undefined
                : {
                    itemId: current.sequenceItemId,
                    onReveal: revealRecitation,
                    onGrade: (correct) => answerWithUndo(correct ? 3 : 1),
                  }
            }
          />
        ) : (
          current && (
            <div
              hidden={frame !== null && awaitingUndo}
              className={
                frame
                  ? 'study-words scroll-edge-fade'
                  : cn(
                      'study-card-slot w-full max-w-[53rem] flex-1 self-center',
                      choiceQuestion ? 'min-h-40' : 'min-h-0',
                    )
              }
            >
              <Transition
                ref={cardTransitionRef}
                cardId={current.id}
                phase={phase}
                multiplier={m}
                onDepartureChange={setCardDeparting}
                onPredict={frame?.predict}
              >
                {isMachineMarkedCard && current.payload?.kind === 'numeric' ? (
                  <NumericStudyFace
                    key={`${current.id}:${current.updatedAt}`}
                    card={
                      current as Card & {
                        payload: Extract<ItemPayload, { kind: 'numeric' }>;
                      }
                    }
                    allowCheckerDisputes={!isSimpleMode}
                    onAnswer={(result) => answerWithUndo(result, 'keyboard')}
                  />
                ) : isMachineMarkedCard && current.payload?.kind === 'working' ? (
                  <WorkingStudyFace
                    key={`${current.id}:${current.updatedAt}`}
                    card={
                      current as Card & {
                        payload: Extract<ItemPayload, { kind: 'working' }>;
                      }
                    }
                    allowCheckerDisputes={!isSimpleMode}
                    onAnswer={(result) => answerWithUndo(result, 'keyboard')}
                  />
                ) : hasUnrenderableItemPayload ? (
                  <UnknownItemFace card={current} />
                ) : frame ? (
                  <StudyWords
                    {...face}
                    card={current}
                    multiplier={m}
                    askedFrom={permission.asking?.from}
                    asking={permission.asking !== null}
                  />
                ) : (
                  <FlipCard
                    {...face}
                    card={current}
                    motionSpeed={motionSpeed}
                    isTouchMode={isTouchMode}
                    mode={mode}
                  />
                )}
              </Transition>
            </div>
          )
        )}

        {frame && awaitingUndo && (
          <StudyNote title="Last card done">
            <Button
              variant="primary"
              size="lg"
              className="w-full max-w-md"
              disabled={confirmingCompletion}
              onClick={() => void confirmReport(() => {})}
            >
              Continue
            </Button>
          </StudyNote>
        )}
        {choiceQuestion && (
          <LessonChoiceControls
            key={serial}
            card={choiceQuestion}
            promptId={promptId}
            candidates={choiceCandidates}
            rankedIds={rankedChoices ?? []}
            onCheck={checkChoice}
            onAdvance={advanceChoice}
            paused={editing || menuOpen || hintsOpen || leaveConfirmationOpen}
            departing={cardDeparting}
            m={m}
          />
        )}
        {isTypingCard && (
          <div role="status" className="sr-only">
            {typedAutoMark.state === 'checking'
              ? 'Checking your answer.'
              : typedAutoMark.state === 'marked'
                ? typedAutoMark.correct
                  ? 'Marked correct.'
                  : 'Marked incorrect.'
                : ''}
          </div>
        )}
        {permission.asking && (
          <JevPermit
            title="Have AI mark your answers?"
            yes="Agree and mark"
            no="Mark them myself"
            from={permission.asking.from}
            m={m}
            onChoose={permission.choose}
          />
        )}
        {(phase === 'question' || phase === 'answer') &&
          !suppressClassicGrading &&
          !permission.asking && (
            <StudyControls
              // Keep the liquid mounted so its draining bead can reform the next pill.
              phase={phase}
              departing={cardDeparting}
              feedback={gradeFeedback}
              isTypingCard={isTypingCard}
              isTouchMode={isTouchMode}
              autoMark={
                typedAutoMark.state === 'checking'
                  ? { pending: true }
                  : typedAutoMark.state === 'marked'
                    ? { pending: false, correct: typedAutoMark.correct }
                    : undefined
              }
              gradingMode={gradingMode}
              typedAnswer={typedAnswer}
              typingInputRef={typingInputRef}
              onTypedAnswer={setTypedAnswer}
              onReveal={permission.reveal}
              onAnswer={answerWithUndo}
              m={m}
            />
          )}
      </Main>
    </>
  );
}
