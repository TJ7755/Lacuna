import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createCourse } from '../../db/courseRepository';
import { createLesson } from '../../db/repository';
import { createQuestionSetPracticeNode } from '../../db/practiceNodeRepository';
import { db } from '../../db/schema';
import {
  createEmptyQuestionSetDraft,
  loadQuestionSetDraft,
  saveQuestionSetDraft,
} from '../../questions/questionSetDrafts';
import { createQuestionSet, getQuestionSet } from '../../questions/questionSetRepository';
import { QuestionsPage } from '../../pages/QuestionsPage';
import { ToastProvider } from '../ui/Toast';

function renderQuestionsPage(courseId: string) {
  return render(
    <MemoryRouter initialEntries={[`/course/${courseId}/questions`]}>
      <ToastProvider>
        <main>
          <Routes>
            <Route path="/course/:courseId/questions" element={<QuestionsPage />} />
          </Routes>
        </main>
      </ToastProvider>
    </MemoryRouter>,
  );
}

async function seedPublishedSet(courseId: string, id: string, title: string) {
  return createQuestionSet({
    id,
    courseId,
    title,
    lessonIds: [],
    assessmentIds: [],
    questions: [
      {
        id: `${id}-q1`,
        prompt: `Prompt for ${title}`,
        parts: [],
        answer: {
          maxMarks: 1,
          response: { kind: 'written' },
          prerequisiteConceptIds: [],
          allocations: [
            {
              id: `${id}-a1`,
              criterion: 'Correct answer',
              maxMarks: 1,
              dimension: 'knowledge',
              targetConceptIds: [],
            },
          ],
        },
      },
    ],
  });
}

describe('bulk question set selection and deletion', () => {
  beforeEach(async () => {
    db.close();
    await db.delete();
    await db.open();
  });
  afterEach(cleanup);

  it('only shows Select in edit mode when question sets exist and the course is not archived', async () => {
    const course = await createCourse('Biology');
    await db.courses.update(course.id, { lessonViewMode: 'edit' });

    renderQuestionsPage(course.id);
    await screen.findByRole('heading', { name: 'No question sets yet' });
    expect(screen.queryByRole('button', { name: 'Select' })).not.toBeInTheDocument();

    await seedPublishedSet(course.id, 'set-1', 'Cells');
    await screen.findByRole('heading', { name: 'Cells' });
    expect(screen.getByRole('button', { name: 'Select' })).toBeInTheDocument();

    await db.courses.update(course.id, { lessonViewMode: 'study' });
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Select' })).not.toBeInTheDocument(),
    );

    await db.courses.update(course.id, { lessonViewMode: 'edit', archived: true });
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Select' })).not.toBeInTheDocument(),
    );
  });

  it('selects multiple sets including Shift+click ranges, deletes atomically and restores on Undo', async () => {
    const course = await createCourse('Biology');
    await db.courses.update(course.id, { lessonViewMode: 'edit' });
    await seedPublishedSet(course.id, 'set-1', 'Cells');
    await seedPublishedSet(course.id, 'set-2', 'Tissues');
    await seedPublishedSet(course.id, 'set-3', 'Organs');
    const draft = createEmptyQuestionSetDraft(course.id, 'set-4');
    draft.content.title = 'Draft systems';
    await saveQuestionSetDraft(draft, { expectedDraftRevisionId: null });

    renderQuestionsPage(course.id);
    await screen.findByRole('heading', { name: 'Cells' });

    fireEvent.click(screen.getByRole('button', { name: 'Select' }));
    const toolbar = screen.getByRole('toolbar', { name: 'Selected question sets' });
    expect(toolbar).toBeInTheDocument();
    expect(within(toolbar).getByRole('button', { name: 'Delete' })).toBeDisabled();
    expect(screen.queryByText('Options')).not.toBeInTheDocument();

    // Select Draft systems (first row), then Shift+click Tissues to select range [Draft systems, Cells, Tissues].
    fireEvent.click(screen.getByRole('button', { name: 'Select question set: Draft systems' }));
    fireEvent.click(screen.getByRole('button', { name: 'Select question set: Tissues' }), {
      shiftKey: true,
    });
    expect(toolbar).toHaveTextContent('3 selected');
    expect(screen.getByRole('button', { name: 'Select question set: Cells' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Select question set: Organs' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );

    fireEvent.click(within(toolbar).getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete 3 question sets?' });
    await waitFor(() => expect(dialog).toHaveTextContent('Saved attempts will remain.'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete 3 question sets' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() =>
      expect(screen.queryByRole('heading', { name: 'Cells' })).not.toBeInTheDocument(),
    );
    expect(screen.queryByRole('heading', { name: 'Tissues' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Draft systems' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Organs' })).toBeInTheDocument();
    expect(await getQuestionSet('set-1')).toBeNull();
    expect(await getQuestionSet('set-2')).toBeNull();
    expect(await loadQuestionSetDraft(course.id, 'set-4')).toBeNull();

    // Undo restores both published sets and the draft.
    fireEvent.click(await screen.findByRole('button', { name: 'Undo' }));
    await screen.findByRole('heading', { name: 'Cells' });
    expect(screen.getByRole('heading', { name: 'Tissues' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Draft systems' })).toBeInTheDocument();
    expect(await getQuestionSet('set-1')).not.toBeNull();
    expect(await getQuestionSet('set-2')).not.toBeNull();
    expect(await loadQuestionSetDraft(course.id, 'set-4')).not.toBeNull();
  });

  it('supports Select all, Cmd/Ctrl+A, Delete and Escape keyboard shortcuts', async () => {
    const course = await createCourse('Biology');
    await db.courses.update(course.id, { lessonViewMode: 'edit' });
    await seedPublishedSet(course.id, 'set-1', 'Cells');
    await seedPublishedSet(course.id, 'set-2', 'Tissues');

    renderQuestionsPage(course.id);
    await screen.findByRole('heading', { name: 'Cells' });

    fireEvent.click(screen.getByRole('button', { name: 'Select' }));
    const toolbar = screen.getByRole('toolbar', { name: 'Selected question sets' });

    fireEvent.keyDown(window, { key: 'a', metaKey: true });
    expect(toolbar).toHaveTextContent('2 selected');
    expect(within(toolbar).getByRole('button', { name: 'Deselect all' })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Delete' });
    expect(
      await screen.findByRole('dialog', { name: 'Delete 2 question sets?' }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() =>
      expect(
        screen.queryByRole('toolbar', { name: 'Selected question sets' }),
      ).not.toBeInTheDocument(),
    );
  });

  it('explains path activity blockers and prevents deletion while a selected set is referenced', async () => {
    const course = await createCourse('Biology');
    await db.courses.update(course.id, { lessonViewMode: 'edit' });
    const lesson = await createLesson(course.id, 'Lesson 1');
    const s1 = await seedPublishedSet(course.id, 'set-1', 'Cells');
    await seedPublishedSet(course.id, 'set-2', 'Tissues');
    const node = await createQuestionSetPracticeNode(course.id, s1.id, lesson.id);

    renderQuestionsPage(course.id);
    await screen.findByRole('heading', { name: 'Cells' });

    fireEvent.click(screen.getByRole('button', { name: 'Select' }));
    fireEvent.click(screen.getByRole('button', { name: 'Select question set: Cells' }));
    fireEvent.click(screen.getByRole('button', { name: 'Select question set: Tissues' }));
    fireEvent.click(
      within(screen.getByRole('toolbar', { name: 'Selected question sets' })).getByRole('button', {
        name: 'Delete',
      }),
    );

    const dialog = await screen.findByRole('dialog', { name: 'Delete 2 question sets?' });
    await waitFor(() => expect(dialog).toHaveTextContent(node.name));
    expect(within(dialog).getByRole('button', { name: 'Delete 2 question sets' })).toBeDisabled();
  });
});
