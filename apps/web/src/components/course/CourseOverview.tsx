import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { formatShortDate } from '../../utils/datetime';
import { CourseFoot } from './CourseFoot';
import { speedMultiplier, useMotionSpeed } from '../../state/motionSpeed';
import { AddCourseControl } from './AddCourseControl';
import { AddLessonControl } from './AddLessonControl';
import { AnimatedDisclosure } from '../ui/AnimatedDisclosure';
import { PathNodeActionsMenu } from './PathNodeActionsMenu';
import type { MenuHandle } from '../ui/Menu';
import type { CourseOverviewProps } from './courseOverviewTypes';
import { renderCoursePathRows } from './CoursePathRows';
import { Button } from '../ui/Button';
import { focusAfterLessonDeletion } from './LessonActionsMenu';
import {
  DeleteLessonsDialog,
  LessonBulkBar,
  usePathItemSelection,
  type SelectablePathItem,
} from './LessonBulkDelete';
import './courseRows.css';

/**
 * The course as its lessons in order, each drawn as its cards, with checkpoints and practice
 * where they fall and the exams beneath. Authors and learners with locked imports can reorder it.
 */
export function CourseOverview(props: CourseOverviewProps) {
  const { nodes, authoring, archived } = props;
  const localOrder = props.localOrder && !archived;
  const [addingLesson, setAddingLesson] = useState(false);
  useLayoutEffect(() => {
    if (authoring || !addingLesson) return;
    setAddingLesson(false);
  }, [authoring, addingLesson]);
  const [speed] = useMotionSpeed();
  const m = speedMultiplier(speed);
  const addRef = useRef<HTMLButtonElement>(null);
  const restoreAdd = () => {
    // The button is drawn again before it takes focus back.
    flushSync(() => setAddingLesson(false));
    addRef.current?.focus();
  };
  const lessonMenus = useRef(new Map<string, MenuHandle>());
  const lessons = useMemo(
    () => nodes.flatMap((node) => (node.nodeType === 'lesson' ? [node.lesson] : [])),
    [nodes],
  );
  const selectableItems = useMemo<SelectablePathItem[]>(
    () =>
      nodes.flatMap((node): SelectablePathItem[] => {
        if (node.nodeType === 'lesson') {
          return [{ kind: 'lesson', id: node.lesson.id, lesson: node.lesson }];
        }
        if (node.nodeType === 'practice-question-set') {
          return [
            { kind: 'practice-question-set', id: node.practiceNode.id, node: node.practiceNode },
          ];
        }
        return [];
      }),
    [nodes],
  );
  const selection = usePathItemSelection({
    items: selectableItems,
    enabled: authoring && !archived,
  });

  const canAuthor = authoring && !archived;
  const canTest = !archived && props.lessonCount > 0 && !!props.onAddTest;
  const many = lessons.length > 8;

  return (
    <div className="course-body">
      <section aria-labelledby="course-path-heading">
        <h2 id="course-path-heading" tabIndex={-1} className="sr-only">
          Lessons
        </h2>
        <p id="lesson-path-reorder-instructions" className="sr-only">
          {localOrder ? 'Hold a lesson or your checkpoint' : 'In Edit mode, hold a row'} to lift it,
          then drag to reorder. Alternatively, press Alt and the up or down arrow key.
        </p>
        <div aria-live="polite" aria-atomic="true" className="sr-only">
          {props.announcement}
        </div>
        {nodes.length === 0 ? (
          <p className="course-empty">This course has no lessons yet.</p>
        ) : (
          <ol className="course-rows" data-many={many || undefined} aria-label="Course path">
            {renderCoursePathRows(props, m, lessonMenus, lessons, {
              selectMode: selection.selectMode,
              selected: selection.selected,
              onToggle: selection.toggle,
            })}
          </ol>
        )}
      </section>
      {props.assessments.length > 0 && (
        <section aria-labelledby="course-assessments-heading">
          <h2 id="course-assessments-heading" className="course-heading">
            Exams
          </h2>
          <ul className="course-rows">
            {props.assessments.map((assessment) => {
              const editable =
                authoring || (localOrder && props.learnerCheckpointIds?.includes(assessment.id));
              return (
                <li
                  key={assessment.id}
                  data-path-source={assessment.id}
                  className="has-[[aria-expanded=true]]:z-20"
                >
                  <button
                    data-path-row=""
                    data-press={editable ? 'none' : undefined}
                    data-menu={(editable && !archived) || undefined}
                    data-quiet=""
                    type="button"
                    disabled={archived}
                    onClick={() => props.onAssessmentOpen(assessment.id)}
                    className="course-row"
                  >
                    <span className="course-row-name">
                      <span>{assessment.name}</span>
                      <small>
                        {assessment.examDate !== undefined
                          ? formatShortDate(
                              assessment.examDate,
                              assessment.timeZone ?? props.timeZone,
                            )
                          : assessment.schedulingMode === 'steady'
                            ? 'Ongoing'
                            : 'No date'}
                      </small>
                    </span>
                  </button>
                  {editable && !archived && (
                    <div className="course-row-more">
                      <PathNodeActionsMenu
                        learnerCheckpoint={!authoring && !!localOrder}
                        node={{
                          id: assessment.id,
                          nodeType: 'checkpoint',
                          assessment,
                          afterLessonId: assessment.afterLessonId,
                        }}
                        lessons={lessons}
                        onEdit={() => props.onAssessmentOpen(assessment.id)}
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <LessonBulkBar
        open={selection.selectMode}
        selectedCount={selection.selected.size}
        allSelected={selection.allSelected}
        onToggleAll={selection.toggleAll}
        onDelete={() => selection.setConfirmOpen(true)}
        onDone={() => selection.exitSelect(true)}
      />
      {selection.confirmOpen &&
        (selection.selectedLessons.length > 0 || selection.selectedPracticeNodes.length > 0) && (
          <DeleteLessonsDialog
            lessons={selection.selectedLessons}
            practiceNodes={selection.selectedPracticeNodes}
            onClose={() => selection.setConfirmOpen(false)}
            onDeleted={(deletedIds) => {
              const deletedSet = new Set(deletedIds);
              const remainingSelectors = lessons
                .filter((lesson) => !deletedSet.has(lesson.id))
                .map((lesson) => `[data-path-lesson="${lesson.id}"] > button`);
              selection.exitSelect(false);
              focusAfterLessonDeletion(
                remainingSelectors.concat('#course-path-heading', 'main h1'),
              );
            }}
          />
        )}
      {(canAuthor || localOrder || canTest || props.onEdit) && (
        <CourseFoot
          hidden={selection.selectMode}
          form={
            canAuthor && (
              <AnimatedDisclosure open={addingLesson} className="w-full max-w-md">
                <AddLessonControl
                  initiallyOpen
                  courseId={props.courseId}
                  lessonCount={props.lessonCount}
                  onCancel={restoreAdd}
                  onCreated={props.onLessonCreated}
                />
              </AnimatedDisclosure>
            )
          }
          more={
            addingLesson ? undefined : (
              <>
                {(canAuthor || localOrder) && (
                  <AddCourseControl
                    up
                    kinds={
                      localOrder
                        ? ['checkpoint']
                        : props.lessonCount > 0
                          ? ['practice', 'question-set', 'checkpoint']
                          : ['practice', 'checkpoint']
                    }
                    onAdd={(kind) => {
                      if (kind !== 'lesson') props.onAdd(kind);
                    }}
                  />
                )}
                {canTest && (
                  <Button variant="ghost" onClick={props.onAddTest}>
                    Add test
                  </Button>
                )}
                {canAuthor && selectableItems.length > 0 && (
                  <Button
                    ref={selection.selectButtonRef}
                    variant="ghost"
                    onClick={selection.enterSelect}
                  >
                    Select
                  </Button>
                )}
                {props.onEdit && (
                  <Button variant="ghost" onClick={props.onEdit}>
                    Edit
                  </Button>
                )}
              </>
            )
          }
        >
          {canAuthor && !addingLesson && (
            <Button
              ref={addRef}
              variant={props.lessonCount > 0 ? 'secondary' : 'primary'}
              size="lg"
              className="foot-main"
              onClick={() => setAddingLesson(true)}
            >
              New lesson
            </Button>
          )}
        </CourseFoot>
      )}
    </div>
  );
}
