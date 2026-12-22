import type { LessonReorderInteraction } from './useLessonPathReorder';
import { useState } from 'react';
import { m as motion } from 'motion/react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { QuestionSetPathNode } from '../../course/path';
import type { Lesson } from '@lacuna/core/db/types';
import { PathNodeActionsMenu } from './PathNodeActionsMenu';
import {
  questionSetAddedParts,
  questionSetPathProgress,
} from '../../questions/questionSetPathProgress';
import { speedMultiplier, useMotionSpeed } from '../../state/motionSpeed';
import { SelectionMark } from './CourseCardParts';
import { QuestionSetPathEditor } from './QuestionSetPathEditor';
import { useQuestionSetPathData } from './useQuestionSetPathData';
import './courseRows.css';

/** A Practice questions stop in the course's lesson list; it opens the sets directly. */
export function QuestionSetCourseRow({
  node,
  authoring,
  lessons,
  reorder,
  selection,
}: {
  node: QuestionSetPathNode;
  authoring: boolean;
  lessons: Lesson[];
  reorder?: LessonReorderInteraction;
  selection?: {
    selectMode: boolean;
    selected: boolean;
    onToggle: (shiftKey: boolean) => void;
  };
}) {
  const entries = useQuestionSetPathData(node);
  const navigate = useNavigate();
  const location = useLocation();
  const [editing, setEditing] = useState(false);
  const [speed] = useMotionSpeed();
  const m = speedMultiplier(speed);
  const courseId = node.practiceNode.courseId;
  const selecting = selection?.selectMode === true;
  const isSelected = selecting && selection.selected;
  const multiple = node.questionSetIds.length !== 1;
  const activityRow = (authoring || selecting) && multiple;
  const rows = activityRow ? [undefined] : (entries ?? [undefined]);
  const open = (setId: string) =>
    navigate(`/course/${courseId}/question-sets/${setId}`, {
      state: {
        questionSetReturnTo: location.pathname + location.search,
        questionSetReturnLabel: 'Back to path',
      },
    });

  return (
    <>
      {multiple && !authoring && (
        <p className="px-3.5 pb-1 pt-3 text-sm text-ink-soft">{node.practiceNode.name}</p>
      )}
      {rows.map((entry) => {
        const name = entry?.content?.title ?? node.practiceNode.name;
        const unavailable = entry !== undefined && !entry.content;
        const progress = entry ? questionSetPathProgress(entry.attempt) : null;
        const addedParts = entry?.content ? questionSetAddedParts(entry.content, entry.attempt) : 0;
        const state = activityRow
          ? `${node.questionSetIds.length} question sets`
          : unavailable
            ? 'Unavailable'
            : progress
              ? `${progress.answeredParts}/${progress.totalParts}${addedParts ? ` (${addedParts} new)` : ''}`
              : 'Practice questions';
        return (
          <motion.button
            key={`${entry?.id ?? 'loading'}:${authoring ? 'author' : 'study'}`}
            data-path-row=""
            data-drag-lifted={reorder?.lifted || undefined}
            data-drag-refused={reorder?.refused || undefined}
            ref={reorder?.registerElement}
            onPointerDown={reorder?.onPointerDown}
            onPointerMove={reorder?.onPointerMove}
            onPointerUp={reorder?.onPointerUp}
            onPointerCancel={reorder?.onPointerCancel}
            onClickCapture={reorder?.onClickCapture}
            onKeyDown={reorder?.onKeyDown}
            aria-describedby={reorder?.enabled ? 'lesson-path-reorder-instructions' : undefined}
            aria-roledescription={reorder?.enabled ? 'sortable path row' : undefined}
            aria-keyshortcuts={reorder?.enabled ? 'Alt+ArrowUp Alt+ArrowDown' : undefined}
            type="button"
            aria-label={
              selecting ? `Select practice questions: ${name}` : `Practice questions: ${name}`
            }
            aria-pressed={selecting ? isSelected : undefined}
            disabled={selecting ? false : unavailable && !authoring}
            onClick={(event) => {
              if (selecting) {
                selection.onToggle(event.shiftKey);
                return;
              }
              if (authoring) setEditing(true);
              else if (entry && !unavailable) void open(entry.id);
            }}
            data-press={authoring ? 'none' : ''}
            whileTap={m && !reorder?.lifted && !authoring ? { scale: 0.99 } : undefined}
            data-menu={(authoring && !selecting) || undefined}
            data-quiet=""
            className="course-row"
          >
            <span className="course-row-name">
              <span className="flex items-center gap-3">
                {selecting && <SelectionMark selected={isSelected} />}
                <span className="min-w-0">{name}</span>
              </span>
              <small>{state}</small>
            </span>
          </motion.button>
        );
      })}
      {authoring && !selecting && (
        <div className="course-row-more">
          <PathNodeActionsMenu node={node} lessons={lessons} onEdit={() => setEditing(true)} />
        </div>
      )}
      {editing && (
        <QuestionSetPathEditor
          courseId={courseId}
          node={node.practiceNode}
          onClose={() => setEditing(false)}
        />
      )}
    </>
  );
}
