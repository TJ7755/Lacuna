import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import type { Card, CourseAssessment, Lesson } from '@lacuna/core/db/types';
import { ToastProvider } from '../ui/Toast';
import { AssessmentPathEditor } from './AssessmentPathEditor';
import { updateCourseAssessment, deleteCourseAssessment } from '../../db/assessmentRepository';
vi.mock('../../state/motionSpeed', () => ({
  useMotionSpeed: () => ['normal'],
  speedMultiplier: () => 0,
}));
vi.mock('../../db/assessmentRepository', () => ({
  createCourseAssessment: vi.fn(),
  updateCourseAssessment: vi.fn(),
  deleteCourseAssessment: vi.fn(),
}));
const lessons: Lesson[] = [
  {
    id: 'l1',
    courseId: 'course',
    name: 'Atoms',
    orderIndex: 0,
    isExtension: false,
    createdAt: 1,
    updatedAt: 1,
  },
];
const cards = [
  {
    id: 'c1',
    courseId: 'course',
    primaryLessonId: 'l1',
    front: 'What is a proton?',
    back: 'Positive charge',
    type: 'front_back',
  },
] as Card[];
const assessment: CourseAssessment = {
  id: 'exam',
  courseId: 'course',
  kind: 'checkpoint',
  name: 'Mid-course check',
  examDate: Date.now(),
  afterLessonId: 'l1',
  coverageMode: 'prefix',
  excludedCardIds: [],
  createdAt: 1,
  updatedAt: 1,
};
function editor(kind: 'checkpoint' | 'final' = 'checkpoint') {
  const onSaved = vi.fn();
  render(
    <ToastProvider>
      <AssessmentPathEditor
        courseId="course"
        assessment={{ ...assessment, kind }}
        lessons={lessons}
        cards={cards}
        links={[]}
        onSaved={onSaved}
      />
    </ToastProvider>,
  );
  return onSaved;
}
beforeEach(() => vi.clearAllMocks());
it('saves a name edited in the sentence with Done', async () => {
  editor();
  fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), {
    target: { value: 'Paper one' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Done' }));
  await waitFor(() =>
    expect(updateCourseAssessment).toHaveBeenCalledWith(
      'exam',
      expect.objectContaining({ name: 'Paper one' }),
    ),
  );
  expect(screen.queryByLabelText('Path position')).not.toBeInTheDocument();
});
it('toggles excluded cards in a picker and adds the except chip to the sentence', async () => {
  editor();
  fireEvent.click(screen.getByRole('button', { name: 'Leave cards out' }));
  const picker = screen.getByRole('dialog', { name: 'Cards in this exam' });
  const card = within(picker).getByRole('checkbox', { name: 'What is a proton?' });
  fireEvent.click(card);
  expect(card).not.toBeChecked();
  expect(screen.getByRole('button', { name: '1 card' })).toBeVisible();
  fireEvent.keyDown(card, { key: 'Escape' });
  fireEvent.click(screen.getByRole('button', { name: 'Done' }));
  await waitFor(() =>
    expect(updateCourseAssessment).toHaveBeenCalledWith(
      'exam',
      expect.objectContaining({ excludedCardIds: ['c1'] }),
    ),
  );
});
it('keeps an empty name open on Done and focuses the field', async () => {
  const saved = editor();
  const name = screen.getByRole('textbox', { name: 'Name' });
  fireEvent.change(name, { target: { value: ' ' } });
  fireEvent.click(screen.getByRole('button', { name: 'Done' }));
  await screen.findByText('Enter a name.');
  expect(name).toHaveFocus();
  expect(saved).not.toHaveBeenCalled();
  expect(updateCourseAssessment).not.toHaveBeenCalled();
});
it('requires anchored confirmation before deleting a checkpoint', async () => {
  editor();
  fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
  expect(deleteCourseAssessment).not.toHaveBeenCalled();
  const confirmation = screen.getByRole('dialog', { name: 'Delete' });
  expect(within(confirmation).getByText('Delete this checkpoint?')).toBeVisible();
  fireEvent.click(within(confirmation).getByRole('button', { name: 'Delete' }));
  await waitFor(() => expect(deleteCourseAssessment).toHaveBeenCalledWith('exam'));
});
it('offers removal of the final exam date without deleting the assessment', async () => {
  editor('final');
  fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), {
    target: { value: 'Summer exam' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Remove exam date' }));
  const confirmation = screen.getByRole('dialog', { name: 'Remove exam date' });
  fireEvent.click(within(confirmation).getByRole('button', { name: 'Delete' }));
  await waitFor(() =>
    expect(updateCourseAssessment).toHaveBeenCalledWith(
      'exam',
      expect.objectContaining({
        name: 'Summer exam',
        schedulingMode: 'steady',
        examDate: undefined,
      }),
    ),
  );
  expect(deleteCourseAssessment).not.toHaveBeenCalled();
});

it('adds a date without requiring or clearing authored coverage confirmation', async () => {
  render(
    <ToastProvider>
      <AssessmentPathEditor
        courseId="course"
        assessment={{
          ...assessment,
          kind: 'final',
          schedulingMode: 'steady',
          examDate: undefined,
          needsAuthorConfirmation: true,
        }}
        schedulingOnly
        lessons={lessons}
        cards={cards}
        links={[]}
        onSaved={vi.fn()}
      />
    </ToastProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Add exam date' }));
  fireEvent.click(screen.getByRole('button', { name: 'Done' }));
  await waitFor(() =>
    expect(updateCourseAssessment).toHaveBeenCalledWith('exam', {
      examDate: expect.any(Number),
      timeZone: undefined,
      schedulingMode: undefined,
    }),
  );
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it('searches and bulk-selects lessons without hiding the selection, then prunes exclusions on removal', async () => {
  render(
    <ToastProvider>
      <AssessmentPathEditor
        courseId="course"
        assessment={{
          ...assessment,
          coverageMode: 'custom',
          lessonIds: ['l1'],
          excludedCardIds: ['c1'],
        }}
        lessons={[...lessons, { ...lessons[0], id: 'l2', name: 'Bonding', orderIndex: 1 }]}
        cards={[...cards, { ...cards[0], id: 'c2', primaryLessonId: 'l2' }]}
        links={[]}
        onSaved={vi.fn()}
      />
    </ToastProvider>,
  );
  const search = screen.getByRole('searchbox', { name: 'Search lessons' });
  fireEvent.change(search, { target: { value: 'Bonding' } });
  fireEvent.click(screen.getByRole('button', { name: 'Select shown' }));
  expect(screen.getByRole('checkbox', { name: 'Bonding' })).toBeChecked();
  fireEvent.change(search, { target: { value: '' } });
  expect(updateCourseAssessment).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('checkbox', { name: 'Atoms' }));
  fireEvent.click(screen.getByRole('button', { name: 'Done' }));
  await waitFor(() =>
    expect(updateCourseAssessment).toHaveBeenCalledWith(
      'exam',
      expect.objectContaining({ coverageMode: 'custom', lessonIds: ['l2'], excludedCardIds: [] }),
    ),
  );
});
