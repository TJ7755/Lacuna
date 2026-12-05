import { useEffect, useId, useRef } from 'react';
import { MAINTENANCE_HORIZON_DAYS } from '@lacuna/core/fsrs/horizon';
import { CARD_PRACTICE_LABEL } from '../../course/studySessionPlan';
import { AnimatePresence, m as motion } from 'motion/react';
import type { Card } from '@lacuna/core/db/types';
import {
  ClockIcon,
  EditIcon,
  FlagIcon,
  FocusIcon,
  FullscreenIcon,
  KeyboardIcon,
  MoreIcon,
  PauseIcon,
  RestoreIcon,
} from '../../components/ui/icons';
import { StudyExitButton } from '../../components/learn/StudyExitButton';
import { STUDY_HEADER_ROW } from '../../components/learn/studyHeaderLayout';
import { PomodoroTimer } from '../../components/learn/PomodoroTimer';
import { ExpandingActionPanel } from '../../components/ui/ExpandingActionPanel';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { cn } from '../../components/ui/cn';
import { scaledSpring } from '../../components/ui/motion';
import type { CardFilter } from '@lacuna/core/db/search';
import { TouchMenuSheet } from './TouchMenu';
import { FILTER_LABELS } from './types';
import type { LearnModeType, SessionCardOutcome, StudyUnit } from './types';
import { SessionSegments } from './SessionSegments';
import { countOf } from '../../utils/plural';

function computeHeaderInfo({
  singleDeck,
  unitDisplayName,
  mode,
  filterParams,
  tagFilter,
  revisionNextWindowDay,
}: {
  singleDeck: StudyUnit | null;
  unitDisplayName: string | null;
  mode: LearnModeType;
  filterParams: CardFilter[];
  tagFilter: string | null;
  revisionNextWindowDay?: string;
}) {
  // unitDisplayName overrides the unit's own name for lesson scope, whose
  // scheduling unit is the parent Course rather than the lesson itself.
  const deckName = unitDisplayName ?? (singleDeck ? singleDeck.name : 'Review all courses');
  const tagPart = tagFilter ? `tag "${tagFilter}"` : '';

  const filterLabels = filterParams.map((f) => FILTER_LABELS[f] ?? f);
  const filterPart = filterLabels.join(', ');

  switch (mode) {
    case 'simple':
      return {
        // Name what is being studied; the mode's own name is only a fallback.
        title: unitDisplayName ?? 'Simple Learn',
        subtitle: tagPart,
      };
    case 'cram':
      return {
        title: `${deckName} (Revision plan)`,
        subtitle: revisionNextWindowDay ? `Next ${revisionNextWindowDay}` : tagPart,
      };
    case 'filtered-due':
      return {
        title: `${deckName} (${filterPart})`,
        subtitle: tagPart,
      };
    case 'filtered-new':
      return {
        title: `${deckName} (${filterPart})`,
        subtitle: tagPart,
      };
    case 'filtered-leech':
      return {
        title: `${deckName} (${filterPart})`,
        subtitle: tagPart,
      };
    case 'filtered-flagged':
      return {
        title: `${deckName} (${filterPart})`,
        subtitle: tagPart,
      };
    case 'filtered-suspended':
      return {
        title: `${deckName} (${filterPart})`,
        subtitle: tagPart,
      };
    case 'filtered':
      return {
        title: `${deckName} (${filterPart})`,
        subtitle: tagPart,
      };
    default:
      return {
        title: deckName,
        subtitle: tagPart || '',
      };
  }
}

export function LearnHeader({
  mode,
  plannedRevision,
  revisionSecondsRemaining,
  revisionWindowBudgetSeconds,
  revisionNextWindowDay,
  singleDeck,
  unitDisplayName,
  sessionProgress,
  predictedRecall,
  sessionCardIds,
  sessionCardOutcomes,
  filterParams,
  tagFilter,
  onExit,
  focusMode,
  onToggleFocus,
  onToggleFullscreen,
  isFullscreen,
  onPointerLeave,
  menuOpen,
  setMenuOpen,
  current,
  isTouchMode,
  canEditCurrent = true,
  onEdit,
  onToggleFlag,
  onBury,
  onSuspend,
  onShowShortcuts,
  m,
  currentCardIds,
  canUndo = false,
  onUndo,
  cardActions = true,
  cardCompletion,
  quietCardPractice = false,
  studyHeading,
  reviewBlock,
  segmentNoun,
}: {
  mode: LearnModeType;
  plannedRevision: boolean;
  revisionSecondsRemaining: number;
  revisionWindowBudgetSeconds: number;
  revisionNextWindowDay?: string;
  singleDeck: StudyUnit | null;
  unitDisplayName: string | null;
  sessionProgress: number;
  predictedRecall: number | null;
  sessionCardIds: string[];
  sessionCardOutcomes: Map<string, SessionCardOutcome>;
  filterParams: CardFilter[];
  tagFilter: string | null;
  onExit: (anchor: HTMLDivElement) => void;
  focusMode: boolean;
  onToggleFocus: () => void;
  onToggleFullscreen: () => void;
  isFullscreen: boolean;
  onPointerLeave: () => void;
  menuOpen: boolean;
  setMenuOpen: (v: boolean) => void;
  current: Card | null;
  isTouchMode: boolean;
  canEditCurrent?: boolean;
  onEdit: () => void;
  onToggleFlag: () => void;
  onBury: () => void;
  onSuspend: () => void;
  onShowShortcuts: () => void;
  m: number;
  /** Cards in focus: the current card, or every line being recited. */
  currentCardIds: readonly string[];
  /** Phone undo control; renders only when the parent supplies onUndo. */
  canUndo?: boolean;
  onUndo?: () => void;
  /** False for a card that is not stored, which has nothing to edit, flag, bury or suspend. */
  cardActions?: boolean;
  cardCompletion?: { completed: number; total: number };
  quietCardPractice?: boolean;
  studyHeading?: string;
  reviewBlock?: { total: number; outcomes: readonly SessionCardOutcome[]; active: boolean };
  /** What each segment represents in the spoken position. */
  segmentNoun?: string;
}) {
  const menuTrigger = useRef<HTMLButtonElement>(null);
  const menuPanel = useFocusTrap(menuOpen && !isTouchMode);
  useEffect(() => {
    if (!menuOpen || isTouchMode) return;
    const outside = (event: PointerEvent) => {
      if (!menuTrigger.current?.parentElement?.contains(event.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [menuOpen, isTouchMode, setMenuOpen]);
  const info = computeHeaderInfo({
    singleDeck,
    unitDisplayName,
    mode,
    filterParams,
    tagFilter,
    revisionNextWindowDay,
  });
  const displayedProgress = plannedRevision
    ? revisionWindowBudgetSeconds > 0
      ? 1 - revisionSecondsRemaining / revisionWindowBudgetSeconds
      : 0
    : cardCompletion && cardCompletion.total > 0
      ? cardCompletion.completed / cardCompletion.total
      : sessionProgress;
  const title = studyHeading ?? (quietCardPractice ? CARD_PRACTICE_LABEL : info.title);
  const completionText = cardCompletion
    ? `${cardCompletion.completed.toLocaleString('en-GB')} of ${countOf(cardCompletion.total, 'card')} complete`
    : undefined;
  const reviewProgress = reviewBlock && {
    value: reviewBlock.outcomes.length / Math.max(1, reviewBlock.total),
    valueText: `${reviewBlock.outcomes.length} of ${countOf(reviewBlock.total, 'review')} complete`,
  };
  // A continuous review pool can span the whole course. Keep the animated slots
  // for short pools, where each attempt (including a retry) gets its own segment.
  const reviewSegments =
    reviewBlock && reviewBlock.total <= 50
      ? {
          cardIds: Array.from({ length: reviewBlock.total }, (_, index) => String(index)),
          outcomes: new Map(reviewBlock.outcomes.map((outcome, index) => [String(index), outcome])),
          currentCardIds: reviewBlock.active ? [String(reviewBlock.outcomes.length)] : [],
          ...reviewProgress,
          noun: 'Review',
        }
      : undefined;
  // Segmented practice names the card's place in the bar, as its announcement does. Other
  // modes count progress through the session: their queues serve cards in their own order.
  const sessionTotal = sessionCardIds.length;
  const pipIndex = mode === 'simple' ? sessionCardIds.indexOf(currentCardIds[0]) : -1;
  const cardPosition =
    currentCardIds.length > 0 && sessionTotal > 0 && !plannedRevision
      ? `${
          pipIndex >= 0
            ? pipIndex + 1
            : Math.min(sessionTotal, Math.round(sessionProgress * sessionTotal) + 1)
        } of ${sessionTotal}`
      : null;
  const forecast =
    mode !== 'simple' && !plannedRevision && predictedRecall !== null
      ? `${Math.round(predictedRecall * 100)}% ${forecastLabel(singleDeck)}`
      : undefined;
  const progressName = plannedRevision ? 'Revision time used' : 'Session progress';

  return (
    <motion.header
      initial={false}
      animate={{ opacity: 1 }}
      exit={m > 0 ? { opacity: 0 } : undefined}
      transition={{ duration: 0.18 * m, ease: [0.16, 1, 0.3, 1] }}
      onPointerLeave={onPointerLeave}
      className={cn(
        'left-0 right-0 top-0 z-20 bg-paper',
        'pt-[env(safe-area-inset-top)]',
        focusMode ? 'fixed shadow-lg shadow-black/5' : 'sticky',
      )}
    >
      <div className={`${STUDY_HEADER_ROW} gap-2 md:gap-4`}>
        {/* One Exit for every width, leading the row: a pill with its label, and a
            round icon button on a phone. */}
        <StudyExitButton onExit={onExit} compact />
        <div className="min-w-10 flex-1 overflow-hidden">
          <div
            className={cn(
              'mb-2 flex min-w-0 items-baseline text-[13px] md:text-sm',
              completionText ? 'flex-wrap gap-x-3' : 'gap-1',
              cardCompletion && 'justify-between',
            )}
          >
            <h1 className="max-w-full truncate font-bold text-ink" title={title}>
              {title}
            </h1>
            {!quietCardPractice && (completionText ?? cardPosition) && (
              <span
                className={cn(
                  'shrink-0 text-ink-soft tabular-nums',
                  completionText && 'max-w-full [overflow-wrap:anywhere]',
                )}
                aria-live={completionText ? 'polite' : undefined}
                aria-atomic={completionText ? true : undefined}
              >
                {completionText ?? cardPosition}
              </span>
            )}
          </div>
          {!quietCardPractice && info.subtitle && (
            <p className="mb-1 hidden truncate text-xs text-ink-faint md:block">{info.subtitle}</p>
          )}
          {reviewSegments || (!reviewBlock && mode === 'simple' && !cardCompletion) ? (
            reviewSegments?.cardIds.length !== 0 && (
              <SessionSegments
                cardIds={sessionCardIds}
                outcomes={sessionCardOutcomes}
                currentCardIds={currentCardIds}
                value={displayedProgress}
                label={progressName}
                m={m}
                noun={segmentNoun}
                {...reviewSegments}
              />
            )
          ) : (
            <SessionProgressTrack
              value={reviewProgress?.value ?? displayedProgress}
              label={progressName}
              valueText={reviewProgress?.valueText ?? completionText}
              m={m}
            />
          )}
        </div>

        {/* A planned revision window is a countdown rather than progress through a pile of
            cards, so it has no equivalent in the track below the title and stays here. */}
        {plannedRevision && (
          <span className="hidden whitespace-nowrap text-sm tabular text-ink-soft sm:inline">
            {`${Math.max(0, Math.ceil(revisionSecondsRemaining / 60))} min left`}
          </span>
        )}

        {cardActions && (
          <div className={cn('relative', menuOpen && 'z-30')}>
            <button
              ref={menuTrigger}
              type="button"
              onClick={() => setMenuOpen(!menuOpen)}
              aria-label="Card actions"
              aria-expanded={menuOpen}
              title="Card actions"
              className={cn(
                'flex h-11 w-11 items-center justify-center rounded-full border transition-colors',
                'border-line-strong bg-surface text-ink hover:border-ink/40',
              )}
            >
              <motion.span
                className="inline-flex"
                animate={{ rotate: menuOpen ? 90 : 0 }}
                transition={scaledSpring(m, 480, 2 * Math.sqrt(480))}
              >
                <MoreIcon width={18} height={18} />
              </motion.span>
            </button>
            <AnimatePresence>
              {menuOpen &&
                current &&
                (isTouchMode ? (
                  <TouchMenuSheet
                    current={current}
                    forecast={forecast}
                    canEditCurrent={canEditCurrent}
                    onEdit={onEdit}
                    onToggleFlag={onToggleFlag}
                    onBury={onBury}
                    onSuspend={onSuspend}
                    onShowShortcuts={onShowShortcuts}
                    onToggleFocus={onToggleFocus}
                    focusMode={focusMode}
                    onClose={() => setMenuOpen(false)}
                    m={m}
                  />
                ) : (
                  menuTrigger.current && (
                    <ExpandingActionPanel
                      anchor={menuTrigger.current}
                      label="Card actions"
                      width={260}
                      multiplier={m}
                      trapRef={menuPanel}
                      onKeyDown={(event) => {
                        if (event.key === 'Escape') {
                          event.preventDefault();
                          event.stopPropagation();
                          setMenuOpen(false);
                          // The study body's overlay handoff runs after this event.
                          requestAnimationFrame(() =>
                            menuTrigger.current?.focus({ preventScroll: true }),
                          );
                        }
                      }}
                      className="p-1.5"
                    >
                      {forecast && <p className="px-3 py-2.5 text-sm text-ink-soft">{forecast}</p>}
                      {canEditCurrent &&
                        current.sequenceItemId === undefined &&
                        current.occlusionRegionId === undefined && (
                          <MenuItem
                            icon={<EditIcon width={16} height={16} />}
                            label="Edit card"
                            onClick={onEdit}
                          />
                        )}
                      <MenuItem
                        icon={<FlagIcon width={16} height={16} />}
                        label={current.flagged ? 'Remove flag' : 'Flag card'}
                        description={
                          current.flagged ? undefined : 'Find it later; its schedule is unchanged.'
                        }
                        onClick={onToggleFlag}
                      />
                      <MenuItem
                        icon={<ClockIcon width={16} height={16} />}
                        label="Bury until tomorrow"
                        description="Back tomorrow."
                        onClick={onBury}
                      />
                      <MenuItem
                        icon={<PauseIcon width={16} height={16} />}
                        label="Suspend card"
                        description="Out of study until you resume it."
                        onClick={onSuspend}
                      />
                      <div className="mx-2 my-1.5 h-px bg-line" />
                      <MenuItem
                        icon={<FocusIcon width={16} height={16} />}
                        label={focusMode ? 'Leave focus mode' : 'Focus mode'}
                        onClick={onToggleFocus}
                      />
                      <MenuItem
                        icon={
                          isFullscreen ? (
                            <RestoreIcon width={16} height={16} />
                          ) : (
                            <FullscreenIcon width={16} height={16} />
                          )
                        }
                        label={isFullscreen ? 'Leave full screen' : 'Full screen'}
                        onClick={onToggleFullscreen}
                      />
                      <MenuItem
                        icon={<KeyboardIcon width={16} height={16} />}
                        label="Keyboard shortcuts"
                        onClick={onShowShortcuts}
                      />
                    </ExpandingActionPanel>
                  )
                ))}
            </AnimatePresence>
          </div>
        )}

        {/* Focus mode keeps a control of its own only while it is active, so there is a
            visible way out of a chrome-less screen. Otherwise it lives in the menu. */}
        {focusMode && (
          <button
            type="button"
            onClick={onToggleFocus}
            aria-label="Leave focus mode"
            title="Leave focus mode (F)"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-accent-ink transition-colors hover:bg-ink/5 active:bg-ink/10"
          >
            <FocusIcon width={19} height={19} />
          </button>
        )}

        {onUndo && (
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            aria-label="Undo last answer"
            title="Undo"
            // Always laid out, disabled until there is an answer to undo, so the controls
            // beside it never shift when the first answer lands.
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-line-strong bg-surface text-ink transition-colors hover:border-ink/40 active:bg-ink/10 disabled:opacity-40"
          >
            <UndoIcon width={18} height={18} />
          </button>
        )}

        <div className="hidden shrink-0 min-[340px]:block">
          <PomodoroTimer />
        </div>
      </div>
    </motion.header>
  );
}

function UndoIcon({ width, height }: { width: number; height: number }) {
  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M9 14L4 9l5-5" />
      <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
    </svg>
  );
}

/**
 * What the header's second figure forecasts. Recall is a prediction at the scheduling
 * horizon, so it names that horizon: the exam while one is ahead, otherwise the
 * rolling maintenance window.
 */
function forecastLabel(unit: StudyUnit | null, now: number = Date.now()): string {
  if (!unit) return 'predicted readiness';
  if (unit.examObjective === 'securedTopics') return 'secured';
  return unit.examDate !== undefined && unit.examDate >= now
    ? 'forecast recall at the exam'
    : `forecast recall in ${MAINTENANCE_HORIZON_DAYS} days`;
}

function SessionProgressTrack({
  value,
  label,
  valueText,
  m,
}: {
  value: number;
  label: string;
  valueText?: string;
  m: number;
}) {
  const progress = Math.max(0, Math.min(1, value));
  return (
    // This track is now the session's only progress indicator, so it carries the
    // accessible name and value that the removed counter ring used to provide.
    <div
      className="h-[5px] w-full overflow-hidden rounded-full bg-ink/10 md:h-2"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(progress * 100)}
      aria-valuetext={valueText}
    >
      <motion.div
        initial={false}
        animate={{ scaleX: progress }}
        transition={scaledSpring(m, 300, 2 * Math.sqrt(300))}
        className="h-full w-full origin-left rounded-full bg-accent"
      />
    </div>
  );
}

function MenuItem({
  icon,
  label,
  description,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  description?: string;
  onClick: () => void;
}) {
  const descriptionId = useId();
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={description ? label : undefined}
      aria-describedby={description ? descriptionId : undefined}
      className="flex w-full min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[15px] text-ink transition-colors hover:bg-ink/5 active:bg-ink/10"
    >
      <span className="shrink-0 text-ink-faint">{icon}</span>
      {description ? (
        <span className="flex flex-col">
          <strong className="font-bold">{label}</strong>
          <span id={descriptionId} className="text-[13px] text-ink-faint">
            {description}
          </span>
        </span>
      ) : (
        label
      )}
    </button>
  );
}
