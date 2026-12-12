import { useLayoutEffect, useRef, type RefObject } from 'react';
import { m as motion, type HTMLMotionProps } from 'motion/react';
import { formatShortDate } from '../../utils/datetime';
import { countOf } from '../../utils/plural';
import { MOTION_EASING, expandingActionSpring, scaledSpring } from '../ui/motion';
import { cn } from '../ui/cn';
import { CardsIcon, CheckIcon, ChevronRightIcon, FlagIcon } from '../ui/icons';
import { PathNodeActionsMenu } from './PathNodeActionsMenu';
import { QuestionSetCourseRow } from './QuestionSetCourseRow';
import type { LessonReorderInteraction } from './useLessonPathReorder';
import {
  focusAfterLessonDeletion,
  LessonActionsMenu,
  lessonContextMenu,
} from './LessonActionsMenu';
import type { MenuHandle } from '../ui/Menu';
import type { Lesson } from '@lacuna/core/db/types';
import type { CourseOverviewProps } from './courseOverviewTypes';

const SECURE = 90;

export interface CoursePathSelection {
  selectMode: boolean;
  selected: ReadonlySet<string>;
  onToggle: (id: string, shiftKey: boolean) => void;
}

export function renderCoursePathRows(
  props: CourseOverviewProps,
  m: number,
  lessonMenus: RefObject<Map<string, MenuHandle>>,
  lessons: Lesson[],
  selection?: CoursePathSelection,
) {
  const { nodes, authoring, archived, practiceProgress } = props;
  const localOrder = props.localOrder && !archived;
  const selecting = selection?.selectMode === true;
  let lessonNumber = 0;
  return nodes.map((node, index) => {
    const arrive = {
      initial: m > 0 ? { opacity: 0, y: 10 } : false,
      animate: { opacity: 1, y: 0 },
      transition: {
        duration: 0.42 * m,
        delay: Math.min(index, 8) * 0.04 * m,
        ease: MOTION_EASING.emphasised,
      },
    } as const;

    if (node.nodeType === 'checkpoint') {
      const learnerCheckpoint = !!localOrder && !!props.learnerCheckpointIds?.includes(node.id);
      const editable = !selecting && (authoring || learnerCheckpoint);
      const reorder =
        !selecting && (editable || localOrder) ? props.reorderFor(node.id) : undefined;
      const date = node.assessment.examDate;
      return (
        <motion.li
          key={node.id}
          data-path-source={node.id}
          {...arrive}
          animate={{
            opacity: selecting ? 0.45 : 1,
            y: reorder?.offset?.y ?? 0,
            scale: reorder?.lifted ? 1.02 : 1,
          }}
          transition={{
            y: reorder?.direct
              ? { duration: 0 }
              : { ...scaledSpring(m, 420, 36), velocity: reorder?.settleVelocity ?? 0 },
            scale: scaledSpring(m, 420, 36),
            layout: scaledSpring(m, 420, 36),
          }}
          style={{ zIndex: reorder?.lifted ? 30 : undefined }}
          className={cn(
            'relative my-1.5 ml-[18px] has-[[aria-expanded=true]]:z-20',
            selecting && 'pointer-events-none',
          )}
        >
          <div
            className={cn(
              'flex items-center gap-3 rounded-2xl bg-ink/[0.05] px-3.5 py-2.5 text-sm',
              reorder?.lifted && 'bg-surface path-editor-shadow',
              reorder?.refused && 'ring-1 ring-negative/40',
              editable && 'pr-[60px]',
            )}
          >
            <PathRowButton
              registerElement={reorder?.registerElement}
              onPointerDown={reorder?.onPointerDown}
              onPointerMove={reorder?.onPointerMove}
              onPointerUp={reorder?.onPointerUp}
              onPointerCancel={reorder?.onPointerCancel}
              onClickCapture={reorder?.onClickCapture}
              onKeyDown={reorder?.onKeyDown}
              aria-keyshortcuts={reorder?.enabled ? 'Alt+ArrowUp Alt+ArrowDown' : undefined}
              aria-describedby={reorder?.enabled ? 'lesson-path-reorder-instructions' : undefined}
              aria-roledescription={reorder?.enabled ? 'sortable path row' : undefined}
              data-drag-lifted={reorder?.lifted || undefined}
              data-drag-refused={reorder?.refused || undefined}
              data-path-row=""
              data-press={editable ? 'none' : undefined}
              type="button"
              disabled={archived || selecting}
              tabIndex={selecting ? -1 : undefined}
              onClick={() => props.onAssessmentOpen(node.assessment.id)}
              aria-label={`${archived ? 'Archived' : editable ? 'Edit' : 'Open'} checkpoint: ${node.assessment.name}`}
              className="flex min-h-11 min-w-0 flex-1 items-center gap-3 break-words text-left"
            >
              <FlagIcon width={16} height={16} className="shrink-0 text-ink-soft" />
              <span className="min-w-0">
                <strong className="font-bold">{node.assessment.name}</strong>
                {date !== undefined && (
                  <span className="text-ink-faint">
                    {' ('}
                    {formatShortDate(date, node.assessment.timeZone ?? props.timeZone)})
                  </span>
                )}
              </span>
            </PathRowButton>
          </div>
          {editable && !archived && (
            <div className="absolute right-1.5 top-1/2 -translate-y-1/2">
              <PathNodeActionsMenu
                learnerCheckpoint={learnerCheckpoint}
                node={node}
                lessons={lessons}
                onEdit={() => props.onAssessmentOpen(node.assessment.id)}
              />
            </div>
          )}
          <PathDropMarker reorder={reorder} m={m} />
        </motion.li>
      );
    }

    if (node.nodeType === 'practice-question-set') {
      const reorder =
        !selecting && (authoring || localOrder) ? props.reorderFor(node.id) : undefined;
      const isSelected = selecting && selection.selected.has(node.practiceNode.id);
      return (
        <motion.li
          key={node.id}
          data-path-source={node.id}
          {...arrive}
          animate={{
            opacity: 1,
            y: reorder?.offset?.y ?? 0,
            scale: reorder?.lifted ? 1.02 : 1,
          }}
          transition={{
            y: reorder?.direct
              ? { duration: 0 }
              : { ...scaledSpring(m, 420, 36), velocity: reorder?.settleVelocity ?? 0 },
            scale: scaledSpring(m, 420, 36),
            layout: scaledSpring(m, 420, 36),
          }}
          style={{ zIndex: reorder?.lifted ? 30 : undefined }}
          className="relative flex flex-col has-[[aria-expanded=true]]:z-20"
        >
          <QuestionSetCourseRow
            node={node}
            index={index}
            lessons={lessons}
            authoring={!selecting && authoring && !archived}
            selection={
              selecting
                ? {
                    selectMode: true,
                    selected: isSelected,
                    onToggle: (shiftKey) => selection.onToggle(node.practiceNode.id, shiftKey),
                  }
                : undefined
            }
            reorder={reorder}
          />
          <PathDropMarker reorder={reorder} m={m} />
        </motion.li>
      );
    }

    const lesson = node.nodeType === 'lesson' ? node : undefined;
    const practice =
      node.nodeType === 'practice-manual' || node.nodeType === 'practice-auto' ? node : undefined;
    const progress = practice ? practiceProgress.get(practice.nodeKey) : undefined;
    const detail = lesson ? props.detailForLesson(lesson.lesson.id) : undefined;
    const status = lesson?.status ?? (progress?.completed ? 'completed' : 'available');
    const reorder =
      !selecting && ((authoring && node.nodeType !== 'practice-auto') || localOrder)
        ? props.reorderFor(node.id)
        : undefined;
    if (lesson) lessonNumber += 1;
    const name = lesson ? lesson.lesson.name : (practice?.practiceNode?.name ?? 'Card practice');
    const pct = lesson ? (detail?.masteryPct ?? null) : Math.round((progress?.fraction ?? 0) * 100);
    const done = status === 'completed';
    const locked = status === 'locked';
    const state = lesson
      ? locked
        ? (props.lockHint(lesson.lesson.id) ?? 'Locked')
        : done && pct !== null && pct >= SECURE
          ? 'Secure'
          : `${countOf(detail?.cardCount ?? 0, 'card')}${detail?.dueCount ? ` (${detail.dueCount} due)` : ''}${lesson.lesson.isExtension ? ', extension' : ''}`
      : `${pct}% secured`;
    const lessonId = lesson?.lesson.id;
    const isSelected = selecting && !!lessonId && selection.selected.has(lessonId);
    const label =
      selecting && lesson
        ? `Select lesson: ${name}`
        : practice
          ? `Card practice: ${name}, ${pct}% secured`
          : locked && (authoring || localOrder)
            ? `${name}, locked for study`
            : name;
    const morphsToEditor = !selecting && authoring && !!practice?.practiceNode;
    const open = (event: React.MouseEvent<HTMLButtonElement>) => {
      if (selecting) {
        if (lessonId) selection?.onToggle(lessonId, event.shiftKey);
        return;
      }
      if (locked && !authoring && !archived) return;
      if (lesson) props.onLessonOpen(lesson.lesson.id);
      else if (practice) props.onPracticeOpen(practice);
    };

    const position = lessonNumber - 1;
    const nonSelectableRow = selecting && !lesson;
    return (
      <motion.li
        key={node.id}
        data-path-source={node.id}
        {...arrive}
        animate={{
          opacity: nonSelectableRow ? 0.45 : 1,
          y: reorder?.offset?.y ?? 0,
          scale: reorder?.lifted ? 1.02 : 1,
        }}
        transition={{
          y: reorder?.direct
            ? { duration: 0 }
            : { ...scaledSpring(m, 420, 36), velocity: reorder?.settleVelocity ?? 0 },
          scale: scaledSpring(m, 420, 36),
          layout: scaledSpring(m, 420, 36),
        }}
        style={{ zIndex: reorder?.lifted ? 30 : undefined }}
        // Each animated row is its own stacking context; lift the one whose
        // menu is open above the rows after it.
        className={cn(
          'relative flex flex-col has-[[aria-expanded=true]]:z-20',
          nonSelectableRow && 'pointer-events-none',
        )}
        data-path-lesson={lessonId}
        {...(!selecting && authoring && lessonId
          ? lessonContextMenu(() => lessonMenus.current.get(lessonId))
          : {})}
      >
        <PathRowButton
          registerElement={reorder?.registerElement}
          data-path-row=""
          type="button"
          aria-label={label}
          aria-pressed={selecting && lesson ? isSelected : undefined}
          aria-describedby={reorder?.enabled ? 'lesson-path-reorder-instructions' : undefined}
          aria-keyshortcuts={reorder?.enabled ? 'Alt+ArrowUp Alt+ArrowDown' : undefined}
          aria-roledescription={reorder?.enabled ? 'sortable path row' : undefined}
          title={locked && lesson ? props.lockHint(lesson.lesson.id) : undefined}
          disabled={nonSelectableRow || (locked && !authoring && !archived && !localOrder)}
          tabIndex={nonSelectableRow ? -1 : undefined}
          aria-disabled={(locked && !authoring && !archived) || undefined}
          onPointerDown={reorder?.onPointerDown}
          onPointerMove={reorder?.onPointerMove}
          onPointerUp={reorder?.onPointerUp}
          onPointerCancel={reorder?.onPointerCancel}
          onClickCapture={reorder?.onClickCapture}
          onKeyDown={reorder?.onKeyDown}
          onClick={open}
          data-drag-lifted={reorder?.lifted || undefined}
          data-drag-refused={reorder?.refused || undefined}
          data-press={morphsToEditor ? 'none' : ''}
          whileTap={m && !reorder?.lifted && !morphsToEditor ? { scale: 0.99 } : undefined}
          className={cn(
            'group flex w-full items-center gap-[18px] rounded-2xl px-3 py-3.5 text-left text-ink transition-colors',
            isSelected ? 'bg-accent-soft' : 'hover:bg-ink/[0.03]',
            'disabled:cursor-default',
            !selecting && authoring && (lesson || practice) && 'pr-[60px]',
            reorder?.refused && 'ring-1 ring-negative/40',
            // Reserve the lifted border so dragging cannot change the row's bounds.
            reorder?.lifted ? 'bg-surface path-editor-shadow' : 'border border-transparent',
          )}
        >
          {selecting && lesson && (
            <span
              aria-hidden="true"
              className={cn(
                'grid h-5 w-5 shrink-0 place-items-center rounded-full border transition-colors',
                isSelected ? 'border-accent bg-accent text-accent-fg' : 'border-line-strong',
              )}
            >
              {isSelected && <CheckIcon width={12} height={12} />}
            </span>
          )}
          <span
            aria-hidden="true"
            className={cn(
              'grid h-9 w-9 shrink-0 place-items-center rounded-full border-2 text-sm font-bold tabular-nums',
              done
                ? 'border-positive bg-positive text-surface'
                : locked
                  ? 'border-line-strong bg-surface text-ink-faint'
                  : 'border-ink bg-surface text-ink',
            )}
          >
            {practice ? (
              <CardsIcon width={16} height={16} />
            ) : done && pct !== null && pct >= SECURE ? (
              <CheckIcon width={16} height={16} />
            ) : (
              lessonNumber
            )}
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-1.5">
            <span className={cn('break-words font-bold', locked && 'text-ink-soft')}>{name}</span>
            <span className="text-sm text-ink-faint">{state}</span>
            {!locked && pct !== null && (
              <span aria-hidden="true" className="block h-1 overflow-hidden rounded-full bg-line">
                <motion.span
                  className={cn(
                    'block h-1 origin-left rounded-full',
                    done ? 'bg-positive' : 'bg-ink',
                  )}
                  style={{ width: '100%' }}
                  initial={false}
                  animate={{ scaleX: pct / 100 }}
                  transition={expandingActionSpring(m)}
                />
              </span>
            )}
          </span>
          {!selecting &&
            !(locked && !authoring && !archived) &&
            !(authoring && (lesson || practice)) && (
              <ChevronRightIcon
                width={16}
                height={16}
                className="shrink-0 text-ink-faint transition-transform duration-200 group-hover:translate-x-0.5"
              />
            )}
        </PathRowButton>
        {!selecting && authoring && lesson && (
          <div className="absolute right-1.5 top-1/2 -translate-y-1/2">
            <LessonActionsMenu
              lesson={lesson.lesson}
              position={position}
              count={props.lessonCount}
              onMove={(delta) => props.onLessonMove(lesson.lesson.id, delta)}
              handle={(menu) => {
                if (menu) lessonMenus.current.set(lesson.lesson.id, menu);
                else lessonMenus.current.delete(lesson.lesson.id);
              }}
              onDeleted={() => {
                const following = nodes
                  .slice(index + 1)
                  .find((candidate) => candidate.nodeType === 'lesson');
                const preceding = nodes
                  .slice(0, index)
                  .reverse()
                  .find((candidate) => candidate.nodeType === 'lesson');
                focusAfterLessonDeletion(
                  [following, preceding]
                    .filter((candidate) => candidate !== undefined)
                    .map((candidate) => `[data-path-lesson="${candidate.id}"] > button`)
                    .concat('#course-path-heading', 'main h1'),
                );
              }}
            />
          </div>
        )}
        {!selecting && authoring && !archived && practice?.practiceNode && (
          <div className="absolute right-1.5 top-1/2 -translate-y-1/2">
            <PathNodeActionsMenu
              node={practice}
              lessons={lessons}
              onEdit={() => props.onPracticeEdit(practice)}
            />
          </div>
        )}
        <PathDropMarker reorder={reorder} m={m} />
      </motion.li>
    );
  });
}

function PathRowButton({
  registerElement,
  ...props
}: HTMLMotionProps<'button'> & {
  registerElement?: (element: HTMLButtonElement | null) => void;
}) {
  const element = useRef<HTMLButtonElement>(null);
  // Motion retains its initial ref. Register later authoring handlers without replacing the row.
  useLayoutEffect(() => {
    registerElement?.(element.current);
    return () => registerElement?.(null);
  }, [registerElement]);
  return <motion.button {...props} ref={element} />;
}

function PathDropMarker({ reorder, m }: { reorder?: LessonReorderInteraction; m: number }) {
  if (!reorder?.dropMarker) return null;
  return (
    <motion.div
      aria-hidden="true"
      data-drop-active={reorder.dropMarkerActive ? 'true' : 'false'}
      initial={m ? { opacity: 0, scaleX: 0.94 } : false}
      animate={{
        opacity: reorder.dropMarkerActive ? 1 : 0.65,
        scaleX: reorder.dropMarkerActive ? 1 : 0.94,
      }}
      transition={scaledSpring(m, 520, 34)}
      className={cn(
        'pointer-events-none absolute inset-x-3 h-0.5 rounded-full bg-ink/30 transition-colors duration-150 data-[drop-active=true]:bg-accent',
        reorder.dropMarker === 'before' ? '-top-px' : '-bottom-px',
      )}
    />
  );
}
