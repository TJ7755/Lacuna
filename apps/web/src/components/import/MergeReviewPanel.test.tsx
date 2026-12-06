import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within, act, waitFor } from '@testing-library/react';
import * as React from 'react';
import { domAnimation, LazyMotion } from 'motion/react';
import { MemoryRouter } from 'react-router-dom';
import type * as ReactRouterDom from 'react-router-dom';
import type { Card, Course, Lesson, Note, PendingMergeReview } from '@lacuna/core/db/types';
import { MergeReviewPanel } from './MergeReviewPanel';
import { buildMergeReviewRows } from './mergeReviewRows';

vi.mock('../../state/motionSpeed', () => ({
  useMotionSpeed: () => ['off'],
  speedMultiplier: () => 0,
}));

const mockAcceptItems = vi.fn().mockResolvedValue(undefined);
const mockRejectItems = vi.fn().mockResolvedValue(undefined);
const mockAcceptAll = vi.fn().mockResolvedValue(undefined);

let mockReview: PendingMergeReview | null | undefined;

const course = {
  id: 'c1',
  name: 'Biology',
  examDate: 2_000_000,
  createdAt: 1,
  distributedCopy: {
    lineageId: 'lin-1',
    revision: 3,
    locked: true,
    autoAcceptUpdates: false,
    sourceLabel: 'Ms Teacher',
  },
} as Course;

const lessons: Lesson[] = [
  {
    id: 'lesson-1',
    courseId: 'c1',
    name: 'Cells',
    orderIndex: 0,
    isExtension: false,
    createdAt: 1,
    updatedAt: 1,
  },
  {
    id: 'lesson-2',
    courseId: 'c1',
    name: 'Cells',
    orderIndex: 1,
    isExtension: false,
    createdAt: 1,
    updatedAt: 1,
  },
];
const cards = [
  {
    id: 'card-1',
    conceptId: 'concept-card-1',
    courseId: 'c1',
    primaryLessonId: 'lesson-1',
    deckId: 'd1',
    schedulingUnitId: 'lesson-1',
    front: 'Removed card',
    back: '',
    type: 'front_back',
    tags: [],
    createdAt: 1,
    updatedAt: 1,
    state: 0,
    stability: null,
    stabilityFast: null,
    difficulty: null,
    due: null,
    scheduledDays: 0,
    learningSteps: 0,
    lastReviewed: null,
    reps: 0,
    lapses: 0,
    history: [],
  },
  {
    id: 'card-2',
    conceptId: 'concept-card-2',
    courseId: 'c1',
    primaryLessonId: 'lesson-1',
    deckId: 'd1',
    schedulingUnitId: 'lesson-1',
    front: 'Old front',
    back: 'Old back',
    type: 'front_back',
    tags: [],
    createdAt: 1,
    updatedAt: 1,
    state: 0,
    stability: null,
    stabilityFast: null,
    difficulty: null,
    due: null,
    scheduledDays: 0,
    learningSteps: 0,
    lastReviewed: null,
    reps: 0,
    lapses: 0,
    history: [],
  },
] as Card[];
const notes: Note[] = [
  {
    id: 'note-1',
    lessonId: 'lesson-1',
    name: 'Intro',
    content: 'My own notes',
    orderIndex: 0,
    createdAt: 1,
    updatedAt: 1,
  },
];

function fullReview(): PendingMergeReview {
  return {
    id: 'review-1',
    courseId: 'c1',
    lineageId: 'lin-1',
    revision: 3,
    createdAt: 1,
    diff: {
      creates: { lessons: [lessons[0]], notes: [], cards: [] },
      updates: { lessons: [], notes: [], cards: [{ id: 'card-2', front: 'New front' }] },
      removals: { lessonIds: [], noteIds: [], cardIds: ['card-1'] },
      conflicts: [
        {
          entityId: 'note-1',
          kind: 'note',
          incoming: { i: 'note-1', n: 'Intro', c: 'Teacher notes' },
        },
      ],
    },
  };
}

vi.mock('dexie-react-hooks', () => ({ useLiveQuery: () => notes }));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof ReactRouterDom>('react-router-dom');
  function TestMemoryRouter(props: React.ComponentProps<typeof actual.MemoryRouter>) {
    return React.createElement(actual.MemoryRouter, {
      ...props,
    });
  }
  return {
    ...actual,
    MemoryRouter: TestMemoryRouter,
    useParams: () => ({ courseId: 'c1' }),
  };
});

vi.mock('../../state/useCourseData', () => ({
  useCourse: () => course,
  useLessons: () => lessons,
  useCourseCardProjections: () => cards,
  usePendingMergeReview: () => mockReview,
}));

vi.mock('../../db/mergeImport', () => ({
  acceptMergeReviewItems: (id: string, refs: unknown) => mockAcceptItems(id, refs),
  rejectMergeReviewItems: (id: string, refs: unknown) => mockRejectItems(id, refs),
  acceptAllMergeReview: (id: string) => mockAcceptAll(id),
}));

vi.mock('../../db/mergeReview', () => ({
  pruneUnchangedCardConflicts: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('../ui/MeasuredHeight', () => ({
  MeasuredHeight: ({ children }: { children: React.ReactNode }) => children,
}));

vi.mock('../markdown/MarkdownView', () => ({
  MarkdownView: ({ source }: { source: string }) => <div>{source}</div>,
}));

function panel() {
  return (
    <LazyMotion features={domAnimation}>
      <MemoryRouter>
        <MergeReviewPanel />
      </MemoryRouter>
    </LazyMotion>
  );
}

async function renderPanel() {
  const rendered = render(panel());
  if (mockReview) await screen.findByRole('region', { name: 'Merge review' });
  return rendered;
}

function moveSelection(key: string) {
  fireEvent.keyDown(screen.getByRole('button', { current: true }), { key });
}

describe('MergeReviewPanel', () => {
  it('compares a card without optional tags', async () => {
    const tags = cards[1].tags;
    delete cards[1].tags;
    try {
      mockReview!.diff.updates.cards[0].tags = ['Published'];
      await renderPanel();
      expect(screen.getAllByText('Tags (Added)')).toHaveLength(2);
      expect(screen.getByRole('button', { name: 'Accept' })).toBeInTheDocument();
    } finally {
      cards[1].tags = tags;
    }
  });
  beforeEach(() => {
    vi.clearAllMocks();
    mockReview = fullReview();
  });

  it('shows one comparison and moves through the searchable change list with the keyboard', async () => {
    await renderPanel();
    expect(screen.getByRole('heading', { name: 'Biology' })).toBeTruthy();
    expect(screen.getByText('Update from Ms Teacher (revision 3)')).toBeTruthy();
    expect(screen.getByText('1 new item was added automatically.')).toBeTruthy();
    const active = () => screen.getByRole('button', { current: true });
    expect(active()).toHaveAccessibleName('Old front, card, Update');
    expect(screen.queryByRole('button', { name: 'Use incoming' })).toBeNull();
    fireEvent.keyDown(active(), { key: 'End' });
    expect(active()).toHaveAccessibleName('Intro, note, Conflict');
    expect(active()).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Use incoming' })).toBeEnabled();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Find a change' }), {
      target: { value: 'New front' },
    });
    expect(active()).toHaveAccessibleName('Old front, card, Update');
  });

  it('accepts a single update with the right reference', async () => {
    await renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));
    expect(mockAcceptItems).toHaveBeenCalledWith('review-1', [
      { kind: 'card', entityId: 'card-2' },
    ]);
  });

  it('rejects (keeps) a single removal with the right reference', async () => {
    await renderPanel();
    moveSelection('ArrowDown');
    fireEvent.click(screen.getByRole('button', { name: 'Keep' }));
    expect(mockRejectItems).toHaveBeenCalledWith('review-1', [
      { kind: 'card', entityId: 'card-1' },
    ]);
  });

  it('keeps the local version on a conflict via the primary action', async () => {
    await renderPanel();
    moveSelection('End');
    fireEvent.click(screen.getByRole('button', { name: 'Keep mine' }));
    expect(mockRejectItems).toHaveBeenCalledWith('review-1', [
      { kind: 'note', entityId: 'note-1' },
    ]);
  });

  it('takes the teacher version on a conflict via the secondary action', async () => {
    await renderPanel();
    moveSelection('End');
    fireEvent.click(screen.getByRole('button', { name: 'Use incoming' }));
    expect(mockAcceptItems).toHaveBeenCalledWith('review-1', [
      { kind: 'note', entityId: 'note-1' },
    ]);
  });

  it('bulk-accepts through the footer', async () => {
    await renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Accept all' }));
    expect(mockAcceptAll).toHaveBeenCalledWith('review-1');
  });

  it('shows an empty state and a way back when nothing is pending', async () => {
    mockReview = null;
    await renderPanel();
    expect(screen.getByText('This course is up to date. There is nothing to review.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Back to course' })).toBeTruthy();
  });

  it('labels both versions and shows a changed back with a shared front', async () => {
    mockReview!.diff.updates.cards = [{ id: 'card-2', back: '**New back**' }];
    await renderPanel();
    expect(screen.getByRole('heading', { name: 'Current' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Incoming' })).toBeInTheDocument();
    expect(screen.getByText('Old front', { selector: 'div' })).toBeInTheDocument();
    expect(screen.getAllByText('Back (Changed)')).toHaveLength(2);
    expect(screen.getByText('**New back**')).toBeInTheDocument();
  });

  it.each([
    { lessonId: null, before: 'Lesson 1 · Cells', after: 'Card bank' },
    { lessonId: 'lesson-2', before: 'Lesson 1 · Cells', after: 'Lesson 2 · Cells' },
  ])(
    'shows a card moving from $before to $after with identical text',
    async ({ lessonId, before, after }) => {
      mockReview!.diff.conflicts = [
        {
          kind: 'card',
          entityId: 'card-2',
          lessonId,
          incoming: { i: 'card-2', k: 0, f: 'Old front', b: 'Old back' },
        },
      ];
      mockReview!.diff.updates.cards = [];
      await renderPanel();
      moveSelection('End');
      const incoming = within(
        screen.getByRole('heading', { name: 'Incoming' }).closest('section')!,
      );
      const current = within(screen.getByRole('heading', { name: 'Current' }).closest('section')!);
      expect(current.getByText(before)).toBeInTheDocument();
      expect(incoming.getByText('Lesson (Changed)')).toBeInTheDocument();
      expect(incoming.getByText(after)).toBeInTheDocument();
    },
  );

  it.each([
    { name: 'Cells', expected: 'Lesson 2 · Cells' },
    { name: 'Cells (lesson 1)', expected: 'Lesson 2 · Cells (lesson 1)' },
    { name: 'Lesson 1 · Cells', expected: 'Lesson 2 · Lesson 1 · Cells' },
  ])(
    'distinguishes advisory prerequisites when the incoming lesson is named $name',
    ({ name, expected }) => {
      const followUp = {
        ...lessons[0],
        id: 'follow-up',
        name: 'Follow-up',
        orderIndex: 2,
        prerequisiteLessonIds: ['lesson-1'],
      };
      mockReview!.diff.updates.lessons = [{ id: followUp.id, prerequisiteLessonIds: ['lesson-2'] }];
      const { updates } = buildMergeReviewRows(
        mockReview,
        [lessons[0], { ...lessons[1], name }, followUp],
        notes,
        cards,
      );
      expect(updates[0].fields).toContainEqual(
        expect.objectContaining({
          label: 'Advisory prerequisites',
          before: 'Lesson 1 · Cells',
          after: expected,
          state: 'Changed',
        }),
      );
    },
  );

  it('moves decision focus to the next row then a completion target, announcing each result', async () => {
    const { rerender } = await renderPanel();
    const accept = screen.getByRole('button', { name: 'Accept' });
    accept.focus();
    fireEvent.click(accept);
    await act(async () => {
      await mockAcceptItems.mock.results[0].value;
    });
    mockReview!.diff.updates.cards = [];
    mockReview = { ...mockReview! };
    rerender(panel());
    expect(screen.getByRole('button', { name: /Removed card, card, Removal/ })).toHaveFocus();
    expect(screen.getByRole('status')).toHaveTextContent('Accepted. 2 changes remaining.');

    const keep = screen.getByRole('button', { name: 'Keep' });
    keep.focus();
    fireEvent.click(keep);
    await act(async () => {
      await mockRejectItems.mock.results[0].value;
    });
    mockReview!.diff.removals.cardIds = [];
    mockReview = { ...mockReview! };
    rerender(panel());
    expect(screen.getByRole('button', { name: /Intro, note, Conflict/ })).toHaveFocus();
    screen.getByRole('button', { name: 'Keep mine' }).focus();
    fireEvent.click(screen.getByRole('button', { name: 'Keep mine' }));
    await act(async () => {
      await mockRejectItems.mock.results[1].value;
    });
    mockReview = null;
    rerender(panel());
    expect(screen.getByRole('link', { name: 'Back to course' })).toHaveFocus();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Kept your version. All changes reviewed.',
    );
  });

  it('moves backwards when the last row resolves and leaves deliberately moved focus alone', async () => {
    const { rerender } = await renderPanel();
    moveSelection('End');
    const take = screen.getByRole('button', { name: 'Use incoming' });
    take.focus();
    fireEvent.click(take);
    await act(async () => {
      await mockAcceptItems.mock.results[0].value;
    });
    mockReview!.diff.conflicts = [];
    mockReview = { ...mockReview! };
    rerender(panel());
    expect(screen.getByRole('button', { name: /Removed card, card, Removal/ })).toHaveFocus();
    const remove = screen.getByRole('button', { name: 'Remove' });
    fireEvent.click(remove);
    screen.getByRole('link', { name: 'Back to course' }).focus();
    await act(async () => {
      await mockAcceptItems.mock.results[1].value;
    });
    mockReview!.diff.removals.cardIds = [];
    mockReview = { ...mockReview! };
    rerender(panel());
    expect(screen.getByRole('link', { name: 'Back to course' })).toHaveFocus();
  });

  it('keeps failed decisions available for retry and explains the recovery', async () => {
    mockAcceptItems.mockRejectedValueOnce(new Error('Storage full'));
    await renderPanel();
    const accept = screen.getByRole('button', { name: 'Accept' });
    accept.focus();
    fireEvent.click(accept);
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Could not apply this decision. Try again.',
      ),
    );
    expect(accept).toHaveFocus();
    expect(accept).toBeEnabled();
    fireEvent.click(accept);
    await waitFor(() => expect(mockAcceptItems).toHaveBeenCalledTimes(2));
  });
});
