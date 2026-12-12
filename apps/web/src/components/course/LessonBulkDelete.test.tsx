import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCourse } from '../../db/courseRepository';
import { createLesson, createLessonCard, createNote } from '../../db/repository';
import { createQuestionSet } from '../../questions/questionSetRepository';
import { createQuestionSetPracticeNode } from '../../db/practiceNodeRepository';
import { db } from '../../db/schema';
import type { PathNode } from '../../course/path';
import { ToastProvider } from '../ui/Toast';
import { CourseOverview } from './CourseOverview';
import { lessonsDeletionConsequence } from './LessonBulkDelete';

function renderOverview(nodes: PathNode[], { authoring = true, archived = false } = {}) {
  const lessonCount = nodes.filter((node) => node.nodeType === 'lesson').length;
  return (
    <MemoryRouter>
      <ToastProvider>
        <CourseOverview
          courseId="course"
          nodes={nodes}
          lessonCount={lessonCount}
          assessments={[]}
          authoring={authoring}
          archived={archived}
          announcement=""
          detailForLesson={() => ({ cardCount: 0, dueCount: 0, masteryPct: 0 })}
          lockHint={() => undefined}
          reorderFor={vi.fn()}
          onLessonMove={vi.fn()}
          practiceProgress={new Map()}
          onLessonOpen={vi.fn()}
          onLessonCreated={vi.fn()}
          onPracticeOpen={vi.fn()}
          onPracticeEdit={vi.fn()}
          onAssessmentOpen={vi.fn()}
          onAdd={vi.fn()}
        />
      </ToastProvider>
    </MemoryRouter>
  );
}

describe('bulk lesson selection and deletion', () => {
  beforeEach(async () => {
    db.close();
    await db.delete();
    await db.open();
  });
  afterEach(cleanup);

  it('formats plural deletion consequences cleanly', () => {
    expect(lessonsDeletionConsequence(1, 1, 2)).toBe(
      'Its 1 note will be deleted. Its 2 cards stay in the course without a lesson.',
    );
    expect(lessonsDeletionConsequence(2, 0, 1)).toBe(
      'They have no notes. Their 1 card stays in the course without a lesson.',
    );
    expect(lessonsDeletionConsequence(3, 4, 0)).toBe(
      'Their 4 notes will be deleted. They have no cards.',
    );
  });

  it('only shows Select in authoring mode when lessons exist', async () => {
    const course = await createCourse('Biology');
    const l1 = await createLesson(course.id, 'Cells');
    const nodes: PathNode[] = [{ id: l1.id, nodeType: 'lesson', lesson: l1, status: 'available' }];

    const view = render(renderOverview(nodes, { authoring: false }));
    expect(screen.queryByRole('button', { name: 'Select' })).not.toBeInTheDocument();

    view.rerender(renderOverview([], { authoring: true }));
    expect(screen.queryByRole('button', { name: 'Select' })).not.toBeInTheDocument();

    view.rerender(renderOverview(nodes, { authoring: true, archived: true }));
    expect(screen.queryByRole('button', { name: 'Select' })).not.toBeInTheDocument();

    view.rerender(renderOverview(nodes, { authoring: true }));
    expect(screen.getByRole('button', { name: 'Select' })).toBeInTheDocument();
  });

  it('selects multiple lessons including Shift+click ranges, deletes atomically and restores on Undo', async () => {
    const course = await createCourse('Biology');
    const l1 = await createLesson(course.id, 'Cells');
    const l2 = await createLesson(course.id, 'Tissues');
    const l3 = await createLesson(course.id, 'Organs');
    const l4 = await createLesson(course.id, 'Systems');
    await createNote(l1.id, 'Cell note');
    await createNote(l2.id, 'Tissue note');
    const c1 = await createLessonCard(course.id, l1.id, 'front_back', 'Q1', 'A1');
    const c3 = await createLessonCard(course.id, l3.id, 'front_back', 'Q3', 'A3');

    const nodes: PathNode[] = [l1, l2, l3, l4].map((lesson) => ({
      id: lesson.id,
      nodeType: 'lesson',
      lesson,
      status: 'available',
    }));

    const view = render(renderOverview(nodes));
    fireEvent.click(screen.getByRole('button', { name: 'Select' }));

    const toolbar = screen.getByRole('toolbar', { name: 'Selected lessons' });
    expect(toolbar).toBeInTheDocument();
    expect(within(toolbar).getByRole('button', { name: 'Delete' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: /Lesson actions:/ })).not.toBeInTheDocument();

    // Select first lesson, then Shift+click third lesson to select range [Cells, Tissues, Organs].
    fireEvent.click(screen.getByRole('button', { name: 'Select lesson: Cells' }));
    fireEvent.click(screen.getByRole('button', { name: 'Select lesson: Organs' }), {
      shiftKey: true,
    });
    expect(toolbar).toHaveTextContent('3 selected');
    expect(screen.getByRole('button', { name: 'Select lesson: Tissues' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Select lesson: Systems' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );

    fireEvent.click(within(toolbar).getByRole('button', { name: 'Delete' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete 3 lessons?' });
    await waitFor(() => {
      expect(dialog).toHaveTextContent('Their 2 notes will be deleted.');
      expect(dialog).toHaveTextContent('Their 2 cards stay in the course without a lesson.');
    });

    // Cancel keeps all lessons intact.
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await db.lessons.count()).toBe(4);

    // Keyboard Delete opens the dialog again, and confirming deletes all three atomically.
    fireEvent.keyDown(window, { key: 'Delete' });
    const confirmDialog = screen.getByRole('dialog', { name: 'Delete 3 lessons?' });
    await waitFor(() => {
      expect(within(confirmDialog).getByRole('button', { name: 'Delete 3 lessons' })).toBeEnabled();
    });
    fireEvent.click(within(confirmDialog).getByRole('button', { name: 'Delete 3 lessons' }));

    await waitFor(async () => expect(await db.lessons.count()).toBe(1));
    expect((await db.lessons.toArray()).map((l) => l.id)).toEqual([l4.id]);
    expect(await db.cards.get(c1.id)).toMatchObject({ primaryLessonId: null });
    expect(await db.cards.get(c3.id)).toMatchObject({ primaryLessonId: null });

    // Undo restores all three lessons and their cards.
    const undo = await screen.findByRole('button', { name: 'Undo' });
    fireEvent.click(undo);
    await waitFor(async () => expect(await db.lessons.count()).toBe(4));
    expect(await db.cards.get(c1.id)).toMatchObject({ primaryLessonId: l1.id });
    expect(await db.cards.get(c3.id)).toMatchObject({ primaryLessonId: l3.id });

    // Exiting authoring mode exits select mode cleanly.
    fireEvent.click(screen.getByRole('button', { name: 'Select' }));
    expect(screen.getByRole('toolbar', { name: 'Selected lessons' })).toBeInTheDocument();
    view.rerender(renderOverview(nodes, { authoring: false }));
    await waitFor(() =>
      expect(screen.queryByRole('toolbar', { name: 'Selected lessons' })).not.toBeInTheDocument(),
    );
  });

  it('supports Select all, Deselect all and Escape to exit selection mode', async () => {
    const course = await createCourse('Chemistry');
    const l1 = await createLesson(course.id, 'Atoms');
    const l2 = await createLesson(course.id, 'Bonds');
    const nodes: PathNode[] = [l1, l2].map((lesson) => ({
      id: lesson.id,
      nodeType: 'lesson',
      lesson,
      status: 'available',
    }));

    render(renderOverview(nodes));
    fireEvent.click(screen.getByRole('button', { name: 'Select' }));
    const toolbar = screen.getByRole('toolbar', { name: 'Selected lessons' });

    fireEvent.click(within(toolbar).getByRole('button', { name: 'Select all' }));
    expect(toolbar).toHaveTextContent('2 selected');
    expect(within(toolbar).getByRole('button', { name: 'Deselect all' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    fireEvent.click(within(toolbar).getByRole('button', { name: 'Deselect all' }));
    expect(toolbar).toHaveTextContent('0 selected');

    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() =>
      expect(screen.queryByRole('toolbar', { name: 'Selected lessons' })).not.toBeInTheDocument(),
    );
  });

  it('closes confirmation when selected lessons disappear externally', async () => {
    const course = await createCourse('Physics');
    const l1 = await createLesson(course.id, 'Kinematics');
    const l2 = await createLesson(course.id, 'Dynamics');
    const nodes: PathNode[] = [l1, l2].map((lesson) => ({
      id: lesson.id,
      nodeType: 'lesson',
      lesson,
      status: 'available',
    }));

    const view = render(renderOverview(nodes));
    fireEvent.click(screen.getByRole('button', { name: 'Select' }));
    fireEvent.click(screen.getByRole('button', { name: 'Select lesson: Kinematics' }));
    fireEvent.click(
      within(screen.getByRole('toolbar', { name: 'Selected lessons' })).getByRole('button', {
        name: 'Delete',
      }),
    );
    expect(screen.getByRole('dialog', { name: 'Delete Kinematics?' })).toBeInTheDocument();

    // Another tab removes Kinematics while the dialog is open.
    view.rerender(renderOverview([nodes[1]]));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    // Selecting the remaining lesson does not immediately re-open the confirmation dialog.
    fireEvent.click(screen.getByRole('button', { name: 'Select lesson: Dynamics' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('selects and deletes practice question rows alongside lessons and restores them on Undo', async () => {
    const course = await createCourse('Biology 4BI1');
    const l1 = await createLesson(course.id, 'Life processes');
    const l2 = await createLesson(course.id, 'Animal cell structures');
    const set1 = await createQuestionSet({
      id: 'set-life',
      courseId: course.id,
      title: 'Life processes: mini paper',
      lessonIds: [],
      assessmentIds: [],
      questions: [
        {
          id: 'q1',
          prompt: 'Explain respiration.',
          parts: [],
          answer: {
            maxMarks: 1,
            response: { kind: 'written' },
            prerequisiteConceptIds: [],
            allocations: [
              {
                id: 'a1',
                criterion: 'Explains respiration.',
                maxMarks: 1,
                dimension: 'knowledge',
                targetConceptIds: [],
              },
            ],
          },
        },
      ],
    });
    const set2 = await createQuestionSet({
      id: 'set-cells',
      courseId: course.id,
      title: 'Animal cell structures: mini paper',
      lessonIds: [],
      assessmentIds: [],
      questions: [
        {
          id: 'q2',
          prompt: 'Describe a nucleus.',
          parts: [],
          answer: {
            maxMarks: 1,
            response: { kind: 'written' },
            prerequisiteConceptIds: [],
            allocations: [
              {
                id: 'a2',
                criterion: 'Describes a nucleus.',
                maxMarks: 1,
                dimension: 'knowledge',
                targetConceptIds: [],
              },
            ],
          },
        },
      ],
    });
    const p1 = await createQuestionSetPracticeNode(course.id, set1.id, l1.id);
    const p2 = await createQuestionSetPracticeNode(course.id, set2.id, l2.id);

    const nodes: PathNode[] = [
      { id: l1.id, nodeType: 'lesson', lesson: l1, status: 'available' },
      {
        id: p1.id,
        nodeType: 'practice-question-set',
        practiceNode: p1,
        questionSetIds: [set1.id],
        nodeKey: p1.id,
        afterLessonId: l1.id,
      },
      { id: l2.id, nodeType: 'lesson', lesson: l2, status: 'available' },
      {
        id: p2.id,
        nodeType: 'practice-question-set',
        practiceNode: p2,
        questionSetIds: [set2.id],
        nodeKey: p2.id,
        afterLessonId: l2.id,
      },
    ];

    render(renderOverview(nodes));
    fireEvent.click(screen.getByRole('button', { name: 'Select' }));
    const toolbar = screen.getByRole('toolbar', { name: 'Selected lessons' });

    // Select both practice question rows directly (wait for live query titles to load).
    const p1Row = await screen.findByRole('button', {
      name: 'Select practice questions: Life processes: mini paper',
    });
    const p2Row = await screen.findByRole('button', {
      name: 'Select practice questions: Animal cell structures: mini paper',
    });
    fireEvent.click(p1Row);
    fireEvent.click(p2Row);
    expect(toolbar).toHaveTextContent('2 selected');
    expect(p1Row).toHaveAttribute('aria-pressed', 'true');
    expect(p2Row).toHaveAttribute('aria-pressed', 'true');

    // Confirm removal of both practice activities without removing their lessons.
    fireEvent.click(within(toolbar).getByRole('button', { name: 'Delete' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete 2 practice activities?' });
    expect(dialog).toHaveTextContent('Their question sets and attempts will remain.');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete 2 practice activities' }));

    await waitFor(async () => expect(await db.practiceNodes.count()).toBe(0));
    expect(await db.lessons.count()).toBe(2);
    expect(await db.questionSets.count()).toBe(2);

    // Undo restores both practice question activities.
    fireEvent.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(async () => expect(await db.practiceNodes.count()).toBe(2));
  });
});
