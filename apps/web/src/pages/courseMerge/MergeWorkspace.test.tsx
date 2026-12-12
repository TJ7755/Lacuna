import 'fake-indexeddb/auto';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { domAnimation, LazyMotion } from 'motion/react';
import { expect, it, vi } from 'vitest';
import { createCourseCard } from '../../db/cardRepository';
import { createCourse } from '../../db/courseRepository';
import { previewCourseMerge } from '../../db/mergeCourses';
import { recordReview } from '../../db/reviewRepository';
import { db } from '../../db/schema';
import { MergeWorkspace } from './MergeWorkspace';

it('sorts keyboard decisions, advances to the next card and applies only included cards', async () => {
  await db.delete();
  await db.open();
  const destination = await createCourse('Music theory');
  const source = await createCourse('Revision');
  for (const prompt of ['Syncopation', 'Anacrusis', 'Hemiola']) {
    await createCourseCard(source.id, 'front_back', prompt, `Answer for ${prompt}`);
  }
  const preview = await previewCourseMerge(destination.id, { courseIds: [source.id], files: [] });
  const onApply = vi.fn();
  render(
    <LazyMotion features={domAnimation}>
      <MergeWorkspace
        preview={preview}
        files={[]}
        busy={false}
        onEdit={() => {}}
        onApply={onApply}
      />
    </LazyMotion>,
  );
  const workspace = screen.getByRole('region', { name: 'Merge review' });
  const rows = within(workspace);
  const pending = rows.getByRole('button', { name: 'To review, 3 items' });
  const included = rows.getByRole('button', { name: 'Included, 0 items' });
  const skipped = rows.getByRole('button', { name: 'Skipped, 0 items' });
  expect(included).toBeDisabled();
  expect(skipped).toBeDisabled();
  const selected = () => rows.getByRole('button', { current: true });
  const first = selected().getAttribute('aria-label');
  fireEvent.keyDown(pending, { key: 'ArrowDown' });
  const second = selected().getAttribute('aria-label');
  expect(second).not.toBe(first);
  expect(pending).toHaveAttribute('aria-pressed', 'true');
  fireEvent.keyDown(selected(), { key: 'ArrowUp' });
  expect(selected()).toHaveAttribute('aria-label', first);

  fireEvent.keyDown(selected(), { key: 'ArrowRight' });
  expect(selected()).toHaveAttribute('aria-label', second);
  expect(selected()).toHaveFocus();
  expect(included).toHaveAccessibleName('Included, 1 item');
  expect(rows.getByRole('status')).toHaveTextContent(`Included ${first!.split(',')[0]}`);
  fireEvent.keyDown(selected(), { key: 'ArrowLeft' });
  expect(skipped).toHaveAccessibleName('Skipped, 1 item');
  expect(rows.getByRole('status')).toHaveTextContent(`Skipped ${second!.split(',')[0]}`);
  const remaining = selected().getAttribute('aria-label');
  expect(remaining).not.toBe(second);
  expect(remaining).not.toBe(first);

  expect(included).toBeEnabled();
  expect(skipped).toBeEnabled();
  fireEvent.click(included);
  expect(selected()).toHaveAccessibleName(new RegExp(first!.split(',')[0]));
  fireEvent.click(rows.getByRole('button', { name: 'Edit result' }));
  fireEvent.change(rows.getByRole('textbox', { name: 'Back' }), {
    target: { value: 'Draft answer' },
  });
  fireEvent.click(rows.getByRole('button', { name: 'Merge' }));
  const firstKey = preview.cardItems.find(
    (item) => item.incoming[0].content.front === first!.split(',')[0],
  )!.key;
  expect(onApply.mock.lastCall?.[0].cards[firstKey]).toEqual({ primary: 0 });
  fireEvent.click(skipped);
  expect(selected()).toHaveAccessibleName(new RegExp(second!.split(',')[0]));

  fireEvent.click(rows.getByRole('button', { name: 'Merge' }));
  expect(onApply).toHaveBeenCalledWith({
    notes: {},
    images: {},
    cards: Object.fromEntries(
      preview.cardItems.map((item) => [
        item.key,
        { primary: item.incoming[0].content.front === first!.split(',')[0] ? 0 : -1 },
      ]),
    ),
  });

  fireEvent.keyDown(selected(), { key: 'Enter' });
  expect(skipped).toBeDisabled();
  expect(pending).toHaveAttribute('aria-pressed', 'true');
  expect(selected()).toHaveAttribute('aria-label', remaining);

  fireEvent.keyDown(selected(), { key: 'ArrowRight' });
  expect(rows.getByRole('heading', { name: 'Ready to merge' })).toBeVisible();
  expect(rows.getByRole('button', { name: 'Merge' })).toBeEnabled();

  fireEvent.click(included);
  for (let index = 0; index < 3; index++) fireEvent.keyDown(selected(), { key: 'ArrowLeft' });
  expect(rows.getByRole('heading', { name: 'Nothing to merge' })).toBeVisible();
  expect(rows.getByRole('button', { name: 'Merge' })).toBeDisabled();
});

it('enables Merge when identical courses still have progress to carry over', async () => {
  await db.delete();
  await db.open();
  const destination = await createCourse('Biology');
  const source = await createCourse('Biology copy');
  await createCourseCard(destination.id, 'front_back', 'Osmosis', 'Water movement');
  const sourceCard = await createCourseCard(source.id, 'front_back', 'Osmosis', 'Water movement');
  await recordReview({
    card: sourceCard,
    deck: source,
    kind: 'course',
    sessionId: 'session-1',
    eventId: 'event-1',
    sessionKind: 'deck',
    grade: 3,
    correct: true,
    responseTimeSec: 2,
    distracted: false,
    now: 1_700_000_000_000,
  });

  const preview = await previewCourseMerge(destination.id, { courseIds: [source.id], files: [] });
  expect(preview.cardItems).toHaveLength(0);
  expect(preview.progressUpdates).toBe(1);

  const onApply = vi.fn();
  render(
    <LazyMotion features={domAnimation}>
      <MergeWorkspace
        preview={preview}
        files={[]}
        busy={false}
        onEdit={() => {}}
        onApply={onApply}
      />
    </LazyMotion>,
  );
  const workspace = screen.getByRole('region', { name: 'Merge review' });
  const rows = within(workspace);
  expect(rows.getByRole('heading', { name: 'Ready to merge' })).toBeVisible();
  const mergeButton = rows.getByRole('button', { name: 'Merge' });
  expect(mergeButton).toBeEnabled();
  fireEvent.click(mergeButton);
  expect(onApply).toHaveBeenCalledWith({ notes: {}, cards: {}, images: {} });
});

it('supports selecting all items to bulk add while leaving conflicts in review', async () => {
  await db.delete();
  await db.open();
  const destination = await createCourse('Biology');
  const source = await createCourse('Biology 4BI1');
  await createCourseCard(destination.id, 'front_back', 'Osmosis', 'Existing answer');
  await createCourseCard(source.id, 'front_back', 'Osmosis', 'Incoming answer');
  for (const prompt of ['Optic nerve', 'Retina', 'Cornea']) {
    await createCourseCard(source.id, 'front_back', prompt, `Answer for ${prompt}`);
  }
  const preview = await previewCourseMerge(destination.id, { courseIds: [source.id], files: [] });
  const onEdit = vi.fn();
  const onApply = vi.fn();
  render(
    <LazyMotion features={domAnimation}>
      <MergeWorkspace preview={preview} files={[]} busy={false} onEdit={onEdit} onApply={onApply} />
    </LazyMotion>,
  );

  const workspace = screen.getByRole('region', { name: 'Merge review' });
  const rows = within(workspace);

  fireEvent.click(rows.getByRole('button', { name: 'Select' }));
  expect(rows.getByRole('button', { name: 'Done' })).toBeVisible();

  const toolbar = screen.getByRole('toolbar', { name: 'Selected merge items' });
  const bar = within(toolbar);
  expect(bar.getByText('0 selected')).toBeInTheDocument();
  expect(bar.getByRole('button', { name: 'Add' })).toBeDisabled();
  expect(bar.getByRole('button', { name: 'Skip' })).toBeDisabled();

  // Selecting only a conflict allows Skip, but keeps Add disabled.
  fireEvent.click(rows.getByRole('button', { name: /Osmosis/ }));
  expect(bar.getByText('1 selected')).toBeInTheDocument();
  expect(bar.getByRole('button', { name: 'Skip' })).toBeEnabled();
  expect(bar.getByRole('button', { name: 'Add' })).toBeDisabled();

  // Select all selects every visible item; Add includes the 3 new items and leaves the conflict.
  fireEvent.click(bar.getByRole('button', { name: 'Select all' }));
  expect(bar.getByText('4 selected')).toBeInTheDocument();
  expect(bar.getByRole('button', { name: 'Deselect all' })).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(bar.getByRole('button', { name: 'Add' }));

  expect(onEdit).toHaveBeenCalled();
  expect(rows.getByRole('button', { name: 'To review, 1 item' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(rows.getByRole('button', { name: 'Included, 3 items' })).toBeEnabled();
  expect(rows.getByRole('status')).toHaveTextContent('Included 3 items');
  expect(bar.getByText('0 selected')).toBeInTheDocument();

  fireEvent.keyDown(window, { key: 'Escape' });
  expect(rows.getByRole('button', { name: 'Select' })).toBeVisible();

  fireEvent.click(rows.getByRole('button', { name: 'Merge' }));
  expect(onApply).toHaveBeenCalledWith({
    notes: {},
    images: {},
    cards: Object.fromEntries(
      preview.cardItems.map((item) => [
        item.key,
        { primary: item.incoming[0].content.front === 'Osmosis' ? -1 : 0 },
      ]),
    ),
  });
});

it('supports range selection, bulk skip and Cmd/Ctrl+A to add all remaining items', async () => {
  await db.delete();
  await db.open();
  const destination = await createCourse('Biology');
  const source = await createCourse('Biology 4BI1');
  for (const prompt of ['Cornea', 'Optic nerve', 'Retina']) {
    await createCourseCard(source.id, 'front_back', prompt, `Answer for ${prompt}`);
  }
  const preview = await previewCourseMerge(destination.id, { courseIds: [source.id], files: [] });
  const onApply = vi.fn();
  render(
    <LazyMotion features={domAnimation}>
      <MergeWorkspace
        preview={preview}
        files={[]}
        busy={false}
        onEdit={() => {}}
        onApply={onApply}
      />
    </LazyMotion>,
  );

  const workspace = screen.getByRole('region', { name: 'Merge review' });
  const rows = within(workspace);

  fireEvent.click(rows.getByRole('button', { name: 'Select' }));
  const toolbar = screen.getByRole('toolbar', { name: 'Selected merge items' });
  const bar = within(toolbar);

  const activeRow = () =>
    workspace.querySelector<HTMLButtonElement>('[data-merge-row][tabindex="0"]')!;

  // Select first item, arrow down to the second, Shift+Click to select the range, and skip both.
  fireEvent.click(activeRow());
  expect(bar.getByText('1 selected')).toBeInTheDocument();
  fireEvent.keyDown(activeRow(), { key: 'ArrowDown' });
  fireEvent.click(activeRow(), { shiftKey: true });
  expect(bar.getByText('2 selected')).toBeInTheDocument();
  fireEvent.click(bar.getByRole('button', { name: 'Skip' }));

  expect(rows.getByRole('button', { name: 'To review, 1 item' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(rows.getByRole('button', { name: 'Skipped, 2 items' })).toBeEnabled();

  // Select remaining item with Ctrl+A and add it; queue empties to Ready to merge and exits select mode.
  fireEvent.keyDown(window, { key: 'a', ctrlKey: true });
  expect(bar.getByText('1 selected')).toBeInTheDocument();
  fireEvent.click(bar.getByRole('button', { name: 'Add' }));

  expect(rows.getByRole('heading', { name: 'Ready to merge' })).toBeVisible();
  expect(rows.queryByRole('button', { name: 'Select' })).not.toBeInTheDocument();
  expect(rows.queryByRole('button', { name: 'Done' })).not.toBeInTheDocument();

  // Switch to Skipped, select all and bulk-add them back into Included.
  fireEvent.click(rows.getByRole('button', { name: 'Skipped, 2 items' }));
  fireEvent.click(rows.getByRole('button', { name: 'Select' }));
  const skippedBar = within(screen.getByRole('toolbar', { name: 'Selected merge items' }));
  expect(skippedBar.queryByRole('button', { name: 'Skip' })).not.toBeInTheDocument();
  fireEvent.click(skippedBar.getByRole('button', { name: 'Select all' }));
  fireEvent.click(skippedBar.getByRole('button', { name: 'Add' }));

  expect(rows.getByRole('button', { name: 'Included, 3 items' })).toBeEnabled();
  expect(rows.getByRole('button', { name: 'Skipped, 0 items' })).toBeDisabled();
  expect(rows.getByRole('heading', { name: 'Ready to merge' })).toBeVisible();

  fireEvent.click(rows.getByRole('button', { name: 'Merge' }));
  expect(onApply).toHaveBeenCalledWith({
    notes: {},
    images: {},
    cards: Object.fromEntries(preview.cardItems.map((item) => [item.key, { primary: 0 }])),
  });
});

it('preserves pending result edits when bulk-adding selected items', async () => {
  await db.delete();
  await db.open();
  const destination = await createCourse('Biology');
  const source = await createCourse('Biology 4BI1');
  await createCourseCard(source.id, 'front_back', 'Optic nerve', 'Original answer');
  await createCourseCard(source.id, 'front_back', 'Retina', 'Retina answer');
  const preview = await previewCourseMerge(destination.id, { courseIds: [source.id], files: [] });
  const onApply = vi.fn();
  render(
    <LazyMotion features={domAnimation}>
      <MergeWorkspace
        preview={preview}
        files={[]}
        busy={false}
        onEdit={() => {}}
        onApply={onApply}
      />
    </LazyMotion>,
  );

  const workspace = screen.getByRole('region', { name: 'Merge review' });
  const rows = within(workspace);
  const editedTitle = rows
    .getByRole('button', { current: true })
    .getAttribute('aria-label')!
    .split(',')[0];
  fireEvent.click(rows.getByRole('button', { name: 'Edit result' }));
  fireEvent.change(rows.getByRole('textbox', { name: 'Back' }), {
    target: { value: 'Edited answer' },
  });

  fireEvent.click(rows.getByRole('button', { name: 'Select' }));
  const bar = within(screen.getByRole('toolbar', { name: 'Selected merge items' }));
  fireEvent.click(bar.getByRole('button', { name: 'Select all' }));
  fireEvent.click(bar.getByRole('button', { name: 'Add' }));
  fireEvent.click(rows.getByRole('button', { name: 'Merge' }));

  const editedItem = preview.cardItems.find(
    (item) => item.incoming[0].content.front === editedTitle,
  )!;
  const otherItem = preview.cardItems.find(
    (item) => item.incoming[0].content.front !== editedTitle,
  )!;
  expect(onApply).toHaveBeenCalledWith({
    notes: {},
    images: {},
    cards: {
      [editedItem.key]: {
        primary: 0,
        copies: [],
        edited: { title: editedTitle, body: 'Edited answer' },
      },
      [otherItem.key]: { primary: 0 },
    },
  });
});
