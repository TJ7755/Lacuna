import { useLayoutEffect, useRef, type RefObject } from 'react';
import { m as motion, type HTMLMotionProps } from 'motion/react';
import { formatShortDate } from '../../utils/datetime';
import { countOf } from '../../utils/plural';
import { MOTION_EASING, scaledSpring } from '../ui/motion';
import { cn } from '../ui/cn';
import { CardStrip } from './CardStrip';
import { PathNodeActionsMenu } from './PathNodeActionsMenu';
import { QuestionSetCourseRow } from './QuestionSetCourseRow';
import { SelectionMark } from './CourseCardParts';
import type { LessonReorderInteraction } from './useLessonPathReorder';
import {
  focusAfterLessonDeletion,
  LessonActionsMenu,
  lessonContextMenu,
} from './LessonActionsMenu';
import type { MenuHandle } from '../ui/Menu';
import type { Lesson } from '@lacuna/core/db/types';
import type { CourseOverviewProps } from './courseOverviewTypes';
import './courseRows.css';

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
          className={cn('has-[[aria-expanded=true]]:z-20', selecting && 'pointer-events-none')}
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
            data-menu={editable || undefined}
            data-quiet=""
            className="course-row"
          >
            <span className="course-row-name">
              <span>{node.assessment.name}</span>
              {date !== undefined && (
                <small>{formatShortDate(date, node.assessment.timeZone ?? props.timeZone)}</small>
              )}
            </span>
          </PathRowButton>
          {editable && !archived && (
            <div className="course-row-more">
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
          className="has-[[aria-expanded=true]]:z-20"
        >
          <QuestionSetCourseRow
            node={node}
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
    const pct = Math.round((progress?.fraction ?? 0) * 100);
    const locked = status === 'locked';
    const hint = locked && lesson ? (props.lockHint(lesson.lesson.id) ?? 'Locked') : undefined;
    const bars = lesson && !locked ? props.barsForLesson?.(lesson.lesson.id) : undefined;
    const state = lesson
      ? (hint ?? (lesson.lesson.isExtension ? 'Extension' : undefined))
      : `${pct}%`;
    const cards = detail
      ? `${countOf(detail.cardCount, 'card')}${detail.dueCount ? `, ${detail.dueCount} due` : ''}`
      : undefined;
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
        className={cn('has-[[aria-expanded=true]]:z-20', nonSelectableRow && 'pointer-events-none')}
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
          title={hint}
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
          aria-description={cards}
          data-press={morphsToEditor ? 'none' : ''}
          data-lesson={lesson ? '' : undefined}
          data-quiet={lesson ? undefined : ''}
          data-menu={(!selecting && authoring && !!(lesson || practice?.practiceNode)) || undefined}
          whileTap={m && !reorder?.lifted && !morphsToEditor ? { scale: 0.99 } : undefined}
          className="course-row"
        >
          <span className="course-row-name">
            <span className="flex items-center gap-3">
              {selecting && lesson && <SelectionMark selected={isSelected} />}
              <span className={cn('min-w-0', locked && 'text-ink-soft')}>{name}</span>
            </span>
            {state && <small>{state}</small>}
          </span>
          {lesson && !!bars?.length && (
            <CardStrip
              courseId={`${props.courseId}:${lesson.lesson.id}`}
              bars={bars}
              hue={props.hue}
            />
          )}
        </PathRowButton>
        {!selecting && authoring && lesson && (
          <div className="course-row-more">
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
          <div className="course-row-more">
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
